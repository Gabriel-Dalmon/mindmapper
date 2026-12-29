// Blocks named in what is written: with an @ while typing, or found afterwards.
import { get, put, IGNORED, kept } from './storage';
import { find, within } from './tree';
import { reflow } from './spacing';
import { keyOf, setRefs, titleOf } from './refs';
import { plain } from './search';
import { edit } from './store';
import type { Block, Board } from './types';

export interface Place {
  board: Board;
  b: Block;
}
/** The @name being typed just before the caret: where it starts, and what there is of it. */
export function mentionAt(text: string, caret: number) {
  const m = text.slice(0, caret).match(/(?:^|[\s([{])@([^\s@][^@\n]{0,39})?$/);
  if (!m) return null;
  const query = m[1] ?? '';
  return { from: caret - query.length - 1, query };
}
/** Blocks whose name goes on from `query`, or has a word that does. Boards that come first win. */
export function named(boards: Board[], query: string, but: { board: string; block: string }, most = 6): Place[] {
  const q = plain(query.normalize('NFC')),
    first: Place[] = [],
    later: Place[] = [];
  for (const board of boards)
    for (const b of board.blocks) {
      const t = plain(b.title.normalize('NFC'));
      if (!t || (board.id === but.board && b.id === but.block)) continue;
      if (t.startsWith(q)) first.push({ board, b });
      else if (t.includes(' ' + q)) later.push({ board, b });
    }
  return [...first, ...later].slice(0, most);
}

export interface Suggestion {
  from: Place;
  to: Place;
  key: string;
}
const letter = /[\p{L}\p{N}]/u;
/** What the person turned down. */
export const ignored = kept([IGNORED], (): string[] => {
  try {
    const got: unknown = JSON.parse(get(IGNORED) ?? '[]');
    return Array.isArray(got) ? got.map(String) : [];
  } catch {
    return [];
  }
});
export const ignore = (key: string) => put(IGNORED, JSON.stringify([...ignored(), key].slice(-3000)));
export const unignore = (key: string) => put(IGNORED, JSON.stringify(ignored().filter((k) => k !== key)));

/** Whether a text has this name as words of its own. Both without capitals and accents. */
function says(text: string, name: string) {
  for (let i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1))
    if (!letter.test(text[i - 1] ?? '') && !letter.test(text[i + name.length] ?? '')) return true;
  return false;
}
const joined = (x: Place, y: Place) =>
  x.b.refs?.some((r) => r.board === y.board.id && (r.block === y.b.id || (!r.block && x.board !== y.board))) ||
  (x.board.id === y.board.id &&
    (within(x.board, x.b.id, y.b.id) ||
      x.board.links.some((l) => (l.from === x.b.id && l.to === y.b.id) || (l.from === y.b.id && l.to === x.b.id))));
/** Blocks named in the note or fields of another without being linked to it. `only`: those named in one block. */
export function suggestions(boards: Board[], only?: { board: string; block: string }): Suggestion[] {
  const names = new Map<string, Place | null>(),
    no = new Set(ignored()),
    out: Suggestion[] = [];
  for (const board of boards)
    for (const b of board.blocks) {
      const name = plain(b.title.normalize('NFC')).trim();
      // a name that several blocks have says nothing about which is meant
      if (name.length > 2 && letter.test(name)) names.set(name, names.has(name) ? null : { board, b });
    }
  for (const board of boards) {
    if (only && only.board !== board.id) continue;
    for (const b of board.blocks) {
      if (only && only.block !== b.id) continue;
      const text = plain([b.note, b.detail, ...b.fields.map((f) => f.value)].join('\n').normalize('NFC')),
        from = { board, b };
      if (!text.trim()) continue;
      for (const [name, to] of names) {
        if (!to || to.b === b || !says(text, name) || joined(from, to) || joined(to, from)) continue;
        const key = `${keyOf({ board: board.id, block: b.id })}>${keyOf({ board: to.board.id, block: to.b.id })}`;
        if (!no.has(key)) out.push({ from, to, key });
      }
    }
  }
  return out;
}
/** Makes the block point to what it names. False when it could not be saved. */
export const accept = ({ from, to }: Suggestion) =>
  edit(from.board.id, (b) => {
    const it = find(b, from.b.id);
    if (it)
      setRefs(it, [...(it.refs ?? []), { board: to.board.id, block: to.b.id, title: titleOf(to.board, to.b.id)! }]);
    if (it) reflow(b, it.id);
  });
export const unaccept = ({ from, to }: Suggestion) =>
  edit(from.board.id, (b) => {
    const it = find(b, from.b.id),
      key = keyOf({ board: to.board.id, block: to.b.id });
    if (it?.refs)
      setRefs(
        it,
        it.refs.filter((r) => keyOf(r) !== key),
      );
  });
