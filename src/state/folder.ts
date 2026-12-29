// Keeps a project and a folder the same: each board and its file, and what belongs to the project as a whole. No file is
// ever deleted, and no board either: whichever of the two goes, the other stays.
import {
  FOLDER_FILE,
  folderOf,
  folderText,
  mergeFolder,
  onlyBoard,
  plainText,
  readFolder,
  type Folder,
  type Project,
} from '@mindmapper/format';
import { boardFiles, projectFolders, textOf, type BoardFile, type ProjectFolder } from '../core/boardfiles';
import { boardsIn, cleanProject, leaveToProject, moveBoard, project, projectOf, saveProject } from '../core/projects';
import { makeId } from '../core/storage';
import { add, boardOf, edit, list, S } from '../core/store';
import { wayBack } from './changing';
import { askFor, inTurn, isAllowed, isNewer, meet, pause, picked, pickers, REMEMBER, writeText } from './filed';
import type { Filed, Kept } from './filed';
import { named } from './files';
import { readPictures, writePictures } from './folderpictures';
import { closePanel, plural, toast } from './messages';
import { currentProject, openAtlas } from './projects';
import { ui } from './ui';

/** A file in the folder. `calm`: it was the same twice, so no other program is in the middle of writing it. */
interface Seen {
  handle: FileSystemFileHandle;
  at: number;
  size: number;
  text: string;
  calm: boolean;
}
type Files = Map<string, Seen>;
/** What was last seen in each folder, so that only files that changed are read again. */
const before = new Map<string, Files>();
async function lookIn(dir: FileSystemDirectoryHandle, was?: Files): Promise<Files> {
  const files: Files = new Map();
  for await (const handle of dir.values()) {
    if (handle.kind !== 'file' || !/^[^.].*\.(md|json)$/i.test(handle.name)) continue;
    try {
      const { name } = handle,
        file = await handle.getFile(),
        old = was?.get(name),
        [at, size] = [file.lastModified, file.size];
      if (size > 5e6) continue; // no board is that large
      if (old?.at === at && old.size === size) files.set(name, old);
      else files.set(name, { handle, at, size, text: plainText(await file.text()), calm: false });
    } catch {} // gone in the meantime
  }
  return files;
}
async function look({ project: id, handle }: ProjectFolder) {
  let files = await lookIn(handle, before.get(id));
  const fresh = [...files.values()].filter((f) => !f.calm);
  if (fresh.length) {
    await pause(300);
    files = await lookIn(handle, files);
    for (const f of files.values()) if (fresh.includes(f)) f.calm = true;
  }
  before.set(id, files);
  return files;
}
const boardNames = (files: Files) => [...files.keys()].filter((n) => n !== FOLDER_FILE);
const freeName = (name: string, files: Files) => {
  const taken = new Set([...files.keys()].map((n) => n.toLowerCase()));
  for (let i = 1; ; i++) {
    const file = `${named(name)}${i > 1 ? '-' + i : ''}.md`;
    if (!taken.has(file.toLowerCase())) return file;
  }
};

/** What the project's own file says, taken into the project. Boards do not count as changed by a theme that came along. */
async function takeProject(folder: ProjectFolder, p: Project, now: Folder, recs: BoardFile[]) {
  const old = recs.filter((f) => boardOf(f.board) && !isNewer(f)),
    merged = mergeFolder(p, readFolder(folder.text), now);
  if (JSON.stringify(merged) === JSON.stringify(p)) return;
  saveProject(merged);
  for (const { id } of boardsIn(merged, list())) {
    const b = boardOf(id)!;
    if (b.kinds || b.linkStyles) edit(id, leaveToProject);
  }
  for (const f of old) {
    f.made = textOf(boardOf(f.board)!, f);
    await boardFiles.put(f);
  }
}
/** Makes a board of a file that has none yet. */
function adopt(name: string, text: string, p: Project, map: Folder | null) {
  const inc = onlyBoard(text),
    entry = map?.boards.find((b) => b.file === name),
    here = entry && boardOf(entry.id);
  if (here && !projectOf(here.id)) {
    moveBoard(here.id, p.id);
    return { id: here.id, known: true };
  }
  if (!inc) return null;
  const id = add(inc, entry && !here ? entry.id : makeId());
  moveBoard(id, p.id);
  if (entry?.x !== undefined) {
    const now = project(p.id)!;
    saveProject({ ...now, boards: now.boards.map((b) => (b.id === id ? { id, x: entry.x, y: entry.y } : b)) });
  }
  edit(id, leaveToProject);
  return { id, known: false };
}

const show = (id: string, kept: Kept | null) => {
  if (currentProject()?.id === id) ui.setState({ folder: kept });
};
export const syncFolder = (id: string) =>
  inTurn(async () => {
    const folder = await projectFolders.get(id),
      p = project(id);
    if (!folder || !p) return show(id, null);
    const stands = (state: Kept['state'], files = new Map<string, Filed>(), left: Kept['left'] = []) =>
      show(id, { project: id, name: folder.handle.name, state, files, left });
    try {
      if (!(await isAllowed(folder.handle))) return stands('asleep');
      await bringTogether(folder, p, stands);
    } catch {
      stands('lost');
    }
  });
async function settle(f: BoardFile, file: Seen | undefined): ReturnType<typeof meet> {
  if (!file) return { state: 'lost' };
  return file.calm ? meet(f, file.text).catch(() => ({ state: 'lost' })) : null;
}
async function bringTogether(
  folder: ProjectFolder,
  p: Project,
  stands: (state: Kept['state'], files: Map<string, Filed>, left: Kept['left']) => void,
) {
  const { id } = p,
    files = await look(folder),
    mapFile = files.get(FOLDER_FILE),
    map = mapFile ? readFolder(mapFile.text) : null,
    left = new Set(folder.left.filter((n) => files.has(n)));
  let recs = (await boardFiles.all()).filter((f) => f.folder === id);

  const mine = () => folderOf(project(id)!, new Map(recs.map((f) => [f.board, f.handle.name])));
  if (mapFile?.calm && map && mapFile.text !== folder.text) {
    const newer = folderText(mine()) !== folder.made;
    await takeProject(folder, p, map, recs);
    folder.text = mapFile.text;
    if (!newer) folder.made = folderText(mine());
  }
  // boards that have gone, or are in another project now
  const inside = new Set(boardsIn(project(id)!, list()).map((b) => b.id));
  for (const f of recs.filter((f) => !inside.has(f.board))) {
    left.add(f.handle.name);
    await boardFiles.drop(f.board);
  }
  recs = recs.filter((f) => inside.has(f.board));
  const used = new Set(recs.map((f) => f.handle.name)),
    link = async (board: string, name: string) => {
      const f: BoardFile = { board, folder: id, handle: files.get(name)!.handle, text: '', made: '' };
      left.delete(name);
      used.add(name);
      await boardFiles.put(f);
      recs.push(f);
      return f;
    },
    unused = () => boardNames(files).filter((n) => !used.has(n));

  // renamed by another program
  for (const f of recs.filter((f) => !files.has(f.handle.name))) {
    const name = unused().find((n) => files.get(n)!.text === f.text);
    if (!name) continue;
    used.add(name);
    f.handle = files.get(name)!.handle;
    await boardFiles.put(f);
  }
  // boards without a file yet
  for (const board of inside) {
    if (recs.some((f) => f.board === board)) continue;
    const known = map?.boards.find((b) => b.id === board)?.file;
    if (known && unused().includes(known)) await link(board, known);
    else {
      const { name: title, blocks, inbox } = boardOf(board)!;
      if (!blocks.length && !inbox.length) continue; // it hardly has a name yet
      const name = freeName(title, files),
        handle = await folder.handle.getFileHandle(name, { create: true });
      files.set(name, { handle, at: 0, size: 0, text: '', calm: true });
      await link(board, name);
    }
  }
  // files without a board yet, in the order of the project
  const order = new Map(map?.boards.map((b, i) => [b.file, i])),
    place = (n: string) => order.get(n) ?? order.size,
    added: string[] = [];
  for (const name of unused().sort((a, b) => place(a) - place(b) || a.localeCompare(b))) {
    const { text, calm } = files.get(name)!;
    if (left.has(name) || !calm) continue;
    const got = adopt(name, text, p, map);
    if (!got) continue;
    const f = await link(got.id, name);
    if (got.known) continue;
    added.push(boardOf(got.id)!.name);
    Object.assign(f, { text, made: textOf(boardOf(got.id)!, f) });
    await boardFiles.put(f);
  }

  // The project's own file goes first, so that whoever finds a new board there can know its id.
  const now = mine(),
    made = folderText(now);
  if (!mapFile || (mapFile.calm && made !== folder.made)) {
    const others = map?.boards.filter((b) => left.has(b.file) && !now.boards.some((m) => m.id === b.id)) ?? [],
      text = folderText({ ...now, boards: [...now.boards, ...others] });
    if (text !== mapFile?.text) await writeText(await folder.handle.getFileHandle(FOLDER_FILE, { create: true }), text);
    Object.assign(folder, { text, made });
  }
  await projectFolders.put({ ...folder, left: [...left] });
  const boards = () => recs.map((f) => boardOf(f.board)!);
  await writePictures(folder.handle, boards()); // before the boards that name them

  const all = new Map<string, Filed>(),
    was = ui.getState().folder?.files,
    taken: string[] = [],
    were = new Map(boards().map((b) => [b.id, b]));
  for (const f of recs) {
    const { name } = f.handle,
      file = files.get(name),
      got = await settle(f, file);
    if (got?.taken) taken.push(f.board);
    all.set(f.board, { name, folder: id, state: got?.state ?? was?.get(f.board)?.state ?? 'same' });
  }
  await readPictures(folder.handle, boards());
  if (taken.length) {
    const what = taken.length > 1 ? plural(taken.length, 'board') : boardOf(taken[0])!.name;
    toast(`${what} updated from ${folder.handle.name}`, 'Undo', wayBack(taken.map((b) => were.get(b)!)));
  } else if (added.length && currentProject()?.id === id)
    toast(`${added.length > 1 ? plural(added.length, 'board') : added[0]} added from ${folder.handle.name}`);
  stands(
    'same',
    all,
    unused().map((name) => ({ name, board: !!onlyBoard(files.get(name)!.text) })),
  );
}

/* What a person can do about it */
const pick = () => picked(() => pickers.showDirectoryPicker!({ mode: 'readwrite' }));
/** The project that is kept in this folder already. */
async function holder(handle: FileSystemDirectoryHandle) {
  for (const f of await projectFolders.all()) {
    const p = project(f.project);
    if (p && (await f.handle.isSameEntry(handle).catch(() => false))) return p;
  }
  return null;
}
async function remember(folder: ProjectFolder) {
  before.delete(folder.project);
  try {
    await projectFolders.put(folder);
    return true;
  } catch {
    toast(REMEMBER);
    return false;
  }
}
const UNREADABLE = 'This folder cannot be read.';
export async function keepInFolder(id: string) {
  const handle = await pick();
  if (!handle) return;
  const other = await holder(handle);
  if (other && other.id !== id) return toast(`${other.name} is kept in this folder. Choose another.`);
  const files = await lookIn(handle).catch(() => null);
  if (!files) return toast(UNREADABLE);
  const map = readFolder(files.get(FOLDER_FILE)?.text ?? '');
  if (map && map.id !== id) return toast(`This folder holds the project ${map.name}. Choose another.`);
  // what was in it before is left alone
  if (!(await remember({ project: id, handle, text: '', made: '', left: map ? [] : boardNames(files) }))) return;
  if (currentProject()?.id !== id) openAtlas(id);
  await wakeFolder(id);
  if (ui.getState().folder?.state === 'same') toast(`Kept in ${handle.name}`);
}
export async function openFolder() {
  const handle = await pick();
  if (!handle) return;
  const here = await holder(handle);
  if (here) {
    openAtlas(here.id);
    return wakeFolder(here.id);
  }
  const files = await lookIn(handle).catch(() => null);
  if (!files) return toast(UNREADABLE);
  const map = readFolder(files.get(FOLDER_FILE)?.text ?? '');
  if (!map && !boardNames(files).some((n) => onlyBoard(files.get(n)!.text)))
    return toast('There are no boards in this folder.');
  const id = map?.id ?? makeId(),
    known = await projectFolders.get(id);
  if (known && project(id)) return toast(`${project(id)!.name} is kept in ${known.handle.name} already.`);
  if (!project(id)) saveProject(cleanProject({ ...(map ?? { name: handle.name }), boards: [] }, id));
  if (!(await remember({ project: id, handle, text: '', made: '', left: [] }))) return;
  closePanel();
  await wakeFolder(id); // before its map is drawn, so that all of it is in sight
  openAtlas(id);
  await syncFolder(id);
}
export async function wakeFolder(id: string) {
  const f = await projectFolders.get(id);
  if (f) await askFor(f.handle);
  await syncFolder(id);
}
/** The files stay as they are. */
export async function leaveFolder(id: string) {
  const f = await projectFolders.get(id);
  await inTurn(async () => {
    await projectFolders.drop(id).catch(() => {});
    for (const r of await boardFiles.all()) if (r.folder === id) await boardFiles.drop(r.board).catch(() => {});
  });
  if (projectOf(S.board.id)?.id === id) ui.setState({ filed: null });
  await syncFolder(id);
  if (f) toast(`The files in ${f.handle.name} stay as they are`);
}
/** Makes a file a board of the project after all. */
export async function takeIn(id: string, name: string) {
  await inTurn(async () => {
    const f = await projectFolders.get(id);
    if (f) await projectFolders.put({ ...f, left: f.left.filter((n) => n !== name) });
  });
  await syncFolder(id);
}
/** Writes the file of a board once more after it was deleted. */
export async function writeAgain(board: string) {
  await inTurn(async () => {
    const f = await boardFiles.get(board),
      folder = f?.folder && (await projectFolders.get(f.folder));
    if (!f || !folder) return;
    const handle = await folder.handle.getFileHandle(f.handle.name, { create: true });
    await boardFiles.put({ ...f, handle, text: '', made: '' });
  }).catch(() => {});
  const home = projectOf(board);
  if (home) await syncFolder(home.id);
}
