import { expect, test, type App } from './app';

const TOWN = {
  id: 'town',
  updated: 1,
  name: 'Town',
  structure: 'free',
  detail: 'summary',
  blocks: [
    { id: 'm', title: 'Mill', x: 0, y: 0, color: 'yellow' },
    { id: 'i', title: 'Inn', x: 0, y: 220, color: 'coral' },
  ].map((b) => ({ kind: '', note: '', detail: '', fields: [], open: true, parent: null, ...b })),
  links: [{ id: 'l1', from: 'm', to: 'i', dir: '--', label: '' }],
  inbox: [],
};
const AT = { 'blockplan.view.town': JSON.stringify([110, 420, 1]) };
const links = async (app: App) => (await app.board()).links;
const dot = async (app: App, sel: string, n = 0): Promise<[number, number]> => {
  const r = await app.page
    .locator('#grips ' + sel)
    .nth(n)
    .evaluate((e) => e.getBoundingClientRect().toJSON());
  return [r.x, r.y];
};

test('an arrow is drawn with two taps, tied to a block or to nothing', async ({ app, page }) => {
  await app.start([TOWN], AT);
  await app.tool('Add').tap();
  await app.press('Draw an arrow…');
  await expect(page.locator('#banner')).toContainText('Tap where the arrow starts');
  await app.tap([60, 300]);
  await expect(page.locator('#banner')).toContainText('Tap where it ends');
  await app.tap([330, 300]);
  await expect(page.locator('#sheet')).toContainText('Edit arrow');
  expect((await links(app))[1]).toMatchObject({ from: '', to: '', dir: '->' });
  await app.press('Done');

  await app.tap([20, 90]); // nothing chosen, for the usual tools
  await app.tool('Fit').tap(); // the arrow had been brought clear of the panel
  await app.tool('Add').tap();
  await app.press('Draw an arrow…');
  await app.tap(await app.at(app.block('Mill')));
  await app.tap([40, 200]);
  expect((await links(app))[2]).toMatchObject({ from: 'm', to: '' });
  await page.goBack();
  await app.tool('Add').tap();
  await app.press('Draw an arrow…');
  await page.goBack(); // leaves drawing, not the board
  await expect(page.locator('#banner')).toBeHidden();
  await app.ready();
  expect(await links(app)).toHaveLength(3);
});

test('a link is styled in its panel, and bent and untied on the map', async ({ app, page }) => {
  await app.start([TOWN], AT);
  await app.tap([194, 550]);
  const sheet = page.locator('#sheet');
  await sheet.getByRole('button', { name: 'blue' }).tap();
  await page.getByRole('slider', { name: 'Thickness' }).fill('6');
  await app.press('Dashed');
  expect((await links(app))[0]).toMatchObject({ color: 'blue', width: 7, line: 'dashed' });
  await page.getByRole('slider', { name: 'Thickness' }).fill('3');
  await app.press('Solid');
  await app.press('plain');
  expect((await links(app))[0]).toEqual(TOWN.links[0]);

  await app.drag(await dot(app, '.side'), [90, 0]);
  const bent = (await links(app))[0];
  expect(bent.via).toHaveLength(1);
  expect(Math.abs(bent.via![0][1])).toBeGreaterThan(200);
  await app.tap(await dot(app, '.soft:not(.on)'));
  expect((await links(app))[0]).not.toHaveProperty('via');

  // the far end: to nowhere, then back to its block
  await app.drag(await dot(app, '.on', 1), [110, -40]);
  expect((await links(app))[0]).toMatchObject({ from: 'm', to: '' });
  await expect(page.locator('#toast')).toContainText('Disconnected from Inn');
  await app.drag(await dot(app, '.on', 1), [-100, 60]);
  const back = (await links(app))[0];
  expect(back).toMatchObject({ from: 'm', to: 'i' });
  expect(back).not.toHaveProperty('end');
});

test('an arrow tied to nothing is dragged as a whole, and undone in one step', async ({ app, page }) => {
  const free = { id: 'l1', from: '', to: '', start: { x: -60, y: 100 }, end: { x: 200, y: 100 }, dir: '->', label: '' };
  await app.start([{ ...TOWN, links: [free] }], AT);
  await app.tap([120, 572]);
  await expect(page.locator('#sheet')).toBeVisible();
  const [x, y] = await dot(app, '.side');
  await app.drag([x - 65, y], [30, 40]);
  const [l] = await links(app);
  expect(l).toMatchObject({ start: { x: -30, y: 140 }, end: { x: 230, y: 140 } });
  await page.locator('#undo').tap();
  expect(await links(app)).toEqual([free]);
});
test('a link is shaped with the same tools as a block', async ({ app, page }) => {
  const hold = async (sel: string, n = 0): Promise<[number, number]> => {
    const r = await page
      .locator('#shaping ' + sel)
      .nth(n)
      .evaluate((e) => e.getBoundingClientRect().toJSON());
    return [r.x, r.y];
  };
  await app.start([TOWN], AT);
  await app.tap([194, 550]);
  await app.press('Edit shape…');
  await expect(app.tool('Smooth')).toBeDisabled();
  // pulling at the line makes a bend, which becomes a corner
  await app.drag(await hold('.side'), [80, 0]);
  await app.tool('Sharp').tap();
  await app.drag(await hold('.side', 1), [-60, 10]);
  await expect(page.locator('#shaping .dot.dot:not(.side):not(.in):not(.out)')).toHaveCount(2);
  await app.drag(await hold('.out'), [0, 40]);
  await app.tool('Done').tap();
  await expect(page.locator('#sheet h2')).toHaveText('Edit link');
  const [l] = await links(app);
  expect(l.via!.map((v) => v.length)).toEqual([6, 6]);
  expect(l.via![0].slice(2)).toEqual([0, 0, 0, 0]);
  await page.locator('#undo').tap();
  expect((await links(app))[0]).not.toHaveProperty('via');
  // leaving changes nothing
  await app.press('Edit shape…');
  await app.drag(await hold('.side'), [80, 0]);
  await app.tool('Cancel').tap();
  expect((await links(app))[0]).not.toHaveProperty('via');
});
