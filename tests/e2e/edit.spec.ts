import { expect, HOUSE, test } from './app';

test('the first visit opens an example that can be edited', async ({ app, page }) => {
  await app.start();
  await expect(app.block('Barracks')).toBeVisible();
  expect(await app.saved()).toHaveLength(1);
  expect(await page.evaluate(() => document.fonts.check('700 16px Figtree'))).toBe(true);
});
test.describe('With a board', () => {
  test.beforeEach(({ app }) => app.start([HOUSE]));

  test('a card edits name, kind, fields, notes and colour', async ({ app, page }) => {
    await app.block('Hall').tap();
    await app.tool('Edit').tap();
    await page.locator('#f-title').fill('Entrance hall');
    await page.locator('#f-note').fill('Coats here');
    await page.locator('#f-detail').fill('Spare key');
    await app.press('+ Field');
    await page.locator('.fname').fill('size');
    await page.locator('.fname').press('Enter');
    await page.keyboard.type('4x5 m');
    await app.press('green');
    expect((await app.board()).blocks[1]).toMatchObject({
      title: 'Entrance hall',
      note: 'Coats here',
      detail: 'Spare key',
      color: 'green',
      fields: [{ name: 'size', value: '4x5 m' }],
    });
    await page.reload();
    await expect(app.block('Entrance hall')).toBeVisible();
  });
  test('typing a list adds blocks and links, and undo takes it back', async ({ app, page }) => {
    await app.tool('Add').tap();
    await page.locator('#f-add').fill('Garden\n  Pond\nGarden -- Shed: gate');
    await app.press('Add');
    const b = await app.board();
    expect(b.blocks.slice(-2).map((x) => x.title)).toEqual(['Garden', 'Pond']);
    expect(b.links.at(-1)).toMatchObject({ to: 's', label: 'gate', dir: '--' });
    await page.locator('#toast').getByRole('button', { name: 'Undo' }).tap();
    expect((await app.board()).blocks).toHaveLength(HOUSE.blocks.length);
  });
  test('Next adds a chain while the keyboard stays open', async ({ app, page }) => {
    await app.block('Shed').tap();
    await app.tool('Next').tap();
    for (const t of ['Path', 'Gate', 'Street']) {
      await page.keyboard.type(t);
      await page.keyboard.press('Enter');
      await expect(page.locator('#f-next')).toBeFocused();
    }
    const b = await app.board(),
      id = (t: string) => b.blocks.find((x) => x.title === t)!.id;
    expect(b.links.slice(-3).map((l) => [l.from, l.to])).toEqual([
      ['s', id('Path')],
      [id('Path'), id('Gate')],
      [id('Gate'), id('Street')],
    ]);
  });
  test('links are made, named and removed', async ({ app, page }) => {
    await app.block('Hall').tap();
    await app.tool('Link').tap();
    await app.tap(await app.at(app.block('Shed')));
    await page.locator('#f-label').fill('window');
    expect((await app.board()).links.at(-1)).toMatchObject({ from: 'h', to: 's', label: 'window' });
    await app.press('Delete link');
    expect((await app.board()).links).toHaveLength(2);
  });
  test('a subgraph opens on its own canvas and back', async ({ app, page }) => {
    await expect(app.block('Trunk')).toHaveCount(0);
    await app.block('Attic').tap();
    await app.tool('Open').tap();
    await expect(app.block('Trunk')).toBeVisible();
    await expect(app.block('Hall')).toHaveCount(0);
    await page.locator('#crumbs').getByRole('button', { name: 'House' }).tap();
    await expect(app.block('Hall')).toBeVisible();
  });
  test('ideas are captured now and placed later', async ({ app, page }) => {
    await app.tool('Capture').tap();
    await page.locator('#f-idea').fill('Fix the oven');
    await page.keyboard.press('Enter');
    expect((await app.board()).inbox).toEqual(['Fix the oven']);
    await app.press('Sort 1 idea');
    await app.tap(await app.at(app.block('Kitchen')));
    const b = await app.board();
    expect(b.inbox).toEqual([]);
    expect(b.blocks.at(-1)).toMatchObject({ title: 'Fix the oven', parent: 'k' });
  });
  test('walking follows links and keeps notes', async ({ app, page }) => {
    await app.block('Hall').tap();
    await app.tool('Edit').tap();
    await app.press('Walk from here');
    const walk = page.locator('#walk');
    await walk.getByRole('button', { name: 'Kitchen' }).tap();
    await expect(walk.locator('h2')).toHaveText('Kitchen');
    await page.locator('#f-jot').fill('Smells of smoke');
    await page.reload(); // comes back to the same place, with the words kept
    await expect(walk.locator('h2')).toHaveText('Kitchen');
    await expect(walk).toContainText('Smells of smoke');
    await walk.getByRole('button', { name: 'Map' }).tap();
    await expect(walk).toBeHidden();
  });
  test('choosing a structure arranges once and can be undone', async ({ app, page }) => {
    const was = await app.board();
    await page.locator('#boards').tap();
    await app.press('Flow');
    expect((await app.board()).structure).toBe('flow');
    await page.locator('#toast').getByRole('button', { name: 'Undo' }).tap();
    expect((await app.board()).blocks).toEqual(was.blocks);
  });
  test('the detail switch changes every card', async ({ app, page }) => {
    const level = (name: string) => page.locator('#detail').getByRole('button', { name }).tap();
    await expect(app.block('Kitchen')).toContainText('Oven broken');
    await level('Names');
    await expect(app.block('Kitchen')).not.toContainText('Oven broken');
    await level('Full');
    await expect(app.block('Kitchen')).toContainText('Oven broken');
    expect((await app.board()).detail).toBe('full');
  });
  test('outline and table edit the same board', async ({ app, page }) => {
    await app.tool('Views').tap();
    const views = page.locator('#views');
    await views.getByRole('button', { name: 'Name: Shed. Edit' }).tap();
    await page.keyboard.type(' two');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Fence');
    await page.keyboard.press('Tab'); // inside the block above
    await views.getByRole('tab', { name: 'Table' }).tap();
    await expect(views.locator('tbody tr')).toHaveCount(HOUSE.blocks.length + 1);
    await views.getByRole('button', { name: 'Map' }).tap();
    const b = await app.board(),
      fence = b.blocks.find((x) => x.title === 'Fence')!;
    expect(b.blocks.find((x) => x.id === 's')!.title).toBe('Shed two');
    expect(fence.parent).toBe('s');
  });
});
