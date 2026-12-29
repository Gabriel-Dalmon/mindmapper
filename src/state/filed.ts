// What a board's own file and a project's folder have in common: reading and writing, and what to do about a difference.
import {
  become,
  isJSON,
  isWhole,
  knowsPictures,
  mergeBoards,
  parse,
  plainText,
  putIn,
  readBoard,
  repoint,
  type Board,
  type Both,
  type Clash,
  type Parsed,
  type Ref,
} from '@mindmapper/format';
import { apply, compare, reflow } from '@mindmapper/layout';
import { boardFiles, textOf, type BoardFile } from '../core/boardfiles';
import { leaveToProject } from '../core/projects';
import { boardOf, edit, list, S } from '../core/store';
import { toast } from './messages';
import { ui } from './ui';

/**
 * How things stand between a board and its file.
 * `asleep`: the browser wants to be asked again, which it does after every start until someone allows it for good.
 * `differs`: both changed the same thing. `picture`: the file names one that is not there. `empty`: there is no board in the file any more. `lost`: it cannot be read or written.
 */
export type Standing = 'same' | 'asleep' | 'differs' | 'picture' | 'empty' | 'lost';
export interface Filed {
  name: string;
  state: Standing;
  /** The project in whose folder it is. */
  folder?: string;
  /** What a person has to choose, when it differs. */
  clashes?: Clash[];
  /** The picture that is not there. */
  wants?: string;
}
/** The folder of a project. */
export interface Kept {
  project: string;
  name: string;
  state: 'same' | 'asleep' | 'lost';
  files: Map<string, Filed>;
  /** Files that are not in the project, and whether they could be. */
  left: { name: string; board: boolean }[];
  /** Second versions of a board's file, as programs that sync folders leave them behind. */
  copies: { name: string; board: string }[];
  /** Picture files that no board names any more. */
  unused: string[];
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
  if (S.board.id === board && JSON.stringify(ui.getState().filed) !== JSON.stringify(filed)) ui.setState({ filed });
};
export const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

export const readFile = async (handle: FileSystemFileHandle) => plainText(await (await handle.getFile()).text());
/**
 * `was`: what has to be in the file still. The browser writes a copy and only puts it in place at the end, so that is
 * when it is looked at. False when it has changed; then it is left as it is.
 */
export async function writeText(handle: FileSystemFileHandle, text: string, was?: string) {
  const out = await handle.createWritable();
  await out.write(text);
  if (was !== undefined && (await readFile(handle)) !== was) {
    await out.abort();
    return false;
  }
  await out.close();
  return true;
}
const { put } = boardFiles;
/** False when the file has changed since it was read: then it has to be looked at first. */
export async function write(f: BoardFile) {
  const text = textOf(boardOf(f.board)!, f);
  if (text !== f.text && !(await writeText(f.handle, text, f.text))) return false;
  await put({ ...f, text, made: text });
  return true;
}
// what a live list finds changes with other boards, which says nothing about this one
const own = (text = '') => text.replace(/^\s+= .*$/gm, '');
/** Whether the board gives something else than when the two were last the same. */
export function isNewer(f: BoardFile) {
  const board = boardOf(f.board)!;
  return f.made === undefined ? board.updated !== f.updated : textOf(board, f) !== f.made;
}
/** What a person chose where both sides changed the same thing: all they were asked about, and where the other side goes first. */
export interface Choice {
  asked: string[];
  theirs: string[];
  /** Go on without pictures that are not there. */
  without?: true;
}
/** A text as a board of its own, to compare with others. `like` has the pictures, where the text knows of none. */
const asBoard = (inc: Parsed, like: Board, pictures: boolean) => {
  const b = { ...like };
  become(b, inc, pictures);
  return b;
};
/** What a file says about a board. One that does not say everything only changes what it speaks of. */
export function whatFileSays(text: string, from: Board, folder: boolean, gone = true) {
  const inc = parse(text);
  if (isWhole(inc)) return asBoard(inc, from, folder ? knowsPictures(text) : isJSON(text));
  const b = structuredClone(from),
    plan = compare(b, inc);
  for (const i of plan.items) i.on = gone || i.group !== 'removed';
  apply(b, plan);
  return b;
}
/** Puts what was merged in the board, and has what points to it follow. */
export function putMerged(id: string, { board: now, moved, renamed }: Omit<Both, 'clashes'>) {
  const fits = edit(id, (b) => {
    putIn(b, structuredClone(now));
    for (const x of moved) reflow(b, x);
    leaveToProject(b);
  });
  if (!fits) throw new Error('out of storage');
  const leads = (r: Ref) => r.board === id && renamed.has(r.block ?? '');
  if (renamed.size)
    for (const other of list())
      if (other.id !== id && other.blocks.some((b) => b.refs?.some(leads)))
        edit(other.id, (b) => repoint(b, b.blocks, (r) => (leads(r) ? { ...r, block: renamed.get(r.block!) } : null)));
}
export interface Met {
  state: Standing;
  /** The file changed the board. */
  taken?: boolean;
  clashes?: Clash[];
  wants?: string;
}
/**
 * Brings a board and its file together, given what is in the file now. What both came from is known, so changes to
 * different things are merged, and only where both changed the same thing does a person choose. `says`: the same text
 * with every picture under its id. Null when this is not the moment: not from under a finger, or the file has changed
 * again.
 */
export async function meet(f: BoardFile, text: string, says = text, choice?: Choice): Promise<Met | null> {
  const board = boardOf(f.board)!,
    gives = textOf(board, f),
    differs = f.made === undefined ? isNewer(f) : own(gives) !== own(f.made);
  if (text === f.text) return !isNewer(f) || (await write(f)) ? { state: 'same' } : null;
  if (own(text) === own(gives)) {
    await put({ ...f, text, made: gives });
    return { state: 'same' };
  }
  const inc = readBoard(says);
  if (!inc || (!inc.blocks.length && board.blocks.length)) return { state: 'empty' };
  const here = whatFileSays(gives, board, !!f.folder), // as its own text gives it, so that all say things in the same way
    was = f.made ? whatFileSays(f.made, here, !!f.folder) : null,
    there = whatFileSays(says, was ?? here, !!f.folder, !!was || !differs);
  let both: Omit<Both, 'clashes'> = { board: there, moved: [], renamed: new Map() };
  if (differs) {
    const got = mergeBoards(was, here, there, new Set(choice?.theirs));
    if (got.clashes.some((c) => !choice?.asked.includes(c.key))) return { state: 'differs', clashes: got.clashes };
    both = got;
  }
  const { lift, task } = ui.getState();
  if (f.board === S.board.id && (lift || task)) return null;
  putMerged(f.board, both);
  const { name } = boardOf(f.board)!;
  if (f.named && name !== board.name) f = { ...f, named: name }; // renamed there, so the file is called as they want
  const made = textOf(boardOf(f.board)!, f),
    taken = own(made) !== own(gives);
  if (!differs && says === text) await put({ ...f, text, made });
  else if (!(await write({ ...f, text }))) return null;
  return { state: 'same', taken };
}
