import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import type { Loose } from '../../src/core/types';
import { expect, HOUSE, test } from './app';

const TOWN: Loose = {
  id: 'town',
  updated: 2,
  name: 'Town',
  blocks: [
    { id: 'm', title: 'Mill', kind: 'building', parent: null, x: 0, y: 0, color: 'coral' },
    { id: 'v', title: 'Vault', parent: null, x: 0, y: 200, graph: true },
    { id: 'd', title: 'Diamond', parent: 'v', x: 0, y: 0 },
    { id: 'k', title: 'Keeper', parent: null, x: 0, y: 900 },
  ],
  links: [{ id: 'l1', from: 'm', to: 'k', dir: '->', label: 'employs' }],
};
/** The house, with refs on the shed. */
const pointing = (refs: Loose[]): Loose => ({
  ...HOUSE,
  blocks: HOUSE.blocks.map((b: Loose) => (b.id === 's' ? { ...b, refs } : b)),
});
const ALL = [
  { board: 'town', block: 'm', title: 'Town / Old name' },
  { board: 'town', block: 'v', title: 'Town / Vault' },
  { board: 'town', title: 'Town' },
  { board: 'house', block: 'h', title: 'House / Hall' },
  { board: 'gone', block: 'x', title: 'Lost / Thing' },
];
const at = (page: Page, h: string) => expect.poll(() => page.evaluate(() => location.hash)).toBe(h);
const card = async (page: Page, h: string) => {
  await page.goto('/icon.svg');
  await page.goto('/#/' + h + '/edit');
  await expect(page.locator('#f-title')).toBeVisible();
};
const row = (page: Page, text: string) => page.locator('#sheet li', { hasText: text });

test('point to a block on another board, go there, come back and remove it', async ({ app, page }) => {
  await app.start([HOUSE, TOWN]);
  await app.block('Shed').tap();
  await app.tool('Edit').tap();
  await app.press('Add shortcut…');
  await expect(page.locator('#sheet li')).toHaveText([/Town/]); // the other boards, not this one
  await page.locator('#f-target').fill('mil');
  await page.locator('.found li button').tap();
  await expect(row(page, 'Mill')).toBeInViewport();
  expect((await app.board()).blocks.find((b) => b.id === 's')!.refs).toEqual([
    { board: 'town', block: 'm', title: 'Town / Mill' },
  ]);
  await expect(app.block('Shed').locator('.marks svg')).toBeAttached();

  await row(page, 'Mill').locator('.go').tap();
  await expect(page.locator('#name')).toHaveText('Town');
  await expect(app.block('Mill')).toHaveClass(/sel/);
  await expect(app.block('Mill')).toBeInViewport();
  await at(page, '#/town/block/m');
  await app.tool('Edit').tap();
  await expect(page.locator('#sheet')).toContainText('Shortcuts to here');
  await expect(row(page, 'Shed')).toContainText('House');
  await page.goBack();
  await page.goBack();
  await at(page, '#/house/block/s/edit');
  await expect(page.locator('#f-title')).toHaveValue('Shed');

  await row(page, 'Mill')
    .getByRole('button', { name: /^Remove/ })
    .tap();
  await expect(row(page, 'Mill')).toHaveCount(0);
  await expect(app.block('Shed').locator('.marks')).toHaveCount(0);
  expect((await app.board()).blocks.find((b) => b.id === 's')).not.toHaveProperty('refs');
  await page.locator('#undo').tap();
  await expect(row(page, 'Mill')).toHaveCount(1);
});
test('a subgraph is entered, a board is opened, and a place on the same board is shown', async ({ app, page }) => {
  await app.start([pointing(ALL), TOWN]);
  await card(page, 'house/block/s');
  await row(page, 'Vault').locator('.go').tap();
  await at(page, '#/town/in/v');
  await expect(app.block('Diamond')).toBeVisible();
  await page.goBack();
  await at(page, '#/house/block/s/edit');
  await row(page, 'Whole board').locator('.go').tap();
  await at(page, '#/town/in/v'); // a board opens where it was left
  await page.goBack();
  await at(page, '#/house/block/s/edit');
  await row(page, 'Hall').locator('.go').tap();
  await expect(app.block('Hall')).toHaveClass(/sel/);
  await at(page, '#/house/block/h');
  await page.goBack();
  await at(page, '#/house/block/s/edit');
  await expect(app.block('Shed')).toHaveClass(/sel/);
  await expect(app.block('Shed')).toBeInViewport();
});
test('current names are shown, and what is gone says so and can go', async ({ app, page }) => {
  await app.start([pointing([...ALL, { board: 'town', block: 'zz', title: 'Town / Zoo' }]), TOWN]);
  await card(page, 'house/block/s');
  await expect(page.locator('#sheet')).not.toContainText('Old name');
  await expect(row(page, 'Mill')).toContainText('Town');
  for (const name of ['Lost / Thing', 'Town / Zoo']) {
    await expect(row(page, name)).toContainText('Not found');
    await expect(row(page, name).locator('.go')).toBeDisabled();
    await row(page, name)
      .getByRole('button', { name: /^Remove/ })
      .tap();
    await expect(row(page, name)).toHaveCount(0);
  }
  await expect(page.locator('#sheet li', { has: page.getByRole('button', { name: /^Remove/ }) })).toHaveCount(4);
});
test('a board says quietly what points to it, and a copy points at itself', async ({ app, page }) => {
  await app.start([TOWN, pointing(ALL)]);
  await page.locator('#boards').tap();
  await page.locator('.pointed summary').tap();
  await expect(page.locator('.pointed li')).toHaveText([/Shed.*House/]);
  await row(page, 'House').getByRole('button', { name: 'Duplicate' }).tap();
  const copy = await app.board();
  expect(copy.name).toBe('House copy');
  expect(copy.blocks.find((b) => b.id === 's')!.refs).toContainEqual({
    board: copy.id,
    block: 'h',
    title: 'House copy / Hall',
  });
});
test('a board put inside another points at its own copied blocks; so does a duplicate', async ({ app, page }) => {
  const inner = pointing([...ALL, { board: 'house', title: 'House' }]);
  await app.start([TOWN, inner]);
  await app.block('Mill').tap();
  await app.tool('Edit').tap();
  await app.press('Insert a board…');
  await row(page, 'House').locator('.go').tap();
  await expect(page.locator('#toast')).toContainText('now inside');
  const { blocks } = await app.board(),
    hall = blocks.find((b) => b.title === 'Hall')!;
  expect(blocks.find((b) => b.title === 'Shed')!.refs!.map((r) => [r.board, r.block])).toEqual([
    ['town', 'm'],
    ['town', 'v'],
    ['town', undefined],
    ['town', hall.id],
    ['gone', 'x'],
  ]);
  await card(page, 'town/block/m');
  await app.press('Duplicate');
  const after = (await app.board()).blocks,
    [first, second] = after.filter((b) => b.title === 'Shed'),
    halls = after.filter((b) => b.title === 'Hall').map((b) => b.id);
  expect(first.refs![3].block).toBe(halls[0]);
  expect(second.refs![3].block).toBe(halls[1]);
  expect(second.refs![0].block).toBe(after.filter((b) => b.title === 'Mill')[1].id);
});
test('walking goes on over there, and Back returns', async ({ app, page }) => {
  await app.start([pointing(ALL), TOWN]);
  await page.goto('/icon.svg');
  await page.goto('/#/house/walk/s');
  const name = page.locator('#walk h2'),
    door = (t: string) => page.locator('.door', { hasText: t });
  await expect(name).toHaveText('Shed');
  await expect(page.locator('#walk')).toContainText('Shortcuts to other boards');
  await expect(door('Lost / Thing')).toBeDisabled();
  await page.locator('#f-jot').fill('Seen');
  await door('Mill').tap();
  await expect(name).toHaveText('Mill');
  await at(page, '#/town/walk/m');
  await door('Keeper').tap();
  await expect(name).toHaveText('Keeper');
  await page.goBack(); // steps on one board are one place in the browser's history
  await expect(name).toHaveText('Shed');
  await expect(page.locator('.here p')).toHaveText('Seen'); // what was typed before leaving is kept
  await at(page, '#/house/walk/s');

  await door('Mill').tap();
  await expect(name).toHaveText('Mill');
  await page.locator('.foot').getByRole('button', { name: 'Back' }).tap();
  await expect(name).toHaveText('Shed');
  await at(page, '#/house/walk/s');
  await door('Hall').tap();
  await expect(name).toHaveText('Hall');
  await page.locator('.foot').getByRole('button', { name: 'Map' }).tap();
  await expect(page.locator('#name')).toHaveText('House');
});
test('walking into an empty board ends on its map', async ({ app, page }) => {
  await app.start([pointing([{ board: 'bare', title: 'Bare' }]), { id: 'bare', updated: 1, name: 'Bare', blocks: [] }]);
  await page.goto('/icon.svg');
  await page.goto('/#/house/walk/s');
  await page.locator('.door', { hasText: 'Bare' }).tap();
  await expect(page.locator('#walk')).toBeHidden();
  await expect(page.locator('#name')).toHaveText('Bare');
  await page.goBack();
  await expect(page.locator('#walk h2')).toHaveText('Shed');
});
test('typing in a card does not read the other boards again', async ({ app, page }) => {
  await app.start([pointing(ALL), TOWN]);
  await card(page, 'house/block/s');
  await page.evaluate(() => {
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k: string) {
      if (k === 'blockplan.board.town') document.title = 'read';
      return get.call(this, k);
    };
  });
  await page.locator('#f-title').press('End');
  await page.locator('#f-title').pressSequentially(' two');
  await expect.poll(async () => (await app.board()).blocks.find((b) => b.id === 's')!.title).toBe('Shed two');
  expect(await page.title()).not.toBe('read');
});
test('the picture shows the mark', async ({ app, page }) => {
  const picture = async (b: Loose) => {
    await app.start([b, TOWN]);
    await page.locator('#export').tap();
    const wait = page.waitForEvent('download');
    await app.press('Save picture');
    return readFile(await (await wait).path());
  };
  // same size, with the taller card given to both
  const tall = (b: Loose) => ({
    ...b,
    blocks: b.blocks.map((x: Loose) => (x.id === 's' ? { ...x, h: 120 } : x)),
  });
  const [bare, marked] = [await picture(tall(HOUSE)), await picture(tall(pointing(ALL)))];
  expect(marked.readUInt32BE(20)).toBe(bare.readUInt32BE(20));
  expect(marked.equals(bare)).toBe(false);
});
