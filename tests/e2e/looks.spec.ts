import type { Page } from '@playwright/test';
import { expect, test } from './app';

const CAST = {
  id: 'cast',
  updated: 1,
  name: 'Cast',
  structure: 'free',
  detail: 'summary',
  blocks: [
    { id: 'a', title: 'Ada', kind: 'person', x: 0, y: 0, color: 'yellow', fields: [{ name: 'born', value: '1815' }] },
    { id: 'b', title: 'Ben', kind: 'person', x: 0, y: 100, color: 'coral', fields: [] },
  ].map((b) => ({ note: '', detail: '', open: true, parent: null, ...b })),
  links: [],
  inbox: [],
};
test('a look is tried on one block, then given to its whole kind', async ({ app, page }) => {
  await app.start([CAST]);
  await app.tap(await app.at(app.block('Ada')));
  await app.tool('Edit').tap();
  await app.press('Portrait');
  await expect(page.locator('.b.portrait')).toHaveCount(1);
  await expect(app.block('Ada')).toContainText('1815 –');
  await app.press('This board');
  await expect(page.locator('.b.portrait')).toHaveCount(2);
  const { kinds, blocks } = await app.board();
  expect(kinds).toEqual([{ name: 'person', fields: [], look: 'portrait' }]);
  expect(blocks[0]).not.toHaveProperty('look');
  const [a, b] = await Promise.all(['Ada', 'Ben'].map((n) => app.block(n).boundingBox()));
  expect(a!.y + a!.height <= b!.y || a!.x + a!.width <= b!.x || b!.x + b!.width <= a!.x).toBe(true);
  await page.locator('#undo').tap();
  await expect(page.locator('.b.portrait')).toHaveCount(1);
});
test('a picture is added, kept small, shown while walking, and taken off', async ({ app, page }) => {
  await app.start([CAST]);
  await app.tap(await app.at(app.block('Ben')));
  await app.tool('Edit').tap();
  await page.locator('#f-picture').setInputFiles('public/icon-512.png');
  await expect(page.locator('.b img.pic')).toBeVisible();
  const kept = await shelf(page);
  expect(kept).toHaveLength(1);
  expect(kept[0].length).toBeLessThan(40000);
  await page.reload();
  await expect(page.locator('.b img.pic')).toBeVisible();
  expect(JSON.stringify(await app.board())).not.toContain('base64');
  await page.locator('#f-picture').setInputFiles('README.md');
  await expect(page.locator('#toast')).toContainText('This picture cannot be read');
  await app.press('Done');
  await app.tool('Walk').tap();
  await expect(page.locator('#walk .shown')).toBeVisible();
  await page.locator('#walk').getByRole('button', { name: 'Edit' }).tap();
  await app.press('Remove');
  await expect(page.locator('.b img.pic')).toHaveCount(0);
});
test('a look goes to a whole project, makes room on its other boards, and comes back', async ({ app, page }) => {
  const other = { ...CAST, id: 'more', name: 'More' };
  await app.start([CAST, other], {
    'blockplan.project.p': JSON.stringify({ name: 'Saga', updated: 1, boards: [{ id: 'cast' }, { id: 'more' }] }),
  });
  const kinds = () => page.evaluate(() => JSON.parse(localStorage.getItem('blockplan.project.p')!).kinds);
  await app.tap(await app.at(app.block('Ada')));
  await app.tool('Edit').tap();
  await app.press('Portrait');
  await app.press('Saga');
  await expect(page.locator('.b.portrait')).toHaveCount(2);
  expect(await kinds()).toEqual([{ name: 'person', fields: [], look: 'portrait' }]);
  expect(await app.board()).not.toHaveProperty('kinds');
  const more = (await app.saved()).find((b) => b.id === 'more')!;
  expect(more.blocks[1].y !== 100 || more.blocks[1].x !== 0).toBe(true);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).tap();
  await expect(page.locator('.b.portrait')).toHaveCount(1);
  expect(await kinds()).toBeUndefined();
});
test('kinds stay off cards until the theme shows them, and a border is drawn for one or for all', async ({
  app,
  page,
}) => {
  await app.start([CAST]);
  await expect(page.locator('.b .k', { hasText: 'person' })).toHaveCount(0);
  await app.tap(await app.at(app.block('Ada')));
  await app.tool('Edit').tap();
  const slider = page.getByRole('slider', { name: 'Border' });
  await expect(slider).toHaveAttribute('aria-valuetext', 'None');
  await slider.fill('3');
  await app.press('Dashed');
  await page.getByRole('group', { name: 'Border colour' }).getByRole('button', { name: 'coral' }).tap();
  expect((await app.board()).blocks[0].border).toEqual({ width: 3, line: 'dashed', color: 'coral' });
  const line = (t: string) =>
    app.block(t).evaluate((el) => {
      const s = getComputedStyle(el, '::after');
      return s.content === 'none' ? '' : `${s.borderTopWidth} ${s.borderTopStyle}`;
    });
  expect([await line('Ada'), await line('Ben')]).toEqual(['3px dashed', '']);
  await app.press('This board');
  expect([await line('Ada'), await line('Ben')]).toEqual(['3px dashed', '3px dashed']);
  await slider.fill('0'); // none, against the theme
  expect([await line('Ada'), await line('Ben')]).toEqual(['', '3px dashed']);
  await app.press('Reset');
  expect(await line('Ada')).toBe('3px dashed');

  await app.press('Theme');
  await page.locator('.styles > .go', { hasText: 'person' }).tap();
  await page.getByText('Show “person” on cards').tap();
  await expect(page.locator('.b .k', { hasText: 'person' })).toHaveCount(2);
  expect((await app.board()).kinds).toMatchObject([{ name: 'person', tag: true, border: { width: 3 } }]);
});
/** The pictures in the browser's database. */
const shelf = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((yes) => {
        const r = indexedDB.open('mindmapper');
        r.onsuccess = () => {
          const all = r.result.transaction('pictures').objectStore('pictures').getAll();
          all.onsuccess = () => yes(all.result as string[]);
        };
      }),
  );
test('pictures kept by an earlier version move to the database and still show', async ({ app, page }) => {
  const data =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    id = 'mb0000000abc';
  await app.start([{ ...CAST, blocks: CAST.blocks.map((b, i) => (i ? b : { ...b, picture: id })) }], {
    ['blockplan.picture.' + id]: data,
  });
  await expect(page.locator('.b img.pic')).toHaveCount(1);
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), 'blockplan.picture.' + id)).toBeNull();
  expect(await shelf(page)).toEqual([data]);
  await page.reload();
  await expect(page.locator('.b img.pic')).toHaveCount(1);
});
