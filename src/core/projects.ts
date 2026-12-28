// Projects: a name for a set of boards, and where each stands on the project's own map. Each has a key of its own,
// so boards say nothing about it. A board is in one project at most.
import { bringPatterns, cleanKinds, followKind, patternOf, setKindLook, setPattern } from './kinds';
import { firstPattern, kindKey, readProjectKinds } from './looks';
import { find } from './layout';
import { keyOf } from './refs';
import { dump, edit, get, makeId, prepare, PROJECT, put, projectsAt, remove } from './store';
import type { Block, Board, Content, KindPattern, Loose, Project } from './types';

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : undefined);
export const nameFor = (s: unknown) =>
  (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '') || 'Untitled project';
/** Unknown data in, a project out. */
export function cleanProject(raw: Loose | null | undefined, id: string): Project {
  const seen = new Set<string>(),
    kinds = cleanKinds(raw?.kinds),
    p: Project = { id, name: nameFor(raw?.name), updated: num(raw?.updated) ?? 0, boards: [] };
  for (const b of (Array.isArray(raw?.boards) ? raw.boards : []) as Loose[]) {
    if (typeof b?.id !== 'string' || !/^[\w-]+$/.test(b.id) || seen.has(b.id)) continue;
    seen.add(b.id);
    const x = num(b.x),
      y = num(b.y);
    p.boards.push({ id: b.id, ...(x !== undefined && y !== undefined ? { x, y } : {}) });
  }
  if (kinds.length) p.kinds = kinds;
  return p;
}
const parsed = (id: string, raw: string | null) => {
  try {
    return cleanProject(JSON.parse(raw ?? ''), id);
  } catch {
    return null;
  }
};
export const projects = () =>
  dump(PROJECT)
    .map((d) => parsed(d.id, d.raw))
    .filter((p) => p !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
export const project = (id: string | null | undefined) => (id ? parsed(id, get(PROJECT + id)) : null);
export const projectOf = (board: string) => projects().find((p) => p.boards.some((b) => b.id === board));
/** False when storage refused. */
export const saveProject = (p: Project) => put(PROJECT + p.id, JSON.stringify({ ...p, updated: Date.now() }));
export function createProject(name: string, boards: string[] = []) {
  const p: Project = { id: makeId(), name: nameFor(name), updated: 0, boards: [] };
  if (!saveProject(p)) return null;
  for (const b of boards) moveBoard(b, p.id);
  return p.id;
}

/** What each kind on a board starts with: what its project says, then what the board says itself. */
export function patterns(board: Pick<Board, 'id' | 'kinds'>): { kinds?: KindPattern[] } {
  const all = { kinds: projectOf(board.id)?.kinds };
  bringPatterns(all, board);
  for (const p of board.kinds ?? []) if (p.look) setKindLook(all, p.name, p.look); // a board may look its own way
  return all;
}
/** Gives a block all that comes with its kind. The first of its kind on a board may bring a pattern the app knows. */
export function giveKind(board: Board, b: Block) {
  const first = firstPattern(b.kind),
    others = board.blocks.some((x) => x.id !== b.id && kindKey(x.kind) === kindKey(b.kind));
  if (first && !others && !patternOf(patterns(board), b.kind)) setPattern(board, first);
  followKind(patterns(board), b);
}
// Asked for on every layout, so it is only read again after a project changed.
let known: { at: number; by: Map<string, KindPattern[] | undefined> } = { at: -1, by: new Map() };
readProjectKinds((id) => {
  if (known.at !== projectsAt) known = { at: projectsAt, by: new Map() };
  if (!known.by.has(id)) known.by.set(id, projectOf(id)?.kinds);
  return known.by.get(id);
});
export const withPatterns = <T extends Pick<Board, 'id' | 'kinds'>>(board: T): T => {
  const { kinds } = patterns(board);
  return kinds ? { ...board, kinds } : board;
};
/** A board leaving its project takes along what its kinds start with. */
function takeAlong(id: string, from: Project) {
  if (from.kinds?.length)
    edit(id, (b) => {
      const { kinds } = patterns(b);
      if (kinds) b.kinds = kinds;
    });
}
/** Puts a board in a project, or in none. Returns a way back. */
export function moveBoard(id: string, to: string | null) {
  const from = projectOf(id),
    into = project(to),
    old = [from, into].filter((p) => !!p);
  if (from?.id !== into?.id) {
    if (from) {
      takeAlong(id, from);
      saveProject({ ...from, boards: from.boards.filter((b) => b.id !== id) });
    }
    if (into) {
      const p: Project = { ...into, boards: [...into.boards, { id }] };
      edit(id, (b) => bringPatterns(p, b), true);
      saveProject(p);
    }
  }
  return () => old.forEach(saveProject);
}
/** Its boards stay. Returns a way back. */
export function removeProject(p: Project) {
  for (const b of p.boards) takeAlong(b.id, p);
  return remove(p.id, PROJECT);
}

/** The project's boards that are still there, in its own order. */
export function boardsIn(p: Project, all: Board[]) {
  const by = new Map(all.map((b) => [b.id, b]));
  return p.boards.map((m) => by.get(m.id)).filter((b) => b !== undefined);
}
/** The project as a board: a card with a small picture for each board, and a line where one points to another. */
export function atlas(p: Project, all: Board[]): Content {
  const inside = boardsIn(p, all),
    ids = new Set(inside.map((b) => b.id)),
    links = new Map<string, Content['links'][number] & { n: number }>();
  const card = { kind: '', note: '', detail: '', fields: [], color: 'plain', open: true };
  for (const b of inside)
    for (const k of b.blocks)
      for (const r of k.refs ?? []) {
        if (
          r.board === b.id ||
          !ids.has(r.board) ||
          (r.block &&
            !find(
              all.find((x) => x.id === r.board)!,
              r.block,
            ))
        )
          continue;
        const same = links.get(keyOf({ board: b.id, block: r.board })),
          back = links.get(keyOf({ board: r.board, block: b.id })),
          l = same ?? back;
        if (l) l.n++;
        if (!same && back) back.dir = '<->';
        if (!l) {
          const id = 'l' + (links.size + 1);
          links.set(keyOf({ board: b.id, block: r.board }), {
            id,
            from: b.id,
            to: r.board,
            dir: '->',
            label: '',
            n: 1,
          });
        }
      }
  return prepare<Content>({
    name: p.name,
    structure: 'free',
    detail: 'summary',
    inbox: [],
    blocks: inside.flatMap((b) => {
      const { x, y } = p.boards.find((m) => m.id === b.id)!;
      return [
        // no position yet: `prepare` finds one
        b.blocks.length
          ? { ...card, id: b.id, title: b.name, parent: null, graph: true, x: x!, y: y! }
          : { ...card, id: b.id, title: b.name, parent: null, kind: 'empty board', x: x!, y: y! },
        ...b.blocks
          .filter((k) => !k.parent)
          .map((k) => ({ ...k, id: b.id + '/' + k.id, parent: b.id, graph: undefined, refs: undefined })),
      ];
    }),
    links: [...links.values()].map(({ n, ...l }) => ({ ...l, label: n > 1 ? String(n) : '' })),
  });
}
