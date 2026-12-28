import { expect, test } from './app';

const CAST = {
  id: 'cast',
  updated: 1,
  name: 'Cast',
  structure: 'free',
  detail: 'summary',
  blocks: [
    { id: 'a', title: 'Ada', kind: 'person', x: 0, y: 0, color: 'yellow' },
    { id: 'b', title: 'Ben', kind: 'person', x: 0, y: 160, color: 'coral' },
    { id: 'i', title: 'Inn', kind: 'place', x: 220, y: 0, color: 'green' },
  ].map((b) => ({ note: '', detail: '', fields: [], open: true, parent: null, ...b })),
  links: [
    { id: 'l1', from: 'a', to: 'b', dir: '--', label: 'road' },
    { id: 'l2', from: 'a', to: 'i', dir: '--', label: 'road' },
  ],
  inbox: [],
};
const color = (page: import('@playwright/test').Page, t: string) =>
  page
    .locator('.b', { has: page.locator('.t', { hasText: t }) })
    .last()
    .evaluate((e) => getComputedStyle(e).getPropertyValue('--c'));
const row = (page: import('@playwright/test').Page, name: string) =>
  page.locator('.styles > .go').filter({ hasText: new RegExp('^' + name) });

test('a kind and a label are styled on the theme page, and one of each still differs', async ({ app, page }) => {
  await app.start([CAST]);
  await page.locator('#boards').tap();
  await app.press('Theme of this board…');
  await row(page, 'person').tap();
  await app.press('lilac');
  await app.press('Portrait');
  await expect(page.locator('.b.portrait')).toHaveCount(2);
  expect(await color(page, 'Ada')).toBe(await color(page, 'Ben'));
  await row(page, 'road').tap();
  await app.press('blue');
  await app.press('Wide');
  await expect(page.locator('#lines path.l.own.wide')).toHaveCount(2);
  const b = await app.board();
  expect(b.kinds).toEqual([{ name: 'person', fields: [], color: 'lilac', linked: true, look: 'portrait' }]);
  expect(b.linkStyles).toEqual([{ name: 'road', color: 'blue', width: 18 }]);
  expect(b.blocks.map((x) => x.color)).toEqual(['yellow', 'coral', 'green']);

  await app.press('Done');
  await app.tap(await app.at(app.block('Ben')));
  await app.tool('Edit').tap();
  await app.press('green');
  expect(await color(page, 'Ben')).toBe(await color(page, 'Inn'));
  await app.press('Back to the theme');
  expect(await color(page, 'Ben')).toBe(await color(page, 'Ada'));
  await app.press('coral');
  await app.press('Every “person” here');
  expect(await color(page, 'Ada')).toBe(await color(page, 'Ben'));
  expect((await app.board()).kinds![0].color).toBe('coral');
  await page.locator('#undo').tap();
  expect((await app.board()).kinds![0].color).toBe('lilac');
});
test('a project’s theme holds on its boards, and a theme goes from one to another', async ({ app, page }) => {
  const other = {
    ...CAST,
    id: 'more',
    name: 'More',
    kinds: [{ name: 'place', fields: ['size'], color: 'blue', linked: true }],
  };
  await app.start([CAST, other], {
    'blockplan.project.p': JSON.stringify({ name: 'Saga', updated: 1, boards: [{ id: 'cast' }] }),
  });
  const saga = () => page.evaluate(() => JSON.parse(localStorage.getItem('blockplan.project.p')!));
  await page.locator('#boards').tap();
  await app.press('Theme of this board…');
  await app.press('Saga');
  await row(page, 'person').tap();
  await app.press('blue');
  expect((await saga()).kinds).toEqual([{ name: 'person', fields: [], color: 'blue', linked: true }]);
  expect(await app.board()).not.toHaveProperty('kinds');
  const blue = await color(page, 'Ada');
  await app.press('Use another theme…');
  await page.locator('#sheet .go', { hasText: 'More' }).tap();
  expect(await color(page, 'Inn')).toBe(blue);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).tap();
  expect(await color(page, 'Inn')).not.toBe(blue);
  // on the board alone, over what the project says
  await app.press('This board');
  await expect(row(page, 'person')).toContainText('from Saga');
  await row(page, 'person').tap();
  await app.press('green');
  expect(await color(page, 'Ada')).toBe(await color(page, 'Inn'));
  await app.press('Use for all of Saga');
  expect((await saga()).kinds[0].color).toBe('green');
  expect(await app.board()).not.toHaveProperty('kinds');
});
test('an export has the theme only when asked, and a theme can be pasted', async ({ app, page }) => {
  await app.start([{ ...CAST, kinds: [{ name: 'person', fields: [], color: 'blue', linked: true }] }]);
  await page.getByRole('button', { name: 'Export' }).tap();
  const out = page.locator('#f-out');
  await expect(out).not.toHaveValue(/all blue/);
  await page.locator('#f-with-theme').tap();
  await expect(out).toHaveValue(/Fields of person: \{all blue\}/);
  await app.press('Import…');
  await page
    .locator('#f-import')
    .fill('{"format":"mindmapper-theme","name":"Roads","linkStyles":[{"name":"road","width":7}]}');
  await app.press('Open as new board');
  await app.press('Use on Cast');
  await expect(page.locator('#lines path.l.wide')).toHaveCount(2);
  expect((await app.board()).linkStyles).toEqual([{ name: 'road', width: 7 }]);
});
