// Compares an imported board with the open one, and applies the differences a person ticked. No interface in here.
import { low } from './words';
import type { Block, Board, Content, Field, KindPattern, Link, LinkStyle, Loose, Parsed, Ref } from './types';
import { sameBorder } from './border';
import { writeList } from './livelist';
import { covers, patternOf, setPattern, styleLink, styleOf, styles } from './kinds';
import { follows, linkLook, rulesOf } from './theme';
import { find, must, within } from './tree';
import { reflow } from './spacing';
import { goesWith, isLoose, lookOf, STYLE_KEYS, writeLook } from './links';
import { HERE, keyOf, repoint, setRefs, targetOf } from './refs';
import { prepare, newId } from './store';
const text = (s: unknown) =>
    String(s ?? '')
      .replace(/[ \t]+$/gm, '')
      .trim(),
  name = (b: Block | undefined) => b?.title || 'Untitled';
const SHOW = { '->': '→', '<->': '↔', '--': '—' };

type Group = 'added' | 'changed' | 'removed';
interface Entry {
  group: Group;
  title: string;
  sub: string;
  /** Whether the person wants it. */
  on: boolean;
}
type What =
  | { what: 'board'; set: Partial<Content> }
  | { what: 'block'; id?: string; from?: string; set?: Loose; move?: boolean }
  | { what: 'part'; id: string; drop?: 'kind' | 'note'; field?: string; ref?: string }
  | { what: 'link'; id?: string; link?: Link }
  | { what: 'idea'; idea: string }
  | { what: 'kind'; kind: KindPattern }
  | { what: 'linkStyle'; style: LinkStyle };
/** One difference between the board and the import, as the review lists it. */
export type Difference = Entry & What;
export interface Plan {
  inc: Parsed;
  /** Import id to board id. */
  map: Map<string, string>;
  /** The board's block that an imported part belongs to. */
  scope: string | null;
  items: Difference[];
}

// Known only from a link, so it says nothing about the block itself.
const mentioned = (inc: Parsed, n: Block) => !inc.given.has(n.id);

function match(board: Content, inc: Parsed) {
  // import id -> board id
  const map = new Map<string, string>(),
    taken = new Set<string>(),
    pair = (n: Block, a: Block) => {
      map.set(n.id, a.id);
      taken.add(a.id);
    },
    tagged = (n: Block) => inc.given.get(n.id)?.id ?? true;
  const old = new Map(board.blocks.map((b) => [b.id, b])),
    same = (n: Block, a: Block) => low(name(a)) === low(name(n));
  for (const n of inc.blocks) {
    const a = mentioned(inc, n) && old.get(n.title);
    if (a && !taken.has(a.id)) pair(n, a);
  }
  for (const n of inc.blocks) {
    const a = old.get(n.id);
    if (a && tagged(n) && same(n, a)) pair(n, a);
  }
  // A title found exactly once on both sides. It wins over a reused id, in case the ids were renumbered.
  const count = (list: Block[], done: (b: Block) => boolean) => {
    const m = new Map<string, Block | null>();
    for (const b of list) if (!done(b)) m.set(low(name(b)), m.has(low(name(b))) ? null : b);
    return m;
  };
  const olds = count(board.blocks, (b) => taken.has(b.id)),
    news = count(inc.blocks, (b) => map.has(b.id));
  for (const [t, n] of news) {
    const a = olds.get(t);
    if (n && a && t !== 'untitled') pair(n, a);
  }
  for (const n of inc.blocks) {
    const a = old.get(n.id);
    if (!map.has(n.id) && a && tagged(n) && !taken.has(a.id)) pair(n, a);
  }
  return map;
}

export function compare(board: Board, inc: Parsed): Plan {
  const map = match(board, inc),
    back = new Map([...map].map(([n, a]) => [a, n])),
    items: Difference[] = [],
    add = (group: Group, title: string, sub: string, what: What) =>
      items.push({ group, title, sub, on: group !== 'removed', ...what });
  const news = new Map(inc.blocks.map((b) => [b.id, b])),
    // a part is one block with what is inside, or several that were chosen together
    tops = inc.isPart ? inc.blocks.filter((b) => !b.parent) : [],
    scopes = tops.flatMap((b) => map.get(b.id) ?? []),
    homes = new Set(scopes.map((id) => must(board, id).parent || null)),
    scope = scopes.length === 1 ? scopes[0] : homes.size === 1 ? [...homes][0] : null;
  if (!inc.isPart) {
    if (inc.name !== 'Untitled board' && inc.name !== board.name)
      add('changed', 'Board name', `${board.name} → ${inc.name}`, { what: 'board', set: { name: inc.name } });
    if (inc.hasStructure && inc.structure !== board.structure)
      add('changed', 'Structure', `${board.structure} → ${inc.structure}`, {
        what: 'board',
        set: { structure: inc.structure },
      });
  }
  // Never listed as missing: most texts say nothing about what a kind starts with.
  for (const p of inc.kinds ?? []) {
    const a = patternOf(board, p.name),
      says = (k: KindPattern) => k.fields.join(', ') || (styles(k) ? 'how it looks' : 'no fields'),
      kind = {
        ...p,
        ...(!p.color && a?.color ? { color: a.color, ...(a.linked ? { linked: a.linked } : {}) } : {}),
        ...(!p.look && a?.look ? { look: a.look } : {}),
        ...(!p.border && a?.border ? { border: a.border } : {}),
        ...(p.tag === undefined && a?.tag !== undefined ? { tag: a.tag } : {}),
      };
    if (!a) add('added', `Fields of ${p.name}`, says(p), { what: 'kind', kind });
    else if (!covers(a, p))
      add('changed', `Fields of ${p.name}`, says(a) === says(p) ? 'how it looks' : `${says(a)} → ${says(p)}`, {
        what: 'kind',
        kind,
      });
  }
  for (const s of inc.linkStyles ?? []) {
    const a = styleOf(board, s.name),
      style = { ...a, ...s };
    if (!a || STYLE_KEYS.some((k) => style[k] !== a[k]))
      add(a ? 'changed' : 'added', `Links called ${s.name}`, 'how they look', { what: 'linkStyle', style });
  }
  const rules = rulesOf(board); // a text may spell out what the theme says anyway
  for (const n of inc.blocks) {
    const a = find(board, map.get(n.id)),
      g = inc.given.get(n.id);
    if (!a) {
      add('added', name(n), [n.kind, n.parent && 'in ' + name(news.get(n.parent))].filter(Boolean).join(', '), {
        what: 'block',
        from: n.id,
      });
      continue;
    }
    if (mentioned(inc, n)) continue;
    const set: Loose = {},
      says: string[] = [],
      lose = (sub: string, data: { drop?: 'kind' | 'note'; field?: string; ref?: string }) =>
        add('removed', `${name(a)}: ${sub}`, '', { what: 'part', id: a.id, ...data });
    if (low(name(n)) !== low(name(a)) || (n.title !== a.title && n.title !== 'Untitled')) {
      set.title = n.title;
      says.push(`renamed to ${name(n)}`);
    }
    if (n.kind !== a.kind) {
      if (n.kind) {
        set.kind = n.kind;
        says.push(`kind: ${a.kind || 'none'} → ${n.kind}`);
      } else lose('kind', { drop: 'kind' });
    }
    if (text(n.note) !== text(a.note)) {
      if (n.note) {
        set.note = n.note;
        says.push(a.note ? 'note rewritten' : 'note added');
      } else lose('note', { drop: 'note' });
    }
    if (n.detail && text(n.detail) !== text(a.detail)) {
      set.detail = n.detail;
      says.push(a.detail ? 'hidden note rewritten' : 'hidden note added');
    } // a missing one may simply have been left out of the export
    const mine = new Map((a.fields || []).map((f) => [low(f.name), f])),
      theirs = new Set(n.fields.map((f) => low(f.name)));
    const fs = n.fields.filter((f) => mine.get(low(f.name))?.value !== f.value);
    if (fs.length) {
      set.fields = fs;
      for (const f of fs) {
        const o = mine.get(low(f.name));
        says.push(o ? `${f.name}: ${o.value || 'empty'} → ${f.value || 'empty'}` : `${f.name}: ${f.value}`);
      }
    }
    for (const [k, f] of mine) if (!theirs.has(k)) lose(f.name, { field: k });
    // Two texts may remember a target by different names, so only where a ref leads counts.
    const now = (r: Ref) => {
      if (r.board !== HERE) return keyOf(r);
      const block = r.block && (map.get(r.block) ?? (news.has(r.block) ? '\0' + r.block : r.block));
      return keyOf({ board: board.id, block });
    };
    const has = new Set(a.refs?.map(keyOf)),
      kept = new Set(n.refs?.map(now)),
      refs = n.refs?.filter((r) => !has.has(now(r))) ?? [];
    if (refs.length) {
      set.refs = refs;
      for (const r of refs) says.push(`shortcut to ${r.title}`);
    }
    for (const r of a.refs ?? [])
      if (!kept.has(keyOf(r))) lose(`shortcut to ${targetOf([board], r)?.b?.title || r.title}`, { ref: keyOf(r) });
    if (n.graph && !a.graph) {
      set.graph = true;
      says.push('becomes a subgraph');
    }
    if (n.entrance && !a.entrance) {
      set.entrance = true;
      says.push('becomes an entrance');
    }
    if (n.list && writeList(n.list) !== writeList(a.list ?? {})) {
      set.list = n.list;
      says.push('live list');
    }
    if (g?.color && n.color !== (follows(rules, a) ? rules.color(a.kind) : a.color)) {
      set.color = n.color;
      if (n.ownColor || follows(rules, a)) set.ownColor = true;
      says.push('colour');
    }
    // where a part's own blocks stood in the block around them is not in the text
    if (g?.pos && !(inc.isPart && !n.parent && a.parent) && n.x != null && (n.x !== a.x || n.y !== a.y)) {
      set.x = n.x;
      set.y = n.y;
      says.push('position');
    }
    if (g?.size && ((n.w || 0) !== (a.w || 0) || (n.h || 0) !== (a.h || 0))) {
      set.w = n.w;
      set.h = n.h;
      says.push('size');
    }
    if (n.look && n.look !== (a.look ?? rules.look(a.kind) ?? 'card')) {
      set.look = n.look;
      says.push(`look: ${n.look}`);
    }
    if (n.border && !sameBorder(n.border, a.border ?? rules.border(a.kind))) {
      set.border = n.border;
      says.push('border');
    }
    if (n.picture && n.picture !== a.picture) {
      set.picture = n.picture;
      says.push('picture');
    }
    if (n.shape && JSON.stringify(n.shape) !== JSON.stringify(a.shape)) {
      set.shape = n.shape;
      says.push('shape');
    }
    const move = (n.parent ? map.get(n.parent) : null) !== (a.parent || null) && !(!n.parent && inc.isPart);
    if (move) says.push(n.parent ? `moved into ${name(news.get(n.parent))}` : 'moved out to the board');
    if (says.length) add('changed', name(a), says.join(', '), { what: 'block', id: a.id, from: n.id, set, move });
  }
  const covered = (b: Block) => !inc.isPart || scopes.some((id) => within(board, b.id, id));
  for (const b of board.blocks)
    if (!back.has(b.id) && covered(b)) add('removed', name(b), b.kind, { what: 'block', id: b.id });

  // Links have no lasting id, so they match by what they say.
  const key = (l: Link) => {
      const e = l.dir === '->' ? [l.from, l.to] : [l.from, l.to].sort();
      return JSON.stringify([l.dir, ...e, l.label, ...(isLoose(l) ? [l.start, l.end, inc.isPart || l.on] : [])]);
    },
    ends = (l: Link) => JSON.stringify([l.from, l.to].sort());
  const there = (l: Link): Link => ({
    ...l,
    from: l.from && (back.get(l.from) ?? '\0' + l.from),
    to: l.to && (back.get(l.to) ?? '\0' + l.to),
    ...(l.on ? { on: back.get(l.on) ?? '\0' + l.on } : {}),
  }); // board links, in import ids
  // Most texts leave out arrows tied to nothing, so they are missing only from one that has some.
  const drawn = inc.links.some(isLoose);
  const left = board.links
    .filter((l) => {
      if (isLoose(l)) return drawn;
      const a = must(board, l.from),
        b = must(board, l.to);
      return covered(a) && covered(b);
    })
    .map((l) => ({ l, t: there(l) }));
  const take = (n: Link, by: (l: Link) => string) => {
    const i = left.findIndex((o) => by(o.t) === by(n));
    return i < 0 ? null : left.splice(i, 1)[0].l;
  };
  const line = (l: Link, get: (id: string) => Block | undefined) =>
      `${l.from ? name(get(l.from)) : 'The map'} ${SHOW[l.dir]} ${l.to ? name(get(l.to)) : 'the map'}`,
    inNew = (id: string) => {
      const n = news.get(id);
      return (n && mentioned(inc, n) && find(board, map.get(id))) || n;
    },
    inOld = (id: string) => find(board, id);
  const plainLook = (l: Link) => writeLook({ ...l, on: undefined });
  const rest = inc.links.filter((n) => {
    const a = take(n, key);
    if (
      a &&
      writeLook(n) &&
      plainLook(n) !== plainLook(a) &&
      plainLook(n) !== plainLook({ ...a, ...linkLook(rules, a) })
    )
      add('changed', line(n, inNew), 'look of the link', { what: 'link', id: a.id, link: n });
    return !a;
  });
  for (const n of rest) {
    const a = !isLoose(n) && take(n, ends);
    if (a)
      add(
        'changed',
        line(n, inNew),
        a.label !== n.label ? `link: ${a.label || 'no label'} → ${n.label || 'no label'}` : 'arrow changed',
        { what: 'link', id: a.id, link: n },
      );
    else add('added', line(n, inNew), 'link' + (n.label ? ': ' + n.label : ''), { what: 'link', link: n });
  }
  // a part has only some of the arrows tied to nothing
  for (const { l } of left.filter((o) => !inc.isPart || !isLoose(o.l)))
    add('removed', line(l, inOld), 'link' + (l.label ? ': ' + l.label : ''), { what: 'link', id: l.id });

  if (!inc.isPart && inc.inbox.length) {
    const rest = [...board.inbox];
    for (const t of inc.inbox) {
      const i = rest.indexOf(t);
      if (i >= 0) rest.splice(i, 1);
      else add('added', t, 'inbox idea', { what: 'idea', idea: t });
    }
    for (const t of rest) add('removed', t, 'inbox idea', { what: 'idea', idea: t });
  }
  return { inc, map, scope, items };
}

// Mutates `board`. Call it inside one change() so it undoes in one step.
export function apply(board: Board, plan: Plan) {
  const { inc, items } = plan,
    on = items.filter((i) => i.on),
    is = <W extends What['what']>(g: Group, w: W) =>
      on.filter((i): i is Entry & Extract<What, { what: W }> => i.group === g && i.what === w),
    ids = new Map(plan.map),
    touched = new Set<string>(),
    news = new Map(inc.blocks.map((b) => [b.id, b]));
  const lost = (b: Partial<Block>) => {
    delete b.x;
    delete b.y;
  }; // prepare() finds these a place without moving the others
  for (const i of is('changed', 'board')) Object.assign(board, i.set);
  for (const i of [...is('added', 'kind'), ...is('changed', 'kind')]) setPattern(board, i.kind);
  for (const i of [...is('added', 'linkStyle'), ...is('changed', 'linkStyle')]) styleLink(board, i.style.name, i.style);
  const fresh: [Block, Block][] = [],
    pointing: Block[] = []; // refs of theirs may name blocks by the ids of the import
  for (const i of is('added', 'block')) {
    const n = news.get(i.from!)!,
      id = find(board, n.id) || inc.given.get(n.id)?.id === false ? newId(board) : n.id,
      b: Block = { ...n, id, parent: null };
    pointing.push(b);
    ids.set(n.id, id);
    board.blocks.push(b);
    fresh.push([b, n]);
  }
  const home = (n: Block) => {
    for (let p = news.get(n.parent ?? ''); p; p = news.get(p.parent ?? '')) {
      const id = ids.get(p.id);
      if (id) return id;
    }
    return inc.isPart && plan.scope ? plan.scope : null;
  };
  const move = (b: Block, to: string | null) => {
    if (to !== b.id && !(to && within(board, to, b.id))) b.parent = to;
  };
  for (const [b, n] of fresh) {
    move(b, home(n));
    if (n.x == null || n.y == null || b.parent !== (n.parent ? ids.get(n.parent) : null)) lost(b);
  }
  for (const i of is('changed', 'block')) {
    const b = must(board, i.id!),
      { fields, refs, ...set } = i.set!;
    Object.assign(b, set);
    if (refs) {
      b.refs = [...(b.refs ?? []), ...(refs as Ref[])];
      pointing.push(b);
    }
    touched.add(b.id);
    for (const f of (fields || []) as Field[]) {
      b.fields ||= [];
      const o = b.fields.find((x) => low(x.name) === low(f.name));
      if (o) o.value = f.value;
      else b.fields.push({ ...f });
    }
    if (i.move) {
      const was = b.parent;
      move(b, home(news.get(i.from!)!));
      if (b.parent !== was && set.x == null) lost(b);
    }
  }
  for (const i of is('removed', 'part')) {
    const b = must(board, i.id);
    if (i.drop) b[i.drop] = '';
    else if (i.ref) setRefs(b, b.refs?.filter((r) => keyOf(r) !== i.ref) ?? []);
    else b.fields = b.fields.filter((f) => low(f.name) !== i.field);
    touched.add(b.id);
  }
  const gone = new Set(is('removed', 'block').map((i) => i.id));
  if (gone.size) {
    // what stays moves up to the nearest block that stays
    for (const b of board.blocks)
      if (!gone.has(b.id) && b.parent && gone.has(b.parent)) {
        let p: string | null = b.parent;
        while (p && gone.has(p)) p = find(board, p)?.parent || null;
        b.parent = p;
        lost(b);
      }
    board.blocks = board.blocks.filter((b) => !gone.has(b.id));
  }
  const cut = new Set(is('removed', 'link').map((i) => i.id));
  board.links = board.links.filter((l) => !cut.has(l.id) && !goesWith(l, gone as Set<string>));
  const real = (l: Link): Omit<Link, 'id'> | null => {
    const from = l.from && ids.get(l.from),
      to = l.to && ids.get(l.to),
      look = lookOf(l);
    if (isLoose(l)) {
      const on = l.on && ids.get(l.on),
        lost = (l.from && !from) || (l.to && !to) || (l.on && !on);
      return lost ? null : { ...structuredClone(l), from: from!, to: to!, ...(on ? { on } : {}) };
    }
    return from && to && from !== to && find(board, from) && find(board, to)
      ? { from, to, dir: l.dir, label: l.label, ...look }
      : null;
  };
  for (const i of is('changed', 'link')) {
    const l = board.links.find((x) => x.id === i.id),
      n = real(i.link!);
    if (l && n) Object.assign(l, n, { id: l.id });
  }
  let c = board.links.length;
  for (const i of is('added', 'link')) {
    const n = real(i.link!);
    if (!n) continue;
    do c++;
    while (board.links.some((l) => l.id === 'l' + c));
    board.links.push({ ...n, id: 'l' + c });
  }
  for (const i of is('added', 'idea')) board.inbox.push(i.idea);
  for (const i of is('removed', 'idea')) {
    const at = board.inbox.indexOf(i.idea);
    if (at >= 0) board.inbox.splice(at, 1);
  }
  // like a link, a ref goes when the new block it leads to was not accepted
  const nowhere = (r: Ref) => r.board === HERE && !!r.block && news.has(r.block) && !ids.has(r.block);
  for (const b of pointing) setRefs(b, b.refs?.filter((r) => !nowhere(r)) ?? []);
  repoint(board, pointing, (r) =>
    r.board === HERE ? { board: board.id, block: r.block && (ids.get(r.block) ?? r.block) } : null,
  );
  prepare(board);
  for (const id of touched) if (find(board, id)) reflow(board, id);
}
