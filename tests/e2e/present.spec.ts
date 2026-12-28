import type { Loose } from '../../src/core/types';
import { expect, test } from './app';

const f = (o: Record<string, string>) => Object.entries(o).map(([name, value]) => ({ name, value }));
const FLATS: Loose = {
  id: 'flats',
  updated: 1,
  name: 'Flats',
  blocks: [
    {
      id: 'a',
      title: 'Canal',
      kind: 'flat',
      x: 0,
      y: 0,
      note: 'Sunny',
      detail: 'Too dear',
      fields: f({ rent: '900' }),
    },
    { id: 'b', title: 'Station', kind: 'flat', x: 0, y: 150, fields: f({ rent: '700', floor: '3' }) },
    { id: 'c', title: 'Bank', kind: 'place', x: 0, y: 300 },
  ],
  links: [],
};
test.beforeEach(({ app }) => app.start([FLATS]));
test('two blocks stand side by side with their fields lined up', async ({ app, page }) => {
  await app.block('Canal').tap();
  await app.tool('Edit').tap();
  await app.press('Compare with…');
  await expect(page.locator('#sheet .go').first()).toContainText('Station'); // the same kind first
  await page.locator('#sheet .go').first().tap();
  await expect(page.locator('.compare thead')).toContainText('CanalStation');
  await expect(page.locator('.compare .differs').filter({ hasText: 'rent' }).locator('td')).toHaveText(['900', '700']);
  await app.press('Add a third');
  await page.locator('#sheet .go', { hasText: 'Bank' }).tap();
  await expect(page.locator('.compare thead th')).toHaveCount(3);
  await page.locator('.compare thead button', { hasText: 'Station' }).tap();
  await expect(page.locator('#f-title')).toHaveValue('Station');
});
test('chosen blocks are presented in order, without hidden notes', async ({ app, page }) => {
  await page.locator('#export').tap();
  await app.press('Present…');
  await expect(page.locator('#sheet')).toContainText('Too dear');
  await app.press('Move Canal down');
  await page.locator('#f-show-c').uncheck();
  await app.press('Present 2 blocks');
  const show = page.locator('#show');
  await expect(show.locator('h2')).toHaveText('Station');
  await show.getByRole('button', { name: 'Next' }).tap();
  await expect(show.locator('h2')).toHaveText('Canal');
  await expect(show).toContainText('Sunny');
  await expect(show).not.toContainText('Too dear');
  await expect(show.getByRole('button', { name: 'Next' })).toBeDisabled();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/flats/show/a');
  await page.reload();
  await expect(show.locator('h2')).toHaveText('Canal');
  await page.keyboard.press('ArrowLeft');
  await expect(show.locator('h2')).toHaveText('Station');
  await page.keyboard.press('Escape');
  await expect(show).toBeHidden();
  await expect(app.block('Station')).toHaveClass(/sel/);
});
