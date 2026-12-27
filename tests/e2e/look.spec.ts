import { expect, HOUSE, test } from './app';

test.beforeEach(({ app }) => app.start([HOUSE]));

test('a theme changes the whole app at once and is still there after a reload', async ({ app, page }) => {
  const look = () =>
    page.evaluate(() => {
      const of = (q: string) => getComputedStyle(document.querySelector(q)!);
      return {
        bar: of('header').backgroundColor,
        main: of('#export').backgroundColor,
        corner: of('.b').borderTopLeftRadius,
        chrome: document.querySelector('meta[name=theme-color]')!.getAttribute('content'),
      };
    });
  const block = () => app.block('Hall').evaluate((e) => getComputedStyle(e).getPropertyValue('--c'));
  const before = await look(),
    was = await block(),
    board = await app.board();
  await page.locator('#boards').tap();
  await page.getByRole('button', { name: 'Ocean' }).tap();
  const after = await look();
  for (const k of ['bar', 'main', 'corner', 'chrome'] as const) expect(after[k], k).not.toBe(before[k]);
  expect(await block()).not.toBe(was);
  await page.reload();
  await app.ready();
  expect(await look()).toEqual(after);
  expect(await app.board()).toEqual(board); // the look is not part of the board
});
test('light and dark can be chosen, or follow the device', async ({ app, page }) => {
  const back = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await back();
  await page.locator('#boards').tap();
  await app.press('Dark');
  const dark = await back();
  expect(dark).not.toBe(light);
  await page.reload();
  await app.ready();
  expect(await back()).toBe(dark);
  await page.locator('#boards').tap();
  await app.press('Like device');
  expect(await back()).toBe(light);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await back()).toBe(dark);
});
test('the colour picker stays under the finger while a colour is mixed', async ({ app, page }) => {
  await app.block('Shed').tap();
  await app.tool('Edit').tap();
  await app.press('Custom colour');
  const shade = page.locator('.sv'),
    r = (await shade.boundingBox())!;
  await app.drag([r.x + 20, r.y + 20], [r.width * 0.5, r.height * 0.4]);
  expect(await shade.boundingBox()).toEqual(r);
  expect((await app.board()).blocks.find((b) => b.title === 'Shed')!.color).toMatch(/^#[0-9a-f]{6}$/);
  await page.locator('#undo').tap();
  expect((await app.board()).blocks.find((b) => b.title === 'Shed')!.color).toBe('green');
});
