// A picker cannot be tapped from here, so it gives a file of the browser's own that a page may keep: the same kind of
// handle, read and written the same way.
import type { Page } from '@playwright/test';
import { expect, test } from './app';

const VALE = {
  id: 'v',
  updated: 1,
  name: 'Vale',
  blocks: [
    { id: 'm', title: 'Mill', x: 0, y: 0 },
    { id: 'k', title: 'Keep', x: 0, y: 160 },
  ],
  links: [{ id: 'l1', from: 'm', to: 'k', dir: '->', label: 'road' }],
};
const file = (page: Page) =>
  page.evaluate(async () => {
    const dir = await navigator.storage.getDirectory();
    return (await (await dir.getFileHandle('Vale.md')).getFile()).text();
  });
const rewrite = (page: Page, text: string) =>
  page.evaluate(async (text) => {
    const dir = await navigator.storage.getDirectory(),
      out = await (await dir.getFileHandle('Vale.md', { create: true })).createWritable();
    await out.write(text);
    await out.close();
  }, text);
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const pick = async () => (await navigator.storage.getDirectory()).getFileHandle('Vale.md', { create: true });
    Object.assign(window, { showSaveFilePicker: pick, showOpenFilePicker: async () => [await pick()] });
    // as after a start of the browser, until it is asked
    const proto = FileSystemHandle.prototype as unknown as Record<string, unknown>;
    proto.queryPermission = () => Promise.resolve(sessionStorage.getItem('shut') ? 'prompt' : 'granted');
    proto.requestPermission = () => {
      sessionStorage.removeItem('shut');
      return Promise.resolve('granted');
    };
  });
});

test('a board and its file follow each other', async ({ app, page }) => {
  await app.start([VALE]);
  await page.locator('#boards').tap();
  await app.press('Keep in a file…');
  await app.press('Choose a file…');
  await expect(page.locator('#toast')).toContainText('Kept in Vale.md');
  expect(await file(page)).toContain('Mill');

  await page.goto('/#/v/block/m/edit');
  await page.locator('#f-title').fill('Water mill');
  await expect.poll(() => file(page)).toContain('Water mill');

  // another program renames one, adds one and takes one out
  await rewrite(page, '# Vale\n\n- [m] Old mill\n- Tower\n');
  await expect(page.locator('#toast')).toContainText('Updated from Vale.md', { timeout: 8000 });
  const b = await app.board();
  expect(b.blocks.map((x) => x.title)).toEqual(['Old mill', 'Tower']);
  expect([b.blocks[0].x, b.blocks[0].y]).toEqual([0, 0]);
  await page.locator('#toast button').tap();
  await expect.poll(() => file(page)).toContain('Keep');
  expect(await file(page)).toContain('Water mill');
});
test('nothing is lost when both changed, or when the file is emptied', async ({ app, page }) => {
  await app.start([VALE]);
  await page.locator('#boards').tap();
  await app.press('Keep in a file…');
  await app.press('Choose a file…');
  await expect(page.locator('#file')).toHaveAccessibleName('Vale.md');

  await page.evaluate(() => sessionStorage.setItem('shut', '1'));
  await page.reload();
  await expect(page.locator('#toast')).toContainText('Allow changes to Vale.md');
  await page.goto('/#/v/block/k/edit');
  await page.locator('#f-title').fill('High keep');
  await page.waitForTimeout(1000);
  expect(await file(page)).not.toContain('High keep');
  await rewrite(page, (await file(page)).replace('Mill', 'Windmill'));
  await page.locator('#file').tap();
  await app.press('Allow');
  await expect(page.locator('#sheet')).toContainText('are the same');
  expect((await app.board()).blocks.map((x) => x.title)).toEqual(['Windmill', 'High keep']); // both changes hold
  await expect.poll(() => file(page)).toMatch(/Windmill[^]*High keep/);

  await rewrite(page, '');
  await page.locator('#file').tap();
  await expect(page.locator('#sheet')).toContainText('no board in the file', { timeout: 8000 });
  expect((await app.board()).blocks).toHaveLength(2);
  await app.press('Write this board to it');
  await expect.poll(() => file(page)).toContain('Windmill');
  await app.press('Stop using this file');
  await expect(page.locator('#file')).toHaveCount(0);
});
test('only what both sides changed is asked about', async ({ app, page }) => {
  await app.start([VALE]);
  await page.locator('#boards').tap();
  await app.press('Keep in a file…');
  await app.press('Choose a file…');
  await expect(page.locator('#file')).toHaveAccessibleName('Vale.md');
  await page.evaluate(() => sessionStorage.setItem('shut', '1'));
  await page.goto('/#/v/block/m/edit');
  await page.reload();
  await page.locator('#f-title').fill('Water mill');
  await rewrite(page, (await file(page)).replace('Mill', 'Windmill').replace('] Keep', '] High keep'));
  await page.locator('#file').tap();
  await app.press('Allow');
  const clash = page.locator('.clash');
  await expect(clash).toHaveCount(1);
  await expect(clash.getByRole('button').first()).toHaveText(/This board\s*Water mill/);
  await clash.getByRole('button', { name: 'Windmill' }).tap();
  await app.press('Merge');
  await expect.poll(async () => (await app.board()).blocks.map((x) => x.title)).toEqual(['Windmill', 'High keep']);
  await expect.poll(() => file(page)).toMatch(/Windmill[^]*High keep/);
  await expect(page.locator('#file')).toHaveAccessibleName('Vale.md');
});
test('a file is opened as a board, once', async ({ app, page }) => {
  await app.start([VALE]);
  await rewrite(page, '# Isles\n\n- North\n- South\n');
  for (let i = 0; i < 2; i++) {
    await page.locator('#boards').tap();
    await app.press('Open a file…');
    await expect(page.locator('#name')).toHaveText('Isles');
    await page.goto('/#/v');
    await expect(page.locator('#name')).toHaveText('Vale');
  }
  expect(await app.saved()).toHaveLength(2);
  expect(await file(page)).toBe('# Isles\n\n- North\n- South\n');
});
test('a browser that cannot keep files does not offer it', async ({ app, page }) => {
  await page.addInitScript(() => Object.assign(window, { showSaveFilePicker: undefined }));
  await app.start([VALE]);
  await page.locator('#boards').tap();
  await expect(page.locator('#sheet').getByRole('button', { name: 'Import…' }).first()).toBeVisible();
  await expect(page.locator('#sheet').getByRole('button', { name: /file…/ })).toHaveCount(0);
});
