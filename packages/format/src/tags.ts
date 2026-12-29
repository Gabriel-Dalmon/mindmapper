// @names in notes. The ref a block keeps is what a name leads to; the name in the text is what a person sees of it.
import type { Block, Ref } from './types.ts';

export const TAG = '@';
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** What an @ may be followed by to mean this ref: it remembers "Board / Block", and either name may hold a slash. */
const names = (r: Ref) => {
  const parts = r.title.split(' / ');
  return r.block ? parts.slice(1).map((_, i) => parts.slice(i + 1).join(' / ')) : [r.title];
};
/** A text in pieces: plain ones, and names that lead somewhere. A name may run over a line end. */
export function tagged(text: string, refs: Ref[] = []): (string | { text: string; ref: Ref })[] {
  if (!refs.length || !text.includes(TAG)) return text ? [text] : [];
  const by = new Map<string, Ref>();
  for (const r of refs) for (const n of names(r)) if (n && !by.has(n)) by.set(n, r);
  const any = [...by.keys()]
    .sort((a, b) => b.length - a.length)
    .map((n) => esc(n).replace(/ /g, '\\s+'))
    .join('|');
  if (!any) return [text];
  const out: ReturnType<typeof tagged> = [];
  let at = 0;
  for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])@(${any})(?![\\p{L}\\p{N}])`, 'gu'))) {
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push({ text: m[0], ref: by.get(m[1].replace(/\s+/g, ' '))! });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
/** The refs a text names, each once. */
export const refsIn = (text: string, refs?: Ref[]) => [
  ...new Set(tagged(text, refs).flatMap((p) => (typeof p === 'string' ? [] : [p.ref]))),
];
type Notes = Pick<Block, 'note' | 'detail' | 'refs'>;
const both = (b: Notes) => b.note + '\n' + b.detail;
/** The refs that no note names. Only these need a mark of their own. */
export function untold(b: Notes): Ref[] {
  if (!b.refs) return [];
  const told = refsIn(both(b), b.refs);
  return b.refs.filter((r) => !told.includes(r));
}
/** The refs that stay when the notes change: one whose name was there and is not any more goes with it. */
export function kept(was: Notes, now: Pick<Notes, 'note' | 'detail'>): Ref[] {
  const refs = was.refs ?? [],
    before = refsIn(both(was), refs),
    after = refsIn(both({ ...now }), refs);
  return refs.filter((r) => !before.includes(r) || after.includes(r));
}
