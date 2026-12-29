// Pure geometry: turns a board into absolute rectangles and link lines.
import type { Block, Board, Box, Content, Dot, Drawable, Edge, Link, Point, Rect, RectMap, Size, Spot } from './types';
import { place } from './arrange';
import { bendsAt, canvasOf, dotsOf, isLoose } from './links';
import { around, fitShape, meet, outline, pathThrough, room, stretch, UNIT } from './shape';
import { shownFields } from './totals';
import { untold } from './tags';
import { isLife, kindLooks, kindTags, lifeOf } from './looks';
export const PAD = 14,
  GAP = 14,
  WIDTH = 168,
  PORTRAIT = 136;
export const COLORS = ['plain', 'yellow', 'coral', 'blue', 'green', 'lilac'] as const;
export type ColorName = (typeof COLORS)[number];
export type Palette = Record<ColorName, string>;
let palette: Palette = {
  plain: '#e9e6f0',
  yellow: '#ffd84d',
  coral: '#ff9f8a',
  blue: '#8fc7ff',
  green: '#8edcae',
  lilac: '#ceb9ff',
};
const named = (c: string): c is ColorName => (COLORS as readonly string[]).includes(c);
// A block colour is one of the names above or a custom "#rrggbb".
export const isColor = (c: string) => named(c) || /^#[0-9a-f]{6}$/.test(c);
// The colour a new block starts with: any default except plain, and never the same as the block added just before it.
export const randomColor = (blocks: Block[]) => {
  const last = blocks.at(-1)?.color,
    some = COLORS.filter((c) => c !== 'plain' && c !== last);
  return some[Math.floor(Math.random() * some.length)];
};
export const hexOf = (c: string) => (named(c) ? palette[c] : isColor(c) ? c : palette.plain);
export function inkOn(c: string) {
  // dark or white text, whichever contrasts more
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hexOf(c).slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (l + 0.05) / 0.0637 >= 1.05 / (l + 0.05) ? '#211d2e' : '#ffffff';
}
const fonts = (family: string) => ({
  t: `700 18px ${family}`,
  l: `700 23px ${family}`,
  k: `500 13px ${family}`,
  n: `400 14px ${family}`,
  f: `500 14px ${family}`,
});
export const FONT = fonts('Figtree, system-ui, sans-serif');
const ctx = document.createElement('canvas').getContext('2d')!;

const wrapped = new Map<string, string[]>(),
  shortened = new Map<string, string>(); // measuring text is slow on phones, so remember each result
export const forgetText = () => {
  wrapped.clear();
  shortened.clear();
  lengths.clear();
}; // call when the font arrives
/** The look of cards that is needed outside CSS: for measuring text, and for pictures. */
export function setLook(colors: Palette, family: string) {
  palette = colors;
  Object.assign(FONT, fonts(family));
  forgetText();
}
export function wrap(text: string, font: string, max: number) {
  const key = font + max + '|' + text;
  let r = wrapped.get(key);
  if (!r) {
    if (wrapped.size > 5000) wrapped.clear();
    wrapped.set(key, (r = measure(text, font, max)));
  }
  return r;
}
// One line, shortened with an ellipsis when it does not fit.
export function cut(text: string, font: string, max: number) {
  const key = font + max + '|' + text;
  let r = shortened.get(key);
  if (r != null) return r;
  if (shortened.size > 5000) shortened.clear();
  ctx.font = font;
  r = text;
  if (ctx.measureText(text).width > max) {
    let lo = 0,
      hi = Math.min(text.length, 400);
    while (lo < hi) {
      const n = (lo + hi + 1) >> 1;
      if (ctx.measureText(text.slice(0, n).trimEnd() + '…').width <= max) lo = n;
      else hi = n - 1;
    }
    r = text.slice(0, lo).trimEnd() + '…';
  }
  shortened.set(key, r);
  return r;
}
const lengths = new Map<string, number>();
function widest(lines: string[], font: string) {
  const key = font + lines.join('\n');
  let r = lengths.get(key);
  if (r == null) {
    if (lengths.size > 2000) lengths.clear();
    ctx.font = font;
    lengths.set(key, (r = Math.max(0, ...lines.map((l) => ctx.measureText(l).width))));
  }
  return r;
}
const LINES = 200; // the map shows this much of one text; the card always has all of it
function measure(text: string, font: string, max: number) {
  ctx.font = font;
  const fits = (s: string) => s.length <= 1000 && ctx.measureText(s).width <= max,
    out: string[] = []; // no line is that long, so do not measure it
  for (const para of String(text).split('\n')) {
    let line = '';
    for (let word of para.split(' ')) {
      if (out.length >= LINES) {
        out[LINES - 1] = '…';
        return out.slice(0, LINES);
      }
      const next = line ? line + ' ' + word : word;
      if (fits(next)) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      while (out.length <= LINES && !fits(word) && word.length > 1) {
        let n = 1,
          over = 2; // grow, then halve: a long link or pasted data must never be measured letter by letter
        while (over < word.length && fits(word.slice(0, over))) {
          n = over;
          over *= 2;
        }
        for (over = Math.min(over, word.length); over - n > 1;) {
          const mid = (n + over) >> 1;
          if (fits(word.slice(0, mid))) n = mid;
          else over = mid;
        }
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}
export const kidsOf = (board: Pick<Content, 'blocks'>, id: string | null) =>
  board.blocks.filter((b) => (b.parent || null) === (id || null));
export const find = (board: Pick<Content, 'blocks'>, id: string | null | undefined): Block | undefined =>
  board.blocks.find((b) => b.id === id);
export const nameOf = (board: Pick<Content, 'blocks'>, id: string | null) => find(board, id)?.title || 'Untitled';
/** The names of everything a block sits in, outermost first. */
export function pathOf(board: Pick<Content, 'blocks'>, b: Block) {
  const p: string[] = [];
  for (let x = find(board, b.parent); x; x = find(board, x.parent)) p.unshift(x.title || 'Untitled');
  return p.join(' / ');
}
/** For ids that are known to be on the board. */
export function must(board: Pick<Content, 'blocks'>, id: string): Block {
  const b = find(board, id);
  if (!b) throw new Error(`No block ${id}`);
  return b;
}
export function within(board: Pick<Content, 'blocks'>, id: string, ancestor: string) {
  // is id the ancestor itself or inside it?
  for (let b = find(board, id); b; b = find(board, b.parent)) if (b.id === ancestor) return true;
  return false;
}

/** Blocks by what they are in, null for the board itself. Each group keeps their order. */
export function byParent(blocks: Block[]) {
  const groups = new Map<string | null, Block[]>();
  for (const b of blocks) {
    const p = b.parent || null,
      g = groups.get(p);
    if (g) g.push(b);
    else groups.set(p, [b]);
  }
  return groups;
}
// The nearest subgraph a block lives in, or null for the board itself.
export function rootOf(board: Pick<Content, 'blocks'>, id: string) {
  for (let b = find(board, find(board, id)?.parent); b; b = find(board, b.parent)) if (b.graph) return b.id;
  return null;
}

/** Whether contents are placed anywhere in a drawn shape, rather than from the top of a card. */
export const isRegion = (b: Block | undefined): b is Block & { shape: NonNullable<Block['shape']> } =>
  !!b?.shape && !b.graph;
/** The size a shape has when nothing in it asks for more. */
export const ownSize = (b: Block): Size => ({ w: b.w || 220, h: b.h || 160 });

/** Head and shoulders, where a portrait has no picture yet. */
export function faceless(x: number, y: number, w: number, h: number) {
  const r = Math.min(w, h) * 0.2,
    cx = x + w / 2,
    cy = y + h * 0.42,
    b = y + h,
    s = r * 1.9;
  return (
    `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z` +
    `M${cx - s} ${b}C${cx - s} ${cy + r * 1.1} ${cx + s} ${cy + r * 1.1} ${cx + s} ${b}Z`
  );
}
/** The mark of a card with refs: an arrow leaving it, 9 px square. */
export const REF_MARK = 'M1 8 8 1M3 1h5v5';
// `root` is the subgraph being looked at. Without one, contents of subgraphs are measured but not visible.
export function layout(board: Drawable, root: string | null = null): RectMap {
  const kids = byParent(board.blocks),
    map: RectMap = new Map(),
    lookOfKind = kindLooks(board),
    tagged = kindTags(board);
  const size = (b: Block): Rect => {
    const ks = kids.get(b.id) || [],
      open = !!b.graph || !ks.length || b.open !== false,
      box = open && !b.graph && ks.length > 0;
    const own = ownSize(b);
    // a drawn shape is its own look, and what holds blocks cannot be a bare name
    const wants = b.shape ? 'card' : (b.look ?? lookOfKind(b.kind)),
      look = wants === 'label' && ks.length ? 'card' : wants,
      framed = look === 'portrait',
      lh = look === 'label' ? 28 : 22;
    let w = b.shape
        ? Math.min(300, Math.max(WIDTH, own.w * 0.7))
        : Math.max(
            96,
            b.w ||
              (framed
                ? PORTRAIT
                : look === 'label'
                  ? Math.min(280, Math.ceil(widest([b.title || 'Untitled'], FONT.l)) + 2 * PAD)
                  : WIDTH),
          ),
      low = 0;
    const inner = ks.map(size);
    // a shape inside may be drawn further out than it stands; the contents then start further in
    const left = Math.min(0, ...inner.map((k) => (k.sx < 0 ? k.b.x + k.sx : 0))),
      top = Math.min(0, ...inner.map((k) => (k.sy < 0 ? k.b.y + k.sy : 0)));
    if (box && !b.shape)
      for (const k of inner) {
        w = Math.max(w, k.b.x + k.sx - left + k.w + 2 * PAD);
        low = Math.max(low, k.b.y + k.sy - top + k.h);
      }
    // What the board's own level shows decides whether there is more to open; `full` then shows it all.
    const max = w - 2 * PAD,
      usual = board.detail || 'summary',
      level = b.full ? 'full' : usual,
      whole = b.fields ? shownFields(board, b) : [],
      life = framed ? lifeOf(whole) : '',
      // the dates of a life are read from its frame, until all is shown
      fields = framed && level !== 'full' ? whole.filter((f) => !isLife(f)) : whole,
      set = fields.filter((f) => f.value),
      empty = fields.filter((f) => !f.value).map((f) => f.name);
    const said = tagged(b.kind) ? b.kind : '';
    const long = set.length
        ? set.length > 1
          ? set.map((f) => f.value).join(' · ')
          : `${set[0].name}: ${set[0].value}`
        : (b.note || '').split('\n').find((l) => l.trim()) || '',
      line = usual === 'summary' && long ? cut(long, set.length ? FONT.f : FONT.n, max) : '';
    const more =
      usual === 'names'
        ? !!(said || b.note || fields.length)
        : usual === 'summary' &&
          (line !== long ||
            set.length > 1 ||
            (b.full && empty.length > 0) || // nothing to open them for, but a way to close them
            (set.length ? !!b.note : (b.note || '').trim() !== long.trim()));
    const corner = b.graph ? 'enter' : ks.length ? (open ? 'open' : 'shut') : more ? (b.full ? 'open' : 'shut') : '';
    const pictured = framed || (!b.shape && !!b.picture && look === 'card'),
      title = wrap(b.title || 'Untitled', look === 'label' ? FONT.l : FONT.t, max - (corner && !pictured ? 24 : 0));
    const count = b.graph ? (ks.length ? ks.length + ' inside' : 'empty subgraph') : open ? '' : ks.length + ' inside';
    const info = (
      level === 'names' ? [count] : [said, framed && level !== 'full' ? life : '', count, b.detail ? 'hidden note' : '']
    )
      .filter(Boolean)
      .join(', ');
    const kind = info ? wrap(info, FONT.k, max) : [];
    const rows =
      level === 'full'
        ? [...set.map((f) => `${f.name}: ${f.value}`), ...(empty.length ? [empty.join(', ') + ':'] : [])].flatMap((t) =>
            wrap(t, FONT.f, max),
          ) // names still waiting for a value share a line
        : level === 'summary' && set.length
          ? [line]
          : [];
    const note =
      level === 'full'
        ? b.note
          ? wrap(b.note, FONT.n, max)
          : []
        : level === 'summary' && !set.length && line
          ? [line]
          : [];
    const frameAt = framed ? 10 : 0,
      picW = w - 2 * frameAt,
      natural = Math.round(picW * (framed ? 1.12 : 0.56));
    /** Everything under a picture `picH` high. */
    const stack = (picH: number) => {
      const titleY = pictured ? frameAt + picH + (framed ? 7 : 9) : 12,
        kindY = titleY + title.length * lh,
        rowsY = kindY + kind.length * 18 + 5,
        noteY = rowsY + (rows.length ? rows.length * 19 + (note.length ? 5 : 0) : 0);
      const end = note.length
        ? noteY + note.length * 19
        : rows.length
          ? rowsY + rows.length * 19
          : kindY + kind.length * 18;
      return { picH, titleY, kindY, rowsY, noteY, head: end + (away ? 20 : marks.length ? 16 : 12), marksY: end + 4 };
    };
    const names = level === 'names',
      away = untold(b).length > 0,
      marks = [names && more && 'more', away && 'refs', names && b.detail && 'hidden'].filter((m) => !!m) as string[];
    let at = stack(natural);
    // a card sized by hand gives its picture the room its words leave
    if (pictured && b.h && !ks.length)
      at = stack(Math.round(Math.max(natural * 0.5, natural + b.h - Math.max(48, at.head))));
    const { picH, titleY, kindY, rowsY, noteY, head, marksY } = at;
    let mini: Rect['mini'] = null;
    if (b.graph && inner.length) {
      // a small picture of the graph inside
      const spots = inner.map((k) => ({ x: k.b.x + k.sx, y: k.b.y + k.sy, w: k.w, h: k.h })),
        x0 = Math.min(...spots.map((k) => k.x)),
        y0 = Math.min(...spots.map((k) => k.y));
      const bw = Math.max(...spots.map((k) => k.x + k.w)) - x0,
        bh = Math.max(...spots.map((k) => k.y + k.h)) - y0,
        s = Math.min((w - 2 * PAD) / bw, 80 / bh, 0.4);
      mini = {
        y: head,
        h: bh * s,
        rects: inner.map((k, i) => ({
          x: (spots[i].x - x0) * s,
          y: (spots[i].y - y0) * s,
          w: k.w * s,
          h: k.h * s,
          color: k.b.color || 'plain',
          ...(k.b.shape ? { shape: k.b.shape } : {}),
        })),
      };
    }
    let frame: Size & Pick<Rect, 'sx' | 'sy' | 'ox' | 'oy' | 'poly' | 'face'>;
    if (b.shape) {
      // its text keeps together somewhere in the shape, no wider than it is long
      const text = Math.max(
        widest(title, FONT.t) + (corner ? 24 : 0),
        widest(kind, FONT.k),
        widest(rows, FONT.f),
        widest(note, FONT.n),
        ...(mini?.rects.map((m) => m.x + m.w) ?? []),
      );
      const face = { w: Math.ceil(text) + 2 * PAD, h: head + (mini ? mini.h + PAD : 0) },
        kids = box ? inner.map((k) => ({ x: k.b.x + k.sx, y: k.b.y + k.sy, w: k.w, h: k.h })) : [],
        fit = fitShape(b.shape, own.w, own.h, { w: face.w - 12, h: face.h - 10 }, kids),
        big = { w: Math.round(own.w * fit.k), h: Math.round(own.h * fit.k) };
      frame = {
        ...big,
        sx: fit.dx,
        sy: fit.dy,
        ox: -fit.dx,
        oy: -fit.dy,
        poly: outline(stretch(b.shape, big.w / UNIT, big.h / UNIT)),
        face: {
          ...face,
          x: Math.round(fit.text.x - fit.dx - face.w / 2),
          y: Math.round(fit.text.y - fit.dy - face.h / 2),
        },
      };
    } else
      frame = {
        w,
        h: Math.max(48, head + (box ? low + PAD : 0) + (mini ? mini.h + PAD : 0), (open && b.h) || 0),
        sx: 0,
        sy: 0,
        ox: PAD - left,
        oy: head - top,
      };
    return {
      b,
      x: 0,
      y: 0,
      depth: 0,
      visible: false,
      mini,
      ...frame,
      head,
      box,
      corner,
      open,
      look,
      ...(pictured ? { pic: { x: frameAt, y: frameAt, w: picW, h: picH } } : {}),
      title,
      titleY,
      lh,
      kind,
      rows,
      note,
      marks,
      kindY,
      rowsY,
      noteY,
      marksY,
      inner,
    };
  };
  const place = (r: Rect, x: number, y: number, depth: number, visible: boolean) => {
    Object.assign(r, { x, y, depth, visible });
    map.set(r.b.id, r);
    for (const k of r.inner)
      place(k, x + r.ox + k.b.x + k.sx, y + r.oy + k.b.y + k.sy, depth + 1, visible && r.open && !r.b.graph);
  };
  for (const b of kids.get(root) || []) {
    const r = size(b);
    place(r, b.x + r.sx, b.y + r.sy, 0, true);
  }
  return map;
}

/** Where lines to a block aim: its middle, or for a shape its text, which is always inside. */
const aim = ({ x, y, w, h, face: f }: Rect): Point =>
  f ? [x + f.x + f.w / 2, y + f.y + f.h / 2] : [x + w / 2, y + h / 2];
/** The outline of a shape from a point inside it, in one direction; the point itself when it is not met. */
const rim = (r: Rect, x: number, y: number, dx: number, dy: number, last = true): Point => {
  const t = meet(r.poly!, x - r.x, y - r.y, dx, dy, last) ?? 0;
  return [x + dx * t, y + dy * t];
};
const clip = (r: Rect, tx: number, ty: number): Point => {
  const [cx, cy] = aim(r),
    dx = tx - cx,
    dy = ty - cy;
  if (r.poly) return rim(r, cx, cy, dx, dy);
  const s = Math.min(r.w / 2 / (Math.abs(dx) || 1e-6), r.h / 2 / (Math.abs(dy) || 1e-6), 1);
  return [cx + dx * s, cy + dy * s];
};
// Where a line shifted sideways from the middle of a block crosses its edge, so parallel links still touch both blocks.
const leave = (r: Rect, ox: number, oy: number, t: number): Point => {
  if (r.poly) {
    const [x, y] = aim(r);
    return rim(r, x + ox, y + oy, Math.cos(t), Math.sin(t));
  }
  const hw = r.w / 2,
    hh = r.h / 2,
    x = Math.max(6 - hw, Math.min(hw - 6, ox)),
    y = Math.max(6 - hh, Math.min(hh - 6, oy)),
    dx = Math.cos(t),
    dy = Math.sin(t);
  const s = Math.min(
    Math.abs(dx) < 1e-6 ? Infinity : ((dx > 0 ? hw : -hw) - x) / dx,
    Math.abs(dy) < 1e-6 ? Infinity : ((dy > 0 ? hh : -hh) - y) / dy,
  );
  return [r.x + hw + x + dx * s, r.y + hh + y + dy * s];
};
/** How far a point lies from the outline of a block. */
function offEdge(r: Rect, x: number, y: number) {
  if (r.poly) {
    let best = Infinity;
    r.poly.forEach(([ax, ay], i) => {
      const [bx, by] = r.poly![(i + 1) % r.poly!.length],
        dx = bx - ax,
        dy = by - ay,
        px = x - r.x - ax,
        py = y - r.y - ay,
        t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(px - t * dx, py - t * dy));
    });
    return best;
  }
  const dx = Math.abs(x - r.x - r.w / 2) - r.w / 2,
    dy = Math.abs(y - r.y - r.h / 2) - r.h / 2;
  return dx < 0 && dy < 0 ? -Math.max(dx, dy) : Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
}
const headOf = (w: number) => Math.max(12, 5 + 2.4 * w);
/** The room between a block and the arrow head that points at it. */
export const TIP = 6;
/** Where a line with an arrow head stops, short of the block it points at. On a short line it gives up less. */
function shortOf(r: Rect, [x, y]: Point, [fx, fy]: Point, w: number): Point {
  const long = Math.hypot(fx - x, fy - y);
  if (!long) return [x, y];
  // the head is drawn half its thickness past its point, as is the border of a shape
  const gap = TIP + w / 2 + (r.poly ? (r.b.border?.width ?? 0) / 2 : 0),
    most = Math.min(long / 3, gap * 3, Math.max(0, long - headOf(w))),
    dx = (fx - x) / long,
    dy = (fy - y) / long;
  let t = 0;
  for (let i = 0; i < 24 && t < most; i++) {
    const left = gap - offEdge(r, x + dx * t, y + dy * t);
    if (left < 0.05) break;
    t += left;
  }
  t = Math.min(t, most);
  return [x + dx * t, y + dy * t];
}
const head = (x: number, y: number, a: number, w: number) => {
  const n = headOf(w);
  return `M${x - n * Math.cos(a - 0.5)} ${y - n * Math.sin(a - 0.5)}L${x} ${y}L${x - n * Math.cos(a + 0.5)} ${y - n * Math.sin(a + 0.5)}`;
};
/** The point a part `f` of the way along a line. */
function part(line: Point[], f: number): Spot {
  const long = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
  let left = f * long.reduce((a, b) => a + b, 0);
  for (let i = 0; i < long.length; i++) {
    if (left <= long[i] || i === long.length - 1) {
      const t = long[i] ? left / long[i] : 0,
        [a, b] = [line[i], line[i + 1]];
      return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t };
    }
    left -= long[i];
  }
  return { x: line[0][0], y: line[0][1] };
}

/** The same as `within`, for blocks of a layout. */
function lies(map: RectMap, id: string, ancestor: string) {
  for (let r = map.get(id); r; r = map.get(r.b.parent ?? '')) if (r.b.id === ancestor) return true;
  return false;
}
/**
 * `root` is the canvas `map` was made for: links with a loose end show only on their own.
 * `wanted` leaves out the others, for when only some have moved.
 */
export function edges(
  board: Drawable,
  map: RectMap,
  root: string | null = null,
  wanted: (l: Link) => boolean = () => true,
): Edge[] {
  const shown = (id: string) => {
    let r = map.get(id);
    while (r && !r.visible) r = map.get(r.b.parent ?? '');
    return r;
  };
  const count = new Map<string, number>(),
    out: Edge[] = [],
    labels: (Spot & { half: number })[] = [],
    leaves = [...map.values()]
      .filter((r) => r.visible && (r.face || !r.box))
      .map((r): Box => (r.face ? { ...r.face, x: r.x + r.face.x, y: r.y + r.face.y } : r));
  for (const link of board.links) {
    const a = shown(link.from),
      b = shown(link.to),
      w = link.width ?? 3;
    let p: Point,
      q: Point,
      frame: [Point, Point],
      via: Point[] = [],
      n = 0;
    if (a && b) {
      if (a === b) continue;
      // links between the same two lie side by side, so all of them count
      const key = [a.b.id, b.b.id].sort().join('|');
      n = count.get(key) || 0;
      count.set(key, n + 1);
    }
    if (!wanted(link)) continue;
    if (a && b) {
      // a block and what it holds are joined at the left
      const start = (r: Rect): Point => (r.poly ? rim(r, ...aim(r), -1, 0) : [r.x, r.y + r.h / 2]),
        wall = (r: Rect, [x, y]: Point): Point => (r.poly ? rim(r, x, y, -1, 0, false) : [r.x, y]),
        holds = lies(map, b.b.id, a.b.id),
        held = lies(map, a.b.id, b.b.id);
      if (holds) {
        q = start(b);
        p = wall(a, q);
        frame = [p, q];
      } else if (held) {
        p = start(a);
        q = wall(b, p);
        frame = [p, q];
      } else frame = [aim(a), aim(b)];
      via = bendsAt(frame, link.via);
      if (!holds && !held) {
        p = clip(a, ...(via[0] ?? aim(b)));
        q = clip(b, ...(via.at(-1) ?? aim(a)));
      }
      p = p!;
      q = q!;
      if (!via.length) {
        const off = n ? Math.ceil(n / 2) * (n % 2 ? 26 : -26) : 0,
          t = Math.atan2(q[1] - p[1], q[0] - p[0]);
        // The offset follows a fixed direction so A-B and B-A separate rather than overlap.
        const flip = a.b.id > b.b.id ? -1 : 1,
          ox = -Math.sin(t) * off * flip,
          oy = Math.cos(t) * off * flip;
        if (off && !holds && !held) {
          p = leave(a, ox, oy, t);
          q = leave(b, ox, oy, t + Math.PI);
        } else {
          p = [p[0] + ox, p[1] + oy];
          q = [q[0] + ox, q[1] + oy];
        }
      }
    } else {
      // an end tied to nothing lies on one canvas only
      if (!isLoose(link) || canvasOf(board, link) !== root) continue;
      const at = (r: Rect | undefined, free?: Spot): Point | null => (r ? aim(r) : free ? [free.x, free.y] : null),
        A = at(a, link.start),
        B = at(b, link.end);
      if (!A || !B) continue;
      frame = [A, B];
      via = bendsAt(frame, link.via);
      p = a ? clip(a, ...(via[0] ?? B)) : A;
      q = b ? clip(b, ...(via.at(-1) ?? A)) : B;
    }
    // a plain end touches its block
    const P = p,
      Q = q;
    if (b && link.dir !== '--') q = shortOf(b, Q, via.at(-1) ?? P, w);
    if (a && link.dir === '<->') p = shortOf(a, P, via[0] ?? Q, w);
    const dots = dotsOf(link, frame, p, q);
    // where a line comes from as it reaches its end
    const turn = (end: Dot, last: Dot, pull?: Point) =>
        Math.atan2(end.y - last.y - (pull?.[1] ?? 0), end.x - last.x - (pull?.[0] ?? 0)),
      last = dots.length - 1,
      line = outline(dots, false);
    let tip = '';
    if (link.dir !== '--') tip += head(...q, turn(dots[last], dots[last - 1], dots[last - 1].out), w);
    if (link.dir === '<->') tip += head(...p, turn(dots[0], dots[1], dots[1].in), w);
    // Slide the label along its line to a place where it covers no block.
    ctx.font = FONT.k;
    const half = ctx.measureText(link.label || '').width / 2 + 11;
    const spot = (f: number) => part(line, f);
    const open = (c: Spot) =>
      !leaves.some((r) => c.x + half > r.x && c.x - half < r.x + r.w && c.y + 12 > r.y && c.y - 12 < r.y + r.h) &&
      !labels.some((o) => Math.abs(o.x - c.x) < o.half + half && Math.abs(o.y - c.y) < 24);
    const at =
      (link.label && [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82, 0.1, 0.9].map(spot).find(open)) || spot(0.5);
    if (link.label) labels.push({ ...at, half });
    out.push({ link, d: pathThrough(dots, false), tip, ...at, a: a?.b.id ?? '', b: b?.b.id ?? '', dots, frame });
  }
  return out;
}
/** All that is drawn: the blocks, with links that bend or lie loose around them. */
export function extent(board: Drawable, map: RectMap, root: string | null = null): Box | null {
  const all = [bounds(map)].filter((b) => b !== null);
  if (board.links.some((l) => l.via || isLoose(l)))
    for (const { link, dots } of edges(board, map, root)) {
      const { x, y, w, h } = around(outline(dots, false)),
        g = (link.width ?? 3) * 1.5 + 6;
      all.push({ x: x - g, y: y - g, w: w + 2 * g, h: h + 2 * g });
    }
  return all.length ? union(all) : null;
}
export function union(all: Box[]): Box {
  const x = Math.min(...all.map((b) => b.x)),
    y = Math.min(...all.map((b) => b.y));
  return { x, y, w: Math.max(...all.map((b) => b.x + b.w)) - x, h: Math.max(...all.map((b) => b.y + b.h)) - y };
}

export function bounds(map: RectMap): Box | null {
  const rs = [...map.values()].filter((r) => r.visible);
  if (!rs.length) return null;
  const x = Math.min(...rs.map((r) => r.x)),
    y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
}
const hits = (a: Box, b: Box, g = GAP) =>
  a.x < b.x + b.w + g && b.x < a.x + a.w + g && a.y < b.y + b.h + g && b.y < a.y + a.h + g;

// Slide away whatever these cover among their siblings, and whatever those cover in turn. They stay put themselves.
// Shapes stay where they were drawn: regions of a map may touch, overlap and have cards on them.
function clear(bs: Block[], sibs: Block[], map: RectMap) {
  const still = bs.filter((b) => !b.shape);
  if (!still.length) return;
  const rect = (s: Block) => {
    const r = map.get(s.id)!;
    return { s, x: s.x, y: s.y, w: r.w, h: r.h };
  };
  const done = still.map(rect),
    todo = sibs.filter((s) => !still.includes(s) && !s.shape).map(rect);
  for (let i = 0; i < done.length; i++)
    for (let j = 0; j < todo.length; j++) {
      const a = done[i],
        c = todo[j];
      if (!hits(a, c, GAP - 1)) continue;
      const moves = [
        [a.x + a.w + GAP - c.x, 0],
        [a.x - GAP - c.w - c.x, 0],
        [0, a.y + a.h + GAP - c.y],
        [0, a.y - GAP - c.h - c.y],
      ];
      const [mx, my] = moves.sort((p, q) => Math.abs(p[0] + p[1]) - Math.abs(q[0] + q[1]))[0];
      c.x += mx;
      c.y += my;
      for (let hit, n = 0; n < 500 && (hit = done.find((o) => hits(o, c, GAP - 1))); n++) {
        if (mx) c.x = mx > 0 ? hit.x + hit.w + GAP : hit.x - GAP - c.w;
        else c.y = my > 0 ? hit.y + hit.h + GAP : hit.y - GAP - c.h;
      }
      todo.splice(j--, 1);
      done.push(c);
    }
  for (const r of done) {
    r.s.x = Math.round(r.x);
    r.s.y = Math.round(r.y);
  }
}
function pullIn(p: Block | undefined, sibs: Block[]) {
  // children never sit left of or above their box; grow the box that way instead
  if (!p || p.graph || p.shape) return;
  const dx = Math.min(0, ...sibs.map((s) => s.x)),
    dy = Math.min(0, ...sibs.map((s) => s.y));
  if (dx || dy) {
    for (const s of sibs) {
      s.x -= dx;
      s.y -= dy;
    }
    p.x += dx;
    p.y += dy;
  }
}
// Keep siblings from overlapping: `id` stays put and the ones it covers slide away. Repeats up the tree.
export function reflow(board: Drawable, id: string) {
  for (let b = find(board, id); b; b = find(board, b.parent)) {
    const sibs = kidsOf(board, b.parent);
    clear([b], sibs, layout(board));
    pullIn(find(board, b.parent), sibs);
  }
}
/** The same for several that were moved together: none of them pushes another. */
export function reflowAll(board: Drawable, ids: string[]) {
  for (const [p, bs] of byParent(ids.map((id) => must(board, id)))) {
    const sibs = kidsOf(board, p);
    clear(bs, sibs, layout(board));
    pullIn(find(board, p), sibs);
    if (p) reflow(board, p);
  }
}
// The same for a whole board whose cards changed size, innermost groups first.
export function settle(board: Drawable) {
  const by = new Map(board.blocks.map((b) => [b.id, b])),
    groups = byParent(board.blocks),
    depth = (p: string | null) => {
      let d = 0;
      for (let b = by.get(p ?? ''); b; b = by.get(b.parent ?? '')) d++;
      return d;
    };
  const levels: [string | null, Block[]][][] = [];
  for (const [p, sibs] of groups) (levels[depth(p)] ||= []).push([p, sibs]);
  for (const level of levels.reverse()) {
    const map = layout(board);
    for (const [p, sibs] of level || []) {
      for (const b of [...sibs].sort((a, c) => a.y - c.y || a.x - c.x)) clear([b], sibs, map);
      pullIn(by.get(p ?? ''), sibs);
    }
  }
}

export function freeSpot(board: Drawable, parent: string | null, w: number, h: number, x: number, y: number): Spot {
  const map = layout(board),
    rs = kidsOf(board, parent).map((b): Box => {
      const r = map.get(b.id)!;
      return { x: b.x + r.sx, y: b.y + r.sy, w: r.w, h: r.h };
    });
  const up = find(board, parent),
    boxed = up && !up.graph && !up.shape,
    ok = (px: number, py: number) => !(boxed && (px < 0 || py < 0)) && !rs.some((r) => hits(r, { x: px, y: py, w, h }));
  if (isRegion(up)) {
    // in a shape: where it has most room, whatever was asked for
    const r = map.get(up.id)!,
      words = { ...r.face!, x: r.face!.x + r.sx, y: r.face!.y + r.sy },
      own = r.poly!.map(([px, py]): Point => [px + r.sx, py + r.sy]),
      at = room(own, w + GAP, h + GAP, [...rs, words]);
    rs.push(words);
    x = Math.round(at.x - w / 2);
    y = Math.round(at.y - h / 2);
  }
  for (let d = 0; d < 4000; d += 28)
    for (let i = 0; i < (d ? 16 : 1); i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 8,
        px = Math.round(x + d * Math.cos(a)),
        py = Math.round(y + d * Math.sin(a));
      if (ok(px, py)) return { x: px, y: py };
    }
  return { x, y };
}

// Automatic arrangement, following board.structure (see arrange.js). A free board: linked siblings form rows that follow the arrows; unlinked ones form a grid.
export function arrange(board: Drawable, parent: string | null = null, only: Set<string> | null = null) {
  order(board, parent, only);
  const map = layout(board),
    ks = kidsOf(board, parent).filter((k) => !only || only.has(k.id));
  for (const k of ks) {
    // it was placed as drawn
    k.x -= map.get(k.id)!.sx;
    k.y -= map.get(k.id)!.sy;
  }
  if (isRegion(find(board, parent))) seat(board, parent!, ks);
}
/** Moves blocks, as they stand to each other, to the roomiest place of the shape they are in. */
export function seat(board: Drawable, id: string, ks = kidsOf(board, id)) {
  if (!ks.length) return;
  const b = must(board, id),
    map = layout(board),
    { w, h } = ownSize(b),
    x = Math.min(...ks.map((k) => k.x + map.get(k.id)!.sx)),
    y = Math.min(...ks.map((k) => k.y + map.get(k.id)!.sy)),
    bw = Math.max(...ks.map((k) => k.x + map.get(k.id)!.sx + map.get(k.id)!.w)) - x,
    bh = Math.max(...ks.map((k) => k.y + map.get(k.id)!.sy + map.get(k.id)!.h)) - y,
    at = room(outline(stretch(b.shape!, w / UNIT, h / UNIT)), bw, bh);
  for (const k of ks) {
    k.x += Math.round(at.x - bw / 2 - x);
    k.y += Math.round(at.y - bh / 2 - y);
  }
}
/** Where the shape of a subgraph lies around its contents: where someone put it, or close around them. */
export function areaOf(board: Pick<Board, 'blocks' | 'links' | 'detail'>, id: string | null, map = layout(board, id)) {
  const b = find(board, id);
  if (!b?.shape) return null;
  const own = ownSize(b),
    ratio = own.h / own.w;
  if (b.area) return { ...b.area, h: b.area.w * ratio };
  const w = 480 / Math.max(1, ratio),
    h = w * ratio,
    all = bounds(map) ?? { x: 0, y: 0, w: 0, h: 0 },
    x = Math.round(all.x + (all.w - w) / 2),
    y = Math.round(all.y + (all.h - h) / 2);
  const kids = [...map.values()].filter((r) => r.visible).map((r) => ({ x: r.x - x, y: r.y - y, w: r.w, h: r.h })),
    { k, dx, dy } = fitShape(b.shape, w, h, { w: 0, h: 0 }, kids);
  return { x: x + dx, y: y + dy, w: w * k, h: h * k };
}
function order(board: Drawable, parent: string | null, only: Set<string> | null) {
  const all = kidsOf(board, parent),
    ks = only ? all.filter((b) => only.has(b.id)) : all;
  for (const k of ks) if (kidsOf(board, k.id).length) arrange(board, k.id);
  if (!ks.length) return;
  const map = layout(board),
    at = new Map(ks.map((k, i) => [k.id, i])),
    n = ks.length,
    dim = (i: number): Size => map.get(ks[i].id)!;
  const lift = (id: string) => {
    for (let b = find(board, id); b; b = find(board, b.parent)) if (at.has(b.id)) return at.get(b.id)!;
    return -1;
  };
  if (board.structure && board.structure !== 'free') {
    ctx.font = FONT.k;
    const links = board.links
      .map((l) => ({
        a: lift(l.from),
        b: lift(l.to),
        dir: l.dir,
        lw: l.label ? ctx.measureText(l.label).width + 22 : 0,
      }))
      .filter((l) => l.a >= 0 && l.b >= 0 && l.a !== l.b);
    place(board.structure, n, links, dim, (i) => (ks[i].kind || '').toLowerCase()).forEach((p, i) => {
      ks[i].x = Math.round(p.x);
      ks[i].y = Math.round(p.y);
    });
    return;
  }
  const es = board.links
    .map((l): [number, number, boolean] => [lift(l.from), lift(l.to), l.dir === '->'])
    .filter(([a, b]) => a >= 0 && b >= 0 && a !== b);
  const rows: number[][] = [];
  if (es.length) {
    const next: number[][] = ks.map(() => []),
      near: number[][] = ks.map(() => []),
      state: number[] = [],
      good: Point[] = [],
      rank: number[] = Array(n).fill(0);
    for (const [a, b, d] of es) {
      near[a].push(b);
      near[b].push(a);
      if (d) next[a].push(b);
    }
    const walk = (a: number) => {
      state[a] = 1;
      for (const b of next[a]) {
        if (state[b] === 1) continue;
        good.push([a, b]);
        if (!state[b]) walk(b);
      }
      state[a] = 2;
    };
    ks.forEach((_, i) => {
      if (!state[i]) walk(i);
    });
    if (good.length) {
      for (let i = 0, moved = true; i < n && moved; i++) {
        moved = false;
        for (const [a, b] of good)
          if (rank[b] <= rank[a] && rank[a] < n) {
            rank[b] = rank[a] + 1;
            moved = true;
          }
        for (const [a, b, d] of es)
          if (!d && rank[a] !== rank[b]) {
            rank[a] = rank[b] = Math.max(rank[a], rank[b]);
            moved = true;
          }
      }
    } else {
      const seen = new Set();
      ks.forEach((_, s) => {
        if (seen.has(s) || !near[s].length) return;
        seen.add(s);
        const q = [s];
        for (const a of q)
          for (const b of near[a])
            if (!seen.has(b)) {
              seen.add(b);
              rank[b] = rank[a] + 1;
              q.push(b);
            }
      });
    }
    const loose = ks.map((_, i) => i).filter((i) => !near[i].length),
      top = Math.max(...rank) + 1;
    loose.forEach((i) => (rank[i] = top));
    const pos: number[] = [];
    for (const r of [...new Set(rank)].sort((a, b) => a - b)) {
      const row = rank.map((v, i) => (v === r ? i : -1)).filter((i) => i >= 0);
      const key = (i: number) => {
        const p = near[i].filter((j) => pos[j] != null);
        return p.length ? p.reduce((s, j) => s + pos[j], 0) / p.length : i / n;
      };
      const keys = new Map(row.map((i) => [i, key(i)]));
      row.sort((a, b) => keys.get(a)! - keys.get(b)!);
      for (const i of [...row])
        for (const [a, b, d] of es) {
          // keep plain-linked pairs side by side
          const j = a === i ? b : b === i ? a : -1;
          if (d || j < 0 || row.indexOf(j) <= row.indexOf(i) + 1) continue;
          row.splice(row.indexOf(j), 1);
          row.splice(row.indexOf(i) + 1, 0, j);
        }
      row.forEach((i, c) => (pos[i] = (c + 0.5) / row.length));
      for (let c = 0; c < row.length; c += 6) rows.push(row.slice(c, c + 6));
    }
  } else {
    const c = Math.ceil(Math.sqrt(n));
    for (let i = 0; i < n; i += c) rows.push(ks.map((_, j) => j).slice(i, i + c));
  }
  const g = es.length ? 64 : GAP,
    widths = rows.map((r) => r.reduce((s, i) => s + dim(i).w + g, -g)),
    W = Math.max(...widths);
  let y = 0;
  rows.forEach((row, ri) => {
    let x = es.length ? (W - widths[ri]) / 2 : 0;
    for (const i of row) {
      ks[i].x = Math.round(x);
      ks[i].y = Math.round(y);
      x += dim(i).w + g;
    }
    y += Math.max(...row.map((i) => dim(i).h)) + g;
  });
}
