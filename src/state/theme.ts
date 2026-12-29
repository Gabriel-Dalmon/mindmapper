// Changing the theme of the open board, or of a project.
import { settle } from '@mindmapper/layout';
import { boardsIn, project } from '../core/projects';
import { change, edit, list, S } from '../core/store';
import type { Board, Project, Theme } from '@mindmapper/format';
import { toast, undoToast } from './messages';
import { saveProject } from './projects';

/** The boards a theme holds for. `id` is a project, or null for the open board alone. */
export const boardsOf = (id: string | null, all = list()): Board[] => {
  const p = project(id);
  return p ? boardsIn(p, all).map((b) => (b.id === S.board.id ? S.board : b)) : [S.board];
};
/** Cards may take more room now, on whichever board of the project. */
function makeRoom(p: Project) {
  for (const b of boardsIn(p, list())) {
    const next = structuredClone(b);
    settle(next);
    if (JSON.stringify(next.blocks) !== JSON.stringify(b.blocks)) edit(b.id, settle);
  }
}
interface Step {
  /** Quick changes with the same key undo as one. */
  key?: string;
  /** Sizes may change, not only colours. */
  moves?: boolean;
  /** What to say, with a way back. */
  said?: string;
}
/** Changes the theme of a project, or of the open board when `id` is null. */
export function editTheme(id: string | null, fn: (t: Theme) => void, { key = '', moves, said }: Step = {}) {
  if (id === null) {
    change((b) => {
      fn(b);
      if (moves) settle(b);
    }, key);
    if (said) undoToast(said);
    return;
  }
  const was = project(id);
  if (!was) return;
  const next = structuredClone(was);
  fn(next);
  saveProject(next);
  if (moves) makeRoom(next);
  if (said) toast(said, 'Undo', () => takeBack(was));
}
/** Gives a project the theme it had. */
export function takeBack({ id, kinds, linkStyles }: Project) {
  const now = project(id);
  if (!now) return;
  saveProject({ ...now, kinds, linkStyles });
  makeRoom({ ...now, kinds, linkStyles });
}
/** Makes what one block or link was given the look of all like it: here, or in the whole project. */
export function spread(to: Project | null, fn: (t: Theme) => void, own: (b: Board) => void, said: string) {
  const was = to && structuredClone(to);
  if (to) editTheme(to.id, fn);
  const before = S.board;
  change((b) => {
    if (!to) fn(b);
    own(b);
    settle(b);
  });
  if (to) makeRoom(project(to.id)!);
  toast(said, 'Undo', () => {
    if (was) takeBack(was);
    change((b) => void Object.assign(b, structuredClone(before)));
  });
}
