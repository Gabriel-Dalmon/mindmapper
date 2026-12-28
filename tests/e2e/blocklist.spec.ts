import type { Page } from '@playwright/test';
import type { Loose } from '../../src/core/types';
import { expect, test, type App } from './app';

const character = (id: string, title: string, age: string) => ({
  id,
  title,
  kind: 'character',
  x: 0,
  y: 0,
  fields: [{ name: 'age', value: age }],
});
const ONE: Loose = { id: 'one', updated: 2, name: 'One', blocks: [character('a', 'Ann', '30')], links: [] };
const TWO: Loose = {
  id: 'two',
  updated: 1,
  name: 'Two',
  blocks: [character('b', 'Bob', '9'), { id: 'm', title: 'Mill', kind: 'place', x: 0, y: 200 }],
  links: [],
};
const KEYS = {
  'blockplan.project.p': JSON.stringify({
    id: 'p',
    name: 'Tale',
    boards: [
      { id: 'one', x: 0, y: 0 },
      { id: 'two', x: 0, y: 300 },
    ],
  }),
};
const hash = (page: Page, h: string) => expect.poll(() => page.evaluate(() => location.hash)).toBe(h);
const age = async (app: App, board: string) =>
  (await app.saved()).find((b) => b.id === board)!.blocks[0].fields[0].value;
const cell = (page: Page, name: string) => page.locator('#atlas').getByRole('button', { name, exact: true });
const names = (page: Page) => page.locator('#atlas tbody th .vname');
test.beforeEach(async ({ app, page }) => {
  await app.start([ONE, TWO], KEYS);
  await page.locator('#crumbs button', { hasText: 'Tale' }).tap();
  await page.locator('#atlas nav').getByRole('button', { name: 'List' }).tap();
  await hash(page, '#/project/p/blocks');
});

test('blocks of all boards are filtered, sorted and edited in one list', async ({ app, page }) => {
  await expect(names(page)).toHaveText(['Ann', 'Bob', 'Mill']);
  await cell(page, 'character').tap();
  await page.locator('#atlas thead button', { hasText: 'age' }).tap();
  await expect(names(page)).toHaveText(['Bob', 'Ann']);
  await cell(page, 'age: 9. Edit').tap();
  await page.locator('#atlas .vedit').fill('99');
  await page.keyboard.press('Enter');
  await expect(page.locator('#atlas .vedit')).toHaveValue('30'); // on to the next row, on another board
  await expect(page.locator('#atlas .vedit')).toBeFocused();
  await page.locator('#atlas .vedit').fill('31');
  await page.locator('#atlas .vcount').tap();
  await expect.poll(() => age(app, 'one')).toBe('31');
  expect(await age(app, 'two')).toBe('99');
  await expect(names(page)).toHaveText(['Bob', 'Ann']); // rows stay put while editing
  await cell(page, 'Undo').tap();
  await expect.poll(() => age(app, 'one')).toBe('30');
  await cell(page, 'Undo').tap();
  await expect.poll(() => age(app, 'two')).toBe('9');
  await expect(cell(page, 'Undo')).toBeDisabled();
});
test('a row leads to its card; Back returns to the list as it was, then to the map', async ({ app, page }) => {
  await cell(page, 'place').tap();
  await cell(page, 'Open card of Mill on Two').tap();
  await expect(page.locator('#name')).toHaveText('Two');
  await hash(page, '#/two/block/m/edit');
  await page.goBack();
  await hash(page, '#/project/p/blocks');
  await expect(names(page)).toHaveText(['Mill']);
  await page.goBack();
  await hash(page, '#/project/p');
  await expect(page.locator('#atlas .b').first()).toBeVisible();
  await page.goForward();
  await page.reload();
  await expect(names(page)).toHaveText(['Ann', 'Bob', 'Mill']);
  await cell(page, 'Map').tap();
  await hash(page, '#/project/p');
  await page.locator('#atlas nav').getByRole('button', { name: 'Edit' }).tap();
  await app.press('Tidy map');
  await expect(page.locator('#toast')).toContainText('Arranged');
});
test('what is typed is kept when leaving, and the list is exported as it is shown', async ({ app, page }) => {
  await cell(page, 'age: 9. Edit').tap();
  await page.locator('#atlas .vedit').fill('10');
  await page.goBack();
  await expect.poll(() => age(app, 'two')).toBe('10');
  await page.locator('#atlas nav').getByRole('button', { name: 'List' }).tap();
  await cell(page, 'character').tap();
  await cell(page, 'Export list').tap();
  await expect(page.locator('#f-out')).toHaveValue(
    /^board,id,title,kind,note,age\s+One,a,Ann,character,,30\s+Two,b,Bob,character,,10\s*$/,
  );
  await page.locator('#sheet').getByText('For AI').tap();
  await expect(page.locator('#f-out')).toHaveValue(/^# Tale - character/);
  await app.press('Done');
  await hash(page, '#/project/p/blocks');
});
test('blocks and fields are added from the list, on any board, and undone', async ({ app, page }) => {
  await cell(page, 'character').tap();
  await cell(page, 'Add block').tap();
  await expect(page.locator('#f-row')).toBeFocused();
  await page.locator('#f-row').fill('Cy');
  await page.locator('#f-row-board').selectOption({ label: 'Two' });
  await app.press('Add');
  await expect(page.locator('#sheet')).toContainText('Cy added to Two');
  await app.press('Done');
  await expect(names(page)).toHaveText(['Ann', 'Bob', 'Cy']);
  const two = async () => (await app.saved()).find((b) => b.id === 'two')!.blocks.map((b) => [b.title, b.kind]);
  expect((await two()).at(-1)).toEqual(['Cy', 'character']);
  await cell(page, '+ Field').tap();
  await page.locator('#f-column').fill('motive');
  await page.keyboard.press('Enter');
  await expect(page.locator('#atlas .vedit')).toBeFocused();
  await page.locator('#atlas .vedit').fill('Gold');
  await page.locator('#atlas .vcount').tap();
  await expect(cell(page, 'motive: Gold. Edit')).toBeVisible();
  await cell(page, 'Undo').tap();
  await cell(page, 'Undo').tap();
  await expect.poll(async () => (await two()).length).toBe(2);
});
