// How two blocks connect: the fewest steps over links, pointers on the board, and in and out of blocks.
import { find, kidsOf } from './tree.ts';
import type { Content } from './types.ts';

export interface Leg {
  id: string;
  /** How it is reached from the one before. '' for the start. */
  how: string;
  /** The link taken, if it was one. */
  link?: string;
}
/** `arrows`: one-way links are followed only the way they point. Null when there is no way. */
export function pathBetween(board: Content, from: string, to: string, arrows = false): Leg[] | null {
  if (!find(board, from) || !find(board, to)) return null;
  const came = new Map<string, Leg & { prev: string | null }>([[from, { id: from, how: '', prev: null }]]),
    queue = [from];
  for (const at of queue) {
    if (at === to) break;
    const step = (id: string, how: string, link?: string) => {
      if (came.has(id) || !find(board, id)) return;
      came.set(id, { id, how, link, prev: at });
      queue.push(id);
    };
    for (const l of board.links) {
      if (l.from === at) step(l.to, l.label || (l.dir === '--' ? 'linked' : 'leads to'), l.id);
      else if (l.to === at && (!arrows || l.dir !== '->'))
        step(l.from, l.dir === '->' ? `${l.label || 'leads'} (from there)` : l.label || 'linked', l.id);
    }
    for (const r of find(board, at)!.refs ?? [])
      if (r.block && (r.board === (board as { id?: string }).id || r.board === 'this')) step(r.block, 'points to');
    if (!arrows)
      for (const b of board.blocks)
        if (b.refs?.some((r) => r.block === at && r.board === (board as { id?: string }).id))
          step(b.id, 'pointed to by');
    const up = find(board, at)!.parent;
    if (up) step(up, 'inside');
    for (const k of kidsOf(board, at)) step(k.id, 'contains');
  }
  if (!came.has(to)) return null;
  const out: Leg[] = [];
  for (let id: string | null = to; id;) {
    const { prev, ...leg }: Leg & { prev: string | null } = came.get(id)!;
    out.unshift(leg);
    id = prev;
  }
  return out;
}
