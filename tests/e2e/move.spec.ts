import type { Loose } from '../../src/core/types';
import { expect, test, type App } from './app';

const PLAN: Loose = {
  id: 'plan',
  updated: 3,
  name: 'Plan',
  blocks: [
    { id: 'v', title: 'Vault', x: 0, y: 0, graph: true, note: 'Deep' },
    { id: 'd', title: 'Diamond', parent: 'v', x: 0, y: 0 },
    { id: 'w', title: 'Watchman', x: 0, y: 200 },
  ],
  links: [{ id: 'l1', from: 'w', to: 'v', dir: '->', label: 'guards' }],
};
const TOWN: Loose = {
  id: 'town',
  updated: 2,
  name: 'Town',
  blocks: [{ id: 'm', title: 'Mill', x: 0, y: 0 }],
  links: [],
};
const LONE: Loose = { id: 'lone', updated: 1, name: 'Lone', blocks: [], links: [] };
const KEYS = {
  'blockplan.project.p': JSON.stringify({ id: 'p', name: 'Heist', boards: [{ id: 'plan' }, { id: 'town' }] }),
};
const titles = async (app: App, id: string) => (await app.saved()).find((b) => b.id === id)?.blocks.map((b) => b.title);
const open = async (app: App, title: string) => {
  await app.block(title).tap();
  await app.tool('Edit').tap();
  await app.press('Move to another board…');
};
test.beforeEach(({ app }) => app.start([PLAN, TOWN, LONE], KEYS));

test('a subgraph moves, leaves a pointer that leads there, and Undo restores both boards', async ({ app, page }) => {
  await open(app, 'Vault');
  await expect(page.locator('#sheet h3')).toHaveText(['Heist', 'Other boards']);
  await page.locator('#sheet li button', { hasText: 'Town' }).tap();
  await expect.poll(() => titles(app, 'town')).toEqual(['Mill', 'Vault', 'Diamond']);
  expect(await titles(app, 'plan')).toEqual(['Vault', 'Watchman']);
  await expect(page.locator('#lines .l')).toHaveCount(1);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).tap();
  await expect.poll(() => titles(app, 'town')).toEqual(['Mill']);
  expect(await titles(app, 'plan')).toEqual(['Vault', 'Diamond', 'Watchman']);
  await open(app, 'Vault');
  await page.locator('#sheet li button', { hasText: 'Town' }).tap();
  await app.tool('Edit').tap();
  await page.locator('#sheet li button', { hasText: 'Vault' }).tap();
  await expect(page.locator('#name')).toHaveText('Town');
  await expect(app.block('Diamond')).toBeVisible();
});
test('to a new board: it takes the name and the contents, and joins the project', async ({ app, page }) => {
  await open(app, 'Vault');
  await app.press('To a new board');
  await expect.poll(async () => (await app.saved()).length).toBe(4);
  const made = (await app.saved()).find((b) => b.name === 'Vault')!;
  expect(made.blocks.map((b) => b.title)).toEqual(['Diamond']);
  expect((await app.board()).blocks[0]).toMatchObject({ title: 'Vault', note: 'Deep', refs: [{ board: made.id }] });
  const inProject = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('blockplan.project.p')!).boards.length as number);
  expect(await inProject()).toBe(3);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).tap();
  await expect.poll(async () => (await app.saved()).length).toBe(3);
  expect(await inProject()).toBe(2);
});
test('without a pointer it says which links go; a later edit is not undone with it', async ({ app, page }) => {
  await open(app, 'Vault');
  await page.locator('#f-stay').uncheck();
  await expect(page.locator('#sheet .check')).toContainText('1 link to the rest of this board will be removed');
  await page.locator('#sheet li button', { hasText: 'Lone' }).tap();
  await expect.poll(() => titles(app, 'plan')).toEqual(['Watchman']);
  await app.block('Watchman').tap();
  await page.keyboard.press('ArrowRight');
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).tap();
  await expect(page.locator('#toast')).toContainText('can no longer be undone');
  expect(await titles(app, 'lone')).toEqual(['Vault', 'Diamond']);
});
