// The browser's storage: every key of the app is read and written here, and whoever shows what is stored hears of changes.
/** Where boards, the templates people made, projects and project templates are kept, each under a key of its own. */
export const BOARD = 'blockplan.board.',
  TEMPLATE = 'blockplan.template.',
  PROJECT = 'blockplan.project.',
  STARTER = 'blockplan.starter.',
  /** What is remembered about backups. */
  BACKUP = 'blockplan.backup',
  /** Suggested shortcuts that were turned down. */
  IGNORED = 'blockplan.ignored';
const GROUPS = [BOARD, TEMPLATE, PROJECT, STARTER, BACKUP, IGNORED];
/** How often each group has changed. Other keys only hold where the screen was, which nobody waits for. */
const changes = new Map(GROUPS.map((g) => [g, 0])),
  listeners = new Set<(group: string) => void>();
/** Calls `f` with the group after anything in it changed, here or in another tab. */
export const onStored = (f: (group: string) => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
function changed(key: string) {
  const group = GROUPS.find((g) => key.startsWith(g));
  if (!group) return;
  changes.set(group, changes.get(group)! + 1);
  for (const f of listeners) f(group);
}
/** What `read` makes of these groups, worked out again only after one of them changed. */
export function kept<T>(groups: string[], read: () => T): () => T {
  let last: { at: string; value: T } | undefined;
  return () => {
    const at = groups.map((g) => changes.get(g)).join();
    if (last?.at !== at) last = { at, value: read() };
    return last.value;
  };
}
addEventListener('storage', (e) => {
  if (e.key) changed(e.key);
  else GROUPS.forEach(changed); // all of it was cleared
});

const mem = new Map<string, string>(); // stands in where the browser allows no storage
export const get = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return mem.get(k) ?? null;
  }
};
/** False when storage refused. */
export function put(k: string, v: string) {
  let ok = true;
  mem.set(k, v);
  try {
    localStorage.setItem(k, v);
  } catch {
    ok = false;
  }
  changed(k);
  return ok;
}
/** An id nothing else has. It starts with the time, so the later one sorts last. */
export const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/** Returns a way back. */
export function remove(k: string) {
  const raw = get(k);
  mem.delete(k);
  try {
    localStorage.removeItem(k);
  } catch {}
  changed(k);
  return () => raw != null && put(k, raw);
}
const names = () => {
  try {
    return Object.keys(localStorage);
  } catch {
    return [...mem.keys()];
  }
};
/** Everything in a group, as it is stored. */
export const dump = (at: string) =>
  names()
    .filter((k) => k.startsWith(at))
    .map((k) => ({ id: k.slice(at.length), raw: get(k) }));
/** Writes all of these, or none. Returns a function that puts the earlier state back, or null if storage refused. */
export function writeAll(entries: { key: string; raw: string }[]) {
  const old = entries.map(({ key }) => ({ key, raw: get(key) }));
  const back = () => {
    for (const o of old) if (o.raw == null) remove(o.key);
    let fine = true;
    for (const o of old) if (o.raw != null && !put(o.key, o.raw)) fine = false;
    return fine;
  };
  for (const e of entries)
    if (!put(e.key, e.raw)) {
      back();
      return null;
    }
  return back;
}
/** While developing, writing to what others hold throws instead of going unnoticed. */
export function frozen<T extends object>(o: T): T {
  if (import.meta.env.DEV) {
    Object.freeze(o);
    for (const v of Object.values(o)) if (v && typeof v === 'object' && !Object.isFrozen(v)) frozen(v);
  }
  return o;
}
/** One key, for whoever is to keep something there without knowing of storage. */
export const slot = (key: string) => ({ get: () => get(key), put: (v: string) => void put(key, v) });
