// Project templates: whole sets of boards to start a project from. Each has one key of its own, so nothing takes its boards for boards.
import { frozen, kept, BOARD, PROJECT, STARTER, dump, put, remove, writeAll } from './storage';
import { clean } from './formats';
import { bare } from './own';
import { boardsIn, cleanProject, nameFor } from './projects';
import { repoint, setRefs } from './refs';
import { makeId, prepare } from './store';
import type { Board, Content, Loose, Project } from './types';

export interface Starter extends Project {
  /** The boards themselves, under the ids that `boards` and refs between them use. */
  content: (Content & { id: string })[];
}
/** Unknown data in, a template out, or null when it holds no board. */
export function cleanStarter(raw: Loose | null | undefined, id: string): Starter | null {
  const p = cleanProject(raw, id),
    content = (Array.isArray(raw?.content) ? (raw.content as Loose[]) : [])
      .filter((b) => p.boards.some((m) => m.id === b?.id))
      .map((b) => ({ ...clean(b), id: b.id as string }));
  p.boards = p.boards.filter((m) => content.some((b) => b.id === m.id));
  return content.length ? { ...p, content } : null;
}
const read = (id: string, raw: string | null) => {
  try {
    return cleanStarter(JSON.parse(raw ?? ''), id);
  } catch {
    return null;
  }
};
export const starters = kept([STARTER], (): Starter[] =>
  dump(STARTER)
    .map((d) => read(d.id, d.raw))
    .filter((t) => t !== null)
    .map(frozen)
    .sort((a, b) => a.name.localeCompare(b.name)),
);
/** Keeps a project as a template: all of it, or only its structure. False when storage refused. */
export function saveStarter(p: Project, all: Board[], name: string, structure: boolean) {
  const boards = boardsIn(p, all),
    ids = new Set(boards.map((b) => b.id)),
    id = makeId();
  const content = boards.map((b) => {
    if (!structure) return b;
    const it = { ...bare(b), id: b.id };
    // what leads from one of these boards to another is structure too
    for (const [i, k] of it.blocks.entries()) setRefs(k, b.blocks[i].refs?.filter((r) => ids.has(r.board)) ?? []);
    return it;
  });
  const t: Starter = {
    ...p,
    id,
    name: nameFor(name),
    updated: Date.now(),
    boards: p.boards.filter((m) => ids.has(m.id)),
    content,
  };
  return put(STARTER + id, JSON.stringify(t));
}
export const removeStarter = (id: string) => remove(STARTER + id);
/** A new project with new boards. Refs between them follow. Null when storage refused, and then nothing was made. */
export function startFrom(t: Starter) {
  const ids = new Map(t.content.map((b) => [b.id, makeId()])),
    id = makeId(),
    updated = Date.now();
  const boards = t.content.map((b): Board => {
    const it = prepare<Board>({ ...structuredClone(b), id: ids.get(b.id)!, updated });
    repoint(it, it.blocks, (r) => (ids.has(r.board) ? { ...r, board: ids.get(r.board)! } : null));
    return it;
  });
  const { kinds, linkStyles } = t,
    p: Project = {
      id,
      name: t.name,
      updated,
      boards: t.boards.map((m) => ({ ...m, id: ids.get(m.id)! })),
      ...(kinds ? { kinds } : {}),
      ...(linkStyles ? { linkStyles } : {}),
    };
  const back = writeAll([
    ...boards.map((b) => ({ key: BOARD + b.id, raw: JSON.stringify(b) })),
    { key: PROJECT + id, raw: JSON.stringify(p) },
  ]);
  return back && { id, back };
}
