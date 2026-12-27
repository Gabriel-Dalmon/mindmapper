// Backing up and restoring every board, with a quiet reminder. Boards live in one browser, so this is the way back.
import type { Board, Content, Loose } from './types';
import { clean } from './formats';
import { repoint } from './refs';
import * as store from './store';
export const WEEK = 7 * 864e5;
const FORMAT = 'mindmapper-backup',
  STATE = 'blockplan.backup',
  SEVERAL = 3;
export const many = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const when = (t: number) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
export const isTime = (t: unknown): t is number => typeof t === 'number' && Number.isFinite(t) && t > 0;

/** What is remembered about backups. */
interface Kept {
  /** Last backup. */
  at?: number;
  /** Oldest change not in it. */
  first?: number | null;
  /** No reminder until then. */
  quiet?: number;
  /** Storage permission was requested. */
  asked?: boolean;
}
export interface Made {
  at: number;
  damaged: number;
  count: number;
  text: string;
}
const read = (): Kept => {
  try {
    return JSON.parse(store.get(STATE) ?? '{}') || {};
  } catch {
    return {};
  }
};
export const write = (patch: Kept) => store.put(STATE, JSON.stringify({ ...read(), ...patch }));
let asked = false,
  known = false; // whether an unsaved-to-backup change is already on record, so edits stay cheap

export function status() {
  const st = read(),
    boards = store.list().filter((b) => b.blocks.length || b.inbox.length),
    now = Date.now();
  const changed = st.at ? boards.filter((b) => b.updated > st.at!).length : boards.length;
  const overdue = (changed > 0 && isTime(st.first) && now - st.first > WEEK) || (!st.at && boards.length >= SEVERAL);
  return { ...st, changed, due: overdue && !((st.quiet ?? 0) > now) };
}

// A copied or half-copied backup is still recognised, so it can be explained rather than read as an outline.
export const isBackup = (text: string) => /^\s*\{\s*"format"\s*:\s*"mindmapper-backup"/.test(text);

export function makeBackup(): Made {
  const at = Date.now(),
    boards: Loose[] = [];
  let damaged = 0;
  for (const { id, raw } of store.dump()) {
    try {
      const b = id === store.S.board.id ? store.S.board : JSON.parse(raw ?? '');
      if (!b || !Array.isArray(b.blocks)) throw new Error('not a board');
      boards.push({ ...b, id });
    } catch {
      damaged++;
    }
  }
  return {
    at,
    damaged,
    count: boards.length,
    text: JSON.stringify({ format: FORMAT, version: 1, created: new Date(at).toISOString(), boards }),
  };
}
export function fileName(t: number) {
  const d = new Date(t),
    two = (n: number) => String(n).padStart(2, '0');
  return `mindmapper-backup-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
export function done(made: Made) {
  const later = store.list().some((b) => b.updated > made.at); // edited while the save prompt was open
  write({ at: made.at, first: later ? made.at : null, quiet: 0 });
  known = later;
}
export const damagedNote = (made: Made) =>
  made.damaged ? `. ${many(made.damaged, 'damaged board')} could not be included` : '';

/* Restore */
export interface Item {
  board: Content;
  id: string | null;
  updated: number;
  /** The board of the same id already here. */
  mine: Board | null;
  same: boolean;
  newer: boolean;
  /** How many blocks could not be read. */
  lost: number;
  on: boolean;
  how: 'both' | 'replace';
}
export interface Found {
  items: Item[];
  bad: number;
  created: number;
}
export function readBackup(text: string): Found | { error: string } {
  let data: Loose;
  try {
    data = JSON.parse(text);
  } catch {
    return {
      error: isBackup(text)
        ? 'This backup is cut short, so it cannot be read. Nothing was changed.'
        : 'This is not a backup. Nothing was changed.',
    };
  }
  if (data?.format !== FORMAT)
    return {
      error: Array.isArray(data?.blocks)
        ? 'This is a single board. Open it with Import instead.'
        : 'This is not a backup. Nothing was changed.',
    };
  if (!Array.isArray(data.boards)) return { error: 'This backup holds no boards. Nothing was changed.' };
  const here = new Map(store.list().map((b) => [b.id, b])),
    seen = new Set<string>(),
    items: Item[] = [];
  let bad = 0;
  const core = (b: Loose) => JSON.stringify(clean(b));
  for (const raw of data.boards) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.blocks)) {
      bad++;
      continue;
    }
    const board = clean(raw),
      id = /^[\w-]{1,64}$/.test(raw.id) && !seen.has(raw.id) ? raw.id : null;
    if (id) seen.add(id);
    const updated = isTime(raw.updated)
      ? Math.min(raw.updated, Date.now())
      : isTime(Date.parse(data.created))
        ? Math.min(Date.parse(data.created), Date.now())
        : 1;
    const mine = (id && here.get(id)) || null,
      same = !!mine && core(mine) === JSON.stringify(board),
      newer = !!mine && updated > mine.updated;
    items.push({
      board,
      id,
      updated,
      mine,
      same,
      newer,
      lost: raw.blocks.length - board.blocks.length,
      on: !same && (!mine || newer),
      how: newer ? 'replace' : 'both',
    });
  }
  if (!items.length)
    return {
      error: bad
        ? 'None of the boards in this backup can be read. Nothing was changed.'
        : 'This backup holds no boards. Nothing was changed.',
    };
  return { items, bad, created: Date.parse(data.created) };
}
/** Writes the chosen boards, or none when storage is full. Returns what was written and a way back. */
export function restoreBoards(chosen: Item[]) {
  const used = new Set(store.dump().map((d) => d.id));
  const fresh = () => {
    let id: string;
    do id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    while (used.has(id));
    used.add(id);
    return id;
  };
  const copies = new Map<string, string>(); // boards that come back under a new id
  const placed = chosen.map((i) => {
    const taken = i.id && used.has(i.id),
      replace = taken && i.mine && i.how === 'replace',
      id = i.id && (replace || !taken) ? i.id : fresh();
    used.add(id);
    if (i.id && id !== i.id) copies.set(i.id, id);
    const name = taken && !replace ? i.board.name + ' (restored)' : i.board.name;
    return { copy: id !== i.id, board: { ...structuredClone(i.board), name, id, updated: i.updated } };
  });
  // Copies kept beside the originals point at each other. Everything else keeps pointing where it did.
  const entries = placed.map(({ copy, board }) => {
    if (copy) repoint(board, board.blocks, (r) => (copies.has(r.board) ? { ...r, board: copies.get(r.board)! } : null));
    return { id: board.id, raw: JSON.stringify(board) };
  });
  const back = store.writeAll(entries);
  return back && { ids: entries.map((e) => e.id), back };
}
export function startBackup() {
  const st = read();
  known = isTime(st.first);
  store.onChange(() => {
    if (!store.S.undo.length && !store.S.redo.length) return; // opening a board is not an edit
    if (!known) {
      known = true;
      write({ first: Date.now() });
    }
    if (!asked) {
      asked = true;
      if (!read().asked) {
        write({ asked: true });
        try {
          navigator.storage?.persist?.().catch(() => {});
        } catch {}
      }
    }
  });
}
