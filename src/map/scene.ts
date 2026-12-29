// What the map shows now: where every block is and how every link runs. Worked out once per state of the board.
import { edges, layout, type Edge, type RectMap } from '@mindmapper/layout';
import { S } from '../core/store';
import { tinted } from '../core/tint';
import type { Board } from '@mindmapper/format';
import { ui } from '../state/ui';

interface Scene {
  /** What it was made of. */
  from: Board;
  root: string | null;
  looks: number;
  tint: string | null;
  /** The board in the colours it is drawn in. */
  board: Board;
  map: RectMap;
  links?: Edge[];
  /** The links as they last were, to take over. */
  before?: Edge[];
}
/** Whether two boards size their cards by the same rules. */
const alike = (a: Board, b: Board) => a.id === b.id && a.detail === b.detail && a.kinds === b.kinds;
let last: Scene | null = null;
function current(): Scene {
  const { root, looks, tint } = ui.getState(),
    from = S.board;
  if (last?.from !== from || last.root !== root || last.looks !== looks || last.tint !== tint) {
    const board = tinted(from, tint),
      // what did not change since is taken over
      was = last?.root === root && last.looks === looks && alike(last.from, from) ? last : undefined;
    last = { from, root, looks, tint, board, map: layout(board, root, was?.map), before: was?.links ?? was?.before };
  }
  return last;
}
export const scene = (): RectMap => current().map;
export function sceneLinks(): Edge[] {
  const now = current();
  return (now.links ??= edges(now.board, now.map, now.root, undefined, now.before));
}
