// The boards that matter to the refs on screen.
import { useMemo } from 'react';
import { projectOf } from '../core/projects';
import { list, S } from '../core/store';
import type { Board, Ref } from '@mindmapper/format';
import { useBoards } from './stored';
import { useBoard } from './ui';

const NONE: Ref[] = [];
/** The open board as it is now, and the others that `refs` lead to. With `back`, also those that point at the open board. */
export function useReach(refs: Ref[] = NONE, back = false): Board[] {
  const board = useBoard(),
    all = useBoards();
  return useMemo(() => {
    const to = new Set(refs.map((r) => r.board)),
      leads = (b: Board) => b.blocks.some((k) => k.refs?.some((r) => r.board === board.id));
    return [board, ...all.filter((b) => b.id !== board.id && (to.has(b.id) || (back && leads(b))))];
  }, [board, all, refs, back]);
}
/** The boards someone writing on the open one is likely to mean: itself, then its project's, then the rest. */
export function near(): Board[] {
  const { board } = S,
    others = list().filter((b) => b.id !== board.id),
    mine = new Set(projectOf(board.id)?.boards.map((b) => b.id));
  return [board, ...others.filter((b) => mine.has(b.id)), ...others.filter((b) => !mine.has(b.id))];
}
