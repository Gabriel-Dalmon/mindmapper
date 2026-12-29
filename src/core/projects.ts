// Projects: a name for a set of boards, and where each stands on the project's own map. Each has a key of its own,
// so boards say nothing about it. A board is in one project at most.
import { makeId, dump, frozen, kept, PROJECT, put, remove } from './storage';
import {
  bringPatterns,
  cleanKinds,
  cleanLinkStyles,
  followKind,
  patternOf,
  setPattern,
  styleKind,
  styleLink,
  readProjectBoards,
  firstPattern,
  kindKey,
  readProjectThemes,
  themed,
  find,
  keyOf,
  type Block,
  type Board,
  type Content,
  type Loose,
  type Project,
  type Theme,
} from '@mindmapper/format';
import { boardOf, edit } from './store';
import { prepare } from '@mindmapper/layout';

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : undefined);
export const nameFor = (s: unknown) =>
  (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '') || 'Untitled project';
/** Unknown data in, a project out. */
export function cleanProject(raw: Loose | null | undefined, id: string): Project {
  const seen = new Set<string>(),
    kinds = cleanKinds(raw?.kinds),
    linkStyles = cleanLinkStyles(raw?.linkStyles),
    p: Project = { id, name: nameFor(raw?.name), updated: num(raw?.updated) ?? 0, boards: [] };
  for (const b of (Array.isArray(raw?.boards) ? raw.boards : []) as Loose[]) {
    if (typeof b?.id !== 'string' || !/^[\w-]+$/.test(b.id) || seen.has(b.id)) continue;
    seen.add(b.id);
    const x = num(b.x),
      y = num(b.y);
    p.boards.push({ id: b.id, ...(x !== undefined && y !== undefined ? { x, y } : {}) });
  }
  if (kinds.length) p.kinds = kinds;
  if (linkStyles.length) p.linkStyles = linkStyles;
  return p;
}
const parsed = (id: string, raw: string | null) => {
  try {
    return cleanProject(JSON.parse(raw ?? ''), id);
  } catch {
    return null;
  }
};
export const projects = kept([PROJECT], () =>
  dump(PROJECT)
    .map((d) => parsed(d.id, d.raw))
    .filter((p) => p !== null)
    .map(frozen)
    .sort((a, b) => a.name.localeCompare(b.name)),
);
export const project = (id: string | null | undefined) => projects().find((p) => p.id === id) ?? null;
/** The project of each board, asked for on every layout. The first by name, should two hold the same one. */
const homes = kept(
  [PROJECT],
  () =>
    new Map(
      projects()
        .flatMap((p) => p.boards.map((b) => [b.id, p] as const))
        .reverse(),
    ),
);
export const projectOf = (board: string) => homes().get(board);
/** False when storage refused. */
export const saveProject = (p: Project) => put(PROJECT + p.id, JSON.stringify({ ...p, updated: Date.now() }));
export function createProject(name: string, boards: string[] = []) {
  const p: Project = { id: makeId(), name: nameFor(name), updated: 0, boards: [] };
  if (!saveProject(p)) return null;
  for (const b of boards) moveBoard(b, p.id);
  return p.id;
}

/** The theme that holds on a board. How things look is its own to say before its project; what a kind starts with, the project's. */
export function patterns(board: Theme & { id: string }): Theme {
  const home = projectOf(board.id),
    all: Theme = { kinds: home?.kinds, linkStyles: home?.linkStyles };
  bringPatterns(all, board);
  for (const p of board.kinds ?? []) {
    const { look, border, tag } = p;
    styleKind(all, p.name, { ...(look && { look }), ...(border && { border }), ...(tag !== undefined && { tag }) });
    if (p.linked) styleKind(all, p.name, { color: p.color });
  }
  for (const s of board.linkStyles ?? []) styleLink(all, s.name, s);
  return all;
}
/** Gives a block all that comes with its kind. The first of its kind on a board may bring a pattern the app knows. */
export function giveKind(board: Board, b: Block) {
  const first = firstPattern(b.kind),
    others = board.blocks.some((x) => x.id !== b.id && kindKey(x.kind) === kindKey(b.kind));
  if (first && !others && !patternOf(patterns(board), b.kind)) setPattern(board, first);
  followKind(patterns(board), b);
}
readProjectThemes((id) => homes().get(id));
readProjectBoards((id) =>
  (projectOf(id)?.boards ?? [])
    .filter((b) => b.id !== id)
    .map((b) => boardOf(b.id))
    .filter((b) => b !== null),
);
export const withPatterns = <T extends Theme & { id: string }>(board: T): T => {
  const { kinds, linkStyles } = patterns(board);
  return kinds || linkStyles ? { ...board, ...(kinds && { kinds }), ...(linkStyles && { linkStyles }) } : board;
};
/** Leaves to the project what a board says no differently: a board that comes from a file brings all of its theme along. */
export function leaveToProject(b: Board) {
  const home = projectOf(b.id),
    said = <T>(mine: T[] | undefined, all: T[] = []) => {
      const known = new Set(all.map((x) => JSON.stringify(x)));
      return mine?.filter((x) => !known.has(JSON.stringify(x)));
    },
    kinds = said(b.kinds, home?.kinds),
    linkStyles = said(b.linkStyles, home?.linkStyles);
  if (kinds?.length) b.kinds = kinds;
  else delete b.kinds;
  if (linkStyles?.length) b.linkStyles = linkStyles;
  else delete b.linkStyles;
}
/** A board leaving its project takes the theme along. */
function takeAlong(id: string, from: Project) {
  if (from.kinds?.length || from.linkStyles?.length) edit(id, (b) => Object.assign(b, withPatterns(b)));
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
      // what its kinds start with holds for the project too; how they look stays the board's own
      const starts = (b: Board) => (b.kinds ?? []).filter((k) => k.fields.length || (k.color && !k.linked));
      const b = boardOf(id);
      if (b)
        bringPatterns(p, {
          kinds: starts(b).map(({ name, fields, color, linked }) => ({
            name,
            fields,
            ...(color && !linked ? { color } : {}),
          })),
        });
      saveProject(p);
    }
  }
  return () => old.forEach(saveProject);
}
/** Its boards stay. Returns a way back. */
export function removeProject(p: Project) {
  for (const b of p.boards) takeAlong(b.id, p);
  return remove(PROJECT + p.id);
}

/** The project's boards that are still there, in its own order. */
export function boardsIn(p: Project, all: Board[]) {
  const by = new Map(all.map((b) => [b.id, b]));
  return p.boards.map((m) => by.get(m.id)).filter((b) => b !== undefined);
}
/** The project as a board: a card with a small picture for each board, and a line where one points to another. */
export function atlas(p: Project, all: Board[]): Content {
  const inside = boardsIn(p, all).map(themed),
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
