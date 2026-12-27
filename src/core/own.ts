// Templates people made themselves: whole boards, kept under a key of their own so nothing takes them for boards.
import { list, makeId, put, remove, TEMPLATE } from './store';
import type { Board, Content } from './types';

export const templates = (): Board[] => list(TEMPLATE).sort((a, b) => a.name.localeCompare(b.name));
/** The structure alone: everything a person would fill in is empty. */
export const bare = (c: Content): Content => ({
  ...c,
  inbox: [],
  blocks: c.blocks.map((b) => ({ ...b, note: '', detail: '', fields: b.fields.map((f) => ({ ...f, value: '' })) })),
});
/** Writes a new template, or over the one with this id. False when storage refused; an older one then stays. */
export const saveTemplate = (from: Content, id = makeId()) =>
  put(TEMPLATE + id, JSON.stringify({ ...from, id, updated: Date.now() }));
export const removeTemplate = (id: string) => remove(id, TEMPLATE);
