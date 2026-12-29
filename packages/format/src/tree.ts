// Finding blocks on a board, and what is inside what.
import type { Block, Content } from './types.ts';

export const kidsOf = (board: Pick<Content, 'blocks'>, id: string | null) =>
  board.blocks.filter((b) => (b.parent || null) === (id || null));
export const find = (board: Pick<Content, 'blocks'>, id: string | null | undefined): Block | undefined =>
  board.blocks.find((b) => b.id === id);
export const nameOf = (board: Pick<Content, 'blocks'>, id: string | null) => find(board, id)?.title || 'Untitled';
/** The names of everything a block sits in, outermost first. */
export function pathOf(board: Pick<Content, 'blocks'>, b: Block) {
  const p: string[] = [];
  for (let x = find(board, b.parent); x; x = find(board, x.parent)) p.unshift(x.title || 'Untitled');
  return p.join(' / ');
}
/** For ids that are known to be on the board. */
export function must(board: Pick<Content, 'blocks'>, id: string): Block {
  const b = find(board, id);
  if (!b) throw new Error(`No block ${id}`);
  return b;
}
export function within(board: Pick<Content, 'blocks'>, id: string, ancestor: string) {
  // is id the ancestor itself or inside it?
  for (let b = find(board, id); b; b = find(board, b.parent)) if (b.id === ancestor) return true;
  return false;
}

/** Blocks by what they are in, null for the board itself. Each group keeps their order. */
export function byParent(blocks: Block[]) {
  const groups = new Map<string | null, Block[]>();
  for (const b of blocks) {
    const p = b.parent || null,
      g = groups.get(p);
    if (g) g.push(b);
    else groups.set(p, [b]);
  }
  return groups;
}
// The nearest subgraph a block lives in, or null for the board itself.
export function rootOf(board: Pick<Content, 'blocks'>, id: string) {
  for (let b = find(board, find(board, id)?.parent); b; b = find(board, b.parent)) if (b.graph) return b.id;
  return null;
}
/** What walking into a block leads to: the entrances of a subgraph that has some, or else all that is directly inside. */
export function waysInto(board: Pick<Content, 'blocks'>, b: Block) {
  const doors = b.graph ? board.blocks.filter((k) => k.entrance && rootOf(board, k.id) === b.id) : [];
  return doors.length ? doors : kidsOf(board, b.id);
}
