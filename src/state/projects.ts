// What a person can do with projects.
import { touched } from '../core/backup';
import { createProject, moveBoard, project, projectOf, removeProject, saveProject as save } from '../core/projects';
import { nameOf } from '../core/layout';
import { moveOut, type How } from '../core/move';
import { create, get, open, S, undo } from '../core/store';
import type { Board, Loose, Project } from '../core/types';
import { boardsChanged, closePanel, openPanel, toast } from './actions';
import { ui, useBoard, useUi, type ProjectPage } from './ui';

const FULL = 'There is not enough storage in this browser, so that was not saved.';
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
  ui.setState({ atlas: id, list, panel: null, linking: null, toast: null });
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
export function sendBlock(id: string, target: Board, how: How, fresh = false) {
  const from = S.board,
    title = nameOf(from, id),
    into = fresh ? projectOf(from.id)?.id : undefined;
  const did = moveOut(id, target, how);
  if (!did) return toast(FULL);
  const after = S.board,
    leave = into && moveBoard(target.id, into);
  ui.setState({ panel: null, sel: how.stay ? id : null });
  projectsChanged();
  toast(`${title} moved to ${fresh ? 'a new board' : target.name}`, 'Undo', () => {
    // both sides go back together, or not at all
    if (S.board !== after || did.entries.some((e) => get(e.key) !== e.raw))
      return toast('The boards were changed since, so this can no longer be undone.');
    if (leave) leave();
    const ok = did.back();
    undo();
    projectsChanged(ok);
  });
}
