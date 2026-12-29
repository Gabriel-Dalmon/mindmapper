// A board as a file: what is written into it, and what makes a file one.
import { toJSON } from './json.ts';
import { parse, toMarkdown } from './markdown.ts';
import { part, type Want } from './part.ts';
import { readProject } from './projecttext.ts';
import type { Content, Parsed } from './types.ts';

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
const isJSON = (text: string) => text.trimStart().startsWith('{'),
  wordsIn = (text: string) => text.toLowerCase().match(/\p{L}{2,}/gu) ?? [];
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
  return isJSON(text) || (/^\s*[-*] /m.test(text) && !lostFrom(text, fileText(got, '.md'))) ? got : null;
}
/**
 * All of a board, so that reading it back changes nothing. JSON when the file is called that, or else Markdown.
 * Leaving out the layout is for boards that never had one.
 */
export function fileText(board: Content, name: string, { layout = true, theme = true }: Want = {}) {
  const want = { layout, theme, hidden: true },
    whole = part(board, null);
  return /\.json$/i.test(name) ? toJSON(whole, want) + '\n' : toMarkdown(whole, want);
}
