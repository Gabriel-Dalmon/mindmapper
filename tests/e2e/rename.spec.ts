import { expect, test } from './app';

const f = (name: string, value: string) => ({ name, value });
const TOWNS = {
  id: 'w',
  name: 'Vale',
  updated: 1,
  kinds: [{ name: 'town', fields: ['size'], color: 'blue', linked: true }],
  blocks: [
    { id: 'a', title: 'Mill', kind: 'town', x: 0, y: 0, fields: [f('size', '3')] },
    { id: 'b', title: 'Keep', kind: 'town', x: 0, y: 160, fields: [f('size', '4')] },
  ],
  links: [{ id: 'l1', from: 'a', to: 'b', label: 'road', dir: '->' }],
};
const MORE = { ...TOWNS, id: 'm', name: 'More', kinds: undefined };

test('a kind is renamed from a card or from the theme, on one board or in the project', async ({ app, page }) => {
  await app.start([TOWNS, MORE], {
    'blockplan.project.p': JSON.stringify({ name: 'Saga', updated: 1, boards: [{ id: 'w' }, { id: 'm' }] }),
  });
  await app.block('Mill').tap();
  await app.tool('Edit').tap();
  await app.press('Rename “town” everywhere');
  await expect(page.locator('#sheet')).toContainText('Used by 2 blocks');
  await app.press('Saga');
  await expect(page.locator('#sheet')).toContainText('Used by 4 blocks');
  await page.locator('#f-rename').fill('city');
  await app.press('Rename');
  await expect(page.locator('#f-kind')).toHaveValue('city');
  const kinds = async () => (await app.saved()).flatMap((b) => b.blocks.map((k) => k.kind));
  expect(await kinds()).toEqual(['city', 'city', 'city', 'city']);
  expect((await app.board()).kinds).toMatchObject([{ name: 'city', color: 'blue' }]);
  await page.locator('#toast button').tap();
  expect(await kinds()).toEqual(['town', 'town', 'town', 'town']);

  await app.press('Theme');
  await page.locator('.styles > .go', { hasText: 'road' }).tap();
  await app.press('Rename…');
  await page.locator('#f-rename').fill('path');
  await page.keyboard.press('Enter');
  await expect(page.locator('.styles > .go', { hasText: 'path' })).toBeVisible();
  expect((await app.board()).links[0].label).toBe('path');
});
test('typing over the name of a field offers it to the other blocks', async ({ app, page }) => {
  await app.start([TOWNS]);
  await app.block('Mill').tap();
  await app.tool('Edit').tap();
  await page.locator('.fname').first().fill('people');
  await page.locator('.fvalue').first().focus();
  await page.locator('#toast button').tap();
  await app.press('Rename');
  const b = await app.board();
  expect(b.blocks.map((k) => k.fields)).toEqual([[f('people', '3')], [f('people', '4')]]);
  expect(b.kinds![0].fields).toEqual(['people']);
});
test('a project is duplicated with its boards', async ({ app, page }) => {
  await app.start([TOWNS, MORE], {
    'blockplan.project.p': JSON.stringify({ name: 'Saga', updated: 1, boards: [{ id: 'w' }, { id: 'm' }] }),
  });
  await page.goto('/#/project/p');
  await page.locator('#atlas nav').getByRole('button', { name: 'Edit' }).tap();
  await app.press('Duplicate');
  await expect(page.locator('#toast')).toContainText('Saga duplicated');
  expect(await app.saved()).toHaveLength(4);
  await expect(page.locator('#atlas .b.graph')).toHaveCount(2);
});
