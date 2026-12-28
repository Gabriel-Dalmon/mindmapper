import type { Page } from '@playwright/test';
import type { Loose } from '../../src/core/types';
import { expect, test } from './app';

const f = (o: Record<string, string>) => Object.entries(o).map(([name, value]) => ({ name, value }));
const LIVES: Loose = {
    id: 'lives',
    updated: 1,
    name: 'Lives',
    blocks: [
      { id: 'a', title: 'Ada', kind: 'person', x: 0, y: 0, fields: f({ born: '1815', died: '1852' }) },
      { id: 'c', title: 'Charles', kind: 'person', x: 0, y: 120, fields: f({ born: '1791', died: '1871' }) },
      { id: 'e', title: 'Exhibition', kind: 'event', x: 0, y: 240, fields: f({ date: '1 May 1851' }) },
      { id: 'n', title: 'Nobody', x: 0, y: 360 },
    ],
    links: [],
  },
  WARS: Loose = {
    id: 'wars',
    updated: 1,
    name: 'Wars',
    blocks: [{ id: 'w', title: 'Crimea', kind: 'war', x: 0, y: 0, fields: f({ years: '1853-1856' }) }],
    links: [],
  };
const bar = (page: Page, t: string) => page.locator('.tbar', { hasText: t }),
  box = async (page: Page, t: string) => (await bar(page, t).boundingBox())!;

test('dates are drawn, moved, zoomed and opened', async ({ app, page }) => {
  await app.start([LIVES]);
  await app.tool('Views').tap();
  await page.getByRole('tab', { name: 'Dates' }).tap();
  await page.locator('#views').getByRole('button', { name: 'Timeline' }).tap();
  await expect(page.locator('.tbar')).toHaveCount(3);
  await expect(page.locator('.tband h3')).toHaveText(['person', 'event']);
  await expect(page.locator('.tnone')).toHaveText('1 block without a date');
  const [a, c] = [await box(page, 'Ada'), await box(page, 'Charles')];
  expect(a.x).toBeGreaterThan(c.x);
  expect(a.x + a.width).toBeLessThan(c.x + c.width);
  expect(Math.abs(a.y - c.y)).toBeGreaterThan(30);

  await app.drag([200, 560], [60, 0]);
  expect((await box(page, 'Ada')).x - a.x).toBeCloseTo(60, 0);
  await app.pinch(
    [
      [150, 500],
      [230, 500],
    ],
    [
      [110, 500],
      [270, 500],
    ],
  );
  expect((await box(page, 'Ada')).width / a.width).toBeCloseTo(2, 1);
  await page.locator('.tzoom').getByRole('button', { name: 'Fit' }).tap();
  expect((await box(page, 'Ada')).x).toBeCloseTo(a.x, 0);

  expect(page.url()).toContain('#/lives/timeline');
  await page.reload();
  await expect(page.locator('.tbar')).toHaveCount(3);
  await page.locator('#f-find').fill('crim');
  await expect(page.locator('.vnone')).toContainText('No block with a date matches');
  await page.locator('#f-find').fill('');
  const at = await box(page, 'Ada');
  await app.tap([at.x + 10, at.y + 15]);
  await expect(page.locator('#f-title')).toHaveValue('Ada');
});
test('a project has all its boards on one line', async ({ app, page }) => {
  await app.start([LIVES, WARS], {
    'blockplan.project.p': JSON.stringify({ name: 'Century', updated: 1, boards: [{ id: 'lives' }, { id: 'wars' }] }),
  });
  await page.locator('#crumbs button', { hasText: 'Century' }).tap();
  await page.locator('#atlas nav').getByRole('button', { name: 'List' }).tap();
  await page.locator('#atlas').getByRole('button', { name: 'Timeline' }).tap();
  await expect(page.locator('.tbar')).toHaveCount(4);
  await expect(bar(page, 'Crimea')).toContainText('Wars');
  await page.reload();
  await expect(page.locator('.tbar')).toHaveCount(4);
  const at = await box(page, 'Crimea');
  await app.tap([at.x + 4, at.y + 15]);
  await expect(page.locator('#f-title')).toHaveValue('Crimea');
  await expect(page.locator('#name')).toHaveText('Wars');
  await page.goBack();
  await expect(page.locator('.tbar')).toHaveCount(4);
  await page.locator('#atlas').getByRole('button', { name: 'List', exact: true }).tap();
  await expect(page.locator('.vbody.table tbody tr')).toHaveCount(5);
});
