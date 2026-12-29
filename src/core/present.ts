// The blocks to show one after another, in an order of their own. Kept beside the board, like where it was last looked at.
import { get, put } from './storage';
import { kidsOf } from './layout';
import type { Block, Board, Content } from './types';

const KEY = 'blockplan.show.';
/** Every block as the outline has them: each followed by what is inside it. */
export const inOrder = (board: Pick<Content, 'blocks'>, parent: string | null = null): Block[] =>
  kidsOf(board, parent).flatMap((b) => [b, ...inOrder(board, b.id)]);
export interface Plan {
  order: string[];
  off: string[];
}
/** What was chosen last time, with blocks made since then at the end. */
export function readPlan(board: Board): Plan {
  let kept: Partial<Plan> = {};
  try {
    kept = JSON.parse(get(KEY + board.id) ?? '{}') ?? {};
  } catch {}
  const all = inOrder(board).map((b) => b.id),
    list = (x: unknown) => [...new Set(Array.isArray(x) ? x.filter((id: string) => all.includes(id)) : [])] as string[],
    order = list(kept.order);
  return { order: [...order, ...all.filter((id) => !order.includes(id))], off: list(kept.off) };
}
export const savePlan = (board: string, plan: Plan) => put(KEY + board, JSON.stringify(plan));
