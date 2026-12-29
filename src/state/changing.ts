// One edit on several boards at once, undone as one.
import { settle } from '@mindmapper/layout';
import { edit } from '../core/store';
import type { Board } from '@mindmapper/format';

/** Edits each of them, and makes room for cards that grew. Returns a way back. */
export function editAll(boards: Board[], fn: (b: Board) => void) {
  const was = boards.map((b) => structuredClone(b));
  for (const b of was)
    edit(b.id, (x) => {
      fn(x);
      settle(x);
    });
  return () => {
    for (const b of was) edit(b.id, (x) => void Object.assign(x, b));
  };
}
