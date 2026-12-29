// What a person can do with projects.
import { touched } from '../core/backup';
import {
  boardsIn,
  createProject,
  moveBoard,
  project,
  projectOf,
  removeProject,
  saveProject as save,
} from '../core/projects';
import { nameOf } from '../core/layout';
import { moveOut, type How } from '../core/move';
import { startFrom } from '../core/starters';
import { create, get, list, open, S, undo } from '../core/store';
import type { Board, Loose, Project } from '../core/types';
import { boardsChanged, closePanel, openPanel, toast } from './actions';
import { ui, useBoard, useUi, type ProjectPage } from './ui';

const FULL = 'This browser is out of storage, so nothing was saved.';
/** After anything about a project changed. */
export function projectsChanged(ok = true) {
  if (!ok) return toast(FULL);
  touched();
  ui.setState({ looks: ui.getState().looks + 1 }); // it may say how a kind looks
  boardsChanged();
}
export function saveProject(p: Project) {
  projectsChanged(save(p));
}
/** The project on screen: the one whose map is open, or else the open board's. */
export const currentProject = () => {
  const { atlas } = ui.getState();
  return (atlas ? project(atlas) : projectOf(S.board.id)) ?? null;
};
export function useProject(): Project | null {
  useBoard();
  useUi((s) => s.boards);
  useUi((s) => s.atlas);
  return currentProject();
}

export function openAtlas(id: string, list: false | ProjectPage = false) {
  if (!project(id)) return toast('That project is not in this browser.');
  ui.setState({ atlas: id, list, panel: null, task: null, toast: null });
}
/** What the project's map can do for a panel over it. */
export const map: { tidy?: () => void } = {};
export const closeAtlas = () => ui.setState({ atlas: null, panel: null });
/** Opens a board from anywhere, the one behind the project's map included. */
export function showBoard(id: string) {
  if (id !== S.board.id && !open(id)) return false;
  closeAtlas();
  return true;
}
/** A new board belongs where the person is: in the project on screen, if there is one. */
export function startBoard(data: Loose, into: string | null = currentProject()?.id ?? null, as?: string) {
  const id = create(data, as);
  ui.setState({ atlas: null });
  if (into) {
    moveBoard(id, into);
    projectsChanged();
  }
  return id;
}
export function newProject() {
  const { atlas } = ui.getState(),
    loose = !atlas && !projectOf(S.board.id);
  const id = createProject('New project', loose ? [S.board.id] : []);
  projectsChanged(!!id);
  if (id) openPanel({ name: 'project', id, focus: true });
}
/** The project once more, with copies of all its boards. What leads from one to another leads between the copies. */
export function duplicateProject(p: Project) {
  const boards = boardsIn(p, list()),
    did = startFrom({
      ...p,
      name: p.name + ' copy',
      content: boards,
      boards: p.boards.filter((m) => boards.some((b) => b.id === m.id)),
    });
  if (!did) return toast(FULL);
  projectsChanged();
  openAtlas(did.id);
  toast(`${p.name} duplicated`);
}
export function putIn(board: string, to: string | null) {
  moveBoard(board, to);
  projectsChanged();
}
export function deleteProject(p: Project) {
  const back = removeProject(p);
  if (ui.getState().atlas === p.id) closeAtlas();
  else closePanel();
  projectsChanged();
  toast(`${p.name} deleted. Its boards are still here.`, 'Undo', () => {
    back();
    projectsChanged();
  });
}
/** Moves a block of the open board to another one. A new board joins the project on screen. */
/** `ids` holds none that is inside another of them. */
export function sendBlocks(ids: string[], target: Board, how: How, fresh = false) {
  const from = S.board,
    title = ids.length > 1 ? `${ids.length} blocks` : nameOf(from, ids[0]),
    into = fresh ? projectOf(from.id)?.id : undefined;
  const did = moveOut(ids, target, how);
  if (!did) return toast(FULL);
  const after = S.board,
    leave = into && moveBoard(target.id, into);
  ui.setState({ panel: null, task: null, sel: how.stay && ids.length === 1 ? ids[0] : null });
  projectsChanged();
  toast(`${title} moved to ${fresh ? 'a new board' : target.name}`, 'Undo', () => {
    // both sides go back together, or not at all
    if (S.board !== after || did.entries.some((e) => get(e.key) !== e.raw))
      return toast('The boards have changed since, so this cannot be undone.');
    if (leave) leave();
    const ok = did.back();
    undo();
    projectsChanged(ok);
  });
}
