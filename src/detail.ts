// The board-wide detail switch: how much every card shows until it is opened up.
import type { App, Board, Detail } from './types';
import { settle } from './layout';
const LEVELS: [Detail, string][] = [
  ['names', 'Names'],
  ['summary', 'Summary'],
  ['full', 'Full'],
];
type Place = [id: string, parent: string | null, x: number, y: number];
let shown: HTMLElement,
  listening = false,
  // Where blocks stood at each level, valid while nobody moves them.
  memory: { board?: string; left?: Place[]; at: Partial<Record<Detail, Place[]>> } = { at: {} };
const places = (b: Board) => b.blocks.map((x): Place => [x.id, x.parent, x.x, x.y]);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function setDetail(app: App, level: Detail) {
  const now = app.S.board;
  if (now.detail === level) return;
  if (memory.board !== now.id || !same(memory.left, places(now))) memory = { board: now.id, at: {} };
  memory.at[now.detail] = places(now);
  const back = memory.at[level];
  app.change((b) => {
    b.detail = level;
    if (back) {
      const m = new Map(back.map((p) => [p[0], p]));
      for (const x of b.blocks) {
        const p = m.get(x.id);
        if (p && p[1] === x.parent) [, , x.x, x.y] = p;
      }
    }
    settle(b); // bigger cards push their neighbours aside
  });
  memory.left = places(app.S.board);
  app.fit();
}
export function detailSwitch(app: App) {
  const el = app.h(
    'div',
    { className: 'seg', role: 'group', 'aria-label': 'Detail on cards' },
    LEVELS.map(([k, t]) => app.h('button', { type: 'button', 'data-level': k, onclick: () => setDetail(app, k) }, t)),
  );
  const mark = () => {
    for (const b of shown.querySelectorAll<HTMLElement>('[data-level]'))
      b.setAttribute('aria-pressed', String(b.dataset.level === app.S.board.detail));
  };
  shown = el;
  mark();
  if (!listening) {
    listening = true;
    app.store.onChange(mark);
  }
  return el;
}
