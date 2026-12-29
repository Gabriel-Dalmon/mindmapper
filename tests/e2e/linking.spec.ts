import type { Loose } from '../../src/core/types';
import { expect, test } from './app';

const WORLD: Loose = {
  id: 'world',
  updated: 2,
  name: 'World',
  blocks: [
    { id: 'm', title: 'Mill', x: 0, y: 0, note: 'Quiet.' },
    { id: 'i', title: 'Inn', x: 0, y: 150, note: 'Kay sleeps here' },
    { id: 'f', title: 'Ford', x: 0, y: 300 },
  ],
  links: [
    { id: 'l1', from: 'm', to: 'i', dir: '->', label: 'road' },
    { id: 'l2', from: 'i', to: 'f', dir: '--', label: '' },
  ],
};
const CAST: Loose = {
  id: 'cast',
  updated: 1,
  name: 'Cast',
  blocks: [{ id: 'k', title: 'Kay', x: 0, y: 0 }],
  links: [],
};
const KEYS = {
  'blockplan.project.p': JSON.stringify({ id: 'p', name: 'Tale', boards: [{ id: 'world' }, { id: 'cast' }] }),
};
test.beforeEach(({ app }) => app.start([WORLD, CAST], KEYS));

test('typing @ in a note offers blocks and points to the one picked', async ({ app, page }) => {
  await app.block('Mill').tap();
  await app.tool('Edit').tap();
  await page.locator('#f-note').focus();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' Ask @ka');
  await page.locator('.mentions button', { hasText: 'Kay' }).tap();
  await expect(page.locator('#f-note')).toHaveValue('Quiet. Ask @Kay ');
  await page.keyboard.type('now');
  await expect(page.locator('#f-note')).toHaveValue('Quiet. Ask @Kay now');
  await expect(page.locator('.mentions')).toHaveCount(0);
  expect((await app.board()).blocks[0].refs).toEqual([{ board: 'cast', block: 'k', title: 'Cast / Kay' }]);
});
test('an @name leads to its block from the card, the map and a walk, and leaves no arrow behind', async ({
  app,
  page,
}) => {
  const NAMED = {
    ...WORLD,
    blocks: [{ ...WORLD.blocks[0], note: 'Ask @Kay', refs: [{ board: 'cast', block: 'k', title: 'Cast / Kay' }] }],
  };
  await app.start([{ ...NAMED, links: [] }, CAST], KEYS);
  await expect(app.block('Mill').locator('.marks')).toHaveCount(0);
  await app.block('Mill').locator('u').tap();
  await expect(app.block('Kay')).toHaveClass(/sel/);
  await page.goBack();
  await app.block('Mill').tap();
  await app.tool('Edit').tap();
  await app.press('Walk from here');
  await page.locator('#walk button.tag').tap();
  await expect(page.locator('#walk h2')).toHaveText('Kay');
  await page.goto('/#/world/block/m/edit');
  await app.press('→ Kay');
  await expect(app.block('Kay')).toHaveClass(/sel/);
  await page.goto('/#/world/block/m/edit');
  await page.locator('#f-note').focus();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Backspace');
  await expect.poll(async () => (await app.board()).blocks[0].refs).toBeUndefined();
  await expect(app.block('Mill').locator('.marks')).toHaveCount(0);
});
test('a name in a note is suggested on the card and for the whole project', async ({ app, page }) => {
  await app.block('Inn').tap();
  await app.tool('Edit').tap();
  await expect(page.locator('#sheet h3', { hasText: 'Suggested shortcuts' })).toBeVisible();
  await app.press('Done');
  await page.locator('#crumbs button', { hasText: 'Tale' }).tap();
  await page.locator('#atlas nav').getByRole('button', { name: 'Edit' }).tap();
  await app.press('Suggested shortcuts…');
  await expect(page.locator('#sheet li')).toHaveCount(1);
  await app.press('Add shortcut to Kay');
  await expect(page.locator('#sheet li')).toHaveCount(0);
  await expect.poll(async () => (await app.board()).blocks[1].refs?.length).toBe(1);
  await page.locator('#toast button').tap();
  await expect(page.locator('#sheet li')).toHaveCount(1);
});
test('a path is listed and lit up on the map', async ({ app, page }) => {
  await app.block('Mill').tap();
  await app.tool('Edit').tap();
  await app.press('Find a path…');
  await page.locator('#f-pick').fill('ford');
  await page.locator('#sheet li button', { hasText: 'Ford' }).tap();
  await expect(page.locator('.way .go')).toHaveText(['Mill', 'Innroad', 'Fordlinked']);
  await expect(page.locator('#world .b.near')).toHaveCount(2); // and the start, which is selected
  await app.press('Other way round');
  await page.locator('#f-arrows').check();
  await expect(page.locator('#sheet')).toContainText('no way along the arrows');
  await page.locator('#f-arrows').uncheck();
  await page.locator('.way .go', { hasText: 'Inn' }).tap();
  await expect(page.locator('#f-title')).toHaveValue('Inn');
});
