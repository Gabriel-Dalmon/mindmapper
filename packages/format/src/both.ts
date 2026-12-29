// Two versions of a board made from the same one, brought together. What only one side changed is taken from that side.
// Only where both changed the same thing does someone have to choose.
import { writeBorder } from './border.ts';
import { isLoose, nextLinkId } from './links.ts';
import { writeList } from './livelist.ts';
import { kindKey } from './looks.ts';
import { keyOf } from './refs.ts';
import { find } from './tree.ts';
import type { Block, Board, Field, Link, Loose, Ref } from './types.ts';
import { low } from './words.ts';

/** One thing that both sides changed, each in its own way. */
export interface Clash {
  /** The same as long as it is about the same thing. */
  key: string;
  /** The block it is about, and what of it. */
  title: string;
  what: string;
  here: string;
  there: string;
}
export interface Both {
  board: Board;
  clashes: Clash[];
  /** Blocks that are not just as on the other side, so they may lie on others. */
  moved: string[];
  /** Blocks of this side that got another id, because the other side gave theirs to a different new block. */
  renamed: Map<string, string>;
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Parts of a block that belong together. Without a name nobody is asked: the other side's is taken. */
interface Part {
  keys: (keyof Block)[];
  name?: string;
  show?: (b: Block) => string;
}
const PARTS: Part[] = [
  { keys: ['title'], name: 'Name' },
  { keys: ['kind'], name: 'Kind' },
  { keys: ['note'], name: 'Note' },
  { keys: ['detail'], name: 'Hidden note' },
  { keys: ['color', 'ownColor'], name: 'Colour', show: (b) => b.color },
  { keys: ['look'], name: 'Look' },
  { keys: ['border'], name: 'Border', show: (b) => (b.border ? writeBorder(b.border) : '') },
  { keys: ['list'], name: 'Live list', show: (b) => (b.list ? writeList(b.list) || 'Everything' : '') },
  { keys: ['picture'], name: 'Picture', show: (b) => (b.picture ? 'A picture' : '') },
  { keys: ['shape', 'area'], name: 'Shape', show: (b) => (b.shape ? 'A drawn shape' : '') },
  { keys: ['w', 'h'] },
  { keys: ['open'] },
  { keys: ['full'] },
  { keys: ['graph'] },
  { keys: ['entrance'] },
];
/** Undefined when it says nothing. */
const valueOf = (b: Block | undefined, { keys }: Part) => {
  const all = b && keys.map((k) => b[k] || undefined);
  return all?.some((v) => v !== undefined) ? all : undefined;
};

/**
 * `was`: what both came from, or null when nobody knows; then nothing counts as deleted. `theirs`: the clashes in which
 * the other side goes first. All three have to be read from texts, so that they say the same things in the same way.
 */
export function mergeBoards(
  was: Board | null,
  mine: Board,
  there: Board,
  theirs: ReadonlySet<string> = new Set(),
): Both {
  const { board: here, renamed } = apart(was, mine, there),
    clashes: Clash[] = [];
  const clash = (key: string, title: string, what: string, a: string, b: string) => {
    clashes.push({ key, title, what, here: a, there: b });
    return theirs.has(key);
  };
  /** `ask` is told of a clash and says whether the other side goes first. */
  const pick = <T>(h: T, w: T, t: T, ask?: () => boolean): T => {
    if (same(h, t) || same(t, w)) return h;
    return same(h, w) || !ask || ask() ? t : h;
  };
  /** The same for things in a list that have a key. In the other side's order, and what is only here after that. */
  function pickEach<T>(
    keyed: (x: T) => string,
    [h, w, t]: [T[] | undefined, T[] | undefined, T[] | undefined],
    ask?: (key: string, h: T | undefined, t: T | undefined) => boolean,
  ): T[] {
    if (same(t, w)) return h ?? [];
    if (same(h, w)) return t ?? [];
    const [hs, ws, ts] = [h, w, t].map((all) => new Map((all ?? []).map((x) => [keyed(x), x])));
    return [...new Set([...ts.keys(), ...hs.keys()])].flatMap((k) => {
      const got = pick(hs.get(k), ws.get(k), ts.get(k), ask && (() => ask(k, hs.get(k), ts.get(k))));
      return got === undefined ? [] : [got];
    });
  }

  const of = (b: Board | null) => new Map(b?.blocks.map((x) => [x.id, x])),
    [hs, ws, ts] = [here, was, there].map(of),
    nameOf = (b: Block) => b.title || 'Untitled',
    changed = (b: Block, w: Block) => {
      const plain = ({ x: _, y: __, w: ___, h: ____, open: _____, ...rest }: Block) => rest;
      return !same(plain(b), plain(w));
    };
  /** Where it is: another block around it counts for more than another place in the same one. */
  function place(h: Block, w: Block | undefined, t: Block) {
    let from = t;
    if (h.parent === t.parent) from = same([t.x, t.y], [w?.x, w?.y]) ? h : t;
    else if (w && t.parent === w.parent) from = h;
    else if (!w || h.parent !== w.parent) {
      const inside = (b: Block, on: Board) => (b.parent ? 'In ' + nameOf(find(on, b.parent)!) : 'On the board');
      from = clash(h.id + ' place', nameOf(h), 'Place', inside(h, here), inside(t, there)) ? t : h;
    }
    return { parent: from.parent, x: from.x, y: from.y };
  }
  function together(h: Block, w: Block | undefined, t: Block): Block {
    const b: Block = { ...t, ...place(h, w, t) };
    for (const part of PARTS) {
      const { name, keys, show = (x: Block) => String(x[keys[0]] ?? '') } = part,
        got = pick(
          valueOf(h, part),
          valueOf(w, part),
          valueOf(t, part),
          name ? () => clash(`${h.id} ${keys[0]}`, nameOf(h), name, show(h), show(t)) : undefined,
        ),
        from = same(got, valueOf(t, part)) ? t : h;
      for (const k of keys) {
        if (from[k] === undefined) delete b[k];
        else (b as Loose)[k] = from[k];
      }
    }
    b.fields = pickEach<Field>(
      (f) => low(f.name),
      [h.fields, w?.fields, t.fields],
      (k, a, c) => clash(`${h.id} field ${k}`, nameOf(h), (a ?? c)!.name, a?.value ?? 'Removed', c?.value ?? 'Removed'),
    );
    const refs = pickEach<Ref>(keyOf, [h.refs, w?.refs, t.refs]);
    if (refs.length) b.refs = refs;
    else delete b.refs;
    return b;
  }

  const blocks: Block[] = [];
  for (const id of new Set([...ts.keys(), ...hs.keys()])) {
    const [h, w, t] = [hs.get(id), ws.get(id), ts.get(id)];
    if (h && t) blocks.push(together(h, w, t));
    else if (!w) blocks.push((h ?? t)!);
    else if (h) {
      if (changed(h, w) && !clash(id + ' gone', nameOf(h), 'Block', 'Changed', 'Deleted')) blocks.push(h);
    } else if (changed(t!, w) && clash(id + ' gone', nameOf(t!), 'Block', 'Deleted', 'Changed')) blocks.push(t!);
  }
  const left = new Map(blocks.map((b) => [b.id, b])),
    up = (id: string | null) => (hs.get(id ?? '') ?? ws.get(id ?? '') ?? ts.get(id ?? ''))?.parent ?? null;
  for (const b of blocks) while (b.parent && !left.has(b.parent)) b.parent = up(b.parent);
  // each side put one of two into the other
  for (const b of blocks) {
    const seen = new Set([b.id]);
    for (let p = b.parent; p; p = left.get(p)!.parent) {
      if (seen.has(p)) {
        b.parent = null;
        break;
      }
      seen.add(p);
    }
  }

  const structure = pick(here.structure, was?.structure, there.structure, () =>
      clash('structure', 'Board', 'Structure', here.structure, there.structure),
    )!,
    kinds = pickEach((k) => kindKey(k.name), [here.kinds, was?.kinds, there.kinds]),
    linkStyles = pickEach((s) => low(s.name), [here.linkStyles, was?.linkStyles, there.linkStyles]);
  const board: Board = {
    id: here.id,
    updated: here.updated,
    name: pick(here.name, was?.name, there.name, () => clash('name', 'Board', 'Name', here.name, there.name))!,
    structure,
    detail: pick(here.detail, was?.detail, there.detail)!,
    blocks,
    links: [],
    inbox: ideas(was?.inbox, here.inbox, there.inbox),
    ...(kinds.length && { kinds }),
    ...(linkStyles.length && { linkStyles }),
  };
  const kept = (id: string | undefined) => !id || left.has(id);
  for (const [, l] of pickEach(([k]) => k, [here, was, there].map((b) => b && keyed(b.links)) as Three<[string, Link]>))
    if (kept(l.from) && kept(l.to) && kept(l.on)) board.links.push({ ...l, id: nextLinkId(board.links) });
  return { board, clashes, moved: board.blocks.filter((b) => !same(b, find(there, b.id))).map((b) => b.id), renamed };
}
type Three<T> = [T[] | undefined, T[] | undefined, T[] | undefined];

/** Links have no lasting id, so they are known by what they say. */
function keyed(links: Link[]): [string, Link][] {
  const seen = new Map<string, number>();
  return links.map((l) => {
    const ends = l.dir === '->' ? [l.from, l.to] : [l.from, l.to].sort(),
      key = JSON.stringify([l.dir, ends, low(l.label), ...(isLoose(l) ? [l.start, l.end, l.on] : [])]),
      n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    return [`${key} ${n}`, { ...l, id: '' }];
  });
}
/** The same words may be there more than once. */
function ideas(was: string[] | undefined, here: string[], there: string[]) {
  const count = (all: string[] = []) => {
      const n = new Map<string, number>();
      for (const t of all) n.set(t, (n.get(t) ?? 0) + 1);
      return (t: string) => n.get(t) ?? 0;
    },
    [h, w, t] = [here, was, there].map((all) => count(all));
  return [...new Set([...there, ...here])].flatMap((x) => {
    const n = h(x) === t(x) ? h(x) : was ? h(x) + t(x) - w(x) : Math.max(h(x), t(x));
    return Array<string>(Math.max(0, n)).fill(x);
  });
}
/** Both sides count on to the same next id, so two new blocks that have nothing in common may share one. */
function apart(was: Board | null, here: Board, there: Board) {
  const renamed = new Map<string, string>();
  if (!was) return { board: here, renamed };
  const used = new Set([was, here, there].flatMap((b) => b.blocks.map((x) => x.id)));
  let n = 1;
  for (const b of here.blocks) {
    const t = find(there, b.id);
    if (!t || find(was, b.id) || low(t.title) === low(b.title)) continue;
    while (used.has('b' + n)) n++;
    used.add('b' + n);
    renamed.set(b.id, 'b' + n);
  }
  if (!renamed.size) return { board: here, renamed };
  const now = <T extends string | null | undefined>(id: T) => (renamed.get(id ?? '') ?? id) as T;
  return {
    renamed,
    board: {
      ...here,
      blocks: here.blocks.map((b) => ({
        ...b,
        id: now(b.id),
        parent: now(b.parent),
        ...(b.refs && { refs: b.refs.map((r) => (r.board === here.id ? { ...r, block: now(r.block) } : r)) }),
      })),
      links: here.links.map((l) => ({ ...l, from: now(l.from), to: now(l.to), ...(l.on && { on: now(l.on) }) })),
    },
  };
}
