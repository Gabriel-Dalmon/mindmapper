// What a board's own file and a project's folder have in common: reading and writing, and what to do about a difference.
import { become, isJSON, isWhole, plainText, readBoard, type Parsed } from '@mindmapper/format';
import { apply, compare } from '@mindmapper/layout';
import { boardFiles, textOf, type BoardFile } from '../core/boardfiles';
import { leaveToProject, withPatterns } from '../core/projects';
import { boardOf, edit, S } from '../core/store';
import { toast } from './messages';
import { ui } from './ui';

/**
 * How things stand between a board and its file.
 * `asleep`: the browser wants to be asked again, which it does after every start until someone allows it for good.
 * `differs`: both changed. `empty`: there is no board in the file any more. `lost`: it cannot be read or written.
 */
export type Standing = 'same' | 'asleep' | 'differs' | 'empty' | 'lost';
export interface Filed {
  name: string;
  state: Standing;
  /** The project in whose folder it is. */
  folder?: string;
}
/** The folder of a project. */
export interface Kept {
  project: string;
  name: string;
  state: 'same' | 'asleep' | 'lost';
  files: Map<string, Filed>;
  /** Files that are not in the project, and whether they could be. */
  left: { name: string; board: boolean }[];
}
// not in TypeScript's own list, because not every browser has them
type Permission = (mode: { mode: 'readwrite' }) => Promise<PermissionState>;
interface Asking {
  queryPermission: Permission;
  requestPermission: Permission;
}
interface Pickers {
  showSaveFilePicker?: (o: object) => Promise<FileSystemFileHandle>;
  showOpenFilePicker?: (o: object) => Promise<FileSystemFileHandle[]>;
  showDirectoryPicker?: (o: object) => Promise<FileSystemDirectoryHandle>;
}
export const pickers = window as Pickers;
/** Whether this browser lets a page keep a file, or a folder, up to date. */
export const canKeepFiles = !!pickers.showSaveFilePicker && !!pickers.showOpenFilePicker && !!navigator.locks,
  canKeepFolders = canKeepFiles && !!pickers.showDirectoryPicker;
export const REMEMBER = 'This browser cannot remember the file.';

const RW = { mode: 'readwrite' } as const;
export const isAllowed = async (h: FileSystemHandle) =>
  (await (h as unknown as Asking).queryPermission(RW)) === 'granted';
/** Asks the browser again. Only from a tap, or it refuses. */
export const askFor = (h: FileSystemHandle) => (h as unknown as Asking).requestPermission(RW).catch(() => 'denied');
export async function picked<T>(pick: () => Promise<T>): Promise<T | null> {
  try {
    return await pick();
  } catch (e) {
    if ((e as Error).name !== 'AbortError') toast('This browser did not open it.');
    return null;
  }
}
/** One at a time, also over several tabs. */
export const inTurn = <T>(fn: () => Promise<T>) => navigator.locks.request('mindmapper-file', fn) as Promise<T>;
export const say = (board: string, filed: Filed | null) => {
  const was = ui.getState().filed;
  if (
    S.board.id === board &&
    (was?.name !== filed?.name || was?.state !== filed?.state || was?.folder !== filed?.folder)
  )
    ui.setState({ filed });
};
export const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

export const readFile = async (handle: FileSystemFileHandle) => plainText(await (await handle.getFile()).text());
export async function writeText(handle: FileSystemFileHandle, text: string) {
  const out = await handle.createWritable();
  await out.write(text);
  await out.close(); // only now does the file change, all at once
}
const { put } = boardFiles;
export async function write(f: BoardFile) {
  const text = textOf(boardOf(f.board)!, f);
  if (text !== f.text) await writeText(f.handle, text);
  await put({ ...f, text, made: text });
}
/** Makes the board what the file says. True when that changed it. */
export async function take(f: BoardFile, text: string, inc: Parsed) {
  const was = boardOf(f.board)!,
    before = own(textOf(was, f));
  const fits = edit(f.board, (b) => {
    if (isWhole(inc)) become(b, inc, !!f.folder || isJSON(text));
    else {
      const plan = compare(withPatterns(b), inc);
      for (const i of plan.items) i.on = true; // what is not in the file was taken out of it
      apply(b, plan);
    }
    leaveToProject(b);
  });
  if (!fits) throw new Error('out of storage');
  const made = textOf(boardOf(f.board)!, f);
  await put({ ...f, text, made });
  return own(made) !== before;
}
// what a live list finds changes with other boards, which says nothing about this one
const own = (text = '') => text.replace(/^\s+= .*$/gm, '');
/** Whether the board gives something else than when the two were last the same. */
export function isNewer(f: BoardFile) {
  const board = boardOf(f.board)!;
  return f.made === undefined ? board.updated !== f.updated : textOf(board, f) !== f.made;
}
/**
 * Brings a board and its file together, given what is in the file now. Null when this is not the moment: not from under
 * a finger.
 */
export async function meet(f: BoardFile, text: string): Promise<{ state: Standing; taken?: boolean } | null> {
  const board = boardOf(f.board)!,
    gives = textOf(board, f),
    newer = isNewer(f);
  if (text === f.text) {
    if (newer) await write(f);
    return { state: 'same' };
  }
  if (own(text) === own(gives)) {
    await put({ ...f, text, made: gives });
    return { state: 'same' };
  }
  const inc = readBoard(text);
  if (!inc || (!inc.blocks.length && board.blocks.length)) return { state: 'empty' };
  if (newer && (f.made === undefined || own(gives) !== own(f.made))) {
    if (isWhole(inc) || compare(withPatterns(board), inc).items.length) return { state: 'differs' };
    await write({ ...f, text });
    return { state: 'same' };
  }
  const { lift, task } = ui.getState();
  if (f.board === S.board.id && (lift || task)) return null;
  return { state: 'same', taken: await take(f, text, inc) };
}
