// Boards in localStorage, one key each, plus undo history for the open one.
import type { Board, Content, Loose } from './types';
import { clean } from './formats';
import { layout, reflow, arrange, kidsOf } from './layout';
import { HERE, repoint } from './refs';
/** Where boards, the templates people made, projects and project templates are kept, each under a key of its own. */
export const BOARD = 'blockplan.board.',
  TEMPLATE = 'blockplan.template.',
  PROJECT = 'blockplan.project.',
  STARTER = 'blockplan.starter.';
const mem = new Map<string, string>();
export let ok = true;
/** Goes up with every change to a project, here or in another tab. */
export let projectsAt = 0;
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
  if (k.startsWith(PROJECT)) projectsAt++;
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
  if (k.startsWith(PROJECT)) projectsAt++;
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
  /** The open board. Never changed in place: `change` replaces it, so whoever holds one may compare it by identity. */
  board: Board;
  undo: Board[];
  redo: Board[];
  /** Which edit came last and when, so that quick repeats undo as one. */
  key: string;
  at: number;
}
export const S: State = { board: null!, undo: [], redo: [], key: '', at: 0 };
const listeners = new Set<() => void>();
export const onChange = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
const tell = () => listeners.forEach((f) => f());
const load = (id: string, at = BOARD): Board | null => {
  try {
    const raw = JSON.parse(get(at + id) ?? 'null');
    return raw && prepare<Board>({ ...clean(raw), id, updated: raw.updated || 0 });
  } catch {
    return null;
  }
};
export const list = (at = BOARD) =>
  names()
    .filter((k) => k.startsWith(at))
    .map((k) => load(k.slice(at.length), at))
    .filter((b) => b !== null)
    .sort((a, b) => b.updated - a.updated);
/** The saved boards that pass a test on their stored text, so that the others need not be read. */
export const some = (test: (id: string, raw: string) => boolean) =>
  dump()
    .filter((d) => d.raw && test(d.id, d.raw))
    .map((d) => load(d.id))
    .filter((b) => b !== null);
export let saved = true; // whether the open board's latest state reached storage; `ok` only tells about the last write of any kind
const save = (board: Board) => {
  S.board = settled({ ...board, updated: Date.now() });
  saved = put(BOARD + S.board.id, JSON.stringify(S.board));
};
// While developing, writing to a board outside change() throws instead of going unnoticed.
const settled = (board: Board) => {
  if (import.meta.env.DEV)
    for (const o of [board, board.blocks, board.links, board.inbox, ...board.blocks, ...board.links]) Object.freeze(o);
  return board;
};
export const dump = (at = BOARD) =>
  names()
    .filter((k) => k.startsWith(at))
    .map((k) => ({ id: k.slice(at.length), raw: get(k) }));
// Writes several boards and templates, or none. Returns a function that puts the earlier state back, or null if storage refused.
export function writeAll(entries: { key: string; raw: string }[]) {
  const old = entries.map(({ key }) => ({ key, raw: get(key) }));
  const back = () => {
    for (const o of old) if (o.raw == null) del(o.key);
    let fine = true;
    for (const o of old) if (o.raw != null && !put(o.key, o.raw)) fine = false;
    return fine;
  };
  for (const e of entries)
    if (!put(e.key, e.raw)) {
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
  Object.assign(S, { board: settled(b), undo: [], redo: [], key: '' });
  put('blockplan.open', id);
  tell();
  return true;
}
export const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/** Saves a new board and opens it. When `data` is a board already here, refs to itself follow the copy. */
export function create(data: Loose, id = makeId()) {
  const b = prepare<Board>({ ...clean(data), id, updated: Date.now() });
  repoint(b, b.blocks, (r) => (r.board === HERE || r.board === data.id ? { ...r, board: id } : null));
  put(BOARD + id, JSON.stringify(b));
  open(id);
  return id;
}
/** Edits a board whether it is open or not. `look` only reads it. */
export function edit(id: string, fn: (b: Board) => void, look = false) {
  if (id === S.board?.id) {
    if (look) fn(S.board);
    else change(fn);
    return true;
  }
  const b = load(id);
  if (!b) return false;
  fn(b);
  return look || put(BOARD + id, JSON.stringify({ ...b, updated: Date.now() }));
}
export const giveIdea = (id: string, text: string) => edit(id, (b) => b.inbox.push(text));
export function remove(id: string, at = BOARD) {
  const raw = get(at + id);
  del(at + id);
  return () => raw != null && put(at + id, raw);
}

/** Keeps the old object for every block and link that did not change, so only the cards that did are drawn again. */
function share<T extends { id: string }>(was: T[], now: T[]) {
  const old = new Map(was.map((x) => [x.id, x]));
  return now.map((x) => {
    const o = old.get(x.id);
    return o && JSON.stringify(o) === JSON.stringify(x) ? o : x;
  });
}
/** Every edit goes through here. `fn` edits a copy freely; edits sharing a key in quick succession undo as one. */
export function change(fn: (board: Board) => void, key = '') {
  const was = S.board,
    now = structuredClone(was);
  fn(now);
  if (JSON.stringify(now) === JSON.stringify(was)) return;
  const at = Date.now();
  if (!key || key !== S.key || at - S.at > 2000) {
    S.undo = [...S.undo, was].slice(-100);
  }
  S.key = key;
  S.at = at;
  S.redo = [];
  save({ ...now, blocks: share(was.blocks, now.blocks), links: share(was.links, now.links) });
  tell();
}
const step = (from: 'undo' | 'redo', to: 'undo' | 'redo') => {
  const board = S[from].at(-1);
  if (!board) return;
  S[from] = S[from].slice(0, -1);
  S[to] = [...S[to], S.board];
  S.key = '';
  save(board);
  tell();
};
export const undo = () => step('undo', 'redo'),
  redo = () => step('redo', 'undo');
export const newId = (b: Pick<Content, 'blocks'>) => {
  let n = b.blocks.length + 1;
  while (b.blocks.some((x) => x.id === 'b' + n)) n++;
  return 'b' + n;
};
addEventListener('storage', (e) => {
  if (!e.key || e.key.startsWith(PROJECT)) projectsAt++;
  if (S.board && e.key === BOARD + S.board.id && e.newValue) {
    const b = load(S.board.id);
    if (b) {
      S.board = settled(b);
      S.undo = [];
      S.redo = [];
      tell();
    }
  }
});
/** Lets the edit going on under `key` stay one undo step, however long it takes. False when something else came after it. */
export const keepStep = (key: string) => {
  if (S.key === key) S.at = Date.now();
  return S.key === key;
};
