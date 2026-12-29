// Placement of linked siblings for boards with a structure. Pure and deterministic: sizes and links in, top-left corners out.
// n: how many; links: [{ a, b, dir, lw }] by index, lw = label width; dim(i) -> { w, h }; meta(i) -> kind in lower case.
import type { Direction, Point, Size, Spot, Structure } from '@mindmapper/format';

/** A link between siblings, by index. */
interface Tie {
  a: number;
  b: number;
  dir: Direction;
  /** Width of its label. */
  lw: number;
}
interface Look {
  /** Space between neighbours. */
  sep: number;
  /** Space between rows, with room for a label. */
  gap: number;
  /** Blocks per row before a row is split. */
  most: number;
}
type Dim = (i: number) => Size;
type Shaped = Exclude<Structure, 'free'>;

const PLAIN = (d: Direction) => d !== '->',
  range = (n: number) => Array.from({ length: n }, (_, i) => i);
const LOOKS: Record<Shaped, Look> = {
  tree: { sep: 28, gap: 60, most: Infinity },
  flow: { sep: 44, gap: 68, most: 5 }, // top to bottom: a phone is tall, labels sit well on downward arrows, and yes/no fall side by side
  states: { sep: 52, gap: 88, most: 3 }, // more air between rows, since pairs of states often link both ways
};

export function place(structure: Shaped, n: number, links: Tie[], dim: Dim, meta: (i: number) => string): Spot[] {
  const look = LOOKS[structure],
    out: Spot[] = Array(n),
    comps = split(n, links),
    linked = comps.filter((c) => c.length > 1),
    loose = comps.filter((c) => c.length === 1).map((c) => c[0]);
  const parts = linked.map((ids) => {
    const at = new Map(ids.map((id, i) => [id, i])),
      es = links.filter((l) => at.has(l.a)).map((l) => ({ ...l, a: at.get(l.a)!, b: at.get(l.b)! })),
      d = (i: number) => dim(ids[i]);
    const pos =
      structure === 'tree' ? tree(ids.length, es, d, look) : layers(ids.length, es, d, (i) => meta(ids[i]), look);
    const x0 = Math.min(...pos.map((p) => p.x)),
      y0 = Math.min(...pos.map((p) => p.y));
    return {
      ids,
      pos: pos.map((p) => ({ x: p.x - x0, y: p.y - y0 })),
      w: Math.max(...pos.map((p, i) => p.x + d(i).w)) - x0,
      h: Math.max(...pos.map((p, i) => p.y + d(i).h)) - y0,
    };
  });
  // Separate groups sit on shelves; blocks without links make a grid below.
  const wide = Math.max(560, ...parts.map((p) => p.w));
  let x = 0,
    y = 0,
    high = 0;
  for (const p of parts) {
    if (x && x + p.w > wide) {
      x = 0;
      y += high + 56;
      high = 0;
    }
    p.ids.forEach((id, i) => (out[id] = { x: x + p.pos[i].x, y: y + p.pos[i].y }));
    x += p.w + 56;
    high = Math.max(high, p.h);
  }
  if (parts.length) y += high + 56;
  const cols = parts.length ? Math.max(1, Math.min(4, Math.round(wide / 190))) : Math.ceil(Math.sqrt(loose.length));
  for (let i = 0; i < loose.length; i += cols) {
    let cx = 0,
      tall = 0;
    for (const id of loose.slice(i, i + cols)) {
      out[id] = { x: cx, y };
      cx += dim(id).w + 14;
      tall = Math.max(tall, dim(id).h);
    }
    y += tall + 14;
  }
  return out;
}

function split(n: number, links: Tie[]) {
  const near: number[][] = range(n).map(() => []),
    seen: boolean[] = Array(n),
    out: number[][] = [];
  for (const l of links) {
    near[l.a].push(l.b);
    near[l.b].push(l.a);
  }
  for (let s = 0; s < n; s++)
    if (!seen[s]) {
      const q = [s];
      seen[s] = true;
      for (const a of q)
        for (const b of near[a])
          if (!seen[b]) {
            seen[b] = true;
            q.push(b);
          }
      out.push(q.sort((a, b) => a - b));
    }
  return out;
}

// Turn links that close a loop around. Returns unique acyclic pairs; walking starts from `first` in order.
function acyclic(n: number, pairs: Point[], first: number[]) {
  const next: number[][] = range(n).map(() => []),
    state: number[] = Array(n).fill(0),
    got = new Set<string>(),
    out: Point[] = [];
  for (const [a, b] of pairs) if (a !== b) next[a].push(b);
  const add = (a: number, b: number) => {
    const k = a + ',' + b;
    if (!got.has(k)) {
      got.add(k);
      out.push([a, b]);
    }
  };
  const walk = (a: number) => {
    state[a] = 1;
    for (const b of next[a]) {
      if (state[b] === 1) add(b, a);
      else {
        add(a, b);
        if (!state[b]) walk(b);
      }
    }
    state[a] = 2;
  };
  for (const a of first) if (!state[a]) walk(a);
  return out;
}
function ranks(n: number, pairs: Point[]) {
  // longest path, then loose starts move down next to what they lead to
  const ins: number[] = Array(n).fill(0),
    next: number[][] = range(n).map(() => []),
    rank: number[] = Array(n).fill(0),
    has: boolean[] = Array(n).fill(false);
  for (const [a, b] of pairs) {
    next[a].push(b);
    ins[b]++;
    has[b] = true;
  }
  const q = range(n).filter((i) => !ins[i]);
  for (const a of q)
    for (const b of next[a]) {
      rank[b] = Math.max(rank[b], rank[a] + 1);
      if (!--ins[b]) q.push(b);
    }
  for (let i = 0; i < n; i++) if (!has[i] && next[i].length) rank[i] = Math.min(...next[i].map((b) => rank[b])) - 1;
  return rank;
}

/* Tree: generations in rows, couples side by side, parents centred over their children */
type Span = [left: number, right: number];
/** One person or couple, with what hangs below it. Fields after `up` are filled in as the tree is laid out. */
interface Unit extends Size {
  at: { id: number; x: number; y: number }[];
  kids: number[];
  up: number | null;
  rank: number;
  gone: boolean;
  subs: Unit[];
  /** Outline per generation. */
  edge: Map<number, Span>;
  x: number;
  dx: number;
}
const unitOf = (at: Unit['at'], size: Size, rank = 0): Unit => ({
  at,
  ...size,
  kids: [],
  up: null,
  rank,
  gone: false,
  subs: [],
  edge: new Map(),
  x: 0,
  dx: 0,
});
function tree(n: number, links: Tie[], dim: Dim, { sep, gap }: Look): Spot[] {
  const team = range(n),
    of = (i: number): number => (team[i] === i ? i : of(team[i])),
    size: number[] = Array(n).fill(1),
    pairs = links.filter((l) => !PLAIN(l.dir)).map((l): Point => [l.a, l.b]),
    couples: Tie[] = [];
  for (const l of links)
    if (PLAIN(l.dir)) {
      const a = of(l.a),
        b = of(l.b);
      if (a === b) {
        couples.push(l);
        continue;
      }
      const kin = pairs.some(([p, c]) => (of(p) === a && of(c) === b) || (of(p) === b && of(c) === a));
      if (!pairs.length || kin || size[a] + size[b] > 3) {
        if (!kin) pairs.push([l.a, l.b]);
        continue;
      } // only plain links: read them as branches
      team[Math.max(a, b)] = Math.min(a, b);
      size[Math.min(a, b)] += size[Math.max(a, b)];
      couples.push(l);
    }
  const units = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const t = of(i);
    const u = units.get(t);
    if (u) u.push(i);
    else units.set(t, [i]);
  }
  const list = [...units.values()].map((ids) => {
    if (ids.length === 3) {
      const deg = (i: number) => couples.filter((l) => l.a === i || l.b === i).length,
        mid = ids.find((i) => deg(i) > 1) ?? ids[1];
      ids = [ids.find((i) => i !== mid)!, mid, ids.findLast((i) => i !== mid)!];
    }
    let x = 0;
    const at: Unit['at'] = [];
    ids.forEach((id, k) => {
      if (k) {
        const l = couples.filter((l) => [l.a, l.b].includes(id) && [l.a, l.b].includes(ids[k - 1]));
        x += Math.max(sep, ...l.map((l) => l.lw + 20));
      }
      at.push({ id, x, y: 0 });
      x += dim(id).w;
    });
    return unitOf(at, { w: x, h: Math.max(...ids.map((i) => dim(i).h)) });
  });
  const unit: number[] = Array(n);
  list.forEach((u, k) => u.at.forEach((m) => (unit[m.id] = k)));
  const ties = pairs.map(([a, b]): Point => [unit[a], unit[b]]),
    edges = acyclic(list.length, ties, startFirst(list.length, ties));
  const rank = ranks(list.length, edges);
  list.forEach((u, k) => (u.rank = rank[k]));
  // With several parents, a unit hangs under the closest one; the other links are still drawn.
  for (const [a, b] of edges) {
    const u = list[b];
    if (u.up == null || rank[a] > rank[u.up]) u.up = a;
  }
  list.forEach((u, k) => {
    if (u.up != null) list[u.up].kids.push(k);
  });
  for (const u of [...list]) {
    // a long row of children without children folds into a block of rows
    const small = u.kids.filter((k) => !list[k].kids.length && list[k].at.length === 1 && list[k].rank === u.rank + 1);
    if (small.length < 6) continue;
    const cols = Math.max(3, Math.ceil(Math.sqrt(small.length))),
      at: Unit['at'] = [];
    let y = 0,
      w = 0;
    for (let i = 0; i < small.length; i += cols) {
      let x = 0,
        high = 0;
      for (const k of small.slice(i, i + cols)) {
        const id = list[k].at[0].id;
        at.push({ id, x, y });
        x += dim(id).w + 14;
        high = Math.max(high, dim(id).h);
      }
      w = Math.max(w, x - 14);
      y += high + 14;
    }
    list.push(unitOf(at, { w, h: y - 14 }, u.rank + 1));
    const spot = u.kids.indexOf(small[0]);
    u.kids = u.kids.filter((k) => !small.includes(k));
    u.kids.splice(Math.min(spot, u.kids.length), 0, list.length - 1);
    for (const k of small) list[k].gone = true;
  }
  const under = new Set(list.flatMap((u) => u.kids));
  const merge = (left: Unit['edge'], right: Unit['edge'], shift: number) => {
    for (const [r, [a, b]] of right) {
      const o = left.get(r);
      left.set(r, o ? [Math.min(o[0], a + shift), Math.max(o[1], b + shift)] : [a + shift, b + shift]);
    }
  };
  const clear = (left: Unit['edge'], right: Unit['edge']) => {
    let s = -Infinity;
    for (const [r, [a]] of right) {
      const l = left.get(r);
      if (l) s = Math.max(s, l[1] - a + sep);
    }
    return s;
  };
  const row = (subs: Unit[]) => {
    const all: Unit['edge'] = new Map();
    subs.forEach((s, i) => {
      const d = i ? clear(all, s.edge) : 0;
      s.dx = d === -Infinity ? subs[i - 1].dx : d;
      merge(all, s.edge, s.dx);
    });
    return all;
  };
  const hang = (u: Unit): Unit => {
    // contours per generation, so branches tuck under each other
    u.subs = u.kids.map((k) => hang(list[k]));
    const edge = row(u.subs);
    let x = 0;
    if (u.subs.length) {
      const mid = (s: Unit) => {
        const m = s.at.filter((m) => pairs.some(([p, c]) => c === m.id && u.at.some((o) => o.id === p))),
          use = m.length ? m : s.at;
        return s.dx + s.x + (Math.min(...use.map((m) => m.x)) + Math.max(...use.map((m) => m.x + dim(m.id).w))) / 2;
      };
      x = (mid(u.subs[0]) + mid(u.subs.at(-1)!)) / 2 - u.w / 2;
    }
    u.x = x;
    const same = edge.get(u.rank);
    edge.set(u.rank, same ? [Math.min(x, same[0]), Math.max(x + u.w, same[1])] : [x, x + u.w]);
    u.edge = edge;
    return u;
  };
  const roots = list.filter((u, k) => !u.gone && !under.has(k)).map(hang);
  row(roots);
  const low = Math.min(...list.map((u) => u.rank)),
    tall: number[] = [];
  for (const u of list) if (!u.gone) tall[u.rank - low] = Math.max(tall[u.rank - low] || 0, u.h);
  const top: number[] = [];
  let y = 0;
  for (let r = 0; r < tall.length; r++) {
    top[r] = y;
    if (tall[r]) y += tall[r] + gap;
  }
  const out: Spot[] = Array(n),
    put = (u: Unit, dx: number) => {
      for (const m of u.at) out[m.id] = { x: dx + u.x + m.x, y: top[u.rank - low] + m.y };
      for (const s of u.subs) put(s, dx + s.dx);
    };
  for (const r of roots) put(r, r.dx);
  return out;
}
const startFirst = (n: number, pairs: Point[], first: (i: number) => boolean = () => false) => {
  const ins: number[] = Array(n).fill(0);
  for (const [a, b] of pairs) if (a !== b) ins[b]++;
  return range(n).sort((a, b) => +first(b) - +first(a) || +!ins[b] - +!ins[a] || a - b);
};

/* Flow and states: rows that follow the arrows. Links that skip rows, or run back up, get a free lane so they pass beside blocks. */
type Neighbour = [node: number, pull: number];
/** A block, or an empty lane that keeps room for a link passing a row. */
interface Node extends Size {
  r: number;
  up: Neighbour[];
  down: Neighbour[];
  lane?: boolean;
}
function layers(n: number, links: Tie[], dim: Dim, meta: (i: number) => string, { sep, gap, most }: Look): Spot[] {
  const raw = links.map((l): Point => [l.a, l.b]),
    pairs = acyclic(
      n,
      raw,
      startFirst(n, raw, (i) => /^(start|initial|begin)\b/.test(meta(i))),
    );
  let rank = ranks(n, pairs);
  {
    const low = Math.min(...rank);
    rank = rank.map((r) => r - low);
  }
  {
    // split rows too wide to read
    const order = range(n).sort((a, b) => rank[a] - rank[b] || a - b),
      rows: number[][] = [];
    for (const i of order) (rows[rank[i]] ||= []).push(i);
    let r = 0;
    for (const row of rows) {
      if (!row) continue;
      const cuts = Math.ceil(row.length / most),
        per = Math.ceil(row.length / cuts);
      row.forEach((i, k) => (rank[i] = r + Math.floor(k / per)));
      r += cuts;
    }
  }
  const node = range(n).map((i): Node => ({ w: dim(i).w, h: dim(i).h, r: rank[i], up: [], down: [] })),
    join = (a: number, b: number, k: number) => {
      node[a].down.push([b, k]);
      node[b].up.push([a, k]);
    };
  const lanes = pairs.reduce((s, [a, b]) => s + rank[b] - rank[a] - 1, 0) < 3000;
  for (const [a, b] of pairs) {
    if (rank[b] - rank[a] < 2 || !lanes) {
      if (rank[b] - rank[a] === 1) join(a, b, 1);
      continue;
    }
    let from = a;
    for (let r = rank[a] + 1; r < rank[b]; r++) {
      node.push({ w: 20, h: 0, r, up: [], down: [], lane: true });
      join(from, node.length - 1, 6);
      from = node.length - 1;
    }
    join(from, b, 6);
  }
  let rows: number[][] = [];
  node.forEach((v, i) => (rows[v.r] ||= []).push(i));
  const crossings = (rs: number[][]) => {
    const p: number[] = [];
    let c = 0;
    for (const r of rs) r.forEach((i, k) => (p[i] = k));
    for (const r of rs) {
      const seen: number[] = [];
      for (const i of r) {
        const ds = node[i].down.map(([b]) => p[b]).sort((a, b) => a - b);
        for (const d of ds) for (const s of seen) if (s > d) c++;
        seen.push(...ds);
      }
    }
    return c;
  };
  let best = rows.map((r) => [...r]),
    few = crossings(best);
  for (let pass = 0; pass < 16 && few; pass++) {
    const down = pass % 2 === 0,
      p: number[] = [];
    for (const r of rows) r.forEach((i, k) => (p[i] = k));
    for (const r of down ? rows : [...rows].reverse()) {
      const key = new Map(
        r.map((i): Point => {
          const near = node[i][down ? 'up' : 'down'];
          return [i, near.length ? near.reduce((s, [j]) => s + p[j], 0) / near.length : p[i]];
        }),
      );
      r.sort((a, b) => key.get(a)! - key.get(b)! || p[a] - p[b]);
      r.forEach((i, k) => (p[i] = k));
    }
    const c = crossings(rows);
    if (c < few) {
      few = c;
      best = rows.map((r) => [...r]);
    }
  }
  rows = best;
  // Pull each block toward its neighbours while keeping order and spacing (least squares, solved exactly per row).
  const x: number[] = Array(node.length),
    space = (a: number, b: number) =>
      (node[a].w + node[b].w) / 2 + (node[a].lane && node[b].lane ? 18 : node[a].lane || node[b].lane ? 26 : sep);
  for (const r of rows) {
    let at = 0;
    r.forEach((i, k) => {
      if (k) at += space(r[k - 1], i);
      x[i] = at;
    });
    const c = at / 2;
    for (const i of r) x[i] -= c;
  }
  const settle = (r: number[], sides: ('up' | 'down')[]) => {
    let off = 0;
    const heap: { v: number; w: number; items: Point[] }[] = [];
    r.forEach((i, k) => {
      if (k) off += space(r[k - 1], i);
      const near = sides.flatMap((s) => node[i][s]),
        w = near.reduce((s, [, k]) => s + k, 0),
        want = w ? near.reduce((s, [j, k]) => s + x[j] * k, 0) / w : x[i];
      heap.push({ v: want - off, w: w || 0.1, items: [[i, off]] });
      while (heap.length > 1 && heap.at(-2)!.v > heap.at(-1)!.v) {
        const b = heap.pop()!,
          a = heap.at(-1)!;
        a.v = (a.v * a.w + b.v * b.w) / (a.w + b.w);
        a.w += b.w;
        a.items.push(...b.items);
      }
    });
    for (const g of heap) for (const [i, o] of g.items) x[i] = g.v + o;
  };
  for (let pass = 0; pass < 10; pass++) {
    for (const r of rows) settle(r, ['up']);
    for (const r of [...rows].reverse()) settle(r, ['down']);
  }
  for (let pass = 0; pass < 6; pass++) for (const r of rows) settle(r, ['up', 'down']);
  const out: Spot[] = Array(n);
  let y = 0;
  for (const r of rows) {
    const high = Math.max(...r.map((i) => node[i].h));
    for (const i of r) if (i < n) out[i] = { x: x[i] - node[i].w / 2, y: y + (high - node[i].h) / 2 };
    y += high + gap;
  }
  return out;
}
