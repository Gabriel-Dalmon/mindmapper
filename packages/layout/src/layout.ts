// Pure geometry: turns a board into absolute rectangles.
import {
  isSum,
  type Block,
  type Box,
  type Drawable,
  type Size,
  fitShape,
  outline,
  stretch,
  UNIT,
  shownFields,
  grouped,
  groupName,
  type Listed,
  type LiveList,
  type Ref,
  listed,
  untold,
  isLife,
  kindLooks,
  kindTags,
  lifeOf,
  byParent,
} from '@mindmapper/format';
import type { Rect, RectMap } from './types.ts';
import { widthOf, widest, FONT, cut, wrap } from './text.ts';

export const PAD = 14,
  GAP = 14,
  WIDTH = 168,
  PORTRAIT = 136,
  /** The height of a line on a live list: enough for a finger. */
  ENTRY = 26;
/** How much of a live list shows before its card is opened. */
const FEW = 6,
  MOST = 200,
  /** Groups of a list stand side by side where each gets this much. */
  COLUMN = 124,
  BETWEEN = 12;

/** Whether contents are placed anywhere in a drawn shape, rather than from the top of a card. */
export const isRegion = (b: Block | undefined): b is Block & { shape: NonNullable<Block['shape']> } =>
  !!b?.shape && !b.graph;
/** The size a shape has when nothing in it asks for more. */
export const ownSize = (b: Block): Size => ({ w: b.w || 220, h: b.h || 160 });

/** The room that the text of a shape needs, of the frame it is written in. */
export const wordsOf = (face: Size): Size => ({ w: face.w - 12, h: face.h - 10 });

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
/** Where each line of a live list stands: one column, or its groups side by side as far as there is room. */
function entries(list: LiveList, groups: ReturnType<typeof grouped<Listed>>, most: number, w: number) {
  const lines: NonNullable<Rect['listed']>['lines'] = [],
    cols = list.group ? Math.max(1, Math.min(groups.length, Math.floor((w + BETWEEN) / (COLUMN + BETWEEN)))) : 1,
    wide = (w - (cols - 1) * BETWEEN) / cols;
  let top = 0,
    low = 0;
  groups.forEach(({ name, entries }, i) => {
    if (i && i % cols === 0) top = low + 6;
    const x = Math.round((i % cols) * (wide + BETWEEN));
    let y = top;
    const say = (text: string, more: { ref?: Ref; head?: true } = {}) => {
      lines.push({ text: cut(text, more.head ? FONT.f : FONT.n, wide), x, y, ...more });
      y += ENTRY;
    };
    if (list.group) say(`${groupName(list, name)} ${entries.length}`, { head: true });
    for (const { ref, value } of entries.slice(0, most)) say(ref.title + (value ? ` · ${value}` : ''), { ref });
    if (entries.length > most) say(`and ${entries.length - most} more`);
    low = Math.max(low, y);
  });
  if (!groups.length) lines.push({ text: 'Nothing found', x: 0, y: 0 });
  return { lines, h: low || ENTRY };
}
/** The mark of a card with refs: an arrow leaving it, 9 px square. */
export const REF_MARK = 'M1 8 8 1M3 1h5v5';
// `root` is the subgraph being looked at. Without one, contents of subgraphs are measured but not visible.
// `was` is an earlier layout with the same theme and fonts. What is the same as in it is taken over, as the same object.
// For that, blocks must never change in place between the two.
export function layout(board: Drawable, root: string | null = null, was?: RectMap): RectMap {
  const kids = byParent(board.blocks),
    map: RectMap = new Map(),
    lookOfKind = kindLooks(board),
    tagged = kindTags(board);
  /** Whether a card shows what other blocks say. */
  const looksAround = (b: Block) => !!b.list || !!b.fields?.some((f) => isSum(f.value));
  const size = (b: Block): Rect => {
    const ks = kids.get(b.id) || [],
      inner = ks.map(size),
      old = was?.get(b.id);
    if (
      old?.b === b &&
      old.inner.length === inner.length &&
      inner.every((k, i) => k === old.inner[i]) &&
      !looksAround(b)
    )
      return old;
    const open = !!b.graph || !ks.length || b.open !== false,
      box = open && !b.graph && ks.length > 0;
    const own = ownSize(b);
    // a drawn shape is its own look, and what holds blocks cannot be a bare name
    const wants = b.shape ? 'card' : (b.look ?? lookOfKind(b.kind)),
      look = wants === 'label' && ks.length ? 'card' : wants,
      framed = look === 'portrait',
      lh = look === 'label' ? 28 : 22;
    const groups = b.list ? grouped(listed(board, b)) : [],
      found = groups.reduce((n, g) => n + g.entries.length, 0);
    let w = b.shape
        ? Math.min(300, Math.max(WIDTH, own.w * 0.7))
        : Math.max(
            96,
            b.w ||
              (framed
                ? PORTRAIT
                : look === 'label'
                  ? Math.min(280, Math.ceil(widest([b.title || 'Untitled'], FONT.l)) + 2 * PAD)
                  : b.list?.group
                    ? Math.max(WIDTH, Math.min(3, groups.length) * (COLUMN + BETWEEN) - BETWEEN + 2 * PAD)
                    : WIDTH),
          ),
      low = 0;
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
        ? !!(said || b.note || fields.length || b.list)
        : usual === 'summary' &&
          (line !== long ||
            set.length > 1 ||
            (b.full && empty.length > 0) || // nothing to open them for, but a way to close them
            (set.length ? !!b.note : (b.note || '').trim() !== long.trim()) ||
            groups.some((g) => g.entries.length > FEW));
    const corner = b.graph ? 'enter' : ks.length ? (open ? 'open' : 'shut') : more ? (b.full ? 'open' : 'shut') : '';
    const pictured = framed || (!b.shape && !!b.picture && look === 'card'),
      title = wrap(b.title || 'Untitled', look === 'label' ? FONT.l : FONT.t, max - (corner && !pictured ? 24 : 0));
    const count = b.graph ? (ks.length ? ks.length + ' inside' : 'empty subgraph') : open ? '' : ks.length + ' inside';
    const info = (
      level === 'names'
        ? [count, b.list ? `${found} listed` : '']
        : [
            said,
            framed && level !== 'full' ? life : '',
            count,
            b.detail ? 'hidden note' : '',
            b.entrance ? 'entrance' : '',
          ]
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
    const list = level === 'names' || !b.list ? null : entries(b.list, groups, level === 'full' ? MOST : FEW, max);
    const frameAt = framed ? 10 : 0,
      picW = w - 2 * frameAt,
      natural = Math.round(picW * (framed ? 1.12 : 0.56));
    /** Everything under a picture `picH` high. */
    const stack = (picH: number) => {
      const titleY = pictured ? frameAt + picH + (framed ? 7 : 9) : 12,
        kindY = titleY + title.length * lh,
        rowsY = kindY + kind.length * 18 + 5,
        noteY = rowsY + (rows.length ? rows.length * 19 + (note.length ? 5 : 0) : 0);
      const says = note.length
          ? noteY + note.length * 19
          : rows.length
            ? rowsY + rows.length * 19
            : kindY + kind.length * 18,
        listY = says + 4,
        end = list ? listY + list.h : says;
      return {
        picH,
        titleY,
        kindY,
        rowsY,
        noteY,
        listY,
        head: end + (away ? 20 : marks.length ? 16 : 12),
        marksY: end + 4,
      };
    };
    const names = level === 'names',
      away = untold(b).length > 0,
      marks = [names && more && 'more', away && 'refs', names && b.detail && 'hidden'].filter((m) => !!m) as string[];
    let at = stack(natural);
    // a card sized by hand gives its picture the room its words leave
    if (pictured && b.h && !ks.length)
      at = stack(Math.round(Math.max(natural * 0.5, natural + b.h - Math.max(48, at.head))));
    const { picH, titleY, kindY, rowsY, noteY, listY, head, marksY } = at;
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
        ...(list?.lines.map((l) => l.x + widthOf(l.text, l.head ? FONT.f : FONT.n)) ?? []),
        ...(mini?.rects.map((m) => m.x + m.w) ?? []),
      );
      const face = { w: Math.ceil(text) + 2 * PAD, h: head + (mini ? mini.h + PAD : 0) },
        kids = box ? inner.map((k) => ({ x: k.b.x + k.sx, y: k.b.y + k.sy, w: k.w, h: k.h })) : [],
        fit = fitShape(b.shape, own.w, own.h, wordsOf(face), kids),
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
      ...(list ? { listed: { y: listY, lines: list.lines } } : {}),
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
  /** Sizes stay as they were found; a rectangle of an earlier layout is copied before it says anything new. */
  const place = (r: Rect, x: number, y: number, depth: number, visible: boolean): Rect => {
    map.set(r.b.id, r); // before what is inside it, which is drawn on top
    const inner = r.inner.map((k) =>
        place(k, x + r.ox + k.b.x + k.sx, y + r.oy + k.b.y + k.sy, depth + 1, visible && r.open && !r.b.graph),
      ),
      stays = r.x === x && r.y === y && r.depth === depth && r.visible === visible,
      it = stays && inner.every((k, i) => k === r.inner[i]) ? r : { ...r, x, y, depth, visible, inner };
    if (it !== r) map.set(r.b.id, it);
    return it;
  };
  for (const b of kids.get(root) || []) {
    const r = size(b);
    place(r, b.x + r.sx, b.y + r.sy, 0, true);
  }
  return map;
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
