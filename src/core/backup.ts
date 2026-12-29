// Backing up and restoring every board, template, project and project template, with a quiet reminder. Boards live in one browser, so this is the way back.
import { BACKUP, onStored, BOARD, PROJECT, STARTER, TEMPLATE, dump, get, put, writeAll } from './storage';
import type { Board, Content, Loose, Project } from './types';
import { clean } from './formats';
import { templates } from './own';
import { isPicture, isPictureId, keepAll, pictureOf, picturesIn } from './pictures';
import { cleanProject, project, projects } from './projects';
import { repoint } from './refs';
import { cleanStarter, starters, type Starter } from './starters';
import * as store from './store';
import { list, listTemplates } from './store';
export const WEEK = 7 * 864e5;
const FORMAT = 'mindmapper-backup',
  SEVERAL = 3,
  KEYS = { boards: BOARD, templates: TEMPLATE };
export const many = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export interface Count {
  boards: number;
  templates: number;
  projects?: number;
  starters?: number;
}
/** "2 boards, 1 template and 1 project", leaving out what there is none of. */
export function counted(n: Count, how = '') {
  const said = [
    n.boards && many(n.boards, how + 'board'),
    n.templates && many(n.templates, how + 'template'),
    n.projects && many(n.projects, how + 'project'),
    n.starters && many(n.starters, how + 'project template'),
  ].filter(Boolean);
  return said.length > 2 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said.join(' and ');
}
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
}
export interface Made {
  at: number;
  /** How many of each are in it, and how many could not be. */
  count: Count;
  damaged: Count;
  /** Pictures that blocks name but this browser could not give. */
  missing: number;
  text: string;
}
const read = (): Kept => {
  try {
    return JSON.parse(get(BACKUP) ?? '{}') || {};
  } catch {
    return {};
  }
};
export const write = (patch: Kept) => put(BACKUP, JSON.stringify({ ...read(), ...patch }));
let known = false; // whether an unsaved-to-backup change is already on record, so edits stay cheap

export function status() {
  const st = read(),
    boards = list().filter((b) => b.blocks.length || b.inbox.length),
    now = Date.now();
  const since = (all: { updated: number }[]) => (st.at ? all.filter((b) => b.updated > st.at!) : all).length,
    changed = counted({
      boards: since(boards),
      templates: since(templates()),
      projects: since(projects()),
      starters: since(starters()),
    });
  const overdue = (!!changed && isTime(st.first) && now - st.first > WEEK) || (!st.at && boards.length >= SEVERAL);
  return { ...st, changed, due: overdue && !((st.quiet ?? 0) > now) };
}

// A copied or half-copied backup is still recognised, so it can be explained rather than read as an outline.
export const isBackup = (text: string) => /^\s*\{\s*"format"\s*:\s*"mindmapper-backup"/.test(text);

/** All there is, or one project with its boards. */
export function makeBackup(only?: Project): Made {
  const at = Date.now(),
    damaged = { boards: 0, templates: 0 };
  const collect = (what: 'boards' | 'templates') => {
    const out: Loose[] = [];
    for (const { id, raw } of dump(KEYS[what])) {
      if (only && (what === 'templates' || !only.boards.some((b) => b.id === id))) continue;
      try {
        const b = what === 'boards' && id === store.S.board.id ? store.S.board : JSON.parse(raw ?? '');
        if (!b || !Array.isArray(b.blocks)) throw new Error('not a board');
        out.push({ ...b, id });
      } catch {
        damaged[what]++;
      }
    }
    return out;
  };
  // Templates and projects sit apart, so versions that do not know them restore the boards and pass over the rest.
  const boards = collect('boards'),
    own = collect('templates'),
    groups = only ? [only] : projects(),
    sets = only ? [] : starters(),
    pictures = picturesIn([...boards, ...own, ...sets.flatMap((t) => t.content)]);
  const shown = [...boards, ...own, ...sets.flatMap((t) => t.content)].flatMap((b) => (b as Loose).blocks as Loose[]),
    missing = new Set(shown.map((b) => b?.picture).filter((id) => isPictureId(id) && !pictures[id])).size;
  return {
    at,
    damaged,
    missing,
    count: {
      boards: boards.length,
      templates: own.length,
      projects: groups.length,
      ...(sets.length ? { starters: sets.length } : {}),
    },
    text: JSON.stringify({
      format: FORMAT,
      version: 1,
      created: new Date(at).toISOString(),
      boards,
      ...(own.length ? { templates: own } : {}),
      ...(groups.length ? { projects: groups } : {}),
      ...(sets.length ? { starters: sets } : {}),
      ...(Object.keys(pictures).length ? { pictures } : {}),
    }),
  };
}
export function fileName(t: number) {
  const d = new Date(t),
    two = (n: number) => String(n).padStart(2, '0');
  return `mindmapper-backup-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
export function done(made: Made) {
  const later = [...list(), ...templates(), ...projects(), ...starters()].some((b) => b.updated > made.at); // edited while the save prompt was open
  write({ at: made.at, first: later ? made.at : null, quiet: 0 });
  known = later;
}
export function damagedNote({ damaged, missing }: Made) {
  const lost = [counted(damaged, 'damaged '), missing && many(missing, 'picture')].filter(Boolean);
  return lost.length ? `. ${lost.join(' and ')} could not be included` : '';
}

/* Restore */
export interface Item {
  /** A template, not a board. */
  template: boolean;
  board: Content;
  id: string | null;
  updated: number;
  /** The board or template of the same id already here. */
  mine: Board | null;
  same: boolean;
  newer: boolean;
  /** How many blocks could not be read. */
  lost: number;
  on: boolean;
  how: 'both' | 'replace';
}
/** A project in a backup. Restoring it never takes a board out of another project, or anything out of the one here. */
export interface Group {
  project: Project;
  mine: Project | null;
  on: boolean;
}
/** A project template in a backup. One that differs from the one here comes back beside it. */
export interface Kit {
  starter: Starter;
  same: boolean;
  taken: boolean;
  on: boolean;
}
export interface Found {
  items: Item[];
  groups: Group[];
  kits: Kit[];
  /** Every picture that came along, by id. */
  pictures: Record<string, string>;
  /** How many of each could not be read. */
  bad: Count;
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
  const items: Item[] = [],
    bad = { boards: 0, templates: 0 };
  readItems(data, 'boards', items, bad);
  readItems(data, 'templates', items, bad);
  if (!items.length)
    return {
      error: bad.boards
        ? 'None of the boards in this backup can be read. Nothing was changed.'
        : 'This backup holds no boards. Nothing was changed.',
    };
  const groups = (Array.isArray(data.projects) ? (data.projects as Loose[]) : [])
    .filter((p) => typeof p?.id === 'string' && /^[\w-]{1,64}$/.test(p.id))
    .map((p): Group => {
      const had = cleanProject(p, p.id),
        mine = project(p.id);
      return { project: had, mine, on: had.boards.some((b) => !mine?.boards.some((m) => m.id === b.id)) || !mine };
    });
  const here = new Map(starters().map((t) => [t.id, t])),
    core = (t: Starter) => JSON.stringify({ ...t, updated: 0 });
  const kits = (Array.isArray(data.starters) ? (data.starters as Loose[]) : [])
    .filter((t) => typeof t?.id === 'string' && /^[\w-]{1,64}$/.test(t.id))
    .flatMap((t): Kit[] => {
      const starter = cleanStarter(t, t.id),
        mine = here.get(t.id),
        same = !!mine && !!starter && core(mine) === core(starter);
      return starter ? [{ starter, same, taken: !!mine, on: !mine }] : [];
    });
  const pictures = Object.fromEntries(
    Object.entries((data.pictures ?? {}) as Loose).filter(([id, v]) => isPictureId(id) && isPicture(v)),
  );
  return { items, groups, kits, pictures, bad, created: Date.parse(data.created) };
}
function readItems(data: Loose, what: 'boards' | 'templates', items: Item[], bad: Found['bad']) {
  const here = new Map((what === 'boards' ? list() : listTemplates()).map((b) => [b.id, b])),
    seen = new Set<string>(),
    core = (b: Loose) => JSON.stringify(clean(b));
  for (const raw of Array.isArray(data[what]) ? data[what] : []) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.blocks)) {
      bad[what]++;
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
      template: what === 'templates',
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
}
/** Writes the chosen boards, templates and projects, or none when storage is full. Returns the boards' ids and a way back. */
export function restoreBoards(
  chosen: Item[],
  groups: Project[] = [],
  kits: Kit[] = [],
  pictures: Found['pictures'] = {},
) {
  const ids = (what: 'boards' | 'templates') => new Set(dump(KEYS[what]).map((d) => d.id)),
    all = { boards: ids('boards'), templates: ids('templates') };
  const copies = new Map<string, string>(); // boards that come back under a new id
  const placed = chosen.map((i) => {
    const what = i.template ? 'templates' : 'boards',
      used = all[what];
    const fresh = () => {
      let id: string;
      do id = store.makeId();
      while (used.has(id));
      return id;
    };
    const taken = i.id && used.has(i.id),
      replace = taken && i.mine && i.how === 'replace',
      id = i.id && (replace || !taken) ? i.id : fresh();
    used.add(id);
    if (!i.template && i.id && id !== i.id) copies.set(i.id, id);
    const name = taken && !replace ? i.board.name + ' (restored)' : i.board.name;
    return {
      key: KEYS[what] + id,
      template: i.template,
      copy: id !== i.id,
      board: { ...structuredClone(i.board), name, id, updated: i.updated },
    };
  });
  // Copies kept beside the originals point at each other. Everything else keeps pointing where it did.
  const entries = placed.map(({ key, template, copy, board }) => {
    if (copy) repoint(board, board.blocks, (r) => (copies.has(r.board) ? { ...r, board: copies.get(r.board)! } : null));
    return { key, template, id: board.id, raw: JSON.stringify(board) };
  });
  const placedIn = new Set(projects().flatMap((p) => p.boards.map((b) => b.id)));
  const together = groups.map((p) => {
    const here = project(p.id) ?? { ...p, boards: [] },
      boards = p.boards.flatMap((b) => {
        const ids = [b.id, copies.get(b.id)].filter((id) => id && all.boards.has(id) && !placedIn.has(id)) as string[];
        for (const id of ids) placedIn.add(id);
        return ids.map((id, i) => (i ? { id } : { ...b, id }));
      });
    return {
      key: PROJECT + p.id,
      raw: JSON.stringify({ ...here, boards: [...here.boards, ...boards], updated: Date.now() }),
    };
  });
  const sets = kits.map(({ starter, taken }) => {
    const t = taken ? { ...starter, id: store.makeId(), name: starter.name + ' (restored)' } : starter;
    return { key: STARTER + t.id, raw: JSON.stringify(t) };
  });
  // Only the pictures these need, and none that is here already.
  const used = [...entries, ...sets],
    shown = Object.entries(pictures).filter(([id]) => !pictureOf(id) && used.some((e) => e.raw.includes(id)));
  const back = writeAll([...entries, ...together, ...sets]);
  return (
    back && {
      ids: entries.filter((e) => !e.template).map((e) => e.id),
      back,
      /** Whether the pictures found room too. */
      pictures: keepAll(Object.fromEntries(shown)),
    }
  );
}
/** Remembers since when there are changes that are not in the last backup. Cheap after the first, because it runs on every one. */
export function touched() {
  if (known || !status().changed) return;
  known = true;
  write({ first: Date.now() });
}
/** Whether the browser keeps what is stored here even when space runs low. `ask`: ask it to. */
export async function lasting(ask = false): Promise<boolean | null> {
  try {
    const { storage } = navigator;
    return (await storage.persisted()) || (ask && (await storage.persist()));
  } catch {
    return null; // it does not say
  }
}
export function startBackup() {
  const st = read();
  known = isTime(st.first);
  onStored((group) => {
    if (group !== BACKUP) touched();
  });
  let asked = false;
  store.onChange(() => {
    if (asked || !store.S.undo.length) return; // opening a board is not an edit
    asked = true;
    void lasting(true);
  });
}
