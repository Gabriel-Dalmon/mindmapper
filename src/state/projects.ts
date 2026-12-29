// What a person can do with projects.
import { get } from '../core/storage';
import {
  atlas,
  boardsIn,
  createProject,
  moveBoard,
  project,
  projectOf,
  removeProject,
  saveProject as save,
} from '../core/projects';
import { arrange } from '../core/spacing';
import { layout } from '../core/layout';
import { nameOf } from '../core/tree';
import { moveOut, type How } from '../core/move';
import { startFrom } from '../core/starters';
import { create, list, open, S, undo } from '../core/store';
import { fitAtlas } from '../map/atlasCamera';
import type { Board, Content, Loose, Project } from '../core/types';
import { closePanel, openPanel, toast } from './messages';
import { useStored } from './stored';
import { ui, useBoard, useUi, type ProjectPage } from './ui';

const FULL = 'This browser is out of storage, so nothing was saved.';
/** Says so when storage refused. */
export const saved = (ok: boolean) => {
  if (!ok) toast(FULL);
  return ok;
};
export const saveProject = (p: Project) => saved(save(p));
/** The project on screen: the one whose map is open, or else the open board's. */
export const currentProject = () => {
  const { atlas } = ui.getState();
  return (atlas ? project(atlas) : projectOf(S.board.id)) ?? null;
};
export function useProject(): Project | null {
  useBoard();
  useUi((s) => s.atlas);
  return useStored(currentProject);
}

export function openAtlas(id: string, list: false | ProjectPage = false) {
  if (!project(id)) return toast('That project is not in this browser.');
  ui.setState({ atlas: id, list, panel: null, task: null, toast: null });
}
/** Keeps where every card of the project's map stands now, so that moving one never moves those that had no place of their own yet. */
export function placeCards(
  p: Project,
  { blocks }: Content,
  said: string,
  moved?: { id: string; dx: number; dy: number },
) {
  const boards = p.boards.map((m) => {
    const b = blocks.find((k) => k.id === m.id),
      { dx, dy } = moved?.id === m.id ? moved : { dx: 0, dy: 0 };
    return b ? { ...m, x: Math.round(b.x + dx), y: Math.round(b.y + dy) } : m;
  });
  saveProject({ ...p, boards });
  toast(said, 'Undo', () => saveProject({ ...(project(p.id) ?? p), boards: p.boards }));
}
export function tidyAtlas(p: Project) {
  const content = atlas(p, list());
  arrange(content, null);
  placeCards(p, content, 'Arranged');
  fitAtlas(layout(content));
}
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
  if (into) moveBoard(id, into);
  return id;
}
export function newProject() {
  const { atlas } = ui.getState(),
    loose = !atlas && !projectOf(S.board.id);
  const id = createProject('New project', loose ? [S.board.id] : []);
  if (id) openPanel({ name: 'project', id, focus: true });
  else toast(FULL);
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
  openAtlas(did.id);
  toast(`${p.name} duplicated`);
}
export function deleteProject(p: Project) {
  const back = removeProject(p);
  if (ui.getState().atlas === p.id) closeAtlas();
  else closePanel();
  toast(`${p.name} deleted. Its boards are still here.`, 'Undo', back);
}
/** Moves blocks of the open board to another one. A new board joins the project on screen. `ids` holds none that is inside another of them. */
export function sendBlocks(ids: string[], target: Board, how: How, fresh = false) {
  const from = S.board,
    title = ids.length > 1 ? `${ids.length} blocks` : nameOf(from, ids[0]),
    into = fresh ? projectOf(from.id)?.id : undefined;
  const did = moveOut(ids, target, how);
  if (!did) return toast(FULL);
  const after = S.board,
    leave = into ? moveBoard(target.id, into) : null;
  ui.setState({ panel: null, task: null, sel: how.stay && ids.length === 1 ? ids[0] : null });
  toast(`${title} moved to ${fresh ? 'a new board' : target.name}`, 'Undo', () => {
    // both sides go back together, or not at all
    if (S.board !== after || did.entries.some((e) => get(e.key) !== e.raw))
      return toast('The boards have changed since, so this cannot be undone.');
    leave?.();
    const ok = did.back();
    undo();
    saved(ok);
  });
}
