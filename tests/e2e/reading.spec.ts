import type { Loose } from '../../src/core/types';
import { expect, test } from './app';

const f = (o: Record<string, string>) => Object.entries(o).map(([name, value]) => ({ name, value }));
const TRIP: Loose = {
  id: 'trip',
  updated: 1,
  name: 'Trip',
  blocks: [
    { id: 't', title: 'Rome', x: 0, y: 0 },
    {
      id: 'h',
      title: 'Hotel',
      parent: 't',
      x: 0,
      y: 0,
      color: 'coral',
      fields: f({ cost: '€300', status: 'booked', when: '14 May 2024' }),
    },
    {
      id: 'm',
      title: 'Museum',
      parent: 't',
      x: 0,
      y: 100,
      color: 'coral',
      fields: f({ cost: '€20', status: 'idea', when: '15 May 2024' }),
    },
    { id: 'k', title: 'Train', x: 0, y: 330, fields: f({ status: 'booked', when: '2 Jan 2024' }) },
  ],
  links: [],
};
test.beforeEach(({ app }) => app.start([TRIP]));
test('cards are coloured by a field and get their own colours back', async ({ app, page }) => {
  const color = (t: string) => app.block(t).evaluate((e) => getComputedStyle(e).getPropertyValue('--c'));
  const own = await color('Hotel');
  await page.locator('#boards').tap();
  await page.locator('#f-tint').selectOption({ label: 'status' });
  await app.press('Done');
  await expect(page.locator('#legend li')).toHaveText(['booked 2', 'idea 1']);
  expect(await color('Hotel')).toBe(await color('Train'));
  expect(await color('Hotel')).not.toBe(await color('Museum'));
  await page.reload();
  await expect(page.locator('#legend')).toBeVisible();
  expect((await app.board()).blocks[1].color).toBe('coral');
  await page.getByRole('button', { name: 'Stop colouring by field' }).tap();
  await expect(page.locator('#legend')).toBeHidden();
  expect(await color('Hotel')).toBe(own);
});
test('a total goes on the card and follows the numbers inside', async ({ app, page }) => {
  await app.block('Rome').tap({ position: { x: 20, y: 20 } });
  await app.tool('Edit').tap();
  await page.getByRole('button', { name: 'Show total cost on the card' }).tap();
  await app.press('Done');
  await expect(page.locator('.b.box')).toContainText('€320');
  await app.block('Museum').tap();
  await app.tool('Edit').tap();
  await page.locator('#sheet .fields input').nth(1).fill('€25');
  await app.press('Done');
  await expect(page.locator('.b.box')).toContainText('€325');
});
test('dates line blocks up, and the address keeps the place', async ({ app, page }) => {
  await app.tool('Views').tap();
  await page.getByRole('tab', { name: 'Dates' }).tap();
  await expect(page.locator('.vdates .go')).toContainText(['Train', 'Hotel', 'Museum']);
  await expect(page.locator('.vdates h3')).toHaveCount(2);
  await page.reload();
  await expect(page.locator('.vdates section .go')).toHaveCount(3);
  await page.locator('.vdates .go', { hasText: 'Museum' }).tap();
  await expect(page.locator('#f-title')).toHaveValue('Museum');
});
