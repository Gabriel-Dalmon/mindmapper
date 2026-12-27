import type { Page } from '@playwright/test';
import type { Loose } from '../../src/core/types';
import { expect, HOUSE, test } from './app';

const GRAPH: Loose = {
  id: 'plan',
  updated: 2,
  name: 'Plan',
  blocks: [
    { id: 'v', title: 'Vault', parent: null, x: 0, y: 0, graph: true },
    { id: 'd', title: 'Diamond', parent: 'v', x: 0, y: 0, note: 'Stolen twice' },
    { id: 'w', title: 'Watchman', parent: null, x: 0, y: 200 },
  ],
  links: [{ id: 'l1', from: 'v', to: 'w', dir: '->', label: 'guards' }],
};
const hash = (page: Page) => page.evaluate(() => location.hash);
const at = (page: Page, h: string) => expect.poll(() => hash(page)).toBe(h);

test.beforeEach(({ app }) => app.start([HOUSE, GRAPH]));

test('search finds a block on another board and goes there; Back returns', async ({ app, page }) => {
  await page.locator('#boards').tap();
  await page.locator('#f-search').fill('stolen');
  await expect(page.locator('.found li')).toHaveCount(1);
  await expect(page.locator('.found mark')).toHaveText('Stolen');
  await page.locator('.found li button').tap();
  await expect(page.locator('#sheet')).toBeHidden();
  await expect(page.locator('#name')).toHaveText('Plan');
  await expect(app.block('Diamond')).toHaveClass(/sel/);
  await expect(app.block('Diamond')).toBeInViewport();
  await at(page, '#/plan/in/v/block/d');
  await page.goBack();
  await expect(page.locator('#name')).toHaveText('House');
  await at(page, '#/house');
});
test('Back closes a card, leaves a subgraph and closes panels', async ({ app, page }) => {
  await page.goto('/#/plan');
  await app.ready();
  await page.locator('.graph .fold').tap();
  await at(page, '#/plan/in/v');
  await app.block('Diamond').tap();
  await app.tool('Edit').tap();
  await at(page, '#/plan/in/v/block/d/edit');
  await page.goBack();
  await expect(page.locator('#sheet')).toBeHidden();
  await at(page, '#/plan/in/v/block/d');
  await page.locator('#export').tap();
  await expect(page.locator('#f-out')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#sheet')).toBeHidden();
  await page.goBack();
  await expect(page.locator('#crumbs')).toBeHidden();
  await at(page, '#/plan');
  await page.goForward();
  await expect(app.block('Diamond')).toBeVisible();
});
test('closing with Done leaves nothing extra to go back over', async ({ app, page }) => {
  await app.block('Shed').tap();
  await at(page, '#/house/block/s');
  const steps = await page.evaluate(() => history.length);
  for (let i = 0; i < 3; i++) {
    await app.tool('Edit').tap();
    await at(page, '#/house/block/s/edit');
    await app.press('Done');
    await at(page, '#/house/block/s');
  }
  expect(await page.evaluate(() => history.length)).toBe(steps + 1); // the one step ahead
});
test('an address opens the same place again: card, link, walk and views', async ({ page }) => {
  const open = async (h: string) => {
    await page.goto('/icon.svg');
    await page.goto('/' + h);
    await at(page, h);
  };
  await open('#/plan/in/v/block/d/edit');
  await expect(page.locator('#f-title')).toHaveValue('Diamond');
  await page.reload();
  await expect(page.locator('#f-title')).toHaveValue('Diamond');
  await open('#/plan/link/l1/edit');
  await expect(page.locator('#f-label')).toHaveValue('guards');
  await open('#/house/walk/h');
  await expect(page.locator('#walk h2')).toHaveText('Hall');
  await page.locator('.door').first().tap();
  await expect.poll(() => hash(page)).toMatch(/^#\/house\/walk\/(?!h$)/);
  await open('#/house/table');
  await expect(page.locator('#views tbody tr')).toHaveCount(HOUSE.blocks.length);
  await page.locator('#v-outline').tap();
  await at(page, '#/house/outline');
});
test('an address to something that is gone says so and stays usable', async ({ app, page }) => {
  await page.goto('/#/nowhere/block/x');
  await app.ready();
  await expect(page.locator('#toast')).toContainText('not in this browser');
  await at(page, '#/house');
  await page.evaluate(() => (location.hash = '#/plan/block/gone'));
  await expect(page.locator('#toast')).toContainText('no longer');
  await at(page, '#/plan');
  await app.block('Watchman').tap();
  await at(page, '#/plan/block/w');
});
