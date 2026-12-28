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
  await app.press('Every “person” here');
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
  const kept = await page.evaluate(() =>
    Object.entries(localStorage).filter(([k]) => k.startsWith('blockplan.picture.')),
  );
  expect(kept).toHaveLength(1);
  expect(kept[0][1].length).toBeLessThan(40000);
  expect(JSON.stringify(await app.board())).not.toContain('base64');
  await page.locator('#f-picture').setInputFiles('README.md');
  await expect(page.locator('#toast')).toContainText('cannot read that picture');
  await app.press('Done');
  await app.tool('Walk').tap();
  await expect(page.locator('#walk .shown')).toBeVisible();
  await page.locator('#walk').getByRole('button', { name: 'Edit' }).tap();
  await app.press('Remove picture');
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
  await app.press('Every “person” in Saga');
  await expect(page.locator('.b.portrait')).toHaveCount(2);
  expect(await kinds()).toEqual([{ name: 'person', fields: [], look: 'portrait' }]);
  expect(await app.board()).not.toHaveProperty('kinds');
  const more = (await app.saved()).find((b) => b.id === 'more')!;
  expect(more.blocks[1].y !== 100 || more.blocks[1].x !== 0).toBe(true);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).tap();
  await expect(page.locator('.b.portrait')).toHaveCount(1);
  expect(await kinds()).toBeUndefined();
});
