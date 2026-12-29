import type { Loose } from '../../src/core/types';
import { expect, HOUSE, test } from './app';

test('finds on the open board and goes there, the panel staying open', async ({ app, page }) => {
  await app.start([HOUSE]);
  await page.locator('#detail').getByRole('button', { name: 'Find' }).tap();
  await page.locator('#f-find').fill('oven');
  await page.locator('.found .go').tap();
  await expect(app.block('Kitchen')).toHaveClass(/ sel/);
  await expect(page.locator('#f-find')).toHaveValue('oven');
  await page.locator('#f-find').fill('zzz');
  await expect(page.locator('#sheet')).toContainText('Nothing found');
});
test('replaces one place, all of them, and takes it back', async ({ app, page }) => {
  await app.start([HOUSE]);
  await page.keyboard.press('Control+f');
  await page.locator('#f-find').fill('kitchen');
  await app.press('Replace');
  await page.locator('#f-replace').fill('galley');
  await expect(page.locator('.found ins')).toHaveText('Galley');
  await page.locator('.found li').getByRole('button', { name: 'Replace', exact: true }).tap();
  await expect(app.block('Galley')).toBeVisible();
  await page.locator('#f-find').fill('o');
  await app.press('Replace all');
  const names = async () => (await app.board()).blocks.map((b) => b.title);
  await expect.poll(names).toContain('Grgalleyund flgalleygalleyr');
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).tap();
  await expect.poll(names).toContain('Ground floor');
});
test('on a big board blocks are drawn as they come into sight', async ({ app, page }) => {
  const blocks = Array.from({ length: 400 }, (_, i): Loose => ({
    id: 'b' + i,
    title: 'Block ' + i,
    x: (i % 20) * 220,
    y: Math.floor(i / 20) * 120,
  }));
  await app.start([{ id: 'big', name: 'Big', updated: 1, blocks, links: [{ from: 'b0', to: 'b399', dir: '->' }] }]);
  await page.goto('/#/big/block/b0');
  await expect(app.block('Block 0')).toBeVisible();
  await expect(page.locator('[data-id=b399]')).toHaveCount(0);
  expect(await page.locator('.b').count()).toBeLessThan(150);
  await expect(page.locator('#lines g')).toHaveCount(1);
  const far = page.locator('[data-id=b8]');
  for (let i = 0; i < 12 && !(await far.count()); i++) await app.drag([380, 500], [-300, 0]);
  await expect(far).toHaveCount(1);
  await expect(page.locator('[data-id=b0]')).toHaveCount(1); // selected, so it stays
  await page.goto('/#/big/block/b399');
  await expect(page.locator('[data-id=b399]')).toBeInViewport();
});
