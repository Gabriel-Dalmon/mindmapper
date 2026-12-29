// One edit on several boards at once, undone as one.
import { settle } from '@mindmapper/layout';
import { edit } from '../core/store';
import type { Board } from '@mindmapper/format';

/** Puts these boards back as they are now, whatever happens to them. */
export const wayBack = (boards: Board[]) => () => {
  for (const was of boards)
    edit(was.id, (b) => {
      for (const k of Object.keys(b)) if (!(k in was)) delete (b as Partial<Board>)[k as keyof Board];
      Object.assign(b, structuredClone(was));
    });
};
/** Edits each of them, and makes room for cards that grew. Returns a way back. */
export function editAll(boards: Board[], fn: (b: Board) => void) {
  const back = wayBack([...boards]);
  for (const { id } of boards)
    edit(id, (b) => {
      fn(b);
      settle(b);
    });
  return back;
}
