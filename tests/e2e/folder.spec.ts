// The browser's own private folder stands in for one a person picks: the same kind of handle, read and written the same way.
import type { Page } from '@playwright/test';
import { expect, test, type App } from './app';

const block = (id: string, title: string, more = {}) => ({ id, title, x: 0, y: 0, ...more }),
  VALE = { id: 'vale', updated: 2, name: 'Vale', blocks: [block('m', 'Mill', { kind: 'place', refs: [{ board: 'cast', block: 'k', title: 'Kay' }] })], links: [] }, // prettier-ignore
  CAST = { id: 'cast', updated: 1, name: 'Cast', blocks: [block('k', 'Kay')], links: [] },
  SAGA = {
    'blockplan.project.saga': JSON.stringify({
      name: 'Saga',
      kinds: [{ name: 'place', fields: ['ruler'], color: 'coral', linked: true }],
      boards: [
        { id: 'vale', x: 0, y: 0 },
        { id: 'cast', x: 400, y: 0 },
      ],
    }),
  };
const files = (page: Page) =>
  page.evaluate(async () => {
    const out: Record<string, string> = {};
    for await (const f of (await navigator.storage.getDirectory()).values())
      if (f.kind === 'file') out[f.name] = await (await f.getFile()).text();
    return out;
  });
const names = async (page: Page) => Object.keys(await files(page)).sort();
const put = (page: Page, name: string, text: string) =>
  page.evaluate(
    async ([name, text]) => {
      const out = await (
        await (await navigator.storage.getDirectory()).getFileHandle(name, { create: true })
      ).createWritable();
      await out.write(text);
      await out.close();
    },
    [name, text],
  );
const drop = (page: Page, name: string) =>
  page.evaluate(async (name) => (await navigator.storage.getDirectory()).removeEntry(name), name);
const titles = async (app: App, name: string) =>
  (await app.saved()).find((b) => b.name === name)?.blocks.map((b) => b.title);
const project = (page: Page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('blockplan.project.'))!;
    return { id: key.slice(18), ...JSON.parse(localStorage.getItem(key)!) } as {
      id: string;
      name: string;
      kinds?: { name: string; color?: string }[];
      boards: { id: string; x?: number }[];
    };
  });
const SLOW = { timeout: 8000 };
const keep = async (app: App, page: Page) => {
  await page.goto('/#/project/saga');
  await page.locator('#atlas header .home').tap();
  await app.press('Edit');
  await app.press('Keep in a folder…');
  await app.press('Choose a folder…');
  await expect(page.locator('#sheet')).toContainText('2 boards, the same as in the folder');
};
/** All the browser held is gone, and the folder is opened again. */
const otherDevice = async (app: App, page: Page) => {
  await page.goto('/icon.svg');
  await page.evaluate(async () => {
    localStorage.clear();
    for (const d of await indexedDB.databases())
      await new Promise((done) => (indexedDB.deleteDatabase(d.name!).onsuccess = done));
  });
  await page.goto('/');
  await page.locator('#boards').tap();
  await app.press('Open a folder…');
  await expect(page.locator('#atlas header')).toContainText('Saga');
};
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { showDirectoryPicker: () => navigator.storage.getDirectory() });
    const proto = FileSystemHandle.prototype as unknown as Record<string, unknown>;
    proto.queryPermission = () => Promise.resolve(sessionStorage.getItem('shut') ? 'prompt' : 'granted');
    proto.requestPermission = () => {
      sessionStorage.removeItem('shut');
      return Promise.resolve('granted');
    };
  });
});

test('every board of a project has a file, and both sides follow each other', async ({ app, page }) => {
  await app.start([VALE, CAST], SAGA);
  await put(page, 'Diary.md', '# Diary\n\n- Monday\n');
  await keep(app, page);
  expect(await names(page)).toEqual(['Cast.md', 'Diary.md', 'Vale.md', 'mindmapper.json']);
  await expect(page.locator('#sheet')).toContainText('Diary.md'); // was there before, so it is left alone
  expect((await files(page))['Diary.md']).toBe('# Diary\n\n- Monday\n');

  // a board that is not open follows its file, and a new file becomes a board
  await page.goto('/#/vale');
  await put(page, 'Cast.md', (await files(page))['Cast.md'].replace('Kay', 'Kay the Old'));
  await put(page, 'Isles.md', '# Isles\n\n- North\n- South\n');
  await expect(page.locator('#toast')).toContainText('Cast updated from', SLOW);
  await expect.poll(() => titles(app, 'Isles')).toEqual(['North', 'South']);
  expect(await titles(app, 'Cast')).toEqual(['Kay the Old']);
  expect((await project(page)).boards).toHaveLength(3);
  await page.locator('#toast button').tap();
  await expect.poll(() => titles(app, 'Cast')).toEqual(['Kay']);
  await expect.poll(async () => (await files(page))['Cast.md'], SLOW).not.toContain('the Old');
});
test('what is done in the app reaches the folder, and no file is deleted', async ({ app, page }) => {
  await app.start([VALE, CAST], SAGA);
  await keep(app, page);
  await page.goto('/#/vale/block/m/edit');
  await page.locator('#f-title').fill('Water mill');
  await expect.poll(async () => (await files(page))['Vale.md'], SLOW).toContain('Water mill');
  await page.locator('#boards').tap();
  await app.press('Blank');
  await page.locator('#f-board').fill('Skies');
  await page.locator('#sheet li', { hasText: 'Cast' }).getByRole('button', { name: 'Delete' }).tap();
  await page.waitForTimeout(1500);
  expect(await names(page)).toEqual(['Cast.md', 'Vale.md', 'mindmapper.json']); // the new one is empty yet
  expect(await titles(app, 'Cast')).toBeUndefined();
  await page.locator('#toast button').tap(); // Undo
  await page.locator('#sheet').getByRole('button', { name: 'Done' }).tap();
  await app.tool('Add').tap();
  await page.locator('#f-add').fill('Cloud');
  await app.press('Add');
  await expect.poll(() => names(page), SLOW).toEqual(['Cast.md', 'Skies.md', 'Vale.md', 'mindmapper.json']);
});
test('another device opens the folder as the same project, and takes on its theme', async ({ app, page }) => {
  await app.start([VALE, CAST], SAGA);
  await keep(app, page);
  const saga = await project(page);
  await otherDevice(app, page);
  const got = await project(page);
  expect({ ...got, updated: 0 }).toEqual({ ...saga, updated: 0 });
  const vale = (await app.saved()).find((b) => b.id === 'vale')!;
  expect(vale.blocks[0]).toMatchObject({ id: 'm', title: 'Mill', refs: [{ board: 'cast', block: 'k' }] });
  expect(vale.kinds).toBeUndefined(); // the project's, so that a change to it holds

  const map = (await files(page))['mindmapper.json'];
  await put(page, 'mindmapper.json', map.replace('"coral"', '"lilac"').replace('"Saga"', '"Epic"'));
  await put(page, 'Vale.md', (await files(page))['Vale.md'].replace('coral', 'lilac').replace('Mill', 'Old mill'));
  await expect(page.locator('#atlas header')).toContainText('Epic', SLOW);
  await expect.poll(() => titles(app, 'Vale'), SLOW).toEqual(['Old mill']);
  expect((await project(page)).kinds![0].color).toBe('lilac');
  expect((await app.saved()).find((b) => b.id === 'vale')!.kinds).toBeUndefined();
});
test('pictures go along, and what is taken off on one device goes on the other', async ({ app, page }) => {
  await app.start([VALE, CAST], SAGA);
  await page.goto('/#/cast/block/k/edit');
  await page.locator('#f-picture').setInputFiles('public/icon-512.png');
  await expect.poll(async () => (await app.board()).blocks[0].picture).toBeTruthy();
  const id = (await app.board()).blocks[0].picture!;
  await keep(app, page);
  expect((await files(page))['Cast.md']).toContain(`![](pictures/${id}.jpg)`);
  expect(
    await page.evaluate(async (name) => {
      const sub = await (await navigator.storage.getDirectory()).getDirectoryHandle('pictures'),
        img = await createImageBitmap(await (await sub.getFileHandle(name)).getFile());
      return img.width;
    }, id + '.jpg'),
  ).toBe(360);

  await otherDevice(app, page);
  await page.goto('/#/cast');
  await expect(page.locator('.b img.pic')).toHaveAttribute('src', /^data:image/);

  // written in full, so what is no longer in it was taken off
  const text = (await files(page))['Cast.md'];
  await put(page, 'Cast.md', text.replace(/^ +!\[\]\(.*\n/m, ''));
  await expect(page.locator('.b img.pic')).toHaveCount(0, SLOW);
  await page.locator('#toast button').tap();
  await expect(page.locator('.b img.pic')).toHaveCount(1);
  await expect.poll(async () => (await files(page))['Cast.md'], SLOW).toBe(text);
});
const sub = (page: Page) =>
  page.evaluate(async () => {
    const out: string[] = [],
      dir = await navigator.storage.getDirectory();
    for await (const f of (await dir.getDirectoryHandle('pictures', { create: true })).values()) out.push(f.name);
    return out;
  });
/** Draws a picture in one colour, as another program would. */
const paint = (page: Page, name: string, color: string, dir?: string) =>
  page.evaluate(
    async ([name, color, dir]) => {
      const c = new OffscreenCanvas(400, 400),
        g = c.getContext('2d')!;
      g.fillStyle = color;
      g.fillRect(0, 0, 400, 400);
      const root = await navigator.storage.getDirectory(),
        at = dir ? await root.getDirectoryHandle(dir, { create: true }) : root,
        out = await (await at.getFileHandle(name, { create: true })).createWritable();
      await out.write(await c.convertToBlob({ type: /png$/.test(name) ? 'image/png' : 'image/jpeg' }));
      await out.close();
    },
    [name, color, dir ?? ''] as const,
  );
test('pictures changed or named by other programs are taken, and unused ones removed when asked', async ({
  app,
  page,
}) => {
  await app.start([VALE, CAST], SAGA);
  await keep(app, page);
  await page.goto('/#/cast');
  // named by hand, beside the boards
  await paint(page, 'my kay.png', 'red');
  await put(page, 'Cast.md', '# Cast\n\n- [k] Kay\n  ![Kay](my%20kay.png)\n');
  await expect(page.locator('.b img.pic')).toHaveCount(1, SLOW);
  const first = (await app.board()).blocks[0].picture!;
  await expect.poll(async () => (await files(page))['Cast.md'], SLOW).toContain(`![](pictures/${first}.jpg)`);
  await expect.poll(() => sub(page), SLOW).toEqual([first + '.jpg']);

  // edited in place, seen on coming back
  await paint(page, first + '.jpg', 'blue', 'pictures');
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await expect.poll(async () => (await app.board()).blocks[0].picture, SLOW).not.toBe(first);
  const second = (await app.board()).blocks[0].picture!;
  await expect.poll(async () => (await sub(page)).sort(), SLOW).toEqual([first + '.jpg', second + '.jpg'].sort());

  await page.goto('/#/project/saga');
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await page.locator('#atlas header .ic').tap();
  await app.press('Remove 1 unused picture');
  await expect.poll(() => sub(page)).toEqual([second + '.jpg']);
});
test('a picture that is not there yet is waited for', async ({ app, page }) => {
  await app.start([VALE, CAST], SAGA);
  await keep(app, page);
  await page.goto('/#/cast');
  await put(page, 'Cast.md', '# Cast\n\n- [k] Kay the Old\n  ![](kay.jpg)\n');
  await expect(page.locator('#file')).toHaveAccessibleName('Cast.md, not up to date', SLOW);
  await page.locator('#file').tap();
  await expect(page.locator('#sheet')).toContainText('not in the folder: kay.jpg');
  await paint(page, 'kay.jpg', 'red');
  await expect(page.locator('.b img.pic')).toHaveCount(1, SLOW);
  expect(await titles(app, 'Cast')).toEqual(['Kay the Old']);
});
const rename = async (page: Page, name: string) => {
  await page.locator('#boards').tap();
  await page.locator('#f-board').fill(name);
};
test('a file the app named follows the name of its board', async ({ app, page }) => {
  await app.start([VALE, CAST], SAGA);
  await keep(app, page);
  await page.goto('/#/cast');
  await rename(page, 'People');
  await page.waitForTimeout(1500);
  expect(await names(page)).toContain('Cast.md'); // still being typed
  await app.press('Done');
  await expect.poll(() => names(page), SLOW).toEqual(['People.md', 'Vale.md', 'mindmapper.json']);
  const now = await files(page);
  expect(now['People.md']).toMatch(/^# People\n[^]*Kay/);
  expect(JSON.parse(now['mindmapper.json']).boards[1]).toMatchObject({ id: 'cast', file: 'People.md', named: true });
});
test('a file someone named themselves keeps its name', async ({ app, page }) => {
  await app.start([VALE, CAST], SAGA);
  await keep(app, page);
  await page.goto('/#/cast');
  await put(page, 'The cast.md', (await files(page))['Cast.md']);
  await drop(page, 'Cast.md');
  await expect(page.locator('#file')).toHaveAccessibleName('The cast.md', SLOW);
  await rename(page, 'Folk');
  await app.press('Done');
  await expect.poll(async () => (await files(page))['The cast.md'], SLOW).toContain('# Folk');
  await page.waitForTimeout(1000);
  expect(await names(page)).toEqual(['The cast.md', 'Vale.md', 'mindmapper.json']);
});
test('a board renamed in its file leaves the file its name', async ({ app, page }) => {
  await app.start([VALE, CAST], SAGA);
  await keep(app, page);
  await page.goto('/#/cast');
  await put(page, 'Cast.md', (await files(page))['Cast.md'].replace('# Cast', '# Folk'));
  await expect.poll(async () => (await app.board()).name, SLOW).toBe('Folk');
  await page.waitForTimeout(3500);
  expect(await names(page)).toEqual(['Cast.md', 'Vale.md', 'mindmapper.json']);
});
test('a name that is taken is never written over', async ({ app, page }) => {
  await app.start([VALE, CAST], SAGA);
  await put(page, 'People.md', 'my own notes');
  await keep(app, page);
  await page.goto('/#/cast');
  await rename(page, 'People');
  await app.press('Done');
  await expect.poll(() => names(page), SLOW).toEqual(['People-2.md', 'People.md', 'Vale.md', 'mindmapper.json']);
  expect((await files(page))['People.md']).toBe('my own notes');
});
test('a file renamed on another device is followed, whatever arrives first', async ({ app, page }) => {
  await app.start([VALE, CAST], SAGA);
  await keep(app, page);
  const was = await files(page),
    text = was['Cast.md'].replace('# Cast', '# People').replace(/(- \[k\].*)/, '$1\n  > Wears a hat');
  await page.goto('/#/cast');
  await put(page, 'People.md', text); // the new one, while the old is still there
  await expect(page.locator('#file')).toBeVisible();
  await page.waitForTimeout(3800);
  expect(await app.saved()).toHaveLength(2);
  await put(page, 'mindmapper.json', was['mindmapper.json'].replace('Cast.md', 'People.md'));
  await drop(page, 'Cast.md');
  await expect(page.locator('#file')).toHaveAccessibleName('People.md', SLOW);
  await expect.poll(async () => (await app.board()).blocks[0].note).toBe('Wears a hat');
  expect((await app.board()).name).toBe('People');
  expect((await app.saved()).map((b) => b.id).sort()).toEqual(['cast', 'vale']);
  expect(await names(page)).toEqual(['People.md', 'Vale.md', 'mindmapper.json']);
});
test('another version of a file is merged into its board, or kept apart', async ({ app, page }) => {
  await app.start([VALE, CAST], SAGA);
  await keep(app, page);
  const text = (await files(page))['Cast.md'];
  await put(page, 'Cast (1).md', text.replace('Kay', 'Kay\n  age: 90') + '');
  await put(page, 'Cast-PC.md', text.replace(/(- \[k\].*)/, '$1\n  > From the PC\n- [z] Zoe @0,300'));
  await page.locator('#atlas header .ic').tap();
  await expect(page.locator('#sheet li')).toHaveCount(2, SLOW);
  expect(await app.saved()).toHaveLength(2);
  await page.locator('#sheet li', { hasText: 'Cast-PC.md' }).getByRole('button').first().tap();
  await app.press('Merge');
  await expect.poll(() => titles(app, 'Cast')).toEqual(['Kay', 'Zoe']);
  await expect.poll(async () => (await files(page))['Cast.md'], SLOW).toContain('From the PC');
  expect(await names(page)).not.toContain('Cast-PC.md');
  await page.locator('#sheet li').getByRole('button', { name: 'Keep apart' }).tap();
  await expect.poll(async () => (await app.saved()).length, SLOW).toBe(3);
});
test('nothing is lost when both change, or when a file is renamed or deleted', async ({ app, page }) => {
  await app.start([VALE, CAST], SAGA);
  await keep(app, page);
  await page.evaluate(() => sessionStorage.setItem('shut', '1'));
  await page.goto('/icon.svg');
  await page.goto('/#/cast/block/k/edit');
  await expect(page.locator('#toast')).toContainText('Allow changes to');
  await page.locator('#f-title').fill('Kay II');
  const all = await files(page);
  await put(page, 'Cast.md', all['Cast.md'].replace('Kay', 'Kayla'));
  await put(page, 'Valley.md', all['Vale.md']);
  await drop(page, 'Vale.md');
  await page.locator('#file').tap();
  await app.press('Allow');
  await expect(page.locator('#sheet')).toContainText('both changed the same things', SLOW);
  expect(await titles(app, 'Cast')).toEqual(['Kay II']);
  expect(await names(page)).toEqual(['Cast.md', 'Valley.md', 'mindmapper.json']);
  expect(await app.saved()).toHaveLength(2);
  await app.press('Project folder…');
  await expect(page.locator('#sheet li')).toHaveCount(1);
  await page.locator('#sheet li button', { hasText: 'Cast' }).tap();
  await expect(page.locator('.clash')).toHaveCount(1);
  await expect(page.locator('.clash')).toContainText('Kayla');
  await app.press('Merge');
  await expect.poll(async () => (await files(page))['Cast.md']).toContain('Kay II');

  await drop(page, 'Valley.md');
  await page.goto('/#/vale');
  await expect(page.locator('#file')).toHaveAccessibleName('Valley.md, not up to date', SLOW);
  await page.locator('#file').tap();
  await app.press('Write it again');
  await expect.poll(() => names(page), SLOW).toContain('Valley.md');
  await expect(page.locator('#file')).toHaveAccessibleName('Valley.md', SLOW);

  await page.locator('#file').tap();
  await app.press('Project folder…');
  await app.press('Stop using this folder');
  await expect(page.locator('#file')).toHaveCount(0);
  expect(await names(page)).toEqual(['Cast.md', 'Valley.md', 'mindmapper.json']);
  expect(await app.saved()).toHaveLength(2);
});
