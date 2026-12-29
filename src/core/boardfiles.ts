// Which boards are kept in a file on this device. The browser hands out a handle for a file someone picked, and only its
// database can hold one, so these are apart from everything else that is stored and never leave this device.
import { parse, part, toJSON, toMarkdown, type Board, type Parsed } from '@mindmapper/format';
import { isBackup } from './backup';
import { withPatterns } from './projects';

export interface BoardFile {
  board: string;
  handle: FileSystemFileHandle;
  /** What was in the file, and when the board had last changed, when the two were last the same. */
  text: string;
  updated: number;
}
const NAME = 'mindmapper-files',
  STORE = 'files';
const opened = () =>
  new Promise<IDBDatabase>((yes, no) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'board' });
    r.onsuccess = () => yes(r.result);
    r.onerror = r.onblocked = () => no(new Error('no database'));
  });
async function using<T>(mode: IDBTransactionMode, ask: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await opened();
  try {
    return await new Promise<T>((yes, no) => {
      const t = db.transaction(STORE, mode),
        r = ask(t.objectStore(STORE));
      t.oncomplete = () => yes(r.result);
      t.onerror = t.onabort = () => no(new Error('not stored'));
    });
  } finally {
    db.close();
  }
}
export const fileOf = (board: string) =>
  using('readonly', (s) => s.get(board) as IDBRequest<BoardFile | undefined>).catch(() => undefined);
export const allFiles = () => using('readonly', (s) => s.getAll() as IDBRequest<BoardFile[]>).catch(() => []);
export const keepFile = (f: BoardFile) => using('readwrite', (s) => s.put(f));
export const dropFile = (board: string) => using('readwrite', (s) => s.delete(board));

/** All of a board, so that reading it back changes nothing. JSON when the file is called that, or else Markdown. */
export function fileText(board: Board, name: string) {
  const all = { layout: true, hidden: true, theme: true },
    whole = part(withPatterns(board), null);
  return /\.json$/i.test(name) ? toJSON(whole, all) : toMarkdown(whole, all);
}
/** Without what some editors change on their own. */
export const plainText = (text: string) => text.replace(/^\ufeff/, '').replace(/\r\n/g, '\n');
/** The board in a file, or null when there is none in it. */
export function readBoard(text: string): Parsed | null {
  if (!text.trim() || isBackup(text)) return null;
  try {
    const got = parse(text);
    return got.blocks.length || got.inbox.length ? got : null;
  } catch {
    return null;
  }
}
