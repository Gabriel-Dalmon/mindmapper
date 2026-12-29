// A board as JSON.
import type { Given, Link, Loose, Parsed, Part } from './types.ts';
import { sumOut } from './totals.ts';
import { styles } from './kinds.ts';
import { flat, follows, rulesOf } from './theme.ts';
import { HERE, refsOut } from './refs.ts';
import { writeShape } from './shape.ts';
import { ARROWS, DIRS, isLoose, joining, lookOf } from './links.ts';
import type { Want } from './part.ts';
import { clean } from './clean.ts';
import { listed } from './livelist.ts';

/* JSON: content first, for other programs; everything about looks sits apart in `layout`. */
export function toJSON(whole: Part, { layout = true, hidden = true, theme = layout }: Want = {}) {
  const board = theme || !layout ? whole : flat(whole),
    rules = rulesOf(board === whole ? board : {}),
    known = (board.kinds ?? []).filter((p) => theme || p.fields.length || !styles(p));
  const link = (l: Link) => ({ from: l.from || null, to: l.to || null, type: l.label, direction: DIRS[l.dir] }),
    links = layout ? board.links : joining(board.links),
    looks = links.flatMap((l, i) => {
      const { start, end, on } = l,
        o = { ...lookOf(l), ...(start && { start }), ...(end && { end }), ...(on && { on }) };
      return Object.keys(o).length ? [[i, o]] : [];
    });
  const doc: Loose = {
    format: 'mindmapper',
    version: 2,
    about:
      'blocks: nested through parent (a block id, or null at the top). fields: data of the block. subgraph: its contents have their own canvas. links: type is the relation, direction is one-way (from -> to), two-way or plain. inbox: ideas not placed yet.' +
      (known.length ? ' kinds: the fields a new block of that kind starts with.' : '') +
      (theme && known.some(styles)
        ? ' A kind that is linked gives its color to every block of it, and its look and border say how they are drawn; tag says whether cards show the kind.'
        : '') +
      (theme && board.linkStyles?.length ? ' linkStyles: how links of a type look.' : '') +
      (layout && links.some(isLoose) ? ' A link with a null end only points there on the drawing.' : '') +
      (layout ? ' layout: only how the board looks, keyed by block id; x and y are pixels from the parent.' : '') +
      (board.blocks.some((b) => b.refs)
        ? ` refs: other boards, or blocks on them, that a block points to; board "${HERE}" is this one.`
        : '') +
      (board.blocks.some((b) => b.list)
        ? ' list: the rule of a list that updates itself, and listed: the blocks it finds now.'
        : '') +
      (board.blocks.some((b) => b.entrance) ? ' entrance: where to start in the subgraph around it.' : ''),
    name: board.name,
    ...(board.partOf ? { partOf: board.partOf } : {}),
    structure: board.structure || 'free',
    ...(known.length
      ? {
          kinds: known.map(({ name, fields, color, linked, look, border, tag }) => ({
            name,
            fields,
            ...(theme && color ? { color, ...(linked ? { linked } : {}) } : {}),
            ...(theme && look ? { look } : {}),
            ...(theme && border ? { border } : {}),
            ...(theme && tag !== undefined ? { tag } : {}),
          })),
        }
      : {}),
    ...(theme && board.linkStyles?.length ? { linkStyles: board.linkStyles } : {}),
    blocks: board.blocks.map((b) => {
      const fs = b.fields || [],
        o: Loose = {
          id: b.id,
          title: b.title,
          kind: b.kind,
          parent: b.parent || null,
          fields: Object.fromEntries(fs.map((f) => [f.name, sumOut(board, b, f)])),
        };
      if (fs.some((f) => /^\d+$/.test(f.name))) o.fieldOrder = fs.map((f) => f.name); // JavaScript moves number-like keys to the front
      o.note = b.note;
      if (hidden && b.detail) o.hiddenNote = b.detail;
      if (b.graph) o.subgraph = true;
      if (b.refs) o.refs = refsOut(board, b);
      if (b.entrance) o.entrance = true;
      if (b.list) {
        o.list = b.list;
        o.listed = listed(board, b).map(({ board: on, ref, value, group }) => ({
          ...(on === (board.source ?? board) ? { id: ref.block } : { board: on.name }),
          title: ref.title,
          ...(value ? { [b.list!.show!]: value } : {}),
          ...(group ? { [b.list!.group!]: group } : {}),
        }));
      }
      return o;
    }),
    links: links.map(link),
    inbox: board.inbox || [],
  };
  if (board.outside?.length) doc.outsideLinks = board.outside.map((l) => ({ ...link(l), otherTitle: l.title }));
  if (layout)
    doc.layout = {
      detail: board.detail || 'summary',
      blocks: Object.fromEntries(
        board.blocks.map((b) => [
          b.id,
          {
            x: b.x,
            y: b.y,
            ...(b.w ? { width: b.w } : {}),
            ...(b.h ? { height: b.h } : {}),
            ...(follows(rules, b) ? {} : { color: b.color || 'plain' }),
            ...(b.ownColor ? { ownColor: true } : {}),
            ...(b.open === false ? { folded: true } : {}),
            ...(b.full ? { full: true } : {}),
            ...(b.shape ? { shape: writeShape(b.shape) } : {}),
            ...(b.area ? { area: b.area } : {}),
            ...(b.look ? { look: b.look } : {}),
            ...(b.border ? { border: b.border } : {}),
            ...(b.picture ? { picture: b.picture } : {}),
          },
        ]),
      ),
      ...(looks.length ? { links: Object.fromEntries(looks) } : {}), // by place in the list
    };
  return JSON.stringify(doc, null, 2);
}
// Accepts the format above, version 1 exports and the flat shape kept in local storage.
export function fromJSON(raw: Loose): Parsed {
  const own = (o: Loose | undefined, k: string) =>
      o && typeof o === 'object' && Object.hasOwn(o, k) ? o[k] : undefined,
    given = new Map<string, Given>(),
    looks = own(raw?.layout, 'blocks'),
    drawn = own(raw?.layout, 'links');
  const blocks = (Array.isArray(raw?.blocks) ? (raw.blocks as Loose[]) : [])
    .filter((r) => r && typeof r === 'object')
    .map((r) => {
      const l = own(looks, String(r.id)) || {},
        b: Loose = { ...r },
        f = r.fields;
      if (f && typeof f === 'object' && !Array.isArray(f)) {
        const order = [
          ...new Set([...(Array.isArray(r.fieldOrder) ? r.fieldOrder.map(String) : []), ...Object.keys(f)]),
        ];
        b.fields = order
          .filter((k) => Object.hasOwn(f, k))
          .map((k) => ({ name: k, value: f[k] !== null && typeof f[k] === 'object' ? JSON.stringify(f[k]) : f[k] }));
      }
      b.detail = r.detail ?? r.hiddenNote;
      b.graph = r.graph === true || r.subgraph === true;
      if (Array.isArray(r.refs) && raw.id != null)
        b.refs = r.refs.map((x) => (x?.board === raw.id ? { ...x, board: HERE } : x)); // a board as it is stored
      for (const [to, from] of [
        ['x', 'x'],
        ['y', 'y'],
        ['w', 'width'],
        ['h', 'height'],
        ['color', 'color'],
        ['ownColor', 'ownColor'],
        ['full', 'full'],
        ['shape', 'shape'],
        ['area', 'area'],
        ['look', 'look'],
        ['border', 'border'],
        ['picture', 'picture'],
      ])
        b[to] ??= l[from];
      if (l.folded === true) b.open = false;
      given.set(String(r.id), {
        id: true,
        color: b.color != null,
        pos: b.x != null && b.y != null,
        size: b.w != null || b.h != null,
      });
      return b;
    });
  const links = (Array.isArray(raw?.links) ? (raw.links as Loose[]) : []).filter(Boolean).map((l, i) => ({
    ...l,
    ...own(drawn, String(i)),
    from: String(l.from ?? ''),
    to: String(l.to ?? ''),
    label: l.label ?? l.type,
    dir: l.dir ?? ARROWS.find((k) => DIRS[k] === l.direction),
  }));
  return {
    ...clean({ ...raw, blocks, links, detail: raw?.detail ?? own(raw?.layout, 'detail') }),
    given,
    hasStructure: raw?.structure != null,
    isPart: raw?.partOf != null,
  };
}
