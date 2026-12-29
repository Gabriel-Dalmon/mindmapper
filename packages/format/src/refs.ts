// Refs: a block pointing to another board, or to one block on any board. Apart from links, which join blocks on one canvas.
import { find, pathOf } from './tree.ts';
import type { Block, Board, Content, Ref } from './types.ts';

/** The board a text is about. Texts carry no board id, so a ref to their own board says this until it has a home. */
export const HERE = 'this';
type Target = Pick<Ref, 'board' | 'block'>;
const line = (s: string) => s.replace(/\s+/g, ' ').trim() || 'Untitled',
  isId = (s: unknown): s is string => typeof s === 'string' && /^[\w-]+$/.test(s);
export const keyOf = (r: Target) => r.board + '/' + (r.block ?? '');

/** The name to remember a target by, or undefined when the block is not there. */
export function titleOf(board: Pick<Content, 'name' | 'blocks'>, block?: string) {
  if (!block) return line(board.name);
  const b = find(board, block);
  return b && `${line(board.name)} / ${line(b.title)}`;
}
export function cleanRefs(list: unknown): Ref[] {
  const seen = new Set<string>(),
    out: Ref[] = [];
  for (const r of Array.isArray(list) ? list : []) {
    if (!isId(r?.board) || (r.block != null && !isId(r.block)) || seen.has(keyOf(r))) continue;
    seen.add(keyOf(r));
    const title = typeof r.title === 'string' ? line(r.title) : 'Untitled';
    out.push({ board: r.board, ...(r.block != null ? { block: r.block } : {}), title });
  }
  return out;
}
export function setRefs(b: Block, refs: Ref[]) {
  b.refs = cleanRefs(refs);
  if (!b.refs.length) delete b.refs;
}
/** Turns the refs of blocks that were just put on `board`: `to` names the new target, or nothing to leave a ref alone. */
export function repoint(
  board: Pick<Board, 'id' | 'name' | 'blocks'>,
  blocks: Block[],
  to: (r: Ref) => (Target & { title?: string }) | null,
) {
  for (const b of blocks) {
    if (!b.refs) continue;
    const turned = b.refs.map((r) => {
      const t = to(r);
      return t ? { ...t, title: (t.board === board.id && titleOf(board, t.block)) || t.title || r.title } : r;
    });
    setRefs(b, turned);
  }
}

/** Refs as an exported text gives them: those to what is in the text itself name no board. */
export const refsOut = (board: Content & { id?: string; partOf?: string }, b: Block): Ref[] =>
  (b.refs ?? []).map((r) => {
    if (r.board !== board.id || (r.block ? !find(board, r.block) : board.partOf)) return r;
    return { ...r, board: HERE, title: titleOf({ ...board, name: board.partOf ?? board.name }, r.block)! };
  });

/** What a ref leads to now, or null when it is gone. */
export function targetOf(boards: Board[], r: Target): { board: Board; b?: Block } | null {
  const board = boards.find((x) => x.id === r.board),
    b = board && r.block ? find(board, r.block) : undefined;
  return board && (b || !r.block) ? { board, b } : null;
}
/** Every block with a ref to exactly this target. */
export const pointersTo = (boards: Board[], to: Target) =>
  boards.flatMap((board) =>
    board.blocks.filter((b) => b.refs?.some((r) => keyOf(r) === keyOf(to))).map((b) => ({ board, b })),
  );
/** Where a block is, seen from the board `here`. */
export const whereabouts = (here: string, board: Board, b?: Block) =>
  [board.id === here ? 'This board' : b && board.name, b && pathOf(board, b)].filter(Boolean).join(' / ') ||
  'Whole board';
