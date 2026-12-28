import type {
  Block,
  Box,
  Content,
  Detail,
  Direction,
  Field,
  Given,
  Link,
  Loose,
  Parsed,
  Part,
  Rect,
  Structure,
} from './types';
import {
  COLORS,
  faceless,
  isColor,
  hexOf,
  inkOn,
  find,
  must,
  layout,
  edges,
  extent,
  FONT,
  REF_MARK,
  within,
} from './layout';
import { shownValue, sumIn, sumOut } from './totals';
import { borderDash, cleanBorder, readBorder, writeBorder } from './border';
import {
  cleanKinds,
  cleanLinkStyles,
  patternOf,
  readLinkStyle,
  readPattern,
  styleOf,
  writeLinkStyle,
  writePattern,
  styles,
} from './kinds';
import { flat, follows, rulesOf } from './theme';
import { isLook } from './looks';
import { isPictureId, loaded } from './pictures';
import { cleanRefs, HERE, refsOut } from './refs';
import { cleanShape, shapePath, writeShape } from './shape';
import { cleanEnds, dashOf, isLoose, joining, lookOf, readLook, readSpot, writeLook, writeSpot } from './links';
const one = (s: unknown) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const DIRS: Record<Direction, string> = { '->': 'one-way', '<->': 'two-way', '--': 'plain' },
  ARROWS: Direction[] = ['->', '<->', '--'];
const TAIL =
  /^(.*?)(?: \(([^()]*)\))?(?: \{(#?\w+)\})?(?: @(-?\d+),(-?\d+))?(?: =(\d+)x(\d+))?( \[closed\])?( \[full\])?( \[subgraph\])?$/;

export const GUIDE = `Write or edit a plan in this Markdown format so I can import it into Mindmapper:

# Name of the plan
Structure: flow

## Blocks
- [b1] Title (kind)
  status: in progress
  owner: Sam
  > A note about this block. Repeat ">" for more lines.
  >> A hidden note, shown only when the card is opened.
  - [b2] A block inside b1 (kind)
- [b3] Name of a whole graph (kind) [subgraph]
  - [b4] A block on that graph's own canvas

## Links
- b1 -> b2: one-way relation
- b2 -- b3: plain connection
- b3 <-> b4: two-way relation

## Inbox
- An idea that has no place on the plan yet

Rules:
- Indent 2 spaces to put a block inside another. Every block has a unique id.
- When you edit a plan I gave you, keep the ids of existing blocks, give new blocks new ids, and return the whole plan.
- Data goes in "name: value" lines under the block, one per line, before its notes. Use the same field names for blocks of the same kind.
- A field value of =sum adds up that field from the blocks inside. The number after it in brackets is worked out by the app.
- Structure is free, tree, flow or states. Leave the line out if unsure.
- Add [subgraph] at the end of a line when its contents deserve their own canvas; links may cross levels.
- Kind, fields, notes and link labels are optional. A colour can follow the kind: ${COLORS.map((c) => `{${c}}`).join(
  ' ',
)} or a hex such as {#2f6f4e}.
- A line starting with => points to another board of mine. Keep it exactly as it is, under the same block, and do not add new ones.
- Do not write positions: the app arranges the blocks.
Reply with the Markdown only.`;

// One block with everything inside it, as a board of its own. Links that leave it are listed in `outside`.
export function part(board: Content, id: string | null): Part {
  const top = id && find(board, id);
  if (!top) return board;
  const inner = new Set(board.blocks.filter((b) => within(board, b.id, id)).map((b) => b.id)),
    // a loose end leads nowhere, so not out of the part either
    ends = (l: Link) => {
      if (!l.from && !l.to) return inner.has(l.on ?? '') ? 2 : 0;
      return Number(!l.from || inner.has(l.from)) + Number(!l.to || inner.has(l.to));
    };
  return {
    ...board,
    name: one(top.title) || 'Untitled',
    partOf: one(board.name),
    inbox: [],
    links: board.links.filter((l) => ends(l) === 2),
    blocks: board.blocks.filter((b) => inner.has(b.id)).map((b) => (b.id === id ? { ...b, parent: null } : b)),
    outside: board.links
      .filter((l) => ends(l) === 1 && !isLoose(l))
      .map((l) => {
        const o = must(board, inner.has(l.from) ? l.to : l.from);
        return { ...l, other: o.id, title: one(o.title) || 'Untitled' };
      }),
    kinds: board.kinds?.filter((p) => board.blocks.some((b) => inner.has(b.id) && patternOf({ kinds: [p] }, b.kind))),
    linkStyles: board.linkStyles?.filter((s) =>
      board.links.some((l) => ends(l) === 2 && styleOf({ linkStyles: [s] }, l.label)),
    ),
  };
}
const kidMap = (board: Content) => {
  const m = new Map<string | null, Block[]>();
  for (const b of board.blocks) {
    const p = b.parent || null;
    const g = m.get(p);
    if (g) g.push(b);
    else m.set(p, [b]);
  }
  return (id: string | null) => m.get(id || null) || [];
};

/** What to leave out of an export. */
export interface Want {
  layout?: boolean;
  hidden?: boolean;
  /** How kinds and labels look. As `layout` when not said; without it, a layout spells it out for each block and link. */
  theme?: boolean;
}
// Content only by default. `layout` adds colours, positions, sizes and folding, which makes it lossless.
export function toMarkdown(whole: Part, { layout = false, hidden = true, theme = layout }: Want = {}) {
  const board = theme || !layout ? whole : flat(whole),
    rules = rulesOf(board === whole ? board : {}),
    lines = (theme && board.linkStyles) || [];
  const has = (f: (b: Block) => unknown) => board.blocks.some(f),
    links = layout ? board.links : joining(board.links), // an arrow tied to nothing is only drawn
    dirs = new Set(links.map((l) => l.dir)),
    help = ['- [id] title (kind)' + (layout ? ' {colour} @x,y =WxH' : '')];
  if (has((b) => b.parent)) help.push('an indented block is inside the one above it');
  if (has((b) => b.fields?.length)) help.push('"name: value" lines are fields of the block');
  if (board.kinds?.length) help.push('"Fields of" a kind are what a new block of that kind starts with');
  if (theme && board.kinds?.some(styles))
    help.push(
      '{all colour}, [look], [border width colour line] and [kind shown] there are how every block of the kind looks',
    );
  if (lines.length) help.push('"Links called" a label are how links with that label look');
  if (has((b) => b.note)) help.push('> is a note');
  if (hidden && has((b) => b.detail)) help.push('>> is a hidden note, shown only when the card is opened');
  if (has((b) => b.refs))
    help.push(`=> points to a board or a board/block (${HERE} is this board): keep these lines as they are`);
  if (has((b) => b.graph)) help.push('[subgraph] marks a block whose contents have their own canvas');
  if (dirs.size)
    help.push(
      'links: ' +
        ARROWS.filter((d) => dirs.has(d))
          .map((d) => `${d} ${DIRS[d]}`)
          .join(', '),
    );
  if (board.inbox?.length) help.push('Inbox lists ideas not placed yet');
  if (layout) help.push('x grows right and y down, in pixels from the parent');
  if (layout && links.some((l) => writeLook(l) || isLoose(l)))
    help.push('~ under a link is how it looks, and @x,y in place of a block is a loose end: keep these as they are');
  if (layout && has((b) => b.shape)) help.push('~ is the outline of a drawn block: keep these lines as they are');
  const out = [`# ${one(board.name)}`];
  if (board.structure && board.structure !== 'free') out.push(`Structure: ${board.structure}`);
  if (layout && board.detail && board.detail !== 'summary') out.push(`Detail: ${board.detail}`);
  if (board.partOf) out.push(`Part of: ${board.partOf}`);
  out.push(
    ...(board.kinds ?? []).filter((p) => theme || p.fields.length || !styles(p)).map((p) => writePattern(p, theme)),
    ...lines.map(writeLinkStyle),
  );
  out.push('', `<!-- ${help.join('; ')}. -->`, '', '## Blocks');
  const kids = kidMap(board),
    walk = (parent: string | null, ind: string) => {
      for (const b of kids(parent)) {
        const title = one(b.title) || 'Untitled',
          risky = title.match(TAIL)?.[1] !== title;
        out.push(
          `${ind}- [${b.id}] ${title}${b.kind || risky ? ` (${one(b.kind)})` : ''}` +
            (layout
              ? `${b.ownColor || (b.color !== 'plain' && !follows(rules, b)) ? ` {${b.color}}` : ''} @${b.x},${b.y}${b.w || b.h ? ` =${b.w || 0}x${b.h || 0}` : ''}${b.open === false ? ' [closed]' : ''}${b.full ? ' [full]' : ''}`
              : '') +
            (b.graph ? ' [subgraph]' : ''),
        );
        // A backslash keeps a field name that looks like other markup a field.
        for (const f of b.fields || [])
          out.push(
            `${ind}  ${/^([-*] |=?>|<!--|```|\\)/.test(f.name) ? '\\' : ''}${f.name}: ${sumOut(board, b, f)}`.trimEnd(),
          );
        if (layout && b.look) out.push(`${ind}  ~ look ${b.look}`);
        if (layout && b.border) out.push(`${ind}  ~ border ${writeBorder(b.border)}`);
        if (layout && b.shape)
          out.push(`${ind}  ~ ${writeShape(b.shape)}${b.area ? ` @${b.area.x},${b.area.y},${b.area.w}` : ''}`);
        for (const r of refsOut(board, b))
          out.push(`${ind}  => ${r.board}${r.block ? '/' + r.block : ''} ${one(r.title)}`);
        if (b.note) for (const l of b.note.split('\n')) out.push(`${ind}  >${l && ' ' + l}`);
        if (hidden && b.detail) for (const l of b.detail.split('\n')) out.push(`${ind}  >>${l && ' ' + l}`);
        walk(b.id, ind + '  ');
      }
    };
  walk(null, '');
  if (links.length)
    out.push(
      '',
      '## Links',
      ...links.flatMap((l) => {
        const look = layout && writeLook(l),
          [from, to] = [l.from || writeSpot(l.start!), l.to || writeSpot(l.end!)];
        return [`- ${from} ${l.dir} ${to}${l.label ? ': ' + one(l.label) : ''}`, ...(look ? ['  ~ ' + look] : [])];
      }),
    );
  if (board.outside?.length)
    out.push(
      '',
      '## Outside this part (for context only)',
      ...board.outside.map(
        (l) => `- ${l.from} ${l.dir} ${l.to}${l.label ? ': ' + one(l.label) : ''} (${l.other} is "${l.title}")`,
      ),
    );
  if (board.inbox?.length) out.push('', '## Inbox', ...board.inbox.map((t) => '- ' + one(t)));
  return out.join('\n') + '\n';
}

/* Mermaid */
const code = (s: string) => one(s).replace(/[#&"<>`;{}|\\]/g, (c) => `#${c.charCodeAt(0)};`); // Mermaid's own escapes
function safeIds(board: Content) {
  // Mermaid reads dashes in ids as arrows
  const used = new Set<string>(),
    map = new Map<string, string>();
  for (const b of board.blocks) {
    const base = 'n_' + b.id.replace(/\W|-/g, '_');
    let id = base,
      n = 1;
    while (used.has(id)) id = base + '_' + ++n;
    used.add(id);
    map.set(b.id, id);
  }
  return map;
}
const labelOf = (b: Block) => code((one(b.title) || 'Untitled') + (b.kind ? ` (${one(b.kind)})` : ''));
export function toMermaid(board: Content) {
  if (board.structure === 'states') return toStates(board);
  const ids = safeIds(board),
    kids = kidMap(board),
    out = ['flowchart TD'];
  const walk = (p: string | null, ind: string) => {
    for (const b of kids(p)) {
      if (kids(b.id).length) {
        out.push(`${ind}subgraph ${ids.get(b.id)}["${labelOf(b)}"]`);
        walk(b.id, ind + '  ');
        out.push(ind + 'end');
      } else out.push(`${ind}${ids.get(b.id)}["${labelOf(b)}"]`);
    }
  };
  walk(null, '  ');
  for (const l of joining(board.links)) {
    const inside = within(board, l.from, l.to) || within(board, l.to, l.from); // Mermaid cannot link a box to its own contents
    out.push(
      `  ${inside ? '%% ' : ''}${ids.get(l.from)} ${{ '->': '-->', '<->': '<-->', '--': '---' }[l.dir]}${l.label ? `|"${code(l.label)}"|` : ''} ${ids.get(l.to)}`,
    );
  }
  return out.join('\n') + '\n';
}
function toStates(board: Content) {
  const ids = safeIds(board),
    kids = kidMap(board),
    out = ['stateDiagram-v2'],
    parent = new Map(board.blocks.map((b) => [b.id, b.parent || null]));
  const arrow = (l: Link) => {
    const t = l.label ? ' : ' + code(l.label).replace(/:/g, '#58;') : '',
      a = ids.get(l.from),
      b = ids.get(l.to);
    return l.dir === '<->' ? [`${a} --> ${b}${t}`, `${b} --> ${a}${t}`] : [`${a} --> ${b}${t}`];
  };
  const walk = (p: string | null, ind: string) => {
    for (const b of kids(p)) {
      const id = ids.get(b.id);
      out.push(`${ind}state "${labelOf(b)}" as ${id}`);
      if (kids(b.id).length) {
        out.push(`${ind}state ${id} {`);
        walk(b.id, ind + '  ');
        out.push(ind + '}');
      }
      if (/^(start|initial)( state)?$/i.test(b.kind)) out.push(`${ind}[*] --> ${id}`);
      if (/^(end|final)( state)?$/i.test(b.kind)) out.push(`${ind}${id} --> [*]`);
    }
    for (const l of joining(board.links))
      if (parent.get(l.from) === p && parent.get(l.to) === p) out.push(...arrow(l).map((t) => ind + t));
  };
  walk(null, '  ');
  const cross = joining(board.links).filter((l) => parent.get(l.from) !== parent.get(l.to));
  if (cross.length)
    out.push(
      '  %% Mermaid cannot draw these transitions between levels:',
      ...cross.flatMap(arrow).map((t) => '  %% ' + t),
    );
  return out.join('\n') + '\n';
}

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
        : ''),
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
function fromJSON(raw: Loose): Parsed {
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

/* Tables for spreadsheets */
const cell = (v: unknown) => {
  // text a spreadsheet would run as a formula gets a leading apostrophe; plain numbers stay numbers
  let s = String(v ?? '');
  if (/^\s*[=+\-@]|^[\t\r]/.test(s) && !/^[-+]?\d+([.,]\d+)?%?$/.test(s)) s = "'" + s;
  return /[",;\n\r\t]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export const csv = (rows: unknown[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
export function toBlocksCSV(board: Part, { hidden = true }: Want = {}) {
  const by = new Map(board.blocks.map((b) => [b.id, b])),
    names = new Map<string, string>(),
    more = hidden && board.blocks.some((b) => b.detail),
    refs = board.blocks.some((b) => b.refs);
  for (const b of board.blocks)
    for (const f of b.fields || []) if (!names.has(f.name.toLowerCase())) names.set(f.name.toLowerCase(), f.name);
  const fixed = [
    ...['id', 'title', 'kind', 'parent', 'path', 'note'],
    ...(more ? ['hidden note'] : []),
    ...(refs ? ['points to'] : []),
  ];
  const path = (b: Block) => {
    const p: string[] = [];
    for (let x = by.get(b.parent ?? ''); x; x = by.get(x.parent ?? '')) p.unshift(one(x.title) || 'Untitled');
    return p.join(' / ');
  };
  return csv([
    [...fixed, ...[...names].map(([k, n]) => (fixed.includes(k) ? `${n} (field)` : n))],
    ...board.blocks.map((b) => {
      const mine = new Map((b.fields || []).map((f) => [f.name.toLowerCase(), shownValue(board, b, f)]));
      return [
        b.id,
        b.title,
        b.kind,
        b.parent,
        path(b),
        b.note,
        ...(more ? [b.detail] : []),
        ...(refs
          ? [
              refsOut(board, b)
                .map((r) => r.title)
                .join('; '),
            ]
          : []),
        ...[...names.keys()].map((k) => mine.get(k)),
      ];
    }),
  ]);
}
export function toLinksCSV(board: Part) {
  const by = new Map(board.blocks.map((b) => [b.id, b.title]));
  for (const l of board.outside || []) by.set(l.other, l.title);
  return csv([
    ['from', 'from title', 'type', 'to', 'to title', 'direction'],
    ...[...joining(board.links), ...(board.outside || [])].map((l) => [
      l.from,
      by.get(l.from),
      l.label,
      l.to,
      by.get(l.to),
      DIRS[l.dir],
    ]),
  ]);
}

const num = (v: unknown) =>
  Number.isFinite(Number(v)) && v !== null && v !== ''
    ? Math.round(Math.max(-1e6, Math.min(1e6, Number(v))))
    : undefined;
// Everything loaded from text, files or storage goes through here.
export const DETAILS: Detail[] = ['names', 'summary', 'full'],
  STRUCTURES: Structure[] = ['free', 'tree', 'flow', 'states'];
export const fieldName = (s: unknown) => one(s).replace(/:/g, '').trim();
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
      x: num(r.x)!, // still missing here when it was not given; store.prepare() then finds a place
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

export function parse(text: string, taken: string[] = []): Parsed {
  text = text.trim();
  const fence = text.match(/^```\w*[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/m); // an AI often wraps its answer, with words around it
  if (fence) text = fence[1].trim();
  if (text.startsWith('{')) return fromJSON(JSON.parse(text));
  const used = new Set(taken),
    blocks: Loose[] = [],
    pending: { m: RegExpMatchArray; look: Loose }[] = [],
    rename = new Map<string, string>();
  let n = 0,
    name = '',
    inLinks = false,
    inInbox = false,
    last: Loose | null = null,
    skip = false,
    structure: string | undefined,
    detail: string | undefined,
    isPart = false;
  const inbox: string[] = [],
    kinds: Loose[] = [],
    linkStyles: Loose[] = [],
    stack: { ind: number; id: string }[] = [],
    given = new Map<string, Given>();
  const fresh = () => {
    do n++;
    while (used.has('b' + n));
    return 'b' + n;
  };
  const lines = text.split(/\r?\n/).map((l) => l.replace(/^\s+/, (w) => w.replace(/\t/g, '  '))),
    bullets = lines.some((l) => /^\s*[-*] /.test(l));
  // Reserve written ids first, so generated ones never take them.
  for (const l of lines) {
    const m = l.match(/^\s*[-*] \[([\w-]+)\] /);
    if (m && !taken.includes(m[1])) used.add(m[1]);
  }
  const claimed = new Set(taken);
  const add = (title: string, extra: Loose = {}) => {
    const b: Loose = { id: fresh(), title, parent: null, ...extra };
    used.add(b.id);
    claimed.add(b.id);
    blocks.push(b);
    return b;
  };
  for (const line of lines) {
    if (!line.trim() || /^\s*(<!--|```)/.test(line)) continue;
    const h = line.match(/^(#+)\s+(.*)/);
    if (h) {
      if (h[1] === '#' && !name) {
        name = h[2];
        continue;
      }
      skip = /^outside\b/i.test(h[2]);
      inLinks = /^links|^relations|^connections/i.test(h[2]);
      inInbox = /^inbox\b/i.test(h[2]);
      continue;
    }
    if (skip) continue;
    if (inInbox) {
      inbox.push(line.replace(/^\s*[-*] /, ''));
      continue;
    }
    if (!last && (bullets || name)) {
      // lines under the title
      const top = line.match(/^(structure|detail|part of):\s*(.*)$/i),
        v = top?.[2].trim().toLowerCase();
      if (top) {
        if (/^s/i.test(top[1])) structure = v;
        else if (/^d/i.test(top[1])) detail = v;
        else isPart = true;
        continue;
      }
      const kind = readPattern(line);
      if (kind) {
        kinds.push(kind);
        continue;
      }
      const style = readLinkStyle(line);
      if (style) {
        linkStyles.push(style);
        continue;
      }
    }
    const deep = line.match(/^\s*>> ?(.*)$/);
    if (deep) {
      if (last) last.detail = last.detail == null ? deep[1] : last.detail + '\n' + deep[1];
      continue;
    }
    const note = line.match(/^\s*> ?(.*)$/);
    if (note) {
      if (last) last.note = last.note == null ? note[1] : last.note + '\n' + note[1];
      continue;
    }
    const ref = bullets && !inLinks && line.match(/^\s*=>\s+([\w-]+)(?:\/([\w-]+))?(?:\s+(.*))?$/);
    if (ref) {
      if (last) (last.refs ||= []).push({ board: ref[1], block: ref[2], title: ref[3] });
      continue;
    }
    const shownAs = bullets && !inLinks && line.match(/^\s+~ look (\w+)\s*$/);
    if (shownAs) {
      if (last) last.look = shownAs[1];
      continue;
    }
    const edge = bullets && !inLinks && line.match(/^\s+~ border (.+?)\s*$/);
    if (edge) {
      if (last) last.border = readBorder(edge[1]);
      continue;
    }
    const drawn = bullets && !inLinks && line.match(/^\s+~ ([-\d,;~ ]+?)(?: @(-?\d+),(-?\d+),(\d+))?\s*$/);
    if (drawn) {
      if (last) last.shape = drawn[1];
      if (last && drawn[2]) last.area = { x: drawn[2], y: drawn[3], w: drawn[4] };
      continue;
    }
    const look = bullets && inLinks && line.match(/^\s+~ (.+)$/);
    if (look) {
      if (pending.length) pending.at(-1)!.look = readLook(look[1]);
      continue;
    }
    const m = line.match(/^(\s*)(?:([-*])\s+)?(.*)$/)!;
    if (bullets && !m[2]) {
      const f = last && !inLinks && line.match(/^\s+\\?([^:]+):(?:\s+(.*))?$/);
      if (f) (last!.fields ||= []).push({ name: f[1], value: f[2] || '' });
      continue;
    }
    const tag = !inLinks && m[3].match(/^\[([\w-]+)\]\s+(.*)$/),
      link = !tag && m[3].match(/^(.+?)\s+(<->|->|<-|--)\s+(.+?)(?:\s*:\s*(.*))?$/);
    if (link) {
      pending.push({ m: link, look: {} });
      continue;
    }
    if (inLinks) continue;
    const t = (tag ? tag[2] : m[3]).trimEnd().match(TAIL)!,
      ind = m[1].length;
    while (stack.length && stack.at(-1)!.ind >= ind) stack.pop();
    last = add(t[1], {
      kind: t[2],
      color: t[3],
      x: t[4],
      y: t[5],
      w: t[6],
      h: t[7],
      open: !t[8],
      full: !!t[9],
      graph: !!t[10],
      parent: stack.at(-1)?.id ?? null,
    });
    if (tag) {
      if (!claimed.has(tag[1])) {
        last.id = tag[1];
        claimed.add(tag[1]);
      }
      rename.set(tag[1], last.id);
    }
    given.set(last.id, { id: !!tag, color: !!t[3], pos: !!t[4], size: !!t[6] });
    stack.push({ ind, id: last.id });
  }
  const links = pending.map(({ m: [, a, dir, b, label], look }) => {
    const get = (s: string): string => {
      s = s.replace(/^\[(.*)\]$|^"(.*)"$/, '$1$2').trim();
      return rename.get(s) || (blocks.find((x) => x.title.toLowerCase() === s.toLowerCase()) || add(s)).id;
    };
    const start = readSpot(a),
      end = readSpot(b),
      A = start ? '' : get(a),
      B = end ? '' : get(b),
      on = look.on && (rename.get(look.on) ?? look.on);
    return dir === '<-'
      ? { ...look, on, from: B, to: A, start: end, end: start, dir: '->', label }
      : { ...look, on, from: A, to: B, start, end, dir, label };
  });
  for (const b of blocks)
    for (const r of (b.refs ?? []) as Loose[]) if (r.board === HERE) r.block = rename.get(r.block) ?? r.block;
  // a colour written for one block goes before that of its kind
  const all = cleanKinds(kinds);
  for (const b of blocks) if (b.color && patternOf({ kinds: all }, b.kind)?.linked) b.ownColor = true;
  // `given` tells an import what was really written, so silence never overwrites what a board already has.
  return {
    ...clean({ name, blocks, links, inbox, structure, detail, kinds, linkStyles }),
    given,
    hasStructure: !!structure,
    isPart,
  };
}

export async function toPNG(board: Content & { id?: string }, root: string | null = null): Promise<Blob | null> {
  const map = layout(board, root),
    box = extent(board, map, root);
  if (!box) return null;
  const pics = await loaded([...map.values()].filter((r) => r.pic && r.visible).flatMap((r) => r.b.picture ?? []));
  const W = box.w + 64,
    H = box.h + 64,
    z = Math.min(2, 6000 / Math.max(W, H)),
    c = document.createElement('canvas'),
    g = c.getContext('2d')!;
  c.width = W * z;
  c.height = H * z;
  g.scale(z, z);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.translate(32 - box.x, 32 - box.y);
  g.textBaseline = 'middle';
  const corner = ({ x, y, face }: Rect) => [x + (face?.x ?? 0), y + (face?.y ?? 0)];
  const text = (r: Rect, ls: string[], y: number, lh: number, font: string) => {
    g.font = font;
    const [fx, fy] = corner(r);
    const mid = r.look === 'portrait';
    g.textAlign = mid ? 'center' : 'left';
    ls.forEach((l, i) => g.fillText(l, mid ? fx + r.w / 2 : fx + 14, fy + y + lh * (i + 0.5)));
    g.textAlign = 'left';
  };
  const picture = (r: Rect, at: Box, body: Path2D) => {
    const x = r.x + at.x,
      y = r.y + at.y,
      img = pics.get(r.b.picture ?? ''),
      frame = r.look === 'portrait';
    g.save();
    g.clip(body);
    g.beginPath();
    g.rect(x, y, at.w, at.h);
    g.clip();
    g.fillStyle = '#ffffff99';
    g.fillRect(x, y, at.w, at.h);
    if (img) {
      // fills the place, cut at the sides or mostly below, as on screen
      const k = Math.max(at.w / img.width, at.h / img.height),
        [w, h] = [img.width * k, img.height * k];
      g.drawImage(img, x + (at.w - w) / 2, y + (at.h - h) * 0.3, w, h);
    } else {
      g.fillStyle = hexOf(r.b.color);
      g.fill(new Path2D(faceless(x, y, at.w, at.h)));
    }
    g.restore();
    if (!frame) return;
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.strokeRect(x, y, at.w, at.h);
  };
  const draw = (r: Rect) => {
    const col = hexOf(r.b.color);
    const [fx, fy] = corner(r),
      body = new Path2D(r.b.shape && shapePath(r.b.shape, r.w, r.h, r.x, r.y));
    if (!r.b.shape) body.roundRect(r.x, r.y, r.w, r.h, 12);
    if (r.box) {
      g.fillStyle = '#fff';
      g.fill(body);
      g.globalAlpha = 0.24;
      g.fillStyle = col;
      g.fill(body);
      g.globalAlpha = 1;
      g.strokeStyle = col;
      g.lineWidth = 2;
      if (!r.b.border) g.stroke(body);
    } else if (r.look !== 'label') {
      g.fillStyle = col;
      g.fill(body);
    }
    if (r.pic) picture(r, r.pic, body);
    if (r.b.border) {
      const { width, color } = r.b.border;
      g.save();
      if (!r.b.shape) g.clip(body); // inside the card, as on screen
      g.strokeStyle = color ? hexOf(color) : '#211d2e';
      g.lineWidth = r.b.shape ? width : width * 2;
      g.setLineDash((borderDash(r.b.border) ?? '').split(' ').filter(Boolean).map(Number));
      g.stroke(body);
      g.restore();
    }
    g.fillStyle = r.box || r.look === 'label' ? '#211d2e' : inkOn(r.b.color);
    text(r, r.title, r.titleY, r.lh, r.look === 'label' ? FONT.l : FONT.t);
    text(r, r.kind, r.kindY, 18, FONT.k);
    text(r, r.rows, r.rowsY, 19, FONT.f);
    text(r, r.note, r.noteY, 19, FONT.n);
    {
      let x = fx + 14;
      const y = fy + r.marksY + 3;
      if (r.marks.includes('more'))
        for (let i = 0; i < 3; i++, x += 6) {
          g.beginPath();
          g.arc(x + 2, y, 2, 0, 7);
          g.fill();
        }
      g.strokeStyle = g.fillStyle;
      g.lineWidth = 1.5;
      if (r.marks.includes('refs')) {
        if (r.marks.includes('more')) x += 4;
        const mark = new Path2D();
        mark.addPath(new Path2D(REF_MARK), { e: x, f: y - 4.5 });
        g.stroke(mark);
        x += 9;
      }
      if (r.marks.includes('hidden')) {
        if (r.marks.length > 1) x += 4;
        g.beginPath();
        g.arc(x + 3, y, 2.5, 0, 7);
        g.stroke();
      }
    }
    const mini = r.mini;
    for (const m of mini?.rects || []) {
      const x = fx + 14 + m.x,
        y = fy + mini!.y + m.y,
        body = new Path2D(m.shape && shapePath(m.shape, m.w, m.h, x, y));
      if (!m.shape) body.roundRect(x, y, m.w, m.h, 3);
      g.fillStyle = hexOf(m.color);
      g.fill(body);
      g.strokeStyle = '#211d2e';
      g.lineWidth = 1;
      g.stroke(body);
    }
  };
  const rs = [...map.values()].filter((r) => r.visible).sort((a, b) => a.depth - b.depth),
    es = edges(board, map, root);
  rs.filter((r) => r.box || r.b.shape).forEach(draw);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const { link, d, tip } of es) {
    const w = link.width ?? 2.5;
    g.strokeStyle = link.color ? hexOf(link.color) : '#211d2e';
    g.lineWidth = w;
    g.setLineDash((dashOf(link.line, w) ?? '').split(' ').filter(Boolean).map(Number));
    g.stroke(new Path2D(d));
    g.setLineDash([]);
    if (tip) g.stroke(new Path2D(tip));
  }
  g.lineCap = 'butt';
  g.lineJoin = 'miter';
  g.strokeStyle = '#211d2e';
  rs.filter((r) => !r.box && !r.b.shape).forEach(draw);
  g.font = FONT.k;
  g.textAlign = 'center';
  for (const e of es)
    if (e.link.label) {
      const w = g.measureText(e.link.label).width + 18;
      g.beginPath();
      g.roundRect(e.x - w / 2, e.y - 11, w, 22, 11);
      g.fillStyle = '#fff';
      g.fill();
      g.lineWidth = 1.5;
      g.stroke();
      g.fillStyle = '#211d2e';
      g.fillText(e.link.label, e.x, e.y);
    }
  return new Promise((r) => c.toBlob(r, 'image/png'));
}
