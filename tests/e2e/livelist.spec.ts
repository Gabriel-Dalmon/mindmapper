import type { Loose } from '../../src/core/types';
import { expect, test } from './app';

const quest = (id: string, title: string, status: string, y: number): Loose => ({
  id,
  title,
  kind: 'quest',
  x: 300,
  y,
  fields: [{ name: 'status', value: status }],
});
const SAGA: Loose = {
  id: 'saga',
  updated: 1,
  name: 'Saga',
  blocks: [
    { id: 'c', title: 'Castle', x: 0, y: 0, graph: true },
    { id: 'gate', title: 'Gate', parent: 'c', x: 0, y: 0 },
    { id: 'hall', title: 'Hall', parent: 'c', x: 0, y: 120 },
    quest('r', 'Find the ring', 'open', 0),
    quest('d', 'Slay the dragon', 'done', 120),
    quest('k', 'Crown the king', 'open', 240),
  ],
  links: [],
};
const FAR: Loose = { id: 'far', updated: 1, name: 'Far', blocks: [quest('s', 'Sail away', 'open', 0)], links: [] };

test('a live list is set up, follows the board and leads to its blocks', async ({ app, page }) => {
  await app.start([SAGA]);
  await app.tool('Add').tap();
  await app.press('Live list');
  await page.locator('#f-title').fill('Open quests');
  await page.locator('#f-lkind').selectOption('quest');
  await page.locator('#f-lfield').selectOption('status');
  await page.locator('#sheet').getByRole('button', { name: 'open', exact: true }).tap();
  await expect(page.locator('#sheet [aria-label="Live list"] p')).toHaveText('2 blocks found');
  await app.press('Done');
  const list = page.locator('.b .list span');
  await expect(list).toHaveText(['Find the ring', 'Crown the king']);

  await app.block('Slay the dragon').tap();
  await app.tool('Edit').tap();
  await page.locator('#sheet .fields input').nth(1).fill('open');
  await app.press('Done');
  await expect(list).toHaveCount(3);

  await list.filter({ hasText: 'Crown the king' }).tap();
  await expect(app.block('Crown the king')).toHaveClass(/ sel/);
  expect((await app.board()).blocks.at(-1)!.list).toEqual({ kind: 'quest', field: 'status', value: 'open' });
});
test('a list of a project shows and opens blocks of its other boards, also while walking', async ({ app, page }) => {
  const list = { id: 'l', title: 'Quests', x: 0, y: 200, list: { from: 'project', kind: 'quest', sort: 'name' } };
  await app.start([{ ...SAGA, blocks: [...(SAGA.blocks as Loose[]), list] }, FAR], {
    'blockplan.project.p': JSON.stringify({ name: 'Both', updated: 1, boards: [{ id: 'saga' }, { id: 'far' }] }),
  });
  await expect(page.locator('.b .list span')).toHaveCount(4);
  await page.locator('.b .list span', { hasText: 'Sail away' }).tap();
  await expect(app.block('Sail away')).toHaveClass(/ sel/);
  await page.goto('/#/saga/walk/l');
  await page.locator('#walk .door', { hasText: 'Sail away' }).tap();
  await expect(page.locator('#walk h2')).toHaveText('Sail away');
});
test('walking into a subgraph shows its entrances once it has some', async ({ app, page }) => {
  await app.start([SAGA]);
  const doors = page.locator('#walk .door b');
  await page.goto('/#/saga/walk/c');
  await expect(doors).toHaveText(['Gate', 'Hall']);
  await page.goto('/#/saga/block/gate/edit');
  await page.locator('#sheet').getByLabel('Entrance').tap();
  await page.goto('/#/saga/walk/c');
  await expect(doors).toHaveText(['Gate']);
});
