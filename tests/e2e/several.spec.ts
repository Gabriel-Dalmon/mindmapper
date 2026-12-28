import { readFile } from 'node:fs/promises';
import { expect, test, type App } from './app';

const TOWN = {
  id: 'w',
  name: 'Vale',
  updated: 1,
  structure: 'free',
  blocks: [
    { id: 'a', title: 'Mill', x: 0, y: 0, color: 'blue' },
    { id: 'b', title: 'Keep', x: 170, y: 40, color: 'coral' },
    { id: 'c', title: 'Moor', x: 0, y: 260 },
    { id: 'g', title: 'Yard', x: 170, y: 240 },
    { id: 'i', title: 'Shed', parent: 'g', x: 0, y: 0 },
  ],
  links: [
    { id: 'l1', from: 'a', to: 'b', label: 'road', dir: '->' },
    { id: 'l2', from: 'b', to: 'c', label: 'river', dir: '->' },
  ],
};
test.beforeEach(async ({ app }) => {
  await app.start([TOWN]);
});
/** Draws a box around the top two, starting left above the first. */
async function around(app: App, rest = 0) {
  const a = (await app.block('Mill').boundingBox())!,
    b = (await app.block('Keep').boundingBox())!,
    x = Math.max(4, a.x - 14),
    y = a.y - 14;
  await app.drag([x, y], [b.x + b.width / 2 - x, b.y + b.height / 2 - y], { rest });
}
const spots = async (app: App) => Object.fromEntries((await app.board()).blocks.map((b) => [b.id, [b.x, b.y]]));
const picked = (app: App) => app.page.locator('.b.picked');

test('a box chooses blocks, which then move as one', async ({ app, page }) => {
  await page.getByRole('button', { name: 'Select several' }).tap();
  await expect(app.tool('Duplicate')).toBeDisabled();
  const was = await app.view();
  await around(app);
  expect(await app.view()).toEqual(was);
  await expect(picked(app)).toHaveCount(2);
  await expect(page.locator('#banner')).toContainText('2 selected');
  await expect(page.locator('#around')).toBeHidden();
  const before = await spots(app);
  await app.drag(await app.at(app.block('Mill')), [10, 90]);
  const after = await spots(app),
    by = [after.a[0] - before.a[0], after.a[1] - before.a[1]];
  expect(by[1]).toBeGreaterThan(50);
  expect([after.b[0] - before.b[0], after.b[1] - before.b[1]]).toEqual(by);
  await page.locator('#undo').tap();
  expect(await spots(app)).toEqual(before);
});
test('a long press on the empty map starts the box, taps add and take away, two fingers move the map', async ({
  app,
  page,
}) => {
  await around(app, 600);
  await expect(picked(app)).toHaveCount(2);
  await app.block('Moor').tap();
  await expect(picked(app)).toHaveCount(3);
  await app.block('Keep').tap();
  await expect(picked(app)).toHaveCount(2);
  const was = await app.view();
  await app.pinch(
    [
      [150, 600],
      [250, 600],
    ],
    [
      [130, 560],
      [270, 560],
    ],
  );
  expect((await app.view()).z).toBeGreaterThan(was.z);
  await expect(picked(app)).toHaveCount(2);
  await page.goBack();
  await expect(picked(app)).toHaveCount(0);
  await expect(app.tool('Add')).toBeVisible();
});
test('they are dropped into a box, copied, changed, grouped and deleted together', async ({ app, page }) => {
  const parents = async () => (await app.board()).blocks.map((b) => b.parent);
  await around(app, 600);
  const [x, y] = await app.at(app.block('Mill')),
    yard = (await app.block('Yard').boundingBox())!;
  await app.drag([x, y], [yard.x + 20 - x, yard.y + 14 - y]);
  expect(await parents()).toEqual(['g', 'g', null, null, 'g']);
  await page.locator('#undo').tap();
  expect(await parents()).toEqual([null, null, null, null, 'g']);

  await app.tool('Duplicate').tap();
  await expect(picked(app)).toHaveCount(2);
  let b = await app.board();
  expect(b.blocks).toHaveLength(7);
  expect(b.links.map((l) => l.label)).toEqual(['road', 'river', 'road']);
  await app.tool('Delete').tap();
  expect((await app.board()).blocks).toHaveLength(5);
  await expect(app.tool('Add')).toBeVisible();

  await app.tool('Fit').tap();
  await around(app, 600);
  await app.tool('Edit').tap();
  await expect(page.locator('#sheet h2')).toHaveText('Edit 2 blocks');
  await page.locator('#f-kinds').fill('town');
  await page.keyboard.press('Enter');
  await page.locator('#sheet').getByRole('button', { name: 'green', exact: true }).tap();
  b = await app.board();
  expect(b.blocks.map((k) => k.kind)).toEqual(['town', 'town', '', '', '']);
  expect(b.blocks.slice(0, 2).map((k) => k.color)).toEqual(['green', 'green']);
  await app.press('Group in a new block');
  await expect(page.locator('#f-title')).toBeFocused();
  b = await app.board();
  expect(b.blocks[0].parent).toBe(b.blocks.at(-1)!.id);
  expect(b.blocks[1].parent).toBe(b.blocks.at(-1)!.id);
});
test('they are exported on their own', async ({ app, page }) => {
  await around(app, 600);
  await app.tool('Export').tap();
  await expect(page.getByRole('button', { name: '2 selected' })).toHaveAttribute('aria-pressed', 'true');
  const text = page.locator('#sheet textarea, #sheet pre').first();
  await expect(text).toContainText('Keep');
  await expect(text).not.toContainText('Shed');
  const file = page.waitForEvent('download');
  await page
    .locator('#sheet')
    .getByRole('button', { name: /picture/i })
    .tap();
  expect((await readFile(await (await file).path())).subarray(1, 4).toString()).toBe('PNG');
});
