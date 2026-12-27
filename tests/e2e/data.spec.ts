import { readFile } from 'node:fs/promises';
import { expect, HOUSE, test } from './app';

test('boards saved by the first version open unchanged', async ({ app }) => {
  // before kinds of detail, structures, fields and hidden notes existed
  await app.start([
    {
      id: 'old',
      updated: 1,
      name: 'Old',
      blocks: [
        { id: 'a', title: 'Alpha', kind: 'room', note: 'Dusty', color: 'coral', parent: null, x: 5, y: 7, open: true },
        { id: 'b', title: 'Beta', kind: '', note: '', color: 'plain', parent: null, x: 5, y: 300, open: true },
      ],
      links: [{ id: 'l1', from: 'a', to: 'b', dir: '--', label: 'stairs' }],
    },
  ]);
  await expect(app.block('Alpha')).toBeVisible();
  await expect(app.page.locator('.lab')).toHaveText('stairs');
  await app.block('Beta').tap();
  await app.tool('Edit').tap();
  await app.page.locator('#f-title').fill('Gamma');
  expect((await app.board()).blocks).toMatchObject([
    { id: 'a', note: 'Dusty', x: 5, y: 7 },
    { id: 'b', title: 'Gamma', x: 5, y: 300 },
  ]);
});
test('an edited export comes back as a review', async ({ app, page }) => {
  await app.start([HOUSE]);
  await page.locator('#export').tap();
  const text = await page.locator('#f-out').inputValue();
  expect(text).toContain('Kitchen');
  await app.press('Import…');
  await page.locator('#f-import').fill(text.replace('Kitchen', 'Pantry').replace(/^.*Trunk.*\n/m, ''));
  await app.press('Update this board…');
  await expect(page.locator('#sheet')).toContainText('renamed to Pantry');
  await expect(page.locator('#f-removed-0')).not.toBeChecked();
  await page
    .locator('#sheet')
    .getByRole('button', { name: /^Accept/ })
    .tap();
  const titles = (await app.board()).blocks.map((b) => b.title);
  expect(titles).toContain('Pantry');
  expect(titles).toContain('Trunk'); // missing from the import, kept because it was not ticked
});
test('a file is saved under the name of the board', async ({ app, page }) => {
  await app.start([HOUSE]);
  await page.locator('#export').tap();
  await app.press('JSON');
  const wait = page.waitForEvent('download');
  await app.press('Save .json');
  const file = await wait;
  expect(file.suggestedFilename()).toBe('House.json');
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toMatchObject({ format: 'mindmapper' });
  const picture = page.waitForEvent('download');
  await app.press('Save picture');
  expect((await readFile(await (await picture).path())).subarray(1, 4).toString()).toBe('PNG');
});
test('a backup moves every board to an empty browser', async ({ app, page }) => {
  const shed = { ...HOUSE, id: 'two', name: 'Second' };
  await app.start([HOUSE, shed]);
  await page.locator('#boards').tap();
  const wait = page.waitForEvent('download');
  await app.press('Back up all boards');
  const text = await readFile(await (await wait).path(), 'utf8'),
    was = await app.saved();

  await app.start();
  await page.locator('#boards').tap();
  await app.press('Restore…');
  await page.locator('#f-restore').fill(text);
  await app.press('Look inside');
  await app.press('Restore 2 boards');
  const now = await app.saved();
  for (const b of was) expect(now.find((x) => x.id === b.id)).toEqual(b);
});
test('leftovers of a locked-up visit do not stop the next one', async ({ app, page }) => {
  await app.start([HOUSE], { 'blockplan.busy': 'click #export', 'blockplan.starting': '2' });
  await expect(page.locator('#toast')).toContainText('would not open');
  expect((await app.saved()).some((b) => b.name === 'House')).toBe(true); // nothing is thrown away
  await page.locator('#toast').getByRole('button', { name: 'Report' }).tap();
  await expect(page.locator('#f-report')).toHaveValue(/STOPPED ANSWERING during: click #export/);
});
