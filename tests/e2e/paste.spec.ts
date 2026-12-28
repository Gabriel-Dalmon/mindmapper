import { expect, HOUSE, test } from './app';

test('pasted notes are previewed, put right, and added in one step', async ({ app, page }) => {
  await app.start([HOUSE]);
  await app.tool('Add').tap();
  await app.press('Paste anything…');
  await expect(page.locator('#f-paste')).toBeFocused();
  await page.locator('#f-paste').fill('Actions:\n• Book the hall\n   Owner: Sam\n• Invite\n• Chatter');
  await app.press('Preview');
  await expect(page.locator('#sheet li')).toHaveCount(4);
  await app.press('Move Invite in');
  await page.locator('#f-line-3').uncheck();
  await app.press('Add 3 blocks');
  const made = (await app.board()).blocks.slice(HOUSE.blocks.length);
  expect(made.map((b) => b.title)).toEqual(['Actions', 'Book the hall', 'Invite']);
  expect(made.map((b) => b.parent)).toEqual([null, made[0].id, made[1].id]);
  expect(made[1].fields).toEqual([{ name: 'Owner', value: 'Sam' }]);
  await page.locator('#toast button').tap();
  expect((await app.board()).blocks).toHaveLength(HOUSE.blocks.length);
});
