// Templates people made themselves: whole boards, kept under a key of their own so nothing takes them for boards.
import { kept, TEMPLATE, put, remove } from './storage';
import { HERE, repoint, setRefs } from './refs';
import { listTemplates, makeId } from './store';
import type { Block, Board, Content } from './types';

export const templates = kept([TEMPLATE], (): Board[] =>
  listTemplates().toSorted((a, b) => a.name.localeCompare(b.name)),
);
/** The structure alone: everything a person would fill in is empty. */
export const bare = (c: Content & { id?: string }): Content => ({
  ...c,
  inbox: [],
  blocks: c.blocks.map((b) => {
    const { picture: _, ...rest } = b,
      it: Block = { ...rest, note: '', detail: '', fields: b.fields.map((f) => ({ ...f, value: '' })) };
    setRefs(it, b.refs?.filter((r) => r.board === HERE || r.board === c.id) ?? []); // other boards are content
    return it;
  }),
});
/** Writes a new template, or over the one with this id. False when storage refused; an older one then stays. */
export function saveTemplate(from: Content & { id?: string }, id = makeId()) {
  const t = { ...structuredClone(from), id, updated: Date.now() };
  // What points within the board names no board, so it follows every board started from this.
  repoint(t, t.blocks, (r) => (r.board === from.id ? { ...r, board: HERE } : null));
  return put(TEMPLATE + id, JSON.stringify(t));
}
export const removeTemplate = (id: string) => remove(TEMPLATE + id);
