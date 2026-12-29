// Keeps a project and a folder the same: each board and its file, and what belongs to the project as a whole. Whichever
// of a board and its file goes, the other stays. Files are deleted only when a person asks for it,
// or renames a board whose file the app named.
import {
  FOLDER_FILE,
  folderOf,
  folderText,
  mergeBoards,
  mergeFolder,
  onlyBoard,
  plainText,
  readBoard,
  readFolder,
  type Clash,
  type Folder,
  type Project,
} from '@mindmapper/format';
import { boardFiles, projectFolders, textOf, type BoardFile, type ProjectFolder } from '../core/boardfiles';
import { boardsIn, cleanProject, leaveToProject, moveBoard, project, projectOf, saveProject } from '../core/projects';
import { makeId } from '../core/storage';
import { add, boardOf, edit, list, S } from '../core/store';
import { wayBack } from './changing';
import {
  askFor,
  inTurn,
  isAllowed,
  isNewer,
  meet,
  pause,
  picked,
  pickers,
  putMerged,
  readFile,
  REMEMBER,
  whatFileSays,
  writeText,
  type Choice,
  type Filed,
  type Kept,
  type Met,
} from './filed';
import { named } from './files';
import {
  changedPictures,
  readPictures,
  removePictures,
  unusedPictures,
  withPictures,
  writePictures,
} from './folderpictures';
import { closePanel, openPanel, plural, toast } from './messages';
import { currentProject, openAtlas } from './projects';
import { ui } from './ui';

/** A file in the folder. `calm`: it was the same twice, so no other program is in the middle of writing it. */
interface Seen {
  handle: FileSystemFileHandle;
  at: number;
  size: number;
  text: string;
  calm: boolean;
  /** The text with every picture under its id, once all it names were found. */
  says?: string;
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
/** `own`: the file that is to be renamed, whose name is free for it. */
const freeName = (name: string, files: Files, own?: string) => {
  const taken = new Set([...files.keys()].filter((n) => n !== own).map((n) => n.toLowerCase()));
  for (let i = 1; ; i++) {
    const file = `${named(name)}${i > 1 ? '-' + i : ''}.md`;
    if (!taken.has(file.toLowerCase())) return file;
  }
};

/** Whether someone is at this moment typing the name of the board. */
const isNaming = (board: string) => board === S.board.id && ui.getState().panel?.name === 'boards';
/**
 * Has a file that the app named follow a board that was renamed here. The folder can only be asked for a new file, so
 * the old one is still there after this. Gives its name, or null when nothing was to be done.
 */
async function follow(folder: ProjectFolder, f: BoardFile, files: Files) {
  const { name: old } = f.handle,
    file = files.get(old),
    { name } = boardOf(f.board)!;
  if (!f.named || f.named === name || !file?.calm || isNaming(f.board)) return null;
  const to = freeName(name, files, old);
  // the same in capitals and small letters is one file on many devices
  if (to.toLowerCase() === old.toLowerCase()) return null;
  // when it was renamed in the file as well, that comes first
  if (file.text !== f.text && readBoard(file.text)?.name !== readBoard(f.text)?.name) return null;
  const handle = await folder.handle.getFileHandle(to, { create: true });
  if ((await handle.getFile()).size) return null; // it has just come
  await writeText(handle, file.text);
  files.set(to, { ...file, handle, at: 0 });
  f.once = [...new Set([...(f.once ?? []), old])];
  f.handle = handle;
  f.named = name;
  await boardFiles.put(f);
  return old;
}

/** What the project's own file says, taken into the project. Boards do not count as changed by a theme that came along. */
async function takeProject(folder: ProjectFolder, p: Project, now: Folder, recs: BoardFile[]) {
  const old = recs.filter((f) => boardOf(f.board) && !isNewer(f)),
    { project: merged, over } = mergeFolder(p, readFolder(folder.text), now);
  if (JSON.stringify(merged) === JSON.stringify(p)) return [];
  saveProject(merged);
  for (const { id } of boardsIn(merged, list())) {
    const b = boardOf(id)!;
    if (b.kinds || b.linkStyles) edit(id, leaveToProject);
  }
  for (const f of old) {
    f.made = textOf(boardOf(f.board)!, f);
    await boardFiles.put(f);
  }
  return over;
}
/** Makes a board of a file that has none yet. */
function adopt(name: string, says: string, p: Project, map: Folder | null) {
  const inc = onlyBoard(says),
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
type Found = Pick<Kept, 'files' | 'left' | 'copies' | 'unused'>;
const NOTHING: Found = { files: new Map(), left: [], copies: [], unused: [] };
/** What a person chose for one board. */
interface Chosen {
  board: string;
  choice: Choice;
}
export const chooseIn = (id: string, board: string, choice: Choice) => syncFolder(id, { board, choice });
export const syncFolder = (id: string, chosen?: Chosen) =>
  inTurn(async () => {
    const folder = await projectFolders.get(id),
      p = project(id);
    if (!folder || !p) return show(id, null);
    const stands = (state: Kept['state'], found = NOTHING) =>
      show(id, { project: id, name: folder.handle.name, state, ...found });
    try {
      if (!(await isAllowed(folder.handle))) return stands('asleep');
      stands('same', await bringTogether(folder, p, chosen));
    } catch {
      stands('lost');
    }
  });
/** A file's text with the images it names brought in. */
async function saysOf(folder: ProjectFolder, file: Seen) {
  if (file.says !== undefined) return { says: file.says, missing: [] };
  const got = await withPictures(folder.handle, file.text);
  if (!got.missing.length) file.says = got.says;
  return got;
}
async function settle(
  folder: ProjectFolder,
  f: BoardFile,
  file: Seen | undefined,
  choice?: Choice,
): Promise<Met | null> {
  if (!file) return { state: 'lost' };
  if (!file.calm) return null;
  try {
    if (file.text === f.text) return await meet(f, file.text);
    const { says, missing } = await saysOf(folder, file);
    if (missing.length && !choice?.without) return { state: 'picture', wants: missing[0] };
    return await meet(f, file.text, says, choice);
  } catch {
    return { state: 'lost' };
  }
}
/**
 * The board that a new file is only another version of: called after its file, with mostly the same blocks. Or with nearly
 * all the same ones, whatever it is called: then it may be a file renamed on another device, before the project's file says so.
 */
function copyOf(name: string, says: string, recs: BoardFile[]) {
  const inc = onlyBoard(says),
    low = name.toLowerCase();
  if (!inc) return null;
  return recs
    .sort((a, b) => b.handle.name.length - a.handle.name.length)
    .find((f) => {
      const { blocks } = boardOf(f.board)!,
        alike = [f.handle.name, ...(f.once ?? [])].some((n) => low.startsWith(n.toLowerCase().replace(/\.\w+$/, ''))),
        shared = inc.blocks.filter((x) => blocks.some((b) => b.id === x.id && (b.title || 'Untitled') === x.title));
      if (alike) return shared.length > 0 && shared.length * 2 >= Math.min(blocks.length, inc.blocks.length);
      return shared.length > 0 && shared.length * 4 >= Math.max(blocks.length, inc.blocks.length) * 3;
    })?.board;
}
/** Files someone wants as boards of their own, though they look like copies. */
const asOwn = new Set<string>();
/** Picture files are looked at less often than boards, because there may be many. */
const PICTURES_EVERY = 15000,
  looked = new Map<string, { at: number; unused: string[] }>();
/** Has the next look take in pictures too: the person was away, maybe to change one. */
export const lookClosely = () => looked.clear();

async function bringTogether(folder: ProjectFolder, p: Project, chosen?: Chosen): Promise<Found> {
  const { id } = p,
    files = await look(folder),
    replaced: string[] = [],
    mapFile = files.get(FOLDER_FILE),
    map = mapFile ? readFolder(mapFile.text) : null,
    left = new Set(folder.left.filter((n) => files.has(n)));
  let over: string[] = [],
    recs = (await boardFiles.all()).filter((f) => f.folder === id);

  const mine = () =>
    folderOf(
      project(id)!,
      new Map(recs.map((f) => [f.board, f.handle.name])),
      new Set(recs.filter((f) => f.named).map((f) => f.board)),
    );
  if (mapFile?.calm && map && mapFile.text !== folder.text) {
    const newer = folderText(mine()) !== folder.made;
    over = await takeProject(folder, p, map, recs);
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
    entryOf = (board: string) => map?.boards.find((b) => b.id === board),
    link = async (board: string, name: string) => {
      const f: BoardFile = { board, folder: id, handle: files.get(name)!.handle, text: '', made: '' };
      if (entryOf(board)?.file === name && entryOf(board)?.named) f.named = boardOf(board)!.name;
      left.delete(name);
      used.add(name);
      await boardFiles.put(f);
      recs.push(f);
      return f;
    },
    unused = () => boardNames(files).filter((n) => !used.has(n));

  // renamed on another device, which says so in the project's file; it may have been changed as well
  for (const f of recs) {
    const { name: old } = f.handle,
      entry = entryOf(f.board);
    if (!mapFile?.calm || !entry || entry.file === old || !unused().includes(entry.file)) continue;
    used.delete(old);
    used.add(entry.file);
    left.delete(entry.file);
    f.once = [...new Set([...(f.once ?? []), old])];
    f.handle = files.get(entry.file)!.handle;
    if (entry.named) f.named ??= boardOf(f.board)!.name;
    else delete f.named;
    await boardFiles.put(f);
  }
  // renamed by another program, so by someone who wants it called that
  for (const f of recs.filter((f) => !files.has(f.handle.name))) {
    const name = unused().find((n) => files.get(n)!.text === f.text);
    if (!name) continue;
    used.add(name);
    f.handle = files.get(name)!.handle;
    delete f.named;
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
      const f = await link(board, name);
      f.named = title;
      await boardFiles.put(f);
    }
  }
  for (const f of recs) {
    const old = await follow(folder, f, files);
    if (!old) continue;
    used.add(f.handle.name);
    replaced.push(old);
  }
  // files without a board yet, in the order of the project
  const order = new Map(map?.boards.map((b, i) => [b.file, i])),
    place = (n: string) => order.get(n) ?? order.size,
    added: string[] = [],
    copies: Kept['copies'] = [];
  for (const name of unused().sort((a, b) => place(a) - place(b) || a.localeCompare(b))) {
    const file = files.get(name)!;
    if (left.has(name) || !file.calm) continue;
    const { says } = await saysOf(folder, file),
      copy = !order.has(name) && !asOwn.has(id + name) && copyOf(name, says, recs);
    if (copy) {
      copies.push({ name, board: copy });
      continue;
    }
    const got = adopt(name, says, p, map);
    if (!got) continue;
    const f = await link(got.id, name);
    if (got.known) continue;
    added.push(boardOf(got.id)!.name);
    // written once more when it names pictures in another way
    Object.assign(f, { text: file.text, made: says === file.text ? textOf(boardOf(got.id)!, f) : '' });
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
  // only now, so that at no time the board is in no file; one that was changed in the meantime stays, as another version
  for (const name of replaced) {
    const { handle, text } = files.get(name)!;
    if ((await readFile(handle).catch(() => null)) !== text) continue;
    await folder.handle.removeEntry(name);
    files.delete(name);
  }
  await projectFolders.put({ ...folder, left: [...left] });
  const boards = () => recs.map((f) => boardOf(f.board)!),
    were = new Map(boards().map((b) => [b.id, b])),
    all = new Map<string, Filed>(),
    was = ui.getState().folder?.files,
    taken = new Set<string>(),
    known = JSON.stringify(folder.pictures),
    due = Date.now() - (looked.get(id)?.at ?? 0) > PICTURES_EVERY;
  if (due && !ui.getState().lift && !ui.getState().task) {
    const now = await changedPictures(folder, boards());
    for (const b of now.size ? boards() : [])
      if (b.blocks.some((x) => now.has(x.picture ?? ''))) {
        edit(b.id, (b) => {
          for (const x of b.blocks) if (x.picture) x.picture = now.get(x.picture) ?? x.picture;
        });
        taken.add(b.id);
      }
  }
  await writePictures(folder, boards()); // before the boards that name them
  for (const f of recs) {
    const { name } = f.handle,
      got = await settle(folder, f, files.get(name), chosen?.board === f.board ? chosen.choice : undefined);
    if (got?.taken) taken.add(f.board);
    all.set(f.board, {
      name,
      folder: id,
      ...(got
        ? { state: got.state, clashes: got.clashes, wants: got.wants }
        : { ...(was?.get(f.board) ?? { state: 'same' }) }),
    });
  }
  await readPictures(folder, boards());
  if (due) {
    const texts = [...files.values()].map((f) => f.text);
    looked.set(id, { at: Date.now(), unused: await unusedPictures(folder, boards(), texts) });
  }
  if (JSON.stringify(folder.pictures) !== known) await projectFolders.put({ ...folder, left: [...left] });

  if (over.length)
    toast(`Both sides changed ${over.join(', ')}. The folder’s is used.`, 'Undo', () => {
      const now = project(id);
      if (now) saveProject({ ...p, boards: now.boards.map((b) => p.boards.find((x) => x.id === b.id) ?? b) });
    });
  else if (taken.size) {
    const [first] = taken,
      what = taken.size > 1 ? plural(taken.size, 'board') : boardOf(first)!.name;
    toast(`${what} updated from ${folder.handle.name}`, 'Undo', wayBack([...taken].map((b) => were.get(b)!)));
  } else if (added.length && currentProject()?.id === id)
    toast(`${added.length > 1 ? plural(added.length, 'board') : added[0]} added from ${folder.handle.name}`);
  return {
    files: all,
    left: unused()
      .filter((n) => !copies.some((c) => c.name === n))
      .map((name) => ({ name, board: !!onlyBoard(files.get(name)!.says ?? files.get(name)!.text) })),
    copies,
    unused: looked.get(id)?.unused ?? [],
  };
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
  asOwn.add(id + name);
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
/** The board and another version of its file. Nobody knows what both came from, so nothing counts as deleted. */
async function withCopy(folder: ProjectFolder, name: string, board: string, choice?: Choice) {
  const handle = await folder.handle.getFileHandle(name),
    text = await readFile(handle),
    { says } = await withPictures(folder.handle, text),
    now = boardOf(board)!,
    here = whatFileSays(textOf(now, { handle, folder: folder.project }), now, true),
    copy = whatFileSays(says, here, true, false),
    asked = mergeBoards(null, copy, here).clashes.map((c) => c.key),
    // the board counts as the other side, so that its blocks stay where they are
    both = mergeBoards(null, copy, here, new Set(asked.filter((k) => !choice?.theirs.includes(k))));
  return { text, both, clashes: both.clashes.map((c): Clash => ({ ...c, here: c.there, there: c.here })) };
}
const GONE = 'This file cannot be read any more.';
export async function openCopy(id: string, name: string, board: string) {
  const folder = await projectFolders.get(id),
    got = folder && (await withCopy(folder, name, board).catch(() => null));
  if (!got) return toast(GONE);
  openPanel({ name: 'copy', id, file: name, board, clashes: got.clashes });
}
/** Merges it and removes the file, which can both be undone. */
export async function mergeCopy(id: string, name: string, board: string, choice: Choice) {
  const back = wayBack([boardOf(board)!]),
    text = await inTurn(async () => {
      const folder = (await projectFolders.get(id))!,
        got = await withCopy(folder, name, board, choice);
      if (got.clashes.some((c) => !choice.asked.includes(c.key))) return null;
      putMerged(board, got.both);
      await folder.handle.removeEntry(name);
      return got.text;
    }).catch(() => null);
  if (text === null) toast(GONE);
  else
    toast(`${name} merged`, 'Undo', async () => {
      back();
      const folder = await projectFolders.get(id);
      if (folder) await writeText(await folder.handle.getFileHandle(name, { create: true }), text);
    });
  openPanel({ name: 'folder', id });
  await syncFolder(id);
}
export async function removeUnused(id: string) {
  const n = await inTurn(async () => {
    const folder = await projectFolders.get(id),
      p = project(id);
    if (!folder || !p) return 0;
    const texts = [...(await lookIn(folder.handle)).values()].map((f) => f.text),
      names = await unusedPictures(folder, boardsIn(p, list()), texts);
    await removePictures(folder, names);
    await projectFolders.put(folder);
    return names.length;
  }).catch(() => 0);
  lookClosely();
  await syncFolder(id);
  toast(n ? `${plural(n, 'picture')} removed` : 'Nothing was removed');
}
