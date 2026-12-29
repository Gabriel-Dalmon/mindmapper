// Which boards are kept in a file on this device, and which projects in a folder. The browser hands out a handle for what
// someone picked, and only its database can hold one, so these are apart from everything else that is stored and never
// leave this device.
import { fileText, type Board } from '@mindmapper/format';
import { withPatterns } from './projects';
import { BOARD, kept, PROJECT } from './storage';

export interface BoardFile {
  board: string;
  handle: FileSystemFileHandle;
  /** The project in whose folder it is, when it was not picked by itself. */
  folder?: string;
  /** The app named the file, after a board of this name. When the board is renamed here, so is the file. */
  named?: string;
  /** What the file was called before. */
  once?: string[];
  /** What was in the file, and what the board gave, when the two were last the same. */
  text: string;
  made?: string;
  /** In place of `made`, from before there was one: when the board had last changed. */
  updated?: number;
}
export interface ProjectFolder {
  project: string;
  handle: FileSystemDirectoryHandle;
  /** The same for the file that holds what belongs to the project. */
  text: string;
  made: string;
  /** Files that are none of the project's boards, because they were there before it or their board has gone. */
  left: string[];
  /** The picture files as they were last seen, by id. */
  pictures?: Record<string, PictureFile>;
}
export interface PictureFile {
  at: number;
  size: number;
  hash: string;
  /** Another program has changed it, so it is no longer the picture with this id. */
  other?: boolean;
}
const NAME = 'mindmapper-files',
  FILES = 'files',
  FOLDERS = 'folders';
const opened = () =>
  new Promise<IDBDatabase>((yes, no) => {
    const r = indexedDB.open(NAME, 2);
    r.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) r.result.createObjectStore(FILES, { keyPath: 'board' });
      r.result.createObjectStore(FOLDERS, { keyPath: 'project' });
    };
    r.onsuccess = () => yes(r.result);
    r.onerror = r.onblocked = () => no(new Error('no database'));
  });
async function using<T>(
  store: string,
  mode: IDBTransactionMode,
  ask: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await opened();
  try {
    return await new Promise<T>((yes, no) => {
      const t = db.transaction(store, mode),
        r = ask(t.objectStore(store));
      t.oncomplete = () => yes(r.result);
      t.onerror = t.onabort = () => no(new Error('not stored'));
    });
  } finally {
    db.close();
  }
}
const records = <T>(store: string) => ({
  get: (id: string) => using(store, 'readonly', (s) => s.get(id) as IDBRequest<T | undefined>).catch(() => undefined),
  all: () => using(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>).catch(() => []),
  put: (x: T) => using(store, 'readwrite', (s) => s.put(x)),
  drop: (id: string) => using(store, 'readwrite', (s) => s.delete(id)),
});
export const boardFiles = records<BoardFile>(FILES),
  projectFolders = records<ProjectFolder>(FOLDERS);

/** What boards give, until any board or project changes: live lists and themes reach over from one to another. */
const texts = kept([BOARD, PROJECT], () => new WeakMap<Board, Map<string, string>>());
/** What goes into the file of a board. The theme of its project goes along, and in a folder the names of its pictures. */
export function textOf(board: Board, { handle, folder }: Pick<BoardFile, 'handle' | 'folder'>) {
  const all = texts(),
    mine = all.get(board) ?? new Map<string, string>(),
    end = /\.json$/i.test(handle.name) ? '.json' : '.md',
    key = end + !!folder,
    text = mine.get(key) ?? fileText(withPatterns(board), end, { pictures: !!folder });
  all.set(board, mine.set(key, text));
  return text;
}
