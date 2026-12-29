// Keeps the open board and its file the same, whichever of the two changes. The board in this browser stays the one the
// app works with, so everything goes on without the file.
import type { Parsed } from '@mindmapper/format';
import { apply, compare } from '@mindmapper/layout';
import {
  allFiles,
  dropFile,
  fileOf,
  fileText,
  keepFile,
  plainText,
  readBoard,
  type BoardFile,
} from '../core/boardfiles';
import { withPatterns } from '../core/projects';
import { boardOf, change, onChange, open, S } from '../core/store';
import { named } from './files';
import { closePanel, openPanel, toast, undoToast } from './messages';
import { startBoard } from './projects';
import { ui } from './ui';

/** How things stand between the open board and its file. */
export interface Filed {
  name: string;
  /**
   * `asleep`: the browser wants to be asked again, which it does after every start until someone allows it for good.
   * `differs`: both changed. `empty`: there is no board in the file any more. `lost`: it cannot be read or written.
   */
  state: 'same' | 'asleep' | 'differs' | 'empty' | 'lost';
}
// not in TypeScript's own list, because not every browser has them
type Permission = (mode: { mode: 'readwrite' }) => Promise<PermissionState>;
type Handle = FileSystemFileHandle & { queryPermission: Permission; requestPermission: Permission };
interface Pickers {
  showSaveFilePicker?: (o: object) => Promise<Handle>;
  showOpenFilePicker?: (o: object) => Promise<Handle[]>;
}
const pickers = window as Pickers,
  MARKDOWN = { description: 'Markdown', accept: { 'text/markdown': ['.md'] } },
  JSON_FILE = { description: 'JSON', accept: { 'application/json': ['.json'] } },
  RW = { mode: 'readwrite' } as const;
/** Whether this browser lets a page keep a file up to date. */
export const canKeepFiles = !!pickers.showSaveFilePicker && !!pickers.showOpenFilePicker && !!navigator.locks;

const say = (board: string, filed: Filed | null) => {
  const was = ui.getState().filed;
  if (S.board.id === board && (was?.name !== filed?.name || was?.state !== filed?.state)) ui.setState({ filed });
};
const read = async (from: Pick<BoardFile, 'handle'>) => plainText(await (await from.handle.getFile()).text());
async function write(f: BoardFile) {
  const board = boardOf(f.board)!,
    text = fileText(board, f.handle.name),
    out = await f.handle.createWritable();
  await out.write(text);
  await out.close(); // only now does the file change, all at once
  await keepFile({ ...f, text, updated: board.updated });
}
/** Makes the open board what the file says, as one step that can be undone. */
async function take(f: BoardFile, text: string, inc: Parsed) {
  const plan = compare(withPatterns(S.board), inc),
    items = plan.items.map((i) => ({ ...i, on: true })); // what is not in the file was taken out of it
  if (items.length) change((b) => apply(b, { ...plan, items }));
  await keepFile({ ...f, text, updated: S.board.updated });
  if (items.length) undoToast(`Updated from ${f.handle.name}`);
}
/** One at a time, also over several tabs. */
const inTurn = (board: string, fn: (f: BoardFile, say: (state: Filed['state']) => void) => Promise<void>) =>
  navigator.locks.request('mindmapper-file', async () => {
    const f = await fileOf(board);
    if (!f) return say(board, null);
    const tell = (state: Filed['state']) => say(board, { name: f.handle.name, state });
    try {
      if ((await (f.handle as Handle).queryPermission(RW)) !== 'granted') return tell('asleep');
      await fn(f, tell);
    } catch {
      tell('lost');
    }
  });
const sync = (id: string) =>
  inTurn(id, async (f, tell) => {
    const text = await read(f),
      board = boardOf(id);
    if (!board) return;
    const newer = board.updated !== f.updated;
    if (text === f.text) {
      if (newer) await write(f);
      return tell('same');
    }
    if (id !== S.board.id) return; // seen to when it is opened
    // another program may be in the middle of writing it; it is looked at again soon
    await new Promise((done) => setTimeout(done, 300));
    if ((await read(f)) !== text || boardOf(id) !== board || id !== S.board.id) return;
    const inc = readBoard(text);
    if (!inc) return tell('empty');
    if (newer && compare(withPatterns(board), inc).items.length) return tell('differs');
    const { lift, task } = ui.getState();
    if (lift || task) return; // not from under a finger; it is looked at again soon
    if (newer) await write(f);
    else await take(f, text, inc);
    tell('same');
  });

/* What a person can do about it */
const picked = async <T>(pick: () => Promise<T>): Promise<T | null> => {
  try {
    return await pick();
  } catch (e) {
    if ((e as Error).name !== 'AbortError') toast('This browser did not open the file.');
    return null;
  }
};
/** The board that is kept in this file already. */
async function holder(handle: FileSystemFileHandle) {
  for (const f of await allFiles())
    if (boardOf(f.board) && (await f.handle.isSameEntry(handle).catch(() => false))) return f.board;
  return null;
}
const REMEMBER = 'This browser cannot remember the file.';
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
    await keepFile({ board: id, handle, text: await read({ handle }), updated: -1 });
  } catch {
    return toast(REMEMBER);
  }
  await wake(id);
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
    const text = await read({ handle }).catch(() => ''),
      inc = readBoard(text);
    if (!inc) return toast('There is no board in this file.');
    startBoard(inc);
    try {
      await keepFile({ board: S.board.id, handle, text, updated: S.board.updated });
    } catch {
      return toast(REMEMBER);
    }
  }
  closePanel();
  await wake();
}
/** Asks the browser again. Only from a tap, or it refuses. */
export async function wake(id = S.board.id) {
  const f = await fileOf(id);
  await (f?.handle as Handle | undefined)?.requestPermission(RW).catch(() => {});
  await sync(id);
}
export async function leaveFile() {
  const { id } = S.board,
    f = await fileOf(id);
  await dropFile(id).catch(() => {});
  await sync(id);
  if (f) toast(`${f.handle.name} stays as it is`);
}
/** Of two that differ: the file, or the board. */
export const takeFile = () =>
  inTurn(S.board.id, async (f, tell) => {
    const text = await read(f),
      inc = readBoard(text);
    if (!inc) return tell('empty');
    await take(f, text, inc);
    tell('same');
  });
export const writeBoard = () =>
  inTurn(S.board.id, async (f, tell) => {
    await write(f);
    tell('same');
  });
/** Goes through the differences. The file is written once they are accepted. */
export const reviewFile = () =>
  inTurn(S.board.id, async (f, tell) => {
    const inc = readBoard(await read(f));
    if (inc) openPanel({ name: 'review', inc, file: true });
    else tell('empty');
  });

/** Call once, when the board is on the screen. */
export function startFiles() {
  if (!canKeepFiles) return;
  let id = '',
    soon: ReturnType<typeof setTimeout> | undefined;
  const now = () => {
    clearTimeout(soon);
    soon = undefined;
    return sync(id);
  };
  const follow = () => {
    if (id === S.board.id) {
      clearTimeout(soon);
      soon = setTimeout(() => void now(), 800);
      return;
    }
    if (soon) void now(); // the board that was open is not finished
    id = S.board.id;
    ui.setState({ filed: null });
    void now().then(() => {
      const { filed } = ui.getState();
      if (filed?.state === 'asleep')
        toast(`Allow changes to ${filed.name} to keep it up to date.`, 'Allow', () => wake(), 10000);
    });
  };
  onChange(follow);
  follow();
  document.addEventListener('visibilitychange', () => void now()); // written before leaving, read after coming back
  addEventListener('focus', () => void now());
  setInterval(() => {
    const { filed } = ui.getState();
    if (filed && filed.state !== 'asleep' && !document.hidden && !soon) void now();
  }, 3000);
  void allFiles().then((all) => {
    // of boards that were deleted
    for (const f of all) if (!boardOf(f.board)) void dropFile(f.board).catch(() => {});
  });
}
