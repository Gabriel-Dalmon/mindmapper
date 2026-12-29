// What the map shows now: where every block is and how every link runs. Worked out once per state of the board.
import { edges } from '../core/edges';
import { layout } from '../core/layout';
import { S } from '../core/store';
import { tinted } from '../core/tint';
import type { Board, Edge, RectMap } from '../core/types';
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
}
let last: Scene | null = null;
function current(): Scene {
  const { root, looks, tint } = ui.getState(),
    from = S.board;
  if (last?.from !== from || last.root !== root || last.looks !== looks || last.tint !== tint) {
    const board = tinted(from, tint);
    last = { from, root, looks, tint, board, map: layout(board, root) };
  }
  return last;
}
export const scene = (): RectMap => current().map;
export function sceneLinks(): Edge[] {
  const now = current();
  return (now.links ??= edges(now.board, now.map, now.root));
}
