// The browser's own database, for what is too big for local storage. It stays on this device: there is no server behind it.
// Everything on it is also held in memory, so reading never waits. Without a database, whoever uses it keeps to local storage.
const NAME = 'mindmapper',
  STORE = 'pictures';
let db: IDBDatabase | null = null;
const held = new Map<string, string>(),
  asked = new Set<string>();

const opened = () =>
  new Promise<IDBDatabase>((yes, no) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => yes(r.result);
    r.onerror = r.onblocked = () => no(new Error('no database'));
  });
const ended = (t: IDBTransaction) =>
  new Promise<boolean>((yes) => {
    t.oncomplete = () => yes(true);
    t.onerror = t.onabort = () => yes(false);
  });
/** Opens it and reads all there is. False when this browser has none to offer. */
export async function openShelf(): Promise<boolean> {
  try {
    const d = await opened(),
      t = d.transaction(STORE),
      keys = t.objectStore(STORE).getAllKeys(),
      all = t.objectStore(STORE).getAll();
    if (!(await ended(t))) return false;
    keys.result.forEach((k, i) => held.set(String(k), all.result[i]));
    d.onversionchange = () => d.close();
    d.onclose = () => (db = null);
    db = d;
    return true;
  } catch {
    return false;
  }
}
export const hasShelf = () => !!db;
export const onShelf = () => [...held.keys()];
export const fromShelf = (id: string) => held.get(id);
/** Whether all of it was written. Shown at once either way; what was not written is let go again. */
export async function toShelf(all: Record<string, string>): Promise<boolean> {
  const fresh = Object.keys(all).filter((id) => !held.has(id));
  for (const id of fresh) held.set(id, all[id]);
  let ok = false;
  try {
    const t = db!.transaction(STORE, 'readwrite');
    for (const id of Object.keys(all)) t.objectStore(STORE).put(all[id], id);
    ok = await ended(t);
  } catch {}
  if (!ok) for (const id of fresh) held.delete(id);
  return ok;
}
export function offShelf(ids: string[]) {
  for (const id of ids) held.delete(id);
  try {
    const t = db!.transaction(STORE, 'readwrite');
    for (const id of ids) t.objectStore(STORE).delete(id);
  } catch {}
}
/** Looks once for what another tab may have put there since. True when it was found. */
export async function lookAgain(id: string): Promise<boolean> {
  if (!db || asked.has(id)) return false;
  asked.add(id);
  try {
    const t = db.transaction(STORE),
      r = t.objectStore(STORE).get(id);
    if (!(await ended(t)) || !r.result) return false;
    held.set(id, r.result);
    return true;
  } catch {
    return false;
  }
}
