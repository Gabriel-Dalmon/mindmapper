// The Markdown a board is written in, and reading any text back.
import type { Block, Content, Given, Loose, Parsed, Part } from './types.ts';
import { COLORS } from './palette.ts';
import { sumOut } from './totals.ts';
import { readBorder, writeBorder } from './border.ts';
import { cleanKinds, patternOf, readLinkStyle, readPattern, writeLinkStyle, writePattern, styles } from './kinds.ts';
import { flat, follows, rulesOf } from './theme.ts';
import { readPicture, writePicture } from './picture.ts';
import { HERE, refsOut } from './refs.ts';
import { writeShape } from './shape.ts';
import { ARROWS, DIRS, isLoose, joining, readLook, readSpot, writeLook, writeSpot } from './links.ts';
import type { Want } from './part.ts';
import { one } from './words.ts';
import { grouped, groupName, type Listed, entry, listed, readList, writeList } from './livelist.ts';
import { fromJSON } from './json.ts';
import { clean } from './clean.ts';

const TAIL =
  /^(.*?)(?: \(([^()]*)\))?(?: \{(#?\w+)\})?(?: @(-?\d+),(-?\d+))?(?: =(\d+)x(\d+))?( \[closed\])?( \[full\])?( \[subgraph\])?( \[entrance\])?$/;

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
- A line such as =list kind "task" where "status" is not "done" and "place" is "Oslo" show "owner" group "status" sort name makes a block list others by itself. Every part after =list is optional. The "= " lines under it are what it finds: the app writes them, so leave them out or as they are.
- Add [subgraph] at the end of a line when its contents deserve their own canvas; links may cross levels. [entrance] after that marks a block to start from in the subgraph it is in.
- Kind, fields, notes and link labels are optional. A colour can follow the kind: ${COLORS.map((c) => `{${c}}`).join(
  ' ',
)} or a hex such as {#2f6f4e}.
- A line starting with => points to another board of mine. Keep it exactly as it is, under the same block, and do not add new ones.
- Do not write positions: the app arranges the blocks.
Reply with the Markdown only.`;
export const kidMap = (board: Content) => {
  const m = new Map<string | null, Block[]>();
  for (const b of board.blocks) {
    const p = b.parent || null;
    const g = m.get(p);
    if (g) g.push(b);
    else m.set(p, [b]);
  }
  return (id: string | null) => m.get(id || null) || [];
};
// Content only by default. `layout` adds colours, positions, sizes and folding, which makes it lossless.
export function toMarkdown(
  whole: Part,
  { layout = false, hidden = true, theme = layout, pictures = false }: Want = {},
) {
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
  if (has((b) => b.entrance)) help.push('[entrance] marks where to start in the subgraph around it');
  if (has((b) => b.list))
    help.push('=list is a rule for a list that updates itself, and "= " lines are what it finds now');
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
  if (pictures && has((b) => b.picture)) help.push('![]() is the picture of a block: keep these lines as they are');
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
            (b.graph ? ' [subgraph]' : '') +
            (b.entrance ? ' [entrance]' : ''),
        );
        // A backslash keeps a field name that looks like other markup a field.
        for (const f of b.fields || [])
          out.push(
            `${ind}  ${/^([-*] |=?>|= |=list\b|<!--|```|\\)/.test(f.name) ? '\\' : ''}${f.name}: ${sumOut(board, b, f)}`.trimEnd(),
          );
        if (b.list) {
          out.push(`${ind}  =list ${writeList(b.list)}`.trimEnd());
          const line = (x: Listed) => (x.board === (board.source ?? board) ? `[${x.b.id}] ` : '') + entry(board, x);
          for (const { name, entries } of grouped(listed(board, b))) {
            if (b.list.group) out.push(`${ind}  = ${groupName(b.list, name)}`);
            for (const x of entries) out.push(`${ind}  = ${b.list.group ? '  ' : ''}${line(x)}`);
          }
        }
        if (layout && b.look) out.push(`${ind}  ~ look ${b.look}`);
        if (layout && b.border) out.push(`${ind}  ~ border ${writeBorder(b.border)}`);
        if (layout && b.shape)
          out.push(`${ind}  ~ ${writeShape(b.shape)}${b.area ? ` @${b.area.x},${b.area.y},${b.area.w}` : ''}`);
        if (pictures && b.picture) out.push(`${ind}  ${writePicture(b.picture)}`);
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
    const picture = bullets && !inLinks && readPicture(line);
    if (picture) {
      if (last) last.picture = picture;
      continue;
    }
    const ref = bullets && !inLinks && line.match(/^\s*=>\s+([\w-]+)(?:\/([\w-]+))?(?:\s+(.*))?$/);
    if (ref) {
      if (last) (last.refs ||= []).push({ board: ref[1], block: ref[2], title: ref[3] });
      continue;
    }
    if (bullets && !inLinks && /^\s+= /.test(line)) continue; // what a list found
    const list = bullets && !inLinks && line.match(/^\s+=list\b(.*)$/);
    if (list) {
      if (last) last.list = readList(list[1]);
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
      entrance: !!t[11],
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
