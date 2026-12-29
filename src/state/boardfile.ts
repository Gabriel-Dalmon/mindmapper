// The open board and a file of its own, and what sets the work with files going: edits, coming back to the page, and time.
// The board in this browser stays the one the app works with, so everything goes on without files.
import { onlyBoard, readBoard } from '@mindmapper/format';
import { boardFiles, projectFolders, type BoardFile } from '../core/boardfiles';
import { project, projectOf } from '../core/projects';
import { boardOf, onChange, open, S } from '../core/store';
import {
  askFor,
  canKeepFiles,
  inTurn,
  isAllowed,
  meet,
  pause,
  picked,
  pickers,
  readFile,
  REMEMBER,
  say,
  take,
  write,
  type Standing,
} from './filed';
import { named } from './files';
import { syncFolder, wakeFolder } from './folder';
import { closePanel, openPanel, toast, undoToast } from './messages';
import { currentProject, startBoard } from './projects';
import { ui } from './ui';

const MARKDOWN = { description: 'Markdown', accept: { 'text/markdown': ['.md'] } },
  JSON_FILE = { description: 'JSON', accept: { 'application/json': ['.json'] } };

const withFile = (board: string, fn: (f: BoardFile, say: (state: Standing) => void) => Promise<void>) =>
  inTurn(async () => {
    const f = await boardFiles.get(board);
    // a file in a folder counts only while the board is in that project
    if (!f || (f.folder && projectOf(board)?.id !== f.folder)) return say(board, null);
    const tell = (state: Standing) => say(board, { name: f.handle.name, state, ...(f.folder && { folder: f.folder }) });
    try {
      if (!(await isAllowed(f.handle))) return tell('asleep');
      await fn(f, tell);
    } catch {
      tell('lost');
    }
  });
const syncFile = (id: string) =>
  withFile(id, async (f, tell) => {
    const text = await readFile(f.handle),
      board = boardOf(id);
    if (!board) return;
    if (text !== f.text) {
      if (id !== S.board.id) return; // seen to when it is opened
      // another program may be in the middle of writing it; it is looked at again soon
      await pause(300);
      if ((await readFile(f.handle)) !== text || boardOf(id) !== board || id !== S.board.id) return;
    }
    const got = await meet(f, text);
    if (got) tell(got.state);
    if (got?.taken) undoToast(`Updated from ${f.handle.name}`);
  });
/** What is looked after: the project on screen when it has a folder, and the open board. */
interface Target {
  board: string;
  home: string | undefined;
}
const target = (): Target => ({ board: S.board.id, home: currentProject()?.id });
async function sync({ board, home }: Target = target()) {
  const folder = home && (await projectFolders.get(home));
  if (folder) {
    await syncFolder(home);
    if (projectOf(board)?.id === home) {
      const { folder: kept } = ui.getState();
      if (kept?.project !== home) return;
      return say(
        board,
        kept.state === 'same'
          ? (kept.files.get(board) ?? null)
          : { name: kept.files.get(board)?.name ?? kept.name, state: kept.state, folder: home },
      );
    }
  } else if (target().home === home && ui.getState().folder) ui.setState({ folder: null });
  await syncFile(board);
}

/* What a person can do about it */
/** The board that is kept in this file already. */
async function holder(handle: FileSystemFileHandle) {
  for (const f of await boardFiles.all())
    if (boardOf(f.board) && (await f.handle.isSameEntry(handle).catch(() => false))) return f.board;
  return null;
}
export async function keepInFile() {
  const { id, name } = S.board,
    handle = await picked(() =>
      pickers.showSaveFilePicker!({ suggestedName: named(name) + '.md', types: [MARKDOWN, JSON_FILE] }),
    );
  if (!handle) return;
  const other = await holder(handle);
  if (other && other !== id) return toast(`${boardOf(other)!.name} is kept in this file. Choose another.`);
  try {
    // whatever is in it was given up when it was picked
    await boardFiles.put({ board: id, handle, text: await readFile(handle), made: '' });
  } catch {
    return toast(REMEMBER);
  }
  await wake();
  if (ui.getState().filed?.state === 'same') toast(`Kept in ${handle.name}`);
}
export async function openFile() {
  const got = await picked(() =>
    pickers.showOpenFilePicker!({
      types: [{ description: 'Boards', accept: { ...MARKDOWN.accept, ...JSON_FILE.accept, 'text/plain': ['.txt'] } }],
    }),
  );
  if (!got) return;
  const [handle] = got,
    here = await holder(handle);
  if (here) open(here);
  else {
    const text = await readFile(handle).catch(() => ''),
      inc = onlyBoard(text);
    if (!inc)
      return toast(
        readBoard(text)
          ? 'This file holds more than a board, which would be lost. Use Import.'
          : 'There is no board in this file.',
      );
    startBoard(inc);
    try {
      await boardFiles.put({ board: S.board.id, handle, text, updated: S.board.updated });
    } catch {
      return toast(REMEMBER);
    }
  }
  closePanel();
  await wake();
}
/** Asks the browser again. Only from a tap, or it refuses. */
export async function wake() {
  const { board } = target(),
    f = await boardFiles.get(board),
    home = projectOf(board);
  if (home && (await projectFolders.get(home.id))) await wakeFolder(home.id);
  else if (f) await askFor(f.handle);
  await sync();
}
export async function leaveFile() {
  const { id } = S.board,
    f = await boardFiles.get(id);
  await boardFiles.drop(id).catch(() => {});
  await sync();
  if (f) toast(`${f.handle.name} stays as it is`);
}
/** Of two that differ: the file, or the board. */
export async function takeFile() {
  await withFile(S.board.id, async (f, tell) => {
    const text = await readFile(f.handle),
      inc = readBoard(text);
    if (!inc) return tell('empty');
    if (await take(f, text, inc)) undoToast(`Updated from ${f.handle.name}`);
    tell('same');
  });
  await sync();
}
export async function writeBoard() {
  await withFile(S.board.id, async (f, tell) => {
    await write({ ...f, text: await readFile(f.handle) });
    tell('same');
  });
  await sync();
}
/** Goes through the differences. The file is written once they are accepted. */
export const reviewFile = () =>
  withFile(S.board.id, async (f, tell) => {
    const inc = readBoard(await readFile(f.handle));
    if (inc) openPanel({ name: 'review', inc, file: true });
    else tell('empty');
  });

/** Call once, when the board is on the screen. */
export function startFiles() {
  if (!canKeepFiles) return;
  let at = target(),
    soon: ReturnType<typeof setTimeout> | undefined;
  const now = () => {
    clearTimeout(soon);
    soon = undefined;
    return sync(at);
  };
  const asked = new Set<string>();
  const arrive = async () => {
    const { board, home } = at,
      { folder } = ui.getState();
    ui.setState({ filed: folder?.files.get(board) ?? null, ...(folder?.project !== home && { folder: null }) });
    await now();
    const { filed, folder: kept } = ui.getState(),
      what = kept?.state === 'asleep' ? kept : filed?.state === 'asleep' ? filed : null;
    if (!what || asked.has(kept?.project ?? board)) return;
    asked.add(kept?.project ?? board);
    toast(
      `Allow changes to ${what.name} to keep it up to date.`,
      'Allow',
      kept ? () => wakeFolder(kept.project).then(() => sync()) : wake,
      10000,
    );
  };
  const follow = () => {
    const to = target();
    if (to.board === at.board && to.home === at.home) return false;
    if (soon) void now(); // what was open is not finished
    at = to;
    void arrive();
    return true;
  };
  onChange(() => {
    if (follow()) return;
    clearTimeout(soon);
    soon = setTimeout(() => void now(), 800);
  });
  ui.subscribe((s, was) => {
    if (s.atlas !== was.atlas) follow();
  });
  void arrive();
  document.addEventListener('visibilitychange', () => void now()); // written before leaving, read after coming back
  addEventListener('focus', () => void now());
  setInterval(() => {
    const { filed, folder } = ui.getState(),
      awake = [filed, folder].some((x) => x && x.state !== 'asleep');
    if (!document.hidden && !soon && !follow() && awake) void now();
  }, 3000);
  void tidy();
}
/** Forgets the files of boards, and the folders of projects, that were deleted. */
async function tidy() {
  const gone = new Set<string>();
  for (const { project: id } of await projectFolders.all())
    if (!project(id)) {
      gone.add(id);
      await projectFolders.drop(id).catch(() => {});
    }
  // a folder sees by itself which of its boards have gone
  for (const f of await boardFiles.all())
    if (f.folder ? gone.has(f.folder) : !boardOf(f.board)) await boardFiles.drop(f.board).catch(() => {});
}
