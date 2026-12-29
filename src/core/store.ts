// Boards in localStorage, one key each, plus undo history for the open one.
import { prepare } from '@mindmapper/layout';
import { type Board, type Loose, clean, HERE, repoint, listed } from '@mindmapper/format';
import { reflow } from '@mindmapper/layout';
import { BOARD, dump, frozen, get, kept, makeId, put, TEMPLATE } from './storage';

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
/** Boards and templates by key, read again only when their text has changed. */
const known = new Map<string, { raw: string; board: Board | null }>();
function load(id: string, at = BOARD): Board | null {
  const key = at + id,
    raw = get(key);
  if (raw === null) return null;
  const was = known.get(key);
  if (was?.raw === raw) return was.board;
  const board = read(id, raw);
  known.set(key, { raw, board });
  return board;
}
function read(id: string, text: string): Board | null {
  try {
    const raw = JSON.parse(text);
    return raw && frozen(prepare<Board>({ ...clean(raw), id, updated: raw.updated || 0 }));
  } catch {
    return null;
  }
}
const all = (at: string) =>
  kept([at], () =>
    dump(at)
      .map((d) => load(d.id, at))
      .filter((b) => b !== null)
      .sort((a, b) => b.updated - a.updated),
  );
/** Every board, the last changed first. The same list until one of them changes, so do not sort it in place. */
export const list = all(BOARD),
  listTemplates = all(TEMPLATE);
/** A board to read, open or not. */
export const boardOf = (id: string) => (id === S.board?.id ? S.board : load(id));
/** Whether the open board's latest state reached storage. */
export let saved = true;
const save = (board: Board) => {
  S.board = frozen({ ...board, updated: Date.now() });
  const key = BOARD + S.board.id,
    raw = JSON.stringify(S.board);
  known.set(key, { raw, board: S.board });
  saved = put(key, raw);
};

/** How each live list on a board is filled, which says how large its card is. */
const fillings = (board: Board) =>
  new Map(
    board.blocks
      .filter((b) => b.list)
      .map((b) => [
        b.id,
        listed(board, b)
          .map((x) => x.group)
          .join('\n'),
      ]),
  );
/** Gives lists that hold more or less than they did the room they need. */
function makeRoom(board: Board, were: Map<string, string>) {
  for (const [id, now] of fillings(board)) if (were.get(id) !== now) reflow(board, id);
}
/** What a list finds on other boards may have changed since its own was last open. */
function upToDate(board: Board) {
  if (!board.blocks.some((b) => b.list?.from === 'project')) return board;
  const b = structuredClone(board);
  makeRoom(b, new Map());
  return frozen(b);
}
export function open(id: string) {
  const known = load(id),
    b = known && upToDate(known);
  if (!b) return false;
  Object.assign(S, { board: b, undo: [], redo: [], key: '' });
  put('blockplan.open', id);
  tell();
  return true;
}
/** Saves a new board. When `data` is a board already here, refs to itself follow the copy. */
export function add(data: Loose, id = makeId()) {
  const b = prepare<Board>({ ...clean(data), id, updated: Date.now() });
  repoint(b, b.blocks, (r) => (r.board === HERE || r.board === data.id ? { ...r, board: id } : null));
  put(BOARD + id, JSON.stringify(b));
  return id;
}
/** The same, and opens it. */
export function create(data: Loose, as?: string) {
  const id = add(data, as);
  open(id);
  return id;
}
/** Edits a board whether it is open or not. False when it is gone or storage refused. */
export function edit(id: string, fn: (b: Board) => void) {
  if (id === S.board?.id) {
    change(fn);
    return true;
  }
  const b = structuredClone(load(id));
  if (!b) return false;
  fn(b);
  return put(BOARD + id, JSON.stringify({ ...b, updated: Date.now() }));
}
export const giveIdea = (id: string, text: string) => edit(id, (b) => b.inbox.push(text));
/** Whether two values would be stored as the same. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Loose,
    y = b as Loose;
  for (const k in x) if (!same(x[k], y[k])) return false;
  for (const k in y) if (y[k] !== undefined && x[k] === undefined) return false;
  return true;
}
/** Keeps the old object for every block and link that did not change, so only the cards that did are drawn again. */
function share<T extends { id: string }>(was: T[], now: T[]) {
  const old = new Map(was.map((x) => [x.id, x]));
  const all = now.map((x) => {
    const o = old.get(x.id);
    return o && same(o, x) ? o : x;
  });
  return all.length === was.length && all.every((x, i) => x === was[i]) ? was : all;
}
/** Every edit goes through here. `fn` edits a copy freely; edits sharing a key in quick succession undo as one. */
export function change(fn: (board: Board) => void, key = '') {
  const was = S.board,
    copy = structuredClone(was);
  fn(copy);
  makeRoom(copy, fillings(was));
  const now = { ...copy, blocks: share(was.blocks, copy.blocks), links: share(was.links, copy.links) };
  if (now.kinds && same(now.kinds, was.kinds)) now.kinds = was.kinds;
  if (same(now, was)) return;
  const at = Date.now();
  if (!key || key !== S.key || at - S.at > 2000) {
    S.undo = [...S.undo, was].slice(-100);
  }
  S.key = key;
  S.at = at;
  S.redo = [];
  save(now);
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
addEventListener('storage', (e) => {
  if (S.board && e.key === BOARD + S.board.id && e.newValue) {
    const b = load(S.board.id);
    if (b) {
      S.board = b;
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
