import type { Page } from '@playwright/test';
import type { Loose, Project } from '../../src/core/types';
import { expect, HOUSE, test, type App } from './app';

const WORLD: Loose = {
  id: 'world',
  updated: 3,
  name: 'World',
  blocks: [
    {
      id: 'm',
      title: 'Mill',
      kind: 'place',
      x: 0,
      y: 0,
      fields: [{ name: 'ruler', value: 'Ann' }],
      refs: [{ board: 'cast', block: 'k', title: 'x' }],
    },
  ],
  links: [],
};
const CAST: Loose = {
  id: 'cast',
  updated: 2,
  name: 'Cast',
  blocks: [{ id: 'k', title: 'Kay', x: 0, y: 0 }],
  links: [],
};
const CAMPAIGN = JSON.stringify({
  id: 'p',
  name: 'Campaign',
  updated: 1,
  boards: [
    { id: 'world', x: 0, y: 0 },
    { id: 'cast', x: 0, y: 260 },
  ],
});
const projects = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('blockplan.project.'))
      .map((k) => JSON.parse(localStorage.getItem(k)!) as Project),
  );
const hash = (page: Page, h: string) => expect.poll(() => page.evaluate(() => location.hash)).toBe(h);
const start = (app: App) => app.start([WORLD, CAST, HOUSE], { 'blockplan.project.p': CAMPAIGN });
const card = (page: Page, name: string) => page.locator('#atlas .b', { has: page.locator('.t', { hasText: name }) });

test('without projects nothing changes but one button; making one takes the open board in', async ({ app, page }) => {
  await app.start([WORLD, CAST, HOUSE]);
  await expect(page.locator('#crumbs')).toBeHidden();
  await page.locator('#boards').tap();
  await expect(page.locator('#sheet h3', { hasText: 'Your boards' })).toBeVisible();
  await app.press('New project…');
  await expect(page.locator('#f-project')).toBeFocused();
  await page.locator('#f-project').fill('Campaign');
  await page.getByLabel('Cast').check();
  await expect
    .poll(async () => (await projects(page))[0])
    .toMatchObject({ name: 'Campaign', boards: [{ id: 'world' }, { id: 'cast' }] });
  await app.press('Open project');
  await expect(card(page, 'World')).toBeInViewport();
  await expect(card(page, 'Cast')).toBeInViewport();
  await expect(card(page, 'House')).toHaveCount(0);
  await expect(page.locator('#atlas .lines .l')).toHaveCount(1);
});
test('the path leads up to the project, a tap opens a board, Back and reload keep the place', async ({ app, page }) => {
  await start(app);
  await page.locator('#crumbs button', { hasText: 'Campaign' }).tap();
  await hash(page, '#/project/p');
  await expect(page).toHaveTitle('Campaign · Mindmapper');
  await page.reload();
  await app.tap(await app.at(card(page, 'Cast')));
  await expect(page.locator('#atlas')).toBeHidden();
  await expect(page.locator('#name')).toHaveText('Cast');
  await hash(page, '#/cast');
  await page.goBack();
  await expect(card(page, 'Cast')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#atlas')).toBeHidden();
  await expect(page.locator('#name')).toHaveText('World');
  await expect(app.block('Mill')).toBeInViewport();
  await app.tap(await app.at(app.block('Mill'))); // the board's own map still answers
  await expect(app.block('Mill')).toHaveClass(/sel/);
});
test('one finger pans, a long press moves a card, and Undo puts it back', async ({ app, page }) => {
  await start(app);
  await page.locator('#crumbs button', { hasText: 'Campaign' }).tap();
  const cast = card(page, 'Cast');
  const was = (await cast.boundingBox())!;
  await app.drag(await app.at(cast), [60, 40]);
  expect((await cast.boundingBox())!.x).toBeCloseTo(was.x + 60, 0);
  expect((await projects(page))[0].boards[1]).toEqual({ id: 'cast', x: 0, y: 260 });
  await app.drag(await app.at(cast), [50, 70], { rest: 500 });
  await expect.poll(async () => (await projects(page))[0].boards[1].y).toBeGreaterThan(300);
  expect((await projects(page))[0].boards[0]).toEqual({ id: 'world', x: 0, y: 0 });
  await expect(page.locator('#atlas')).toBeVisible();
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).tap();
  await expect.poll(async () => (await projects(page))[0].boards[1]).toEqual({ id: 'cast', x: 0, y: 260 });
  const wide = (await cast.boundingBox())!.width;
  await app.pinch(
    [
      [150, 300],
      [250, 300],
    ],
    [
      [100, 300],
      [300, 300],
    ],
  );
  expect((await cast.boundingBox())!.width).toBeGreaterThan(wide * 1.5);
});
test('a new board made in a project belongs to it, and search can stay inside', async ({ app, page }) => {
  await start(app);
  await page.locator('#crumbs button', { hasText: 'Campaign' }).tap();
  await page.locator('#atlas nav').getByRole('button', { name: 'Add' }).tap();
  await page.locator('#f-board').fill('Loot');
  await expect(page.locator('#crumbs button', { hasText: 'Campaign' })).toBeVisible();
  await expect.poll(async () => (await projects(page))[0].boards.length).toBe(3);
  await page.locator('#f-search').fill('a');
  const names = page.locator('.found section');
  await expect(names.filter({ hasText: 'House' })).toHaveCount(1);
  await page.locator('#sheet .seg').getByRole('button', { name: 'Campaign' }).tap();
  await expect(names.filter({ hasText: 'House' })).toHaveCount(0);
  await expect(names.filter({ hasText: 'Cast' })).toHaveCount(1);
});
test('fields saved for a kind hold on every board of the project', async ({ app, page }) => {
  await start(app);
  await app.block('Mill').tap();
  await app.tool('Edit').tap();
  await page.locator('.pattern button').tap();
  await expect(page.locator('#toast')).toContainText('Fields saved for new');
  await expect(page.locator('.pattern')).toHaveCount(0);
  await page.goto('/#/cast/block/k/edit');
  await page.locator('#f-kind').fill('place');
  await page.locator('#f-kind').press('Enter');
  await expect.poll(async () => (await app.board()).blocks[0].fields).toEqual([{ name: 'ruler', value: '' }]);
});
test('a project goes to an AI and back: one board reviewed, one new', async ({ app, page }) => {
  await start(app);
  await page.locator('#crumbs button', { hasText: 'Campaign' }).tap();
  await page.locator('#atlas nav').getByRole('button', { name: 'Export' }).tap();
  const text = await page.locator('#f-out').inputValue();
  expect(text).toContain('=> cast/k Cast / Kay');
  await app.press('Import…');
  await page
    .locator('#f-import')
    .fill(text.replace('] Kay', '] Kay the Bold') + '\n# Tavern\nBoard: inn\n- Bar\n  => cast/k Kay\n');
  await app.press('Update this board…');
  const rows = page.locator('#sheet li button');
  await expect(rows).toHaveText([/World.*Same as here/, /Cast.*1 difference/, /Tavern.*Opens in Campaign/]);
  await rows.nth(1).tap();
  await app.press('Accept 1 change');
  await expect(rows.nth(1)).toContainText('Same as here');
  await rows.nth(2).tap();
  await expect(rows.nth(2)).toContainText('Same as here');
  const all = await app.saved();
  expect(all.find((b) => b.id === 'cast')!.blocks[0].title).toBe('Kay the Bold');
  expect(all.find((b) => b.id === 'inn')!.name).toBe('Tavern');
  expect((await projects(page))[0].boards.map((b) => b.id)).toEqual(['world', 'cast', 'inn']);
});
test('deleting a project keeps its boards, and Undo brings it back', async ({ app, page }) => {
  await start(app);
  await page.locator('#crumbs button', { hasText: 'Campaign' }).tap();
  await page.locator('#atlas nav').getByRole('button', { name: 'Edit' }).tap();
  await app.press('Delete project');
  await expect(page.locator('#atlas')).toBeHidden();
  await expect(page.locator('#crumbs')).toBeHidden();
  expect(await projects(page)).toEqual([]);
  expect(await app.saved()).toHaveLength(3);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).tap();
  await expect(page.locator('#crumbs button', { hasText: 'Campaign' })).toBeVisible();
});
test('nothing of the board behind shows through', async ({ app, page }) => {
  await start(app);
  await expect(page.locator('#detail')).toBeVisible();
  await page.locator('#crumbs button', { hasText: 'Campaign' }).tap();
  await expect(page.locator('#detail')).toBeHidden();
});
test('a project handed over as text opens whole in an empty browser', async ({ app, page }) => {
  await app.start([HOUSE]);
  await page.locator('#export').tap();
  await app.press('Import…');
  await page
    .locator('#f-import')
    .fill('Project: Trip\n\n# Days\nBoard: d\n- [m] Monday\n  => p Packing\n\n# Packing\nBoard: p\n- Socks\n');
  await app.press('Open as new board');
  await app.press('Open all as a new project');
  await expect(card(page, 'Days')).toBeInViewport();
  await expect(card(page, 'Packing')).toBeInViewport();
  await expect(page.locator('#atlas .lines .l')).toHaveCount(1);
  await hash(page, '#/project/' + (await projects(page))[0].id);
});
