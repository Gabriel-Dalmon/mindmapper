// A project as a folder: every board is a file of its own, and one more file holds what belongs to the project.
import { cleanKinds, cleanLinkStyles } from './kinds.ts';
import { kindKey } from './looks.ts';
import type { KindPattern, LinkStyle, Loose, Project } from './types.ts';
import { low, one } from './words.ts';

/** The name of that one file. */
export const FOLDER_FILE = 'mindmapper.json';
const FORMAT = 'mindmapper-folder',
  ABOUT =
    'What belongs to the project as a whole. Each board is a file beside this one: file is its name, id is what "=> id/block" in other boards points to, x and y are its place on the map of the project. A file with named is renamed along with its board.';
interface Entry {
  id: string;
  file: string;
  /** The app gave the file its name, so it may change it. */
  named?: true;
  x?: number;
  y?: number;
}
export interface Folder {
  id: string;
  name: string;
  kinds: KindPattern[];
  linkStyles: LinkStyle[];
  boards: Entry[];
}
/** `files`: the file of each board, by its id. A board without one is left out. `named`: whose file the app named. */
export const folderOf = (p: Project, files: Map<string, string>, named?: ReadonlySet<string>): Folder => ({
  id: p.id,
  name: p.name,
  kinds: p.kinds ?? [],
  linkStyles: p.linkStyles ?? [],
  boards: p.boards.flatMap(({ id, x, y }) => {
    const file = files.get(id);
    return file
      ? [{ id, file, ...(named?.has(id) && { named: true as const }), ...(x !== undefined && { x, y }) }]
      : [];
  }),
});
export const folderText = (f: Folder) =>
  JSON.stringify({ format: FORMAT, version: 1, about: ABOUT, ...f }, null, 2) + '\n';
/** Null for anything else. */
export function readFolder(text: string): Folder | null {
  let raw: Loose;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const isId = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{1,64}$/.test(id);
  if (raw?.format !== FORMAT || !isId(raw.id)) return null;
  const seen = new Set<string>();
  return {
    id: raw.id,
    name: one(raw.name) || 'Untitled project',
    kinds: cleanKinds(raw.kinds),
    linkStyles: cleanLinkStyles(raw.linkStyles),
    boards: ((Array.isArray(raw.boards) ? raw.boards : []) as Loose[]).flatMap((b) => {
      if (!isId(b?.id) || typeof b.file !== 'string' || seen.has(b.id) || seen.has('/' + b.file)) return [];
      seen.add(b.id).add('/' + b.file);
      const placed = Number.isFinite(b.x) && Number.isFinite(b.y);
      return [
        {
          id: b.id,
          file: b.file,
          ...(b.named === true && { named: true as const }),
          ...(placed && { x: Math.round(b.x), y: Math.round(b.y) }),
        },
      ];
    }),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Takes into a project what was changed in its file since `was`. Which boards it has is seen from the files. */
export function mergeFolder(p: Project, was: Folder | null, now: Folder): { project: Project; over: string[] } {
  const over: string[] = [];
  // Where both changed the same thing the file goes first: it is what all devices share, so they end up the same.
  const pick = <T>(here: T, was: T, now: T, what?: string): T => {
    if (same(here, now) || same(now, was)) return here;
    if (what && !same(here, was)) over.push(what);
    return now;
  };
  function pickEach<T extends { name: string }>(key: (x: T) => string, here: T[] = [], was: T[] = [], now: T[] = []) {
    const by = [here, was, now].map((all) => new Map(all.map((x) => [key(x), x])));
    return [...new Set([...by[0].keys(), ...by[2].keys()])]
      .map((k) => pick(by[0].get(k), by[1].get(k), by[2].get(k), (by[0].get(k) ?? by[2].get(k))!.name))
      .filter((x) => x !== undefined);
  }
  const { kinds: _, linkStyles: __, ...rest } = p,
    name = pick(p.name, was?.name ?? p.name, now.name, 'name'),
    kinds = pickEach((k) => kindKey(k.name), p.kinds, was?.kinds, now.kinds),
    linkStyles = pickEach((s) => low(s.name), p.linkStyles, was?.linkStyles, now.linkStyles),
    place = (f: Folder | null, id: string) => {
      const { x, y } = f?.boards.find((b) => b.id === id) ?? {};
      return { x, y };
    };
  return {
    over,
    project: {
      ...rest,
      name,
      ...(kinds.length && { kinds }),
      ...(linkStyles.length && { linkStyles }),
      boards: p.boards.map(({ id, x, y }) => {
        const at = now.boards.some((b) => b.id === id) ? pick({ x, y }, place(was, id), place(now, id)) : { x, y };
        return { id, ...(at.x !== undefined && at) };
      }),
    },
  };
}
