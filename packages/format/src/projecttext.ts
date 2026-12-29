// A whole project as one text, for an AI or another app, and back into its boards.
import { parse, toMarkdown } from './markdown.ts';
import { toJSON } from './json.ts';
import type { Want } from './part.ts';
import { targetOf, titleOf } from './refs.ts';
import type { Board, Loose, Parsed, Project } from './types.ts';

const FORMAT = 'mindmapper-project',
  ABOUT =
    'Several boards that belong together. A "# " line starts a board, "Board:" is its id, and "=> board/block" points to a block on another board. Keep the ids as they are';
/** Refs remember names; inside one text they can all be the present ones. */
const named = (board: Board, all: Board[]): Board => ({
  ...board,
  blocks: board.blocks.map((b) =>
    b.refs
      ? {
          ...b,
          refs: b.refs.map((r) => {
            const to = targetOf(all, r);
            return to ? { ...r, title: titleOf(to.board, r.block) ?? r.title } : r;
          }),
        }
      : b,
  ),
});
export function projectMarkdown(p: Project, boards: Board[], want: Want = {}) {
  const parts = boards.map((b) => toMarkdown(named(b, boards), want).replace('\n', `\nBoard: ${b.id}\n`));
  return [`Project: ${p.name}`, `<!-- ${ABOUT}. -->`, '', parts.join('\n')].join('\n');
}
export const projectJSON = (p: Project, boards: Board[], want: Want = {}) =>
  JSON.stringify(
    {
      format: FORMAT,
      version: 1,
      about: 'boards that belong together. refs point from a block to a board, or to a block on it, by id.',
      name: p.name,
      boards: boards.map((b) => ({ id: b.id, ...JSON.parse(toJSON(named(b, boards), want)) })),
    },
    null,
    2,
  ) + '\n';

export interface ProjectText {
  name: string;
  /** `id` is null when the text gives none. */
  boards: { id: string | null; inc: Parsed }[];
}
const unfenced = (text: string) => {
  const t = text.trim();
  return t.match(/^```\w*[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/m)?.[1].trim() ?? t;
};
/** Null for anything that is not a project. */
export function readProject(source: string): ProjectText | null {
  const text = unfenced(source),
    boards: ProjectText['boards'] = [],
    used = new Set<string>();
  const add = (id: unknown, t: string) => {
    const inc = parse(t),
      own = typeof id === 'string' && /^[\w-]{1,64}$/.test(id) && !used.has(id) ? id : null;
    if (own) used.add(own);
    boards.push({ id: own, inc });
  };
  let name = '';
  if (text.startsWith('{')) {
    let raw: Loose;
    try {
      raw = JSON.parse(text);
    } catch {
      return null;
    }
    if (raw?.format !== FORMAT || !Array.isArray(raw.boards)) return null;
    name = String(raw.name ?? '');
    for (const b of raw.boards) if (b && typeof b === 'object') add(b.id, JSON.stringify(b));
  } else {
    // words of an AI may come before it
    const top = text.match(/^(?:# )?Project:[ \t]*(.*)$/m);
    if (!top) return null;
    const rest = text.slice(top.index! + top[0].length),
      parts = rest.split(/^(?=# )/m).filter((t) => t.startsWith('# '));
    if (!parts.length || text.slice(0, top.index).match(/^# |^\s*[-*] /m)) return null; // a board that only mentions one
    name = top[1];
    for (const t of parts) {
      const id = t.match(/^# .*\r?\n\s*Board:[ \t]*([\w-]+)[ \t]*$/m);
      add(id?.[1], id ? t.replace(/^\s*Board:.*\r?\n?/m, '') : t);
    }
  }
  if (!boards.length) return null;
  return { name: name.trim() || 'Untitled project', boards };
}
