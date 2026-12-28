import type { Loose } from '../../src/core/types';
import { expect, test } from './app';

const WORLD: Loose = {
  id: 'world',
  updated: 2,
  name: 'World',
  blocks: [{ id: 'm', title: 'Mill', x: 0, y: 0, note: 'Old' }],
  links: [],
};
const CAST: Loose = {
  id: 'cast',
  updated: 1,
  name: 'Cast',
  blocks: [{ id: 'k', title: 'Kay', x: 0, y: 0 }],
  links: [],
};
const KEYS = {
  'blockplan.project.p': JSON.stringify({ id: 'p', name: 'Tale', boards: [{ id: 'world' }, { id: 'cast' }] }),
};
test('a project is kept as a template and starts another', async ({ app, page }) => {
  await app.start([WORLD, CAST], KEYS);
  await page.locator('#crumbs button', { hasText: 'Tale' }).tap();
  await page.locator('#atlas nav').getByRole('button', { name: 'Edit' }).tap();
  await app.press('Save as template…');
  await page.locator('#f-starter').fill('Campaign');
  await app.press('Save as template');
  await app.press('Done');
  await page.locator('#atlas header .home').tap();
  await app.press('Campaign');
  await expect(page.locator('#f-project')).toHaveValue('Campaign');
  await expect(page.locator('#atlas h1')).toHaveText('Campaign');
  const boards = await app.saved();
  expect(boards.map((b) => b.name).sort()).toEqual(['Cast', 'Cast', 'World', 'World']);
  expect(
    boards
      .filter((b) => b.name === 'World')
      .map((b) => b.blocks[0].note)
      .sort(),
  ).toEqual(['', 'Old']);
  await app.press('Done');
  await page.locator('#atlas header .home').tap();
  await app.press('Save or edit templates…');
  await app.press('Delete template Campaign');
  await expect(page.locator('#sheet')).not.toContainText('Your project templates');
});
