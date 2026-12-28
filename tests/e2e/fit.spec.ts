import { expect, HOUSE, test } from './app';

for (const width of [350, 390, 1280])
  for (const colorScheme of ['light', 'dark'] as const)
    test(`everything fits at ${width} px, ${colorScheme}`, async ({ app, page }) => {
      await page.setViewportSize({ width, height: 780 });
      await page.emulateMedia({ colorScheme });
      await app.start([HOUSE]);
      const sideways = () =>
        page.evaluate(() =>
          [document.scrollingElement!, ...document.querySelectorAll('#sheet,#walk,#views,#bar')]
            .filter((e) => e.scrollWidth > e.clientWidth + 1)
            .map((e) => e.id || e.tagName),
        );
      const look = async (what: string) => expect(await sideways(), what).toEqual([]);
      await look('map');
      for (const id of ['boards', 'export']) {
        await page.locator('#' + id).tap();
        await look(id);
        await app.press('Done');
      }
      for (const name of ['Add', 'Capture']) {
        await app.tool(name).tap();
        await look(name);
        await app.press('Done');
      }
      await app.block('Hall').tap();
      await app.tool('Edit').tap();
      await look('card');
      await app.press('Done');
      await app.tool('Walk').tap();
      await look('walk');
      await page.locator('#walk').getByRole('button', { name: 'Map' }).tap();
      await page.keyboard.press('Escape');
      await app.tool('Views').tap();
      await look('views');
      await page.getByRole('tab', { name: 'Dates' }).tap();
      await look('dates');
      await page.goto('/#/' + (await app.board()).id + '/timeline');
      await look('timeline');
    });
