import type { Loose } from '@mindmapper/format';
import { expect, HOUSE, test, type App } from './app';

const sq = [
  [0, 0],
  [1000, 0],
  [1000, 1000],
  [0, 1000],
].map(([x, y]) => ({ x, y }));
const PARK: Loose = {
  id: 'park',
  updated: 1,
  name: 'Park',
  blocks: [
    { id: 'l', title: 'Lake', x: 0, y: 0, w: 260, h: 220, shape: sq, color: 'blue' },
    { id: 'b', title: 'Boat', x: 0, y: 300, w: 110, color: 'coral' },
  ],
  links: [],
};
const middle = async (app: App, sel: string): Promise<[number, number]> => {
  const r = await app.page.locator(sel).evaluate((e) => e.getBoundingClientRect().toJSON());
  return [r.x, r.y];
};

test('a shape is drawn with taps, bent by a finger, and becomes a block', async ({ app, page }) => {
  await app.start([HOUSE]);
  await app.tool('Add').tap();
  await app.press('Draw a shape…');
  await expect(page.locator('#banner')).toContainText('Tap to place dots');
  for (const p of [
    [90, 250],
    [300, 250],
    [300, 450],
    [90, 450],
  ] as [number, number][])
    await app.tap(p);
  await app.tool('Undo').tap();
  await app.tap([90, 450]);
  await app.tap([90, 250]); // the first dot closes it
  await expect(page.locator('.dot.side')).toHaveCount(4);
  await app.drag([195, 250], [0, -60]);
  await app.tap([195, 450]); // a new dot in the middle of a side
  await expect(page.locator('.dot.dot:not(.side,.in,.out)')).toHaveCount(5);
  await app.drag([195, 450], [0, 50]);
  await app.tool('Smooth').tap();
  await expect(page.locator('.dot.in, .dot.out')).toHaveCount(2);
  await app.tool('Done').tap();
  await expect(page.locator('#f-title')).toBeFocused();
  await page.locator('#f-title').fill('Garden');
  const made = (await app.board()).blocks.at(-1)!;
  expect(made).toMatchObject({ title: 'Garden', note: '', fields: [] });
  expect(made.shape).toHaveLength(5);
  expect(made.shape![3]).toMatchObject({ soft: true });
  await expect(app.block('Garden').locator('.body')).toBeVisible();
  await app.press('Edit shape…');
  await app.tool('Cancel').tap();
  expect((await app.board()).blocks.at(-1)!.shape).toEqual(made.shape);
});
test('back leaves a drawing without leaving the board, and it can be brought back', async ({ app, page }) => {
  await app.start([PARK]);
  await app.tool('Add').tap();
  await app.press('Draw a shape…');
  for (const p of [
    [90, 250],
    [300, 250],
    [300, 400],
  ] as [number, number][])
    await app.tap(p);
  await page.goBack();
  await expect(page.locator('#shaping')).toHaveCount(0);
  await expect(app.block('Lake')).toBeVisible();
  await page.locator('#toast button').tap();
  await expect(page.locator('.dot')).toHaveCount(3);
});
test('a block dropped on a shape goes in where it was let go', async ({ app, page }) => {
  await app.start([PARK]);
  const boat = (await app.block('Boat').boundingBox())!,
    lake = (await app.block('Lake').boundingBox())!,
    { z } = await app.view();
  const from: [number, number] = [boat.x + 20, boat.y + boat.height / 2];
  await app.drag(from, [lake.x + 40 - from[0], lake.y + 60 - from[1]], { rest: 500 });
  await expect.poll(async () => (await app.board()).blocks[1].parent).toBe('l');
  const b = (await app.board()).blocks[1];
  expect(Math.abs(b.x - 20 / z)).toBeLessThan(3);
  await expect(page.locator('.b.shape.box')).toHaveCount(1);
});
test('a block moved by its handle to the edge of its shape stays in it, and leaves the shape alone', async ({
  app,
  page,
}) => {
  await app.start([
    {
      ...PARK,
      blocks: [
        (PARK.blocks as Loose[])[0],
        { ...(PARK.blocks as Loose[])[1], parent: 'l', x: 60, y: 90 },
        { id: 'far', title: 'Far', x: -260, y: 0 },
      ],
    },
  ]);
  const lake = async () => (await page.locator('.b.shape').boundingBox())!,
    was = await lake(),
    { z } = await app.view();
  await app.block('Boat').tap();
  const by = async (dx: number, dy: number) => {
    const g = (await page.locator('.grip').first().boundingBox())!;
    await app.drag([g.x + g.width / 2, g.y + g.height / 2], [dx * z, dy * z], { rest: 100 });
  };
  await by(-80, 0); // the handle ends up outside, the middle of the block does not
  let [l, b] = (await app.board()).blocks;
  expect(b.parent).toBe('l');
  expect(b.x).toBeGreaterThanOrEqual(8);
  expect(b.x).toBeLessThan(20);
  expect(l).toMatchObject({ x: 0, y: 0, w: 260, h: 220 });
  expect(await lake()).toEqual(was);
  await by(0, 230); // and out of it
  [l, b] = (await app.board()).blocks;
  expect(b.parent).toBeNull();
  expect(l).toMatchObject({ x: 0, y: 0, w: 260, h: 220 });
});
test('the map waits before it scrolls under a block held at the edge of the screen', async ({ app, page }) => {
  await app.start([PARK]);
  await app.block('Boat').tap();
  const g = (await page.locator('.grip').first().boundingBox())!,
    from = { x: g.x + g.width / 2, y: g.y + g.height / 2 },
    was = await app.view();
  await app.drag([from.x, from.y], [8 - from.x, 0], { hold: 60 });
  expect((await app.view()).x).toBe(was.x);
  await page.getByRole('button', { name: 'Undo' }).first().tap();
  await app.drag([from.x, from.y], [8 - from.x, 0], { hold: 800 });
  expect((await app.view()).x).toBeGreaterThan(was.x + 30);
});
test('a tap beside the line of a shape goes past it', async ({ app, page }) => {
  await app.start([{ ...PARK, blocks: [{ ...PARK.blocks[0], shape: [sq[0], sq[1], sq[3]] }] }]);
  const r = (await app.block('Lake').boundingBox())!;
  await app.tap([r.x + r.width - 8, r.y + r.height - 8]);
  await expect(page.locator('.sel')).toHaveCount(0);
  await app.tap([r.x + 30, r.y + 10]);
  await expect(page.locator('.sel')).toHaveCount(1);
});
test('inside a subgraph the outline scales from the corner across', async ({ app, page }) => {
  await app.start([
    {
      ...PARK,
      blocks: [
        { ...PARK.blocks[0], graph: true },
        { ...PARK.blocks[1], parent: 'l', y: 0 },
      ],
    },
  ]);
  await page.goto('/#/park/in/l');
  await expect(page.locator('#bounds path')).toBeVisible();
  const nw = await middle(app, '#bounds .nw'),
    se = await middle(app, '#bounds .se'),
    boat = await app.block('Boat').boundingBox();
  await app.drag(se, [-60, -50]);
  const nw2 = await middle(app, '#bounds .nw'),
    se2 = await middle(app, '#bounds .se');
  expect(Math.hypot(nw2[0] - nw[0], nw2[1] - nw[1])).toBeLessThan(2);
  expect(se2[0]).toBeLessThan(se[0] - 40);
  expect(await app.block('Boat').boundingBox()).toEqual(boat);
  expect((await app.board()).blocks[0].area).toBeTruthy();
  await page.locator('#undo').tap();
  expect((await app.board()).blocks[0].area).toBeUndefined();
});
test('a card with contents turns into an oval and back, and they stay where they are', async ({ app, page }) => {
  await app.start([HOUSE]);
  const at = async () => {
    const b = await app.block('Hall').boundingBox(),
      v = await app.view();
    return [(b!.x - v.x) / v.z, (b!.y - v.y) / v.z].map(Math.round);
  };
  const was = await at();
  await page.goto('/#/house/block/g/edit');
  await app.press('Oval');
  await expect(app.block('Ground floor').first()).toBeVisible();
  const now = await at();
  expect(Math.abs(now[0] - was[0]) + Math.abs(now[1] - was[1])).toBeLessThan(4);
  await app.press('Remove shape');
  await expect(page.locator('.b.shape')).toHaveCount(0);
});
