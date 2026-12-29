// A board as a file: what is written into it, and what makes a file one.
import { toJSON } from './json.ts';
import { parse, toMarkdown } from './markdown.ts';
import { part, type Want } from './part.ts';
import { readProject } from './projecttext.ts';
import { HERE, repoint } from './refs.ts';
import type { Board, Content, Parsed } from './types.ts';

/** A copied or half-copied backup is still recognised, so it can be explained rather than read as an outline. */
export const isBackup = (text: string) => /^\s*\{\s*"format"\s*:\s*"mindmapper-backup"/.test(text);
/** Without what some editors change on their own. */
export const plainText = (text: string) => text.replace(/^\ufeff/, '').replace(/\r\n/g, '\n');
/** The board in a file, or null when there is none in it. */
export function readBoard(text: string): Parsed | null {
  if (!text.trim() || isBackup(text)) return null;
  try {
    if (readProject(text)) return null;
    const got = parse(text);
    return got.blocks.length || got.inbox.length ? got : null;
  } catch {
    return null;
  }
}
export const isJSON = (text: string) => text.trimStart().startsWith('{');
const wordsIn = (text: string) => text.toLowerCase().match(/\p{L}{2,}/gu) ?? [];
/**
 * Any text can be read as an outline, so this finds the first line that would be gone from what is written in its place.
 */
export function lostFrom(text: string, written: string): string | null {
  if (isJSON(text)) return null;
  const kept = new Set(wordsIn(written)),
    // headings, defaults, and what is worked out again each time
    own = /^\s*(#{2,} (blocks|links|relations|connections|inbox)\b|<!--.*-->\s*$|= |=> |(structure|detail): )/i;
  return (
    text
      .split('\n')
      .find((l) => !own.test(l) && wordsIn(l.replace('{plain}', '')).some((w) => !kept.has(w)))
      ?.trim() ?? null
  );
}
/** The board in a file that is one, and nothing more: only such a file may be written over. */
export function onlyBoard(text: string): Parsed | null {
  const got = readBoard(text);
  if (!got || got.isPart) return null;
  return isJSON(text) || (/^\s*[-*] /m.test(text) && !lostFrom(text, fileText(got, '.md', { pictures: true })))
    ? got
    : null;
}
/**
 * All of a board, so that reading it back changes nothing. JSON when the file is called that, or else Markdown.
 * Leaving out the layout is for boards that never had one.
 */
export function fileText(board: Content, name: string, { layout = true, theme = true, pictures }: Want = {}) {
  const want = { layout, theme, pictures, hidden: true },
    whole = part(board, null);
  return /\.json$/i.test(name) ? toJSON(whole, want) + '\n' : toMarkdown(whole, want);
}
/** Whether a text says everything about its board, as `fileText` does: what it leaves out is then not there. */
export const isWhole = ({ given, blocks, isPart }: Parsed) =>
  !isPart && blocks.length > 0 && blocks.every((b) => given.get(b.id)?.id && given.get(b.id)!.pos);
/** Makes a board exactly what such a text says. `pictures`: the text names them too, or else blocks keep theirs. */
export function become(board: Board, whole: Parsed, pictures: boolean) {
  const { given: _, hasStructure: __, isPart: ___, ...content } = whole,
    old = new Map(board.blocks.map((b) => [b.id, b.picture]));
  if (!pictures)
    for (const b of content.blocks) {
      const id = old.get(b.id);
      if (id) b.picture ??= id;
    }
  putIn(board, content);
  repoint(board, board.blocks, (r) => (r.board === HERE ? { ...r, board: board.id } : null));
}
/** Gives a board other contents. It stays the same board. */
export function putIn(board: Board, { name, structure, detail, blocks, links, inbox, kinds, linkStyles }: Content) {
  const nameless = new Set(board.blocks.filter((b) => !b.title).map((b) => b.id));
  delete board.kinds;
  delete board.linkStyles;
  Object.assign(board, { name, structure, detail, links, inbox }, kinds && { kinds }, linkStyles && { linkStyles });
  // a text has to call a block something
  board.blocks = blocks.map((b) => (b.title === 'Untitled' && nameless.has(b.id) ? { ...b, title: '' } : b));
}
