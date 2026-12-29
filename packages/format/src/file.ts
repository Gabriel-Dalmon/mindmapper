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
/**
 * All of a board, so that reading it back changes nothing. JSON when the file is called that, or else Markdown.
 * Leaving out the layout is for boards that never had one.
 */
export function fileText(board: Content, name: string, { layout = true, theme = true }: Want = {}) {
  const want = { layout, theme, hidden: true },
    whole = part(board, null);
  return /\.json$/i.test(name) ? toJSON(whole, want) + '\n' : toMarkdown(whole, want);
}
