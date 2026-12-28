import { expect, test } from './app';

test('the page says it is an app, with icons of the size they claim', async ({ app, page, request }) => {
  await app.start();
  const cdp = await page.context().newCDPSession(page),
    { url, data, errors } = await cdp.send('Page.getAppManifest');
  expect(errors).toEqual([]);
  const m = JSON.parse(data!) as { display: string; icons: { src: string; sizes: string; type: string }[] };
  expect(m.display).toBe('standalone');
  for (const { src, sizes, type } of m.icons) {
    const got = await request.get(new URL(src, url).href);
    expect(got.headers()['content-type'], src).toContain(type);
    if (type !== 'image/png') continue;
    const png = await got.body(); // a browser refuses an icon that is not the size it claims
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, src).toBe(sizes);
  }
});
