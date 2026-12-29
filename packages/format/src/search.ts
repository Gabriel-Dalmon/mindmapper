// Finds text on any board. Capitals and accents do not matter, and every word has to be found somewhere in the same thing.
import { nameOf, pathOf } from './tree.ts';
import type { Board } from './types.ts';

export interface Hit {
  what: 'block' | 'link' | 'idea';
  id: string;
  title: string;
  /** Where in the board it is, and the text around what was found when that is not the title. */
  path: string;
  text: string;
  /** Lower is better. */
  rank: number;
}
export interface Found {
  board: Board;
  /** The board's own name matches. */
  named: boolean;
  hits: Hit[];
}

/** Without capitals and accents, and as long as `text`, so places found in one are right in the other. */
export function plain(text: string) {
  if (/^[\0-\x7f]*$/.test(text)) return text.toLowerCase();
  let out = '';
  for (let i = 0; i < text.length; i++) out += (text[i].normalize('NFD')[0].toLowerCase() || ' ')[0];
  return out;
}
export const wordsOf = (query: string) => plain(query.normalize('NFC')).split(/\s+/).filter(Boolean);
/** Cuts a text into pieces, with the found ones marked. */
export function marked(text: string, words: string[]): { text: string; hit: boolean }[] {
  const low = plain(text),
    on = new Uint8Array(text.length);
  for (const w of words)
    for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) on.fill(1, i, i + w.length);
  const out: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const hit = !!on[i],
      last = out.at(-1);
    if (last?.hit === hit) last.text += text[i];
    else out.push({ text: text[i], hit });
  }
  return out;
}
/** The part of a long text around the first word found. */
function around(text: string, words: string[]) {
  const t = text.normalize('NFC').replace(/\s+/g, ' ').trim(),
    low = plain(t),
    at = Math.min(...words.map((w) => low.indexOf(w)).filter((i) => i >= 0)),
    from = at > 30 ? t.lastIndexOf(' ', at - 15) + 1 : 0,
    to = from + 90;
  return (from ? '…' : '') + t.slice(from, to).trim() + (to < t.length ? '…' : '');
}

function inBoard(board: Board, words: string[]): Hit[] {
  const has = (t: string, how: 'every' | 'some' = 'every') => {
    const low = plain(t.normalize('NFC'));
    return words[how]((w) => low.includes(w));
  };
  const hits: Hit[] = [],
    starts = (t: string) => plain(t.normalize('NFC')).startsWith(words[0]);
  for (const b of board.blocks) {
    const fields = b.fields.map((f) => `${f.name}: ${f.value}`);
    if (!has([b.title, b.kind, ...fields, b.note, b.detail].join('\n'))) continue;
    const hit: Hit = {
      what: 'block',
      id: b.id,
      title: b.title.normalize('NFC') || 'Untitled',
      path: pathOf(board, b),
      text: '',
      rank: 0,
    };
    if (has(b.title)) hit.rank = starts(b.title) ? 0 : 1;
    else {
      // what a hidden note says stays hidden until its card is open
      const seen = [b.kind, ...fields, b.note].filter(Boolean),
        at = seen.find((t) => has(t)) ?? seen.find((t) => has(t, 'some'));
      hit.text = at ? around(at, words) : has(b.detail, 'some') ? 'In the hidden note' : '';
      hit.rank = !at ? 4 : at === b.note ? 3 : 2;
    }
    hits.push(hit);
  }
  const end = (id: string) => (id ? nameOf(board, id) : 'the map');
  for (const l of board.links)
    if (l.label && has(l.label))
      hits.push({
        what: 'link',
        id: l.id,
        title: l.label.normalize('NFC'),
        path: '',
        text: `Link: ${end(l.from)} ${l.dir === '->' ? '→' : l.dir === '<->' ? '↔' : '—'} ${end(l.to)}`,
        rank: 2,
      });
  board.inbox.forEach((t, i) => {
    if (has(t))
      hits.push({ what: 'idea', id: String(i), title: around(t, words), path: '', text: 'In the inbox', rank: 2 });
  });
  return hits.sort((a, b) => a.rank - b.rank);
}
/** Only what a block may point to: boards and blocks, apart from the block itself and the board it is on. */
export const targets = (found: Found[], board: string, block: string): Found[] =>
  found
    .map((f) => ({
      board: f.board,
      named: f.named && f.board.id !== board,
      hits: f.hits.filter((h) => h.what === 'block' && !(h.id === block && f.board.id === board)),
    }))
    .filter((f) => f.named || f.hits.length);
/** Boards with something in them that matches: the best matches first, and the open board before equals. */
export function search(boards: Board[], query: string, open: string): Found[] {
  const words = wordsOf(query);
  if (!words.length) return [];
  const best = (f: Found) => (f.named ? 0 : f.hits[0].rank);
  return boards
    .map((board): Found => {
      const name = plain(board.name.normalize('NFC'));
      return { board, named: words.every((w) => name.includes(w)), hits: inBoard(board, words) };
    })
    .filter((f) => f.named || f.hits.length)
    .sort((a, b) => best(a) - best(b) || +(b.board.id === open) - +(a.board.id === open));
}
