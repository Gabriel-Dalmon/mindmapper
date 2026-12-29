// Finding a text to put another in its place: in names, field values, notes, link labels and ideas.
import { nameOf } from './tree.ts';
import { plain } from './search.ts';
import { isSum } from './totals.ts';
import { one } from './words.ts';
import type { Board } from './types.ts';

export interface Wanted {
  find: string;
  to: string;
  /** Not inside longer words. */
  whole: boolean;
}
/** One text that has it, once or more. */
export interface Spotted {
  key: string;
  /** What it belongs to, and which part of that it is. */
  what: 'block' | 'link' | 'idea';
  id: string;
  title: string;
  part: string;
  text: string;
  count: number;
}
const letter = /[\p{L}\p{N}]/u;
/** Where a text has it. Capitals and accents do not matter. */
function spots(text: string, { find, whole }: Wanted) {
  const low = plain(text),
    q = plain(find.trim().normalize('NFC')),
    at: number[] = [];
  if (!q) return at;
  for (let i = low.indexOf(q); i >= 0; i = low.indexOf(q, i + 1)) {
    if (whole && (letter.test(text[i - 1] ?? '') || letter.test(text[i + q.length] ?? ''))) continue;
    at.push(i);
    i += q.length - 1;
  }
  return at;
}
export interface Piece {
  text: string;
  /** What goes, and what comes in its place. */
  to?: string;
}
/** A text in pieces, those that change with what they become. A capital at the start stays one. */
export function pieces(raw: string, want: Wanted): Piece[] {
  const text = raw.normalize('NFC'),
    long = want.find.trim().normalize('NFC').length,
    to = want.to.trim(),
    small = want.find.trim()[0],
    out: Piece[] = [];
  let last = 0;
  for (const i of spots(text, want)) {
    if (i > last) out.push({ text: text.slice(last, i) });
    const was = text.slice(i, (last = i + long)),
      raised = was[0] !== was[0].toLowerCase() && small === small.toLowerCase();
    out.push({ text: was, to: raised ? to.slice(0, 1).toUpperCase() + to.slice(1) : to });
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
const swap = (text: string, want: Wanted) => {
  const all = pieces(text, want);
  return all.some((p) => p.to !== undefined) ? all.map((p) => p.to ?? p.text).join('') : text;
};

/** Goes through all that can be replaced. `take` gets each text and may give another for it. */
function each(board: Board, take: (at: Omit<Spotted, 'count'>) => string) {
  for (const b of board.blocks) {
    const at = (part: string, text: string, key: string) =>
      take({ key: `${b.id} ${key}`, what: 'block', id: b.id, title: one(b.title) || 'Untitled', part, text });
    b.title = one(at('Name', b.title, 'title'));
    for (const f of b.fields) if (!isSum(f.value)) f.value = one(at(f.name, f.value, 'field ' + f.name));
    b.note = at('Note', b.note, 'note');
    b.detail = at('Hidden note', b.detail, 'detail');
  }
  const end = (id: string) => (id ? nameOf(board, id) : 'the map');
  for (const l of board.links)
    l.label = one(
      take({
        key: `link ${l.id}`,
        what: 'link',
        id: l.id,
        title: `${end(l.from)}, ${end(l.to)}`,
        part: 'Link',
        text: l.label,
      }),
    );
  board.inbox = board.inbox
    .map((text, i) => one(take({ key: `idea ${i}`, what: 'idea', id: String(i), title: 'Inbox', part: 'Idea', text })))
    .filter(Boolean);
}
/** Every text on a board that has it. */
export function spotted(board: Board, want: Wanted): Spotted[] {
  const out: Spotted[] = [];
  each(structuredClone(board), (at) => {
    const count = spots(at.text.normalize('NFC'), want).length;
    if (count) out.push({ ...at, count });
    return at.text;
  });
  return out;
}
/** Edits the board it is given: everywhere, or only in the text with this key. */
export function replaceOn(board: Board, want: Wanted, only?: string) {
  each(board, ({ key, id, what, text }) => {
    if (only !== undefined && key !== only) return text;
    const next = swap(text, want);
    if (next !== text && what === 'block') keepMentions(board, id, text, want);
    return next;
  });
}
/** An @name leads somewhere because its shortcut remembers that name, so the two change together. */
function keepMentions(board: Board, id: string, text: string, want: Wanted) {
  const b = board.blocks.find((x) => x.id === id);
  for (const r of b?.refs ?? []) {
    // "Board / Block" is remembered, and only the block is mentioned
    const cut = r.block ? r.title.indexOf(' / ') + 3 : 0,
      name = r.title.slice(cut);
    if (text.includes('@' + name)) r.title = r.title.slice(0, cut) + swap(name, want);
  }
}
