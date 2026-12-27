import { expect, HOUSE, test } from './app';

test.beforeEach(({ app }) => app.start([HOUSE]));

test('one finger pans from anywhere, also from a block', async ({ app }) => {
  for (const from of [[40, 700] as [number, number], await app.at(app.block('Ground floor'))]) {
    const was = await app.view(),
      board = await app.board();
    await app.drag(from, [60, -70]);
    const now = await app.view();
    expect(Math.abs(now.x - was.x - 60)).toBeLessThan(12);
    expect(Math.abs(now.y - was.y + 70)).toBeLessThan(12);
    expect((await app.board()).blocks).toEqual(board.blocks);
  }
});
test('two fingers zoom', async ({ app }) => {
  const was = await app.view();
  await app.pinch(
    [
      [150, 600],
      [250, 600],
    ],
    [
      [100, 600],
      [300, 600],
    ],
  );
  expect((await app.view()).z / was.z).toBeCloseTo(2, 1);
});
test('a tap selects, a second one opens the card, however slow', async ({ app, page }) => {
  await app.tap(await app.at(app.block('Hall')));
  await expect(app.block('Hall')).toHaveClass(/sel/);
  await expect(page.locator('#sheet')).toBeHidden();
  await app.tap(await app.at(app.block('Hall')), 520);
  await expect(page.locator('#f-title')).toHaveValue('Hall');
});
test('a long press lifts a small block, and it can be dropped into another', async ({ app }) => {
  const [x, y] = await app.at(app.block('Shed')),
    [tx, ty] = await app.at(app.block('Ground floor'));
  await app.drag([x, y], [tx - x, ty - y + 6], { rest: 550 });
  const b = await app.board();
  expect(b.blocks.find((k) => k.id === 's')!.parent).toBe('g');
  await app.page.locator('#undo').tap();
  expect((await app.board()).blocks.find((k) => k.id === 's')!.parent).toBe(null);
});
test('a double tap on empty space creates a block with a colour', async ({ app, page }) => {
  await app.tap([40, 640]);
  await app.tap([40, 640]);
  await expect(page.locator('#f-title')).toBeFocused();
  await page.locator('#f-title').fill('Garden');
  const made = (await app.board()).blocks.at(-1)!;
  expect(made.title).toBe('Garden');
  expect(made.color).not.toBe('plain');
});
for (const wait of [0, 60, 250])
  test(`the toolbar answers ${wait} ms after a flick`, async ({ app, page }) => {
    await app.drag([200, 700], [0, -170], { hold: 0 });
    await page.waitForTimeout(wait);
    const r = (await app.tool('Add').boundingBox())!;
    await app.tap([r.x + r.width / 2, r.y + r.height / 2]);
    await expect(page.locator('#f-add')).toBeVisible();
  });
test('letting go outside the page never jams the map', async ({ app, page }) => {
  await page.evaluate(() =>
    document.getElementById('stage')!.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 99,
        clientX: 5,
        clientY: 300,
        bubbles: true,
        pointerType: 'touch',
      }),
    ),
  );
  const was = await app.view();
  await app.drag([40, 700], [60, -60]);
  expect(Math.abs((await app.view()).x - was.x)).toBeGreaterThan(40);
});
