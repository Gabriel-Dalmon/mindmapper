// Helpers for driving the built app the way a finger does. What was saved is read back from the browser's storage.
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import type { Board, Loose } from '../../src/core/types';

type XY = [x: number, y: number];
export class App {
  private constructor(
    readonly page: Page,
    private readonly send: (type: string, points: { x: number; y: number; id: number }[]) => Promise<unknown>,
  ) {}
  static async open(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    return new App(page, (type, touchPoints) =>
      cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints }),
    );
  }
  /** Opens the app with exactly these boards; without any, as on a first visit. The first one is the open board. */
  async start(boards: Loose[] = [], keys: Record<string, string> = {}) {
    await this.page.goto('/icon.svg');
    await this.page.evaluate(
      ([list, more]) => {
        localStorage.clear();
        for (const b of list) localStorage.setItem('blockplan.board.' + b.id, JSON.stringify(b));
        if (list.length) localStorage.setItem('blockplan.open', String(list[0].id));
        for (const [k, v] of Object.entries(more)) localStorage.setItem(k, v);
      },
      [boards, keys] as const,
    );
    await this.page.goto('/');
    await this.ready();
  }
  async ready() {
    await expect(this.page.locator('#bar button')).toHaveCount(5);
    await this.page.evaluate(() => document.fonts.ready);
  }
  board = () =>
    this.page.evaluate(
      () => JSON.parse(localStorage.getItem('blockplan.board.' + localStorage.getItem('blockplan.open'))!) as Board,
    );
  saved = () =>
    this.page.evaluate(() =>
      Object.keys(localStorage)
        .filter((k) => k.startsWith('blockplan.board.'))
        .map((k) => JSON.parse(localStorage.getItem(k)!) as Board),
    );
  block = (title: string) => this.page.locator('.b', { has: this.page.locator('.t', { hasText: title }) }).last();
  tool = (name: string) => this.page.locator('#bar').getByRole('button', { name });
  press = (name: string) => this.page.locator('#sheet').getByRole('button', { name, exact: true }).tap();
  /** Where a finger would land on something: near its top, clear of anything inside it. */
  async at(what: Locator): Promise<XY> {
    const r = (await what.boundingBox())!;
    return [r.x + r.width * 0.4, r.y + Math.min(12, r.height / 3)];
  }
  async tap([x, y]: XY, ms = 50) {
    await this.send('touchStart', [{ x, y, id: 0 }]);
    await this.page.waitForTimeout(ms);
    await this.send('touchEnd', []);
    await this.page.waitForTimeout(60);
  }
  async drag([x, y]: XY, [dx, dy]: XY, { rest = 0, hold = 80 } = {}) {
    await this.send('touchStart', [{ x, y, id: 0 }]);
    await this.page.waitForTimeout(rest);
    for (let i = 1; i <= 8; i++) {
      await this.send('touchMove', [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8, id: 0 }]);
      await this.page.waitForTimeout(12);
    }
    await this.page.waitForTimeout(hold); // no flick unless asked for
    await this.send('touchEnd', []);
    await this.page.waitForTimeout(60);
  }
  async pinch(from: [XY, XY], to: [XY, XY]) {
    const pts = (p: [XY, XY]) => p.map(([x, y], id) => ({ x, y, id }));
    await this.send('touchStart', pts(from));
    await this.send('touchMove', pts(to));
    await this.page.waitForTimeout(30);
    await this.send('touchEnd', []);
    await this.page.waitForTimeout(60);
  }
  view = () =>
    this.page.evaluate(() => {
      const m = new DOMMatrix(document.getElementById('world')!.style.transform);
      return { x: m.e, y: m.f, z: m.a };
    });
}

export const test = base.extend<{ app: App }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text())); // where React reports a part that failed
    await use(await App.open(page));
    expect(errors, 'errors on the page').toEqual([]);
  },
});
export { expect };

/** A small board with a bit of everything, as the app stores it. */
export const HOUSE: Loose = {
  id: 'house',
  updated: 1,
  name: 'House',
  structure: 'free',
  detail: 'summary',
  blocks: [
    { id: 'g', title: 'Ground floor', kind: 'floor', parent: null, x: 0, y: 0, color: 'blue' },
    { id: 'h', title: 'Hall', kind: 'room', parent: 'g', x: 0, y: 0, color: 'yellow' },
    { id: 'k', title: 'Kitchen', kind: 'room', parent: 'g', x: 0, y: 110, color: 'coral', note: 'Oven broken' },
    { id: 'a', title: 'Attic', kind: 'floor', parent: null, x: 260, y: 0, color: 'lilac', graph: true },
    { id: 't', title: 'Trunk', kind: 'thing', parent: 'a', x: 0, y: 0, color: 'green' },
    { id: 's', title: 'Shed', kind: 'building', parent: null, x: 260, y: 180, color: 'green' },
  ].map((b) => ({ note: '', detail: '', fields: [], open: true, ...b })),
  links: [
    { id: 'l1', from: 'h', to: 'k', dir: '--', label: 'door' },
    { id: 'l2', from: 'k', to: 's', dir: '->', label: 'path' },
  ],
  inbox: [],
};
