import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import type { Board } from '../../src/core/types';
import { expect, HOUSE, test, type App } from './app';

const CAST = {
  ...HOUSE,
  kinds: [
    { name: 'char', fields: ['burn'] },
    { name: 'character', fields: ['age', 'role'], color: 'lilac' },
  ],
};
const saved = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('blockplan.template.'))
      .map((k) => JSON.parse(localStorage.getItem(k)!) as Board),
  );
const card = async (app: App, title: string) => {
  await app.block(title).tap();
  await app.tool('Edit').tap();
};
const shed = async (app: App) => (await app.board()).blocks.find((b) => b.id === 's')!;
const undo = (page: Page) => page.locator('#toast').getByRole('button', { name: 'Undo' }).tap();

test('a board becomes a template, and the template new boards', async ({ app, page }) => {
  await app.start([HOUSE]);
  await page.locator('#boards').tap();
  await expect(page.getByRole('group', { name: 'Yours' })).toHaveCount(0);
  await app.press('Save or edit templates…');
  await page.locator('#f-template').fill('My house');
  await app.press('Only the structure');
  await app.press('Save as template');
  const yours = page.getByRole('group', { name: 'Yours' });
  await expect(yours.getByRole('button')).toHaveText(['My house']);
  expect(await app.saved()).toHaveLength(1); // not a board
  await expect(page.locator('#sheet li')).toHaveCount(1);
  await page.locator('#f-search').fill('My house');
  await expect(page.locator('#sheet')).toContainText('Nothing found');
  await page.locator('#f-search').fill('');

  await yours.getByRole('button').tap();
  await expect(app.block('Kitchen')).toBeVisible();
  const b = await app.board();
  expect(b).toMatchObject({ name: 'My house', blocks: { length: 6 }, links: { length: 2 } });
  expect(b.blocks.find((x) => x.id === 'k')!.note).toBe('');
  expect(b.id).not.toBe((await saved(page))[0].id);
  await page.reload();
  await expect(app.block('Kitchen')).toBeVisible();
});
test('templates are renamed, replaced and deleted, with a way back', async ({ app, page }) => {
  await app.start([HOUSE], {
    'blockplan.template.t': JSON.stringify({ ...HOUSE, id: 't', name: 'Old', blocks: HOUSE.blocks.slice(0, 1) }),
  });
  const manage = async (name: string) => {
    await app.press('Save or edit templates…');
    await page.locator('#sheet li button', { hasText: name }).tap();
  };
  await page.locator('#boards').tap();
  await manage('Old');
  await page.locator('#f-template').fill('New name');
  expect((await saved(page))[0].name).toBe('New name');
  await app.press('Replace with “House”');
  expect(await saved(page)).toMatchObject([{ id: 't', name: 'New name', blocks: { length: 6 } }]);
  await undo(page);
  expect((await saved(page))[0].blocks).toHaveLength(1);
  await manage('New name');
  await app.press('Delete template');
  expect(await saved(page)).toEqual([]);
  await undo(page);
  await expect(page.getByRole('group', { name: 'Yours' })).toContainText('New name');
});
test('a backup takes the templates along', async ({ app, page }) => {
  await app.start([HOUSE], { 'blockplan.template.t': JSON.stringify({ ...HOUSE, id: 't', name: 'Mine' }) });
  await page.locator('#boards').tap();
  const wait = page.waitForEvent('download');
  await app.press('Back up all boards');
  await expect(page.locator('#toast')).toContainText('1 board and 1 template backed up');
  const text = await readFile(await (await wait).path(), 'utf8');
  await app.start();
  await page.locator('#boards').tap();
  await app.press('Restore…');
  await page.locator('#f-restore').fill(text);
  await app.press('Look inside');
  await app.press('Restore 1 board and 1 template');
  await expect(page.getByRole('group', { name: 'Yours' })).toContainText('Mine');
  expect((await app.saved()).map((b) => b.name)).not.toContain('Mine');
});

test('a kind typed letter by letter gets its own fields, not those of a shorter one', async ({ app, page }) => {
  await app.start([CAST]);
  await card(app, 'Shed');
  const kind = page.locator('#f-kind'),
    was = await shed(app);
  await kind.fill('');
  await kind.pressSequentially('char');
  await page.waitForTimeout(100);
  expect((await shed(app)).fields).toEqual([]);
  await kind.pressSequentially('acter');
  expect(await shed(app)).toMatchObject({ kind: 'character', fields: [], color: 'green' });
  await kind.press('Enter');
  expect(await shed(app)).toMatchObject({
    fields: [
      { name: 'age', value: '' },
      { name: 'role', value: '' },
    ],
    color: 'lilac',
  });
  await expect(page.locator('.fname')).toHaveCount(2);
  await app.press('Done');
  await page.locator('#undo').tap(); // typing and what came with it, in one step
  expect(await shed(app)).toEqual(was);
});
test('closing the card settles the kind, and a chip does so at once', async ({ app, page }) => {
  await app.start([CAST]);
  await card(app, 'Shed');
  await page.locator('#f-kind').fill('char');
  await app.press('character'); // the half-typed kind before it does not count
  expect((await shed(app)).fields.map((f) => f.name)).toEqual(['age', 'role']);
  await app.press('Done');
  await page.locator('#undo').tap();
  await card(app, 'Shed');
  await page.locator('#f-kind').fill('Character');
  await page.keyboard.press('Escape');
  await expect(page.locator('#sheet')).toBeHidden();
  await expect.poll(async () => (await shed(app)).fields.length).toBe(2);
  // changing the kind again leaves the fields alone
  await card(app, 'Shed');
  await app.press('char');
  expect((await shed(app)).fields.map((f) => f.name)).toEqual(['age', 'role']);
});
test('going on to the note or a new field keeps the place and the focus', async ({ app, page }) => {
  await app.start([CAST]);
  await card(app, 'Shed');
  await page.locator('#f-kind').fill('character');
  const note = page.locator('#f-note'),
    top = async () => (await note.boundingBox())!.y;
  await note.scrollIntoViewIfNeeded();
  const was = await top();
  await note.focus();
  await expect(page.locator('.fname')).toHaveCount(2);
  expect(Math.abs((await top()) - was)).toBeLessThan(3);

  await page.locator('#undo').tap();
  await page.locator('#f-kind').fill('character');
  await app.press('+ Field');
  await expect(page.locator('.fname')).toHaveCount(3);
  await page.keyboard.type('mood');
  await expect(page.locator('.fname').last()).toHaveValue('mood');
});
test('the fields of one block become the start of others, until removed', async ({ app, page }) => {
  await app.start([HOUSE]);
  await card(app, 'Hall');
  await app.press('+ Field');
  await page.keyboard.type('size');
  await app.press('Start every new “room” with these fields and this colour');
  expect((await app.board()).kinds).toEqual([{ name: 'room', fields: ['size'], color: 'yellow' }]);
  await expect(page.locator('.pattern')).toContainText('starts with these fields and colour');
  await app.press('Done');
  await page.keyboard.press('Escape'); // nothing selected

  // a row added while the table shows only this kind
  await app.tool('Views').tap();
  await page.getByRole('tab', { name: 'Table' }).tap();
  await page.locator('#views').getByRole('button', { name: 'room', exact: true }).first().tap();
  await page.locator('#views').getByRole('button', { name: /Add/ }).first().tap();
  await page.keyboard.type('Pantry');
  await page.keyboard.press('Enter');
  expect((await app.board()).blocks.at(-1)).toMatchObject({
    title: 'Pantry',
    kind: 'room',
    fields: [{ name: 'size', value: '' }],
    color: 'yellow',
  });
  await page.locator('#views').getByRole('button', { name: 'Map' }).tap();

  await card(app, 'Kitchen');
  await app.press('Use here');
  expect((await app.board()).blocks.find((b) => b.id === 'k')!.fields).toEqual([{ name: 'size', value: '' }]);
  await app.press('Remove pattern');
  expect(await app.board()).not.toHaveProperty('kinds');
});
test('a kind typed into a table cell brings its fields when the cell is left', async ({ app, page }) => {
  await app.start([CAST], { 'blockplan.viewtab': 'table' });
  await app.tool('Views').tap();
  const row = page.locator('[data-row="s"]');
  await row.getByRole('button', { name: /^Kind:/ }).tap();
  await page.locator('.vedit').fill('');
  await page.keyboard.type('character');
  expect((await shed(app)).fields).toEqual([]);
  await page.keyboard.press('Enter');
  expect((await shed(app)).fields).toHaveLength(2);
  await expect(row.getByRole('button', { name: 'age: empty. Edit' })).toBeVisible();
});
test('a board put inside another brings the patterns it lacks', async ({ app, page }) => {
  await app.start([
    { ...HOUSE, kinds: [{ name: 'Character', fields: ['mood'] }] },
    { ...CAST, id: 'two', name: 'Cast' },
  ]);
  await card(app, 'Shed');
  await app.press('Put a saved board inside…');
  await page.locator('#sheet li button').tap();
  expect((await app.board()).kinds).toEqual([{ name: 'Character', fields: ['mood'] }, CAST.kinds[0]]);
});
