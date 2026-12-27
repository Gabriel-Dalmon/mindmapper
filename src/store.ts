// Boards in localStorage, one key each, plus undo history for the open one.
import type { Board, Content, Loose } from './types';
import { clean } from './formats';
import { layout, reflow, arrange, kidsOf } from './layout';
const KEY = 'blockplan.board.',
  mem = new Map<string, string>();
export let ok = true;
export const get = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    ok = false;
    return mem.get(k) ?? null;
  }
};
export const put = (k: string, v: string) => {
  mem.set(k, v);
  try {
    localStorage.setItem(k, v);
    ok = true;
  } catch {
    ok = false;
  }
  return ok;
};
const del = (k: string) => {
  mem.delete(k);
  try {
    localStorage.removeItem(k);
  } catch {
    ok = false;
  }
};
const names = () => {
  try {
    return Object.keys(localStorage);
  } catch {
    return [...mem.keys()];
  }
};

interface State {
  /** The open board. Set before anything is drawn. */
  board: Board;
  undo: string[];
  redo: string[];
  /** Which edit came last and when, so that quick repeats undo as one. */
  key: string;
  at: number;
}
export const S: State = { board: null!, undo: [], redo: [], key: '', at: 0 };
const listeners: (() => void)[] = [];
export const onChange = (f: () => void) => listeners.push(f);
const tell = () => listeners.forEach((f) => f());
const load = (id: string): Board | null => {
  try {
    const raw = JSON.parse(get(KEY + id) ?? 'null');
    return raw && prepare<Board>({ ...clean(raw), id, updated: raw.updated || 0 });
  } catch {
    return null;
  }
};
export const list = () =>
  names()
    .filter((k) => k.startsWith(KEY))
    .map((k) => load(k.slice(KEY.length)))
    .filter((b) => b !== null)
    .sort((a, b) => b.updated - a.updated);
export let saved = true; // whether the open board's latest state reached storage; `ok` only tells about the last write of any kind
export const save = () => {
  S.board.updated = Date.now();
  return (saved = put(KEY + S.board.id, JSON.stringify(S.board)));
};
export const dump = () =>
  names()
    .filter((k) => k.startsWith(KEY))
    .map((k) => ({ id: k.slice(KEY.length), raw: get(k) }));
// Writes several boards or none. Returns a function that puts the earlier state back, or null if storage refused.
export function writeAll(entries: { id: string; raw: string }[]) {
  const old = entries.map((e) => ({ id: e.id, raw: get(KEY + e.id) }));
  const back = () => {
    for (const o of old) if (o.raw == null) del(KEY + o.id);
    let fine = true;
    for (const o of old) if (o.raw != null && !put(KEY + o.id, o.raw)) fine = false;
    return fine;
  };
  for (const e of entries)
    if (!put(KEY + e.id, e.raw)) {
      back();
      return null;
    }
  return back;
}

// Blocks that arrive without positions are arranged, group by group.
export function prepare<T extends Content>(b: T): T {
  const lost = b.blocks.filter((x) => x.x == null || x.y == null);
  if (!lost.length) return b;
  const groups = new Set(lost.map((x) => x.parent));
  for (const x of lost) {
    x.x = 0;
    x.y = 0;
  }
  const depth = (id: string | null) => {
    let d = 0;
    for (let x = b.blocks.find((k) => k.id === id); x; x = b.blocks.find((k) => k.id === x.parent)) d++;
    return d;
  };
  for (const p of [...groups].sort((a, c) => depth(c) - depth(a))) {
    const ks = kidsOf(b, p),
      fresh = ks.filter((k) => lost.includes(k)),
      old = ks.filter((k) => !lost.includes(k)),
      m = layout(b);
    arrange(b, p, new Set(fresh.map((k) => k.id)));
    if (old.length) {
      const y = Math.max(...old.map((k) => k.y + m.get(k.id)!.h)) + 28;
      for (const k of fresh) k.y += y;
    }
  }
  for (const x of b.blocks) if (!b.blocks.some((k) => k.parent === x.id)) reflow(b, x.id);
  return b;
}
export function open(id: string) {
  const b = load(id);
  if (!b) return false;
  Object.assign(S, { board: b, undo: [], redo: [], key: '' });
  put('blockplan.open', id);
  tell();
  return true;
}
export function create(data: Loose) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    b = prepare<Board>({ ...clean(data), id, updated: Date.now() });
  put(KEY + id, JSON.stringify(b));
  open(id);
  return id;
}
export function giveIdea(id: string, text: string) {
  const b = load(id);
  if (!b) return false;
  b.inbox.push(text);
  b.updated = Date.now();
  return put(KEY + id, JSON.stringify(b));
}
export function remove(id: string) {
  const raw = get(KEY + id);
  del(KEY + id);
  return () => raw != null && put(KEY + id, raw);
}

// Every edit goes through change(); edits sharing a key in quick succession undo as one.
export function change(fn: (board: Board) => void, key = '') {
  const before = JSON.stringify(S.board);
  fn(S.board);
  if (JSON.stringify(S.board) === before) return;
  const now = Date.now();
  if (!key || key !== S.key || now - S.at > 2000) {
    S.undo.push(before);
    if (S.undo.length > 100) S.undo.shift();
  }
  S.key = key;
  S.at = now;
  S.redo = [];
  save();
  tell();
}
const step = (from: string[], to: string[]) => {
  const was = from.pop();
  if (was == null) return;
  to.push(JSON.stringify(S.board));
  S.board = JSON.parse(was);
  S.key = '';
  save();
  tell();
};
export const undo = () => step(S.undo, S.redo),
  redo = () => step(S.redo, S.undo);
export const newId = (b: Pick<Content, 'blocks'>) => {
  let n = b.blocks.length + 1;
  while (b.blocks.some((x) => x.id === 'b' + n)) n++;
  return 'b' + n;
};
addEventListener('storage', (e) => {
  if (S.board && e.key === KEY + S.board.id && e.newValue) {
    const b = load(S.board.id);
    if (b) {
      S.board = b;
      S.undo = [];
      S.redo = [];
      tell();
    }
  }
});
