// Everything loaded from text, files or storage goes through here: unknown data in, a board out.
import type { Block, Content, Detail, Field, Link, Loose, Structure } from './types.ts';
import { isColor } from './palette.ts';
import { sumIn } from './totals.ts';
import { cleanBorder } from './border.ts';
import { cleanKinds, cleanLinkStyles } from './kinds.ts';
import { isLook } from './looks.ts';
import { isPictureId } from './picture.ts';
import { cleanRefs } from './refs.ts';
import { cleanShape } from './shape.ts';
import { ARROWS, cleanEnds } from './links.ts';
import { fieldName, one } from './words.ts';
import { cleanList } from './livelist.ts';

const num = (v: unknown) =>
  Number.isFinite(Number(v)) && v !== null && v !== ''
    ? Math.round(Math.max(-1e6, Math.min(1e6, Number(v))))
    : undefined;
// Everything loaded from text, files or storage goes through here.
export const DETAILS: Detail[] = ['names', 'summary', 'full'],
  STRUCTURES: Structure[] = ['free', 'tree', 'flow', 'states'];
// Fields are ordered [{ name, value }] rows; names are unique within a block, ignoring case.
export function cleanFields(list: unknown): Field[] {
  const seen = new Set<string>(),
    out: Field[] = [];
  for (const f of Array.isArray(list) ? list : []) {
    const name = fieldName(f?.name),
      key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push({ name, value: sumIn(one(f.value)) });
  }
  return out;
}
export function clean(raw: Loose): Content {
  const ids = new Set<string>(),
    blocks: Block[] = [],
    links: Link[] = [];
  for (const r of (Array.isArray(raw?.blocks) ? raw.blocks : []) as Loose[]) {
    const id = String(r?.id ?? '');
    if (!/^[\w-]+$/.test(id) || ids.has(id)) continue;
    ids.add(id);
    const b: Block = {
      id,
      title: one(r.title),
      kind: one(r.kind).replace(/[()]/g, ''),
      note: String(r.note ?? ''),
      detail: String(r.detail ?? ''),
      fields: cleanFields(r.fields),
      color: isColor(String(r.color).toLowerCase()) ? String(r.color).toLowerCase() : 'plain',
      parent: r.parent == null ? null : String(r.parent),
      x: num(r.x)!, // still missing here when it was not given; prepare() then finds a place
      y: num(r.y)!,
      open: r.open !== false,
    };
    if (r.graph === true) b.graph = true;
    if (r.full === true) b.full = true; // shown in full whatever the board's detail level
    const w = num(r.w) ?? 0,
      h = num(r.h) ?? 0;
    if (w > 0) b.w = w;
    const refs = cleanRefs(r.refs);
    if (refs.length) b.refs = refs;
    if (h > 0) b.h = h;
    const shape = cleanShape(r.shape),
      [ax, ay, aw] = ['x', 'y', 'w'].map((k) => num(r.area?.[k]));
    if (shape) b.shape = shape;
    if (shape && ax != null && ay != null && aw) b.area = { x: ax, y: ay, w: Math.max(80, aw) };
    if (r.ownColor === true) b.ownColor = true;
    if (isLook(r.look)) b.look = r.look;
    const border = cleanBorder(r.border);
    if (border) b.border = border;
    if (isPictureId(r.picture)) b.picture = r.picture;
    const list = cleanList(r.list);
    if (list) b.list = list;
    if (r.entrance === true) b.entrance = true;
    blocks.push(b);
  }
  const by = new Map(blocks.map((b) => [b.id, b]));
  for (const b of blocks) {
    // drop missing parents and loops
    if (!by.has(b.parent ?? '')) b.parent = null;
    const seen = new Set([b.id]);
    for (let p = by.get(b.parent ?? ''); p; p = by.get(p.parent ?? '')) {
      if (seen.has(p.id)) {
        b.parent = null;
        break;
      }
      seen.add(p.id);
    }
  }
  let n = 0;
  const known = new Map(blocks.map((b) => [b.id, !!b.graph]));
  for (const l of Array.isArray(raw?.links) ? raw.links : []) {
    const ends = l && cleanEnds(l, known);
    if (ends)
      links.push({
        id: 'l' + ++n,
        ...ends,
        dir: ARROWS.includes(l.dir) ? l.dir : '->',
        label: one(l.label),
      });
  }
  const kinds = cleanKinds(raw?.kinds),
    linkStyles = cleanLinkStyles(raw?.linkStyles);
  return {
    structure: STRUCTURES.includes(raw?.structure) ? raw.structure : 'free',
    detail: DETAILS.includes(raw?.detail) ? raw.detail : 'summary',
    name: one(raw?.name) || 'Untitled board',
    blocks,
    links,
    inbox: ((Array.isArray(raw?.inbox) ? raw.inbox : []) as unknown[])
      .filter((t) => typeof t === 'string')
      .map(one)
      .filter(Boolean),
    ...(kinds.length ? { kinds } : {}),
    ...(linkStyles.length ? { linkStyles } : {}),
  };
}
