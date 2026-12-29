// One block of a board as a board of its own, and what an export may leave out.
import type { Content, Link, Part } from './types.ts';
import { find, must, within } from './tree.ts';
import { patternOf, styleOf } from './kinds.ts';
import { isLoose } from './links.ts';
import { one } from './words.ts';

// One block with everything inside it, as a board of its own. Links that leave it are listed in `outside`.
export function part(board: Content, id: string | null): Part {
  const top = id && find(board, id);
  if (!top) return board;
  const inner = new Set(board.blocks.filter((b) => within(board, b.id, id)).map((b) => b.id)),
    // a loose end leads nowhere, so not out of the part either
    ends = (l: Link) => {
      if (!l.from && !l.to) return inner.has(l.on ?? '') ? 2 : 0;
      return Number(!l.from || inner.has(l.from)) + Number(!l.to || inner.has(l.to));
    };
  return {
    ...board,
    source: board,
    name: one(top.title) || 'Untitled',
    partOf: one(board.name),
    inbox: [],
    links: board.links.filter((l) => ends(l) === 2),
    blocks: board.blocks.filter((b) => inner.has(b.id)).map((b) => (b.id === id ? { ...b, parent: null } : b)),
    outside: board.links
      .filter((l) => ends(l) === 1 && !isLoose(l))
      .map((l) => {
        const o = must(board, inner.has(l.from) ? l.to : l.from);
        return { ...l, other: o.id, title: one(o.title) || 'Untitled' };
      }),
    kinds: board.kinds?.filter((p) => board.blocks.some((b) => inner.has(b.id) && patternOf({ kinds: [p] }, b.kind))),
    linkStyles: board.linkStyles?.filter((s) =>
      board.links.some((l) => ends(l) === 2 && styleOf({ linkStyles: [s] }, l.label)),
    ),
  };
}

/** What to leave out of an export. */
export interface Want {
  layout?: boolean;
  hidden?: boolean;
  /** How kinds and labels look. As `layout` when not said; without it, a layout spells it out for each block and link. */
  theme?: boolean;
  /** Names the pictures of blocks in Markdown too, for when they are beside it as files. */
  pictures?: boolean;
}
