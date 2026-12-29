// Live lists: a block that shows the blocks a rule finds. Only the rule is kept, so a list is never out of date.
import { fieldOf, sortRows } from './cells.ts';
import { kindKey } from './looks.ts';
import { find } from './tree.ts';
import { inside, shownValue } from './totals.ts';
import { low, one } from './words.ts';
import type { Block, Board, Drawable, ListPlace, LiveList, Loose, Ref } from './types.ts';

/** The other boards of a board's project. projects.ts fills this in, because layout may not read storage itself. */
let nearby: (id: string) => Board[] = () => [];
let reading = false;
export const readProjectBoards = (fn: typeof nearby) => void (nearby = fn);
/** A board that is read for a list may hold lists itself; those do not read any further. */
function others(id: string) {
  if (reading) return [];
  reading = true;
  try {
    return nearby(id);
  } finally {
    reading = false;
  }
}

export interface Listed {
  board: Drawable;
  b: Block;
  /** What the rule wants beside the name. */
  value: string;
  ref: Ref;
}
type Holder = Pick<Block, 'id' | 'list'>;
/** All a list may choose from, whatever its rule says of kinds and fields. */
export function poolOf(board: Drawable, id: string, from?: ListPlace): { board: Drawable; b: Block }[] {
  // a part of a board that is exported still lists what the board holds
  const all = board.source ?? board,
    up = from === 'inside' ? id : from === 'around' ? find(all, id)?.parent : null,
    boards = from === 'project' && all.id ? [all, ...others(all.id)] : [all];
  return boards.flatMap((on) =>
    (up ? inside(on, up) : on.blocks).filter((b) => !(on === all && b.id === id)).map((b) => ({ board: on, b })),
  );
}
/** The blocks on a list, in its order. */
export function listed(board: Drawable, { id, list }: Holder): Listed[] {
  if (!list) return [];
  const { from, kind, field, not, value, show, sort } = list;
  const says = (on: Drawable, b: Block, name: string) => {
    const f = fieldOf(b, name);
    return f ? shownValue(on, b, f) : '';
  };
  const fits = (on: Drawable, b: Block) => {
    if (kind && kindKey(b.kind) !== kindKey(kind)) return false;
    if (!field) return true;
    const got = says(on, b, field);
    return (value ? low(got) === low(value) : !!got.trim()) !== !!not;
  };
  const out = poolOf(board, id, from)
    .filter((x) => fits(x.board, x.b))
    .map(({ board: on, b }): Listed => {
      const title = one(b.title) || 'Untitled';
      return {
        board: on,
        b,
        value: show ? one(says(on, b, show)) : '',
        ref: { board: on.id ?? '', block: b.id, title },
      };
    });
  return sort ? sortRows(out, 1, (x) => (sort === 'name' ? x.ref.title : x.value)) : out;
}

const PLACES: ListPlace[] = ['inside', 'around', 'project'];
/** Unknown data in, a rule out. */
export function cleanList(raw: Loose): LiveList | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const [kind, field, value, show] = [raw.kind, raw.field, raw.value, raw.show].map((v) =>
    typeof v === 'string' || typeof v === 'number' ? one(v) : '',
  );
  return {
    ...(PLACES.includes(raw.from) && { from: raw.from as ListPlace }),
    ...(kind && { kind }),
    ...(field && { field }),
    ...(field && raw.not === true && { not: true as const }),
    ...(field && value && { value }),
    ...(show && { show }),
    ...((raw.sort === 'name' || (raw.sort === 'shown' && show)) && { sort: raw.sort as 'name' | 'shown' }),
  };
}
/** A rule in one line: `project kind "quest" where "status" is not "done" show "owner" sort name`. */
export function writeList({ from, kind, field, not, value, show, sort }: LiveList) {
  const q = JSON.stringify;
  return [
    from,
    kind && `kind ${q(kind)}`,
    field && `where ${q(field)} is${not ? ' not' : ''}${value ? ' ' + q(value) : ''}`,
    show && `show ${q(show)}`,
    sort && `sort ${sort}`,
  ]
    .filter(Boolean)
    .join(' ');
}
export function readList(text: string): Loose {
  const T = '"((?:[^"\\\\]|\\\\.)*)"',
    // what is in quotes is put aside first, so that no name is taken for a word of the rule
    said: string[] = [],
    rule = text.replace(new RegExp(T, 'g'), (all) => {
      try {
        return `#${said.push(JSON.parse(all)) - 1}`;
      } catch {
        return '';
      }
    }),
    after = (word: string) => said[Number(rule.match(new RegExp(`\\b${word} #(\\d+)`))?.[1])];
  const where = rule.match(/\bwhere #(\d+) is\b( not\b)?(?: #(\d+))?/);
  return {
    from: rule.match(/\b(inside|around|project)\b/)?.[1],
    kind: after('kind'),
    field: where ? said[Number(where[1])] : undefined,
    not: !!where?.[2],
    value: where?.[3] && said[Number(where[3])],
    show: after('show'),
    sort: rule.match(/\bsort (name|shown)\b/)?.[1],
  };
}
/** How one entry reads in a text. */
export const entry = (board: Drawable, { board: on, ref, value }: Listed) =>
  ref.title + (on === (board.source ?? board) ? '' : ` (${on.name})`) + (value ? `: ${value}` : '');
