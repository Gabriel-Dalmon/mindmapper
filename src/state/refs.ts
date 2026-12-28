// The boards that matter to the refs on screen. Reading boards from storage is slow, so only those are read,
// and not again while the open board is typed in.
import { useMemo } from 'react';
import { projectOf } from '../core/projects';
import { list, S, some } from '../core/store';
import type { Board, Ref } from '../core/types';
import { useBoard, useUi } from './ui';

const NONE: Ref[] = [];
/** The open board as it is now, and the others that `refs` lead to. With `back`, also those that point at the open board. */
export function useReach(refs: Ref[] = NONE, back = false): Board[] {
  const board = useBoard(),
    { id } = board,
    changed = useUi((s) => s.boards),
    wanted = [...new Set(refs.map((r) => r.board))].join(' ');
  const others = useMemo(() => {
    const to = wanted.split(' '),
      here = `"board":${JSON.stringify(id)}`; // as a stored ref spells it
    return some((x, raw) => x !== id && (to.includes(x) || (back && raw.includes(here))));
  }, [id, wanted, back, changed]); // eslint-disable-line react-hooks/exhaustive-deps -- reads storage
  return useMemo(() => [board, ...others], [board, others]);
}
/** The boards someone writing on the open one is likely to mean: itself, then its project's, then the rest. `project`: only the others in its project. */
export function near(project = false): Board[] {
  const { board } = S,
    mine = new Set(projectOf(board.id)?.boards.map((b) => b.id)),
    others = list().filter((b) => b.id !== board.id),
    close = others.filter((b) => mine.has(b.id));
  return project ? close : [board, ...close, ...others.filter((b) => !mine.has(b.id))];
}
