// What a link can be besides a plain line between two blocks: coloured, thick, dashed, bent, or with ends tied to nothing.
import { isColor } from './palette.ts';
import { rootOf } from './tree.ts';
import { soften } from './shape.ts';
import type { Bend, Content, Direction, Dot, Link, LinkStyle, Loose, Point, Spot } from './types.ts';

/** Thicknesses to choose from. Any number between is fine too. */
export const WIDTHS = [1, 1.5, 2, 3, 4, 5, 7, 10, 14, 18, 24, 32] as const,
  USUAL = 3,
  LINES = ['solid', 'dashed', 'dotted'] as const,
  /** What a theme can say of a link. */
  STYLE_KEYS = ['color', 'width', 'line'] as const;
/** The directions a link can have, and how JSON spells them. */
export const DIRS: Record<Direction, string> = { '->': 'one-way', '<->': 'two-way', '--': 'plain' },
  ARROWS: Direction[] = ['->', '<->', '--'];
export type Look = Pick<Link, 'color' | 'width' | 'line' | 'via' | 'angled'>;
const STYLE = ['color', 'width', 'line', 'via', 'angled'] as const,
  MOST = 60;

/** At least one end is a place on the canvas, not a block. */
export const isLoose = (l: Pick<Link, 'from' | 'to'>) => !l.from || !l.to;
/** Links that say something about two blocks. */
export const joining = <T extends Pick<Link, 'from' | 'to'>>(links: T[]) => links.filter((l) => !isLoose(l));
/** The canvas a loose link lies on: that of the block it is tied to, or its own. */
export const canvasOf = (board: Pick<Content, 'blocks'>, l: Link) =>
  l.from || l.to ? rootOf(board, l.from || l.to) : (l.on ?? null);
/** Whether a link goes when these blocks do. */
export const goesWith = (l: Link, gone: Set<string>) => [l.from, l.to, l.on ?? ''].some((id) => gone.has(id));

/** How it looks, and nothing else. */
export function lookOf(l: Link): Look {
  return Object.fromEntries(STYLE.filter((k) => l[k] !== undefined).map((k) => [k, l[k]]));
}
/** The same link between copies of its blocks, or null when it leads out of them. `top` stands for the board itself. */
export function copied(l: Link, ids: Map<string, string>, top?: string): Omit<Link, 'id'> | null {
  const from = l.from && ids.get(l.from),
    to = l.to && ids.get(l.to),
    { id: _, on, ...rest } = structuredClone(l);
  if (from === undefined || to === undefined) return null;
  if (from || to) return { ...rest, from, to };
  const lies = on ? ids.get(on) : top;
  return lies ? { ...rest, from, to, on: lies } : null;
}
export const nextLinkId = (links: Link[]) => {
  let n = links.length + 1;
  while (links.some((l) => l.id === 'l' + n)) n++;
  return 'l' + n;
};
/** Moves loose ends, for when what they lie on moves. Edits the links it is given. */
export function shift(links: Pick<Link, 'start' | 'end'>[], dx: number, dy: number) {
  for (const l of links)
    for (const k of ['start', 'end'] as const) {
      const p = l[k];
      if (p) l[k] = { x: Math.round(p.x + dx), y: Math.round(p.y + dy) };
    }
}

/* Bends are kept relative to the two ends, in thousandths: how far along, and how far to the side. So they follow when a block moves. */
type Frame = [Point, Point];
export function bendsAt([a, b]: Frame, via: readonly (readonly number[])[] = []): Point[] {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  return via.map(([t, s]) => [a[0] + (dx * t - dy * s) / 1000, a[1] + (dy * t + dx * s) / 1000]);
}
export function bendsFrom([a, b]: Frame, at: Point[]): Point[] {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    long = Math.max(1, dx * dx + dy * dy) / 1000;
  return at.map(([x, y]) => {
    const px = x - a[0],
      py = y - a[1];
    return [Math.round((px * dx + py * dy) / long), Math.round((py * dx - px * dy) / long)];
  });
}
/** The line with its bends: each as smooth as it can be, sharp, or pulled into shape by hand. */
export function dotsOf(l: Pick<Link, 'via' | 'angled'>, frame: Frame, p: Point, q: Point): Dot[] {
  const via = l.via ?? [],
    at = bendsAt(frame, via),
    origin = bendsAt(frame, [[0, 0]])[0];
  let dots = [p, ...at, q].map(([x, y]): Dot => ({ x, y }));
  via.forEach((v, i) => {
    if (v.length === 2) {
      if (!l.angled) dots = soften(dots, i + 1);
      return;
    }
    const [a, b] = bendsAt(frame, [v.slice(2, 4), v.slice(4)]).map(([x, y]): Point => [x - origin[0], y - origin[1]]),
      d = dots[i + 1];
    if (v[2] || v[3]) d.in = a;
    if (v[4] || v[5]) d.out = b;
    // it stays smooth if the line runs straight through
    if (d.in && d.out && Math.abs(a[0] * b[1] - a[1] * b[0]) < 0.03 * Math.hypot(...a) * Math.hypot(...b))
      d.soft = true;
  });
  return dots;
}
/** The bends of a line changed by hand, its ends included in `dots`. Those as smooth as usual need no more than their place. */
export function bendLike(l: Link, frame: Frame, dots: Dot[]) {
  const [zero] = bendsAt(frame, [[0, 0]]),
    inner = dots.slice(1, -1),
    at = bendsFrom(
      frame,
      inner.map((d) => [d.x, d.y]),
    );
  delete l.via;
  delete l.angled;
  if (!inner.length) return;
  if (inner.every((d) => !d.in && !d.out)) {
    l.via = at;
    l.angled = true;
    return;
  }
  l.via = inner.map((d, i): Bend => {
    const usual = soften(dots, i + 1)[i + 1],
      off = (a: Point = [0, 0], b: Point = [0, 0]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (off(d.in, usual.in) < 1 && off(d.out, usual.out) < 1) return at[i];
    const [a, b] = bendsFrom(
      frame,
      [d.in, d.out].map((v = [0, 0]) => [zero[0] + v[0], zero[1] + v[1]]),
    );
    return [...at[i], ...a, ...b];
  });
}
/** The same bends in the same places, once the ends are elsewhere. */
export function reframe(via: Bend[], from: Frame, to: Frame): Bend[] {
  const zero = bendsAt(from, [[0, 0]])[0],
    into = bendsAt(to, [[0, 0]])[0];
  return via.map((v): Bend => {
    const at = bendsFrom(to, bendsAt(from, [v]))[0];
    if (v.length === 2) return at;
    const [a, b] = bendsFrom(
      to,
      bendsAt(from, [v.slice(2, 4), v.slice(4)]).map(([x, y]) => [x - zero[0] + into[0], y - zero[1] + into[1]]),
    );
    return [...at, ...a, ...b];
  });
}
/** SVG's dash pattern for a line `w` thick, with round ends. */
export const dashOf = (line: Link['line'], w: number) =>
  line === 'dashed' ? `${w * 1.6 + 5} ${w * 1.8 + 5}` : line === 'dotted' ? `0.1 ${w * 1.6 + 3}` : undefined;

/* Reading and writing */
const num = (v: unknown, most = 1e6) =>
  v !== null && v !== '' && typeof v !== 'boolean' && Number.isFinite(Number(v))
    ? Math.max(-most, Math.min(most, Number(v)))
    : null;
const spot = (p: Loose | undefined): Spot | undefined => {
  const x = num(p?.x),
    y = num(p?.y);
  return x === null || y === null ? undefined : { x: Math.round(x), y: Math.round(y) };
};
/** Colour, thickness and dashes. Even the usual ones are kept: they may be there against a theme. */
export function cleanLine(l: Loose): Omit<LinkStyle, 'name'> {
  const out: Omit<LinkStyle, 'name'> = {},
    color = String(l.color).toLowerCase(),
    width = num(l.width);
  if (isColor(color)) out.color = color;
  if (width && width > 0) out.width = Math.min(60, Math.max(1, Math.round(width * 10) / 10));
  if (LINES.includes(l.line)) out.line = l.line;
  return out;
}
/** Unknown data in, without direction and label; null when an end is nowhere. `known`: ids of blocks, and whether each is a subgraph. */
export function cleanEnds(l: Loose, known: Map<string, boolean>): Omit<Link, 'id' | 'dir' | 'label'> | null {
  const from = known.has(l.from) ? String(l.from) : '',
    to = known.has(l.to) ? String(l.to) : '',
    out: Omit<Link, 'id' | 'dir' | 'label'> = { from, to },
    start = from || l.from ? undefined : spot(l.start),
    end = to || l.to ? undefined : spot(l.end);
  if ((!from && !start) || (!to && !end) || (from && from === to)) return null;
  if (start) out.start = start;
  if (end) out.end = end;
  if (!from && !to && l.on != null) {
    if (!known.get(l.on)) return null; // its canvas is gone
    out.on = String(l.on);
  }
  Object.assign(out, cleanLine(l));
  const via = (Array.isArray(l.via) ? (l.via as unknown[][]) : [])
    .slice(0, MOST)
    .map((p) => (Array.isArray(p) && p.length > 5 ? [0, 1, 2, 3, 4, 5] : [0, 1]).map((i) => num(p?.[i], 1e5)))
    .filter((p): p is number[] => p.every((n) => n !== null))
    .map((p) => p.map(Math.round) as Bend);
  if (via.length) {
    out.via = via;
    if (l.angled === true) out.angled = true;
  }
  return out;
}
/** One line of text for how a link looks: "blue 7 dashed angled 500,200 in b4", each part left out when there is nothing to say. */
export const writeLook = (l: Link) =>
  [
    l.color,
    l.width,
    l.line,
    l.angled && 'angled',
    ...(l.via ?? []).map((p) => p.join(',')),
    !l.from && !l.to && l.on && 'in ' + l.on,
  ]
    .filter(Boolean)
    .join(' ');
export function readLook(text: string): Loose {
  const out: Loose = {},
    [look, on] = text.trim().split(/(?:^|\s+)in\s+(?=[\w-]+$)/);
  if (on) out.on = on;
  for (const t of look.split(/\s+/))
    if (/^-?\d+(,-?\d+)+$/.test(t)) (out.via ||= []).push(t.split(',').map(Number));
    else if (/^\d+(\.\d+)?$/.test(t)) out.width = Number(t);
    else if ((LINES as readonly string[]).includes(t)) out.line = t;
    else if (t === 'angled') out.angled = true;
    else if (t) out.color = t;
  return out;
}
export const writeSpot = (p: Spot) => `@${p.x},${p.y}`;
export const readSpot = (s: string): Spot | undefined => {
  const m = s.trim().match(/^@(-?\d+),(-?\d+)$/);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : undefined;
};
/** The same line, pointing the other way. */
export function turned(l: Link): Link {
  const { from, to, start, end, via, ...rest } = l;
  return {
    ...rest,
    from: to,
    to: from,
    ...(end && { start: end }),
    ...(start && { end: start }),
    ...(via && {
      via: via
        .map((v): Bend => {
          const [t, s] = v;
          // what pulled on the way in now pulls on the way out
          return (v.length === 2 ? [1000 - t, -s] : [1000 - t, -s, -v[4], -v[5], -v[2], -v[3]]).map(
            (n) => n || 0,
          ) as Bend;
        })
        .reverse(),
    }),
  };
}
