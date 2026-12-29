// Live lists: a block that shows the blocks a rule finds. Only the rule is kept, so a list is never out of date.
import { fieldOf, sortRows } from './cells.ts';
import { kindKey } from './looks.ts';
import { find } from './tree.ts';
import { inside, shownValue } from './totals.ts';
import { low, one } from './words.ts';
import type { Block, Condition, Board, Drawable, ListPlace, LiveList, Loose, Ref } from './types.ts';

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
  /** What the field it is grouped by says, '' for nothing. */
  group: string;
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
  const { from, kind, where = [], show, group, sort } = list,
    // asked for once, whichever way it is written
    either = new Map<string, Set<string>>(),
    rest = where.filter((c) => {
      if (c.not || !c.value) return true;
      either.set(low(c.field), (either.get(low(c.field)) ?? new Set()).add(low(c.value)));
      return false;
    });
  const says = (on: Drawable, b: Block, name: string) => {
    const f = fieldOf(b, name);
    return f ? shownValue(on, b, f).trim() : '';
  };
  const fits = (on: Drawable, b: Block) =>
    (!kind || kindKey(b.kind) === kindKey(kind)) &&
    [...either].every(([field, values]) => values.has(low(says(on, b, field)))) &&
    rest.every(({ field, value, not }) => {
      const got = says(on, b, field);
      return (value ? low(got) === low(value) : !!got) !== !!not;
    });
  const out = poolOf(board, id, from)
    .filter((x) => fits(x.board, x.b))
    .map(({ board: on, b }): Listed => {
      const title = one(b.title) || 'Untitled';
      return {
        board: on,
        b,
        value: show ? one(says(on, b, show)) : '',
        group: group ? one(says(on, b, group)) : '',
        ref: { board: on.id ?? '', block: b.id, title },
      };
    });
  return sort ? sortRows(out, 1, (x) => (sort === 'name' ? x.ref.title : x.value)) : out;
}
/** The entries of a list by group, in the order in which groups first come up; those without one last. */
export function grouped<T extends Pick<Listed, 'group'>>(all: T[]): { name: string; entries: T[] }[] {
  const by = new Map<string, { name: string; entries: T[] }>();
  for (const x of all) {
    const g = by.get(low(x.group));
    if (g) g.entries.push(x);
    else by.set(low(x.group), { name: x.group, entries: [x] });
  }
  return [...by.values()].sort((a, b) => +!a.name - +!b.name);
}
/** What stands above a group. */
export const groupName = ({ group }: LiveList, name: string) => name || `No ${group}`;

const PLACES: ListPlace[] = ['inside', 'around', 'project'];
const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? one(v) : '');
/** Unknown data in, a rule out. A rule from before there could be several conditions has one beside the rest. */
export function cleanList(raw: Loose): LiveList | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const [kind, show, group] = [raw.kind, raw.show, raw.group].map(text),
    where = ((Array.isArray(raw.where) ? raw.where : [raw]) as Loose[]).flatMap((c): Condition[] => {
      const [field, value] = [c?.field, c?.value].map(text);
      return field ? [{ field, ...(value && { value }), ...(c.not === true && { not: true as const }) }] : [];
    });
  return {
    ...(PLACES.includes(raw.from) && { from: raw.from as ListPlace }),
    ...(kind && { kind }),
    ...(where.length && { where }),
    ...(show && { show }),
    ...(group && { group }),
    ...((raw.sort === 'name' || (raw.sort === 'shown' && show)) && { sort: raw.sort as 'name' | 'shown' }),
  };
}
/** A rule in one line: `project kind "quest" where "status" is not "done" and "owner" is show "owner" sort name`. */
export function writeList({ from, kind, where, show, group, sort }: LiveList) {
  const q = JSON.stringify,
    all = where?.map(({ field, value, not }) => `${q(field)} is${not ? ' not' : ''}${value ? ' ' + q(value) : ''}`);
  return [
    from,
    kind && `kind ${q(kind)}`,
    all?.length && `where ${all.join(' and ')}`,
    show && `show ${q(show)}`,
    group && `group ${q(group)}`,
    sort && `sort ${sort}`,
  ]
    .filter(Boolean)
    .join(' ');
}
export function readList(line: string): Loose {
  // what is in quotes is put aside first, so that no name is taken for a word of the rule
  const said: string[] = [],
    rule = line.replace(/"((?:[^"\\]|\\.)*)"/g, (all) => {
      try {
        return `#${said.push(JSON.parse(all)) - 1}`;
      } catch {
        return '';
      }
    }),
    after = (word: string) => said[Number(rule.match(new RegExp(`\\b${word} #(\\d+)`))?.[1])];
  return {
    from: rule.match(/\b(inside|around|project)\b/)?.[1],
    kind: after('kind'),
    where: [...rule.matchAll(/#(\d+) is\b( not\b)?(?: #(\d+))?/g)].map(([, field, not, value]) => ({
      field: said[Number(field)],
      value: value && said[Number(value)],
      not: !!not,
    })),
    show: after('show'),
    group: after('group'),
    sort: rule.match(/\bsort (name|shown)\b/)?.[1],
  };
}
/** How one entry reads in a text. */
export const entry = (board: Drawable, { board: on, ref, value }: Listed) =>
  ref.title + (on === (board.source ?? board) ? '' : ` (${on.name})`) + (value ? `: ${value}` : '');
