// What the tool can do. Each command gets what was typed after its name, and returns whether all is well.
import {
  blank,
  entry,
  find,
  followKind,
  GUIDE,
  grouped,
  groupName,
  HERE,
  fileText,
  listed,
  low,
  newId,
  nextLinkId,
  part,
  search,
  setValue,
  toBlocksCSV,
  toJSON,
  toLinksCSV,
  toMarkdown,
  toMermaid,
  themed,
  within,
  type Block,
  type Board,
  type Condition,
  type Direction,
  type LiveList,
} from '@mindmapper/format';
import { apply, compare, layout, placeAll, prepare, removeAll, toSVG } from '@mindmapper/layout';
import { blockOf, openBoard, openToChange, saveBoard, Stop, type Opened, type World } from './files.ts';
import { review } from './review.ts';

/** What follows a command: words, and options by name. */
export interface Said {
  words: string[];
  one: (name: string) => string | undefined;
  many: (name: string) => string[];
  has: (name: string) => boolean;
}
export interface Command {
  /** What is typed after its name, and what it does. */
  use: string;
  about: string;
  /** The options it takes; those with a value end in =. */
  options?: Record<string, string>;
  /** The fewest and the most words it takes. */
  words: [number, number];
  run: (said: Said, world: World) => boolean | void;
}
const name = (b: Block) => `[${b.id}] ${b.title || 'Untitled'}`;
/** `status=open`, `status!=done`, `owner` for any value, and `!owner` for none. */
function condition(said: string): Condition {
  const [, no, field, not, value] = said.match(/^(!?)([^=!]+)(?:(!?)=(.*))?$/) ?? [];
  if (!field?.trim()) throw new Stop(`"${said}" is not a condition. Write status=open, status!=done, owner or !owner.`);
  return { field: field.trim(), ...(value && { value }), ...((no || not) && { not: true as const }) };
}
/** `name=value`, one or more. */
function fill(b: Block, said: string[]) {
  for (const s of said) {
    const at = s.indexOf('=');
    if (at < 1) throw new Stop(`"${s}" is not a field. Write name=value.`);
    const field = s.slice(0, at).trim(),
      value = s.slice(at + 1).trim(),
      has = b.fields.find((f) => low(f.name) === low(field));
    if (has) has.value = value;
    else if (value) setValue(b, 'f:' + field, value);
    else b.fields.push({ name: field, value });
  }
}
function describe(board: Board, b: Block, said: Said) {
  const kind = said.one('kind'),
    note = said.one('note');
  if (kind !== undefined) {
    b.kind = kind.trim();
    followKind(board, b);
  }
  if (note !== undefined) b.note = note.replace(/\\n/g, '\n');
}
const looksOf = (said: Said): LiveList => {
  const [kind, show, group, sort] = ['kind', 'show', 'group', 'sort'].map(said.one),
    where = said.many('where').map(condition);
  if (sort && sort !== 'name' && sort !== 'shown') throw new Stop('--sort is name or shown.');
  return {
    ...(kind && { kind }),
    ...(where.length && { where }),
    ...(show && { show }),
    ...(group && { group }),
    ...(sort && { sort: sort as 'name' | 'shown' }),
  };
};
/** Edits a file, and says what was done. */
function edit(world: World, said: Said, fn: (file: Opened) => string) {
  const file = openToChange(world, said.words[0]),
    did = fn(file);
  if (file.placed) prepare(file.board);
  world.tell(saveBoard(world, file) ? did : 'Nothing to change.');
}
/** Writes the board, or a subgraph of it, as a picture, and says how large that is. */
function draw(world: World, board: Board, to: string, said?: string, all = false) {
  const root = said === undefined ? undefined : blockOf(board, said),
    top = root ? name(root) : 'The board',
    shown = themed(prepare(board)),
    write = (file: string, id?: string) => {
      const svg = toSVG(shown, id);
      if (!svg) return false;
      const [, w, h] = svg.match(/ width="(\d+)" height="(\d+)"/)!;
      world.write(file, svg);
      world.tell(`Wrote ${file}, ${w} by ${h}`);
      return true;
    };
  if (root && !root.graph) throw new Stop(`${top} is not a subgraph, so it is drawn with the board.`);
  if (!write(to, root?.id)) throw new Stop(`${top} has no blocks to draw.`);
  if (all) for (const b of board.blocks) if (b.graph) write(to.replace(/\.svg$/i, `-${b.id}.svg`), b.id);
}
const DIRECTIONS: [string, Direction][] = [
  ['two-way', '<->'],
  ['plain', '--'],
];
const arrow = (said: Said): Direction => DIRECTIONS.find(([o]) => said.has(o))?.[1] ?? '->';
const says = { 'kind=': 'its kind', 'note=': 'its note; \\n starts a new line' };

export const COMMANDS: Record<string, Command> = {
  show: {
    use: 'FILE [BLOCK]',
    about: 'Print a board, or one block with all inside it, with the ids of its blocks.',
    options: { json: 'as JSON' },
    words: [1, 2],
    run(said, world) {
      const { board } = openBoard(world, said.words[0]),
        it = part(board, said.words[1] ? blockOf(board, said.words[1]).id : null);
      world.print((said.has('json') ? toJSON(it, { layout: false }) : toMarkdown(it)).trimEnd());
    },
  },
  find: {
    use: 'TEXT FILE...',
    about: 'Find text in names, kinds, fields, notes, links and ideas.',
    words: [2, Infinity],
    run({ words: [text, ...files] }, world) {
      let n = 0;
      for (const f of files)
        for (const { hits } of search([openBoard(world, f).board], text, HERE))
          for (const h of hits) {
            n++;
            const where = [h.path, h.text].filter(Boolean).join(', ');
            world.print(
              (files.length > 1 ? f + ': ' : '') +
                (h.what === 'block' ? `[${h.id}] ` : '') +
                h.title +
                (where && ` (${where})`),
            );
          }
      return n > 0;
    },
  },
  list: {
    use: 'FILE...',
    about: 'List blocks that meet conditions, as a live list does.',
    options: {
      'kind=': 'only of this kind',
      'where=': 'status=open, status!=done, owner (has one) or !owner; may be repeated',
      'in=': 'only inside this block',
      'show=': 'a field to show beside each name',
      'group=': 'a field to group by',
      'sort=': 'name or shown',
    },
    words: [1, Infinity],
    run(said, world) {
      const inside = said.one('in'),
        list = looksOf(said);
      const all = said.words.flatMap((f) => {
        const { board } = openBoard(world, f),
          at = inside
            ? { id: blockOf(board, inside).id, list: { ...list, from: 'inside' as const } }
            : { id: '', list };
        return listed(board, at).map((x) => ({ ...x, line: `[${x.b.id}] ${entry(board, x)}`, f }));
      });
      for (const g of grouped(all)) {
        if (list.group) world.print(groupName(list, g.name) + ':');
        for (const x of g.entries)
          world.print((list.group ? '  ' : '') + (said.words.length > 1 ? x.f + ': ' : '') + x.line);
      }
      return all.length > 0;
    },
  },
  add: {
    use: 'FILE TITLE [name=value...]',
    about: 'Add a block.',
    options: {
      ...says,
      'in=': 'the block to put it in',
      'from=': 'a block to link it from',
      'label=': 'what that link says',
    },
    words: [2, Infinity],
    run: (said, world) =>
      edit(world, said, ({ board }) => {
        const [, title, ...fields] = said.words,
          [up, from] = [said.one('in'), said.one('from')].map((s) => (s === undefined ? null : blockOf(board, s).id)),
          b = blank(newId(board), { title, parent: up });
        // it is given a place with the others that have none
        delete (b as Partial<Block>).x;
        delete (b as Partial<Block>).y;
        describe(board, b, said);
        fill(b, fields);
        board.blocks.push(b);
        if (from)
          board.links.push({ id: nextLinkId(board.links), from, to: b.id, dir: '->', label: said.one('label') ?? '' });
        return `Added ${name(b)}`;
      }),
  },
  set: {
    use: 'FILE BLOCK [name=value...]',
    about: 'Change a block and its fields.',
    options: { 'title=': 'its name', ...says, 'drop=': 'a field to take away; may be repeated' },
    words: [2, Infinity],
    run: (said, world) =>
      edit(world, said, ({ board }) => {
        const b = blockOf(board, said.words[1]),
          gone = said.many('drop').map(low);
        b.title = said.one('title') ?? b.title;
        describe(board, b, said);
        fill(b, said.words.slice(2));
        b.fields = b.fields.filter((f) => !gone.includes(low(f.name)));
        return `Changed ${name(b)}`;
      }),
  },
  move: {
    use: 'FILE BLOCK',
    about: 'Put a block into another, or out on the board.',
    options: { 'in=': 'the block it goes into; without it, the block goes on the board' },
    words: [2, 2],
    run: (said, world) =>
      edit(world, said, ({ board, placed }) => {
        const b = blockOf(board, said.words[1]),
          to = said.one('in'),
          up = to === undefined ? null : blockOf(board, to);
        if (up && within(board, up.id, b.id)) throw new Stop('A block cannot go into itself.');
        if (b.parent !== (up?.id ?? null)) {
          if (placed) placeAll(prepare(board), layout(board), null, [b.id], up?.id ?? null);
          else b.parent = up?.id ?? null;
        }
        return `Moved ${name(b)} ${up ? 'into ' + name(up) : 'onto the board'}`;
      }),
  },
  remove: {
    use: 'FILE BLOCK',
    about: 'Remove a block with all inside it, and its links.',
    words: [2, 2],
    run: (said, world) =>
      edit(world, said, ({ board }) => {
        const b = blockOf(board, said.words[1]),
          n = removeAll(board, layout(prepare(structuredClone(board))), null, [b.id]) - 1;
        return `Removed ${name(b)}${n ? ` and ${n} inside it` : ''}`;
      }),
  },
  link: {
    use: 'FILE FROM TO',
    about: 'Link two blocks, or change the link they have.',
    options: { 'label=': 'what the link says', 'two-way': 'an arrow at both ends', plain: 'no arrow' },
    words: [3, 3],
    run: (said, world) =>
      edit(world, said, ({ board }) => {
        const [a, b] = said.words.slice(1).map((s) => blockOf(board, s)),
          label = said.one('label');
        if (a === b) throw new Stop('A block cannot be linked to itself.');
        const has = board.links.filter((l) => l.from === a.id && l.to === b.id);
        // another label is another link, unless there is just the one without any
        const it = has.find((l) => label === undefined || low(l.label) === low(label)) ?? has.find((l) => !l.label);
        if (it) Object.assign(it, { dir: arrow(said), label: label ?? it.label });
        else
          board.links.push({ id: nextLinkId(board.links), from: a.id, to: b.id, dir: arrow(said), label: label ?? '' });
        return `Linked ${name(a)} ${arrow(said)} ${name(b)}`;
      }),
  },
  unlink: {
    use: 'FILE FROM TO',
    about: 'Remove the links between two blocks.',
    options: { 'label=': 'only those that say this' },
    words: [3, 3],
    run: (said, world) =>
      edit(world, said, ({ board }) => {
        const [a, b] = said.words.slice(1).map((s) => blockOf(board, s)),
          label = said.one('label'),
          was = board.links.length;
        board.links = board.links.filter(
          (l) =>
            !((l.from === a.id && l.to === b.id) || (l.from === b.id && l.to === a.id)) ||
            (label !== undefined && low(l.label) !== low(label)),
        );
        return `Removed ${was - board.links.length} between ${name(a)} and ${name(b)}`;
      }),
  },
  merge: {
    use: 'FILE CHANGED',
    about: 'Take the changes in another file, such as an AI’s reply, into a board. Blocks keep their places.',
    options: { delete: 'also remove what the other file does not have', 'dry-run': 'only say what would change' },
    words: [2, 2],
    run(said, world) {
      const file = openToChange(world, said.words[0]),
        plan = compare(file.board, openBoard(world, said.words[1]).parsed),
        on = (i: (typeof plan.items)[number]) => i.group !== 'removed' || said.has('delete');
      for (const i of plan.items)
        world.tell(`${!on(i) ? 'missing, kept' : i.group}: ${i.title}${i.sub && ` (${i.sub})`}`);
      const items = plan.items.filter(on).map((i) => ({ ...i, on: true }));
      if (!items.length) world.tell('Nothing to change.');
      if (said.has('dry-run')) return;
      if (items.length) apply(file.board, { ...plan, items });
      saveBoard(world, file);
    },
  },
  convert: {
    use: 'FILE NEW',
    about: 'Write a board to a new file: .md, .json, .csv (blocks), .links.csv, .mmd (Mermaid) or .svg (a picture).',
    options: {
      content: 'leave out positions and looks',
      'in=': 'the subgraph to draw as a picture; without it, the board itself',
      all: 'with a picture: also one of every subgraph, as NEW-ID.svg',
    },
    words: [2, 2],
    run(said, world) {
      const [from, to] = said.words,
        { board, placed } = openBoard(world, from),
        content = said.has('content'),
        root = said.one('in');
      if (/\.svg$/i.test(to)) {
        draw(world, board, to, root, said.has('all'));
        return;
      }
      if (root !== undefined || said.has('all')) throw new Stop('--in and --all are only for a picture, .svg.');
      const text = /\.links\.csv$/i.test(to)
        ? '\ufeff' + toLinksCSV(board)
        : /\.csv$/i.test(to)
          ? '\ufeff' + toBlocksCSV(board)
          : /\.mmd$/i.test(to)
            ? toMermaid(board)
            : /\.(md|json)$/i.test(to)
              ? fileText(board, to, { layout: placed && !content, theme: !content, pictures: !content })
              : null;
      if (text === null) throw new Stop('The new file has to end in .md, .json, .csv, .links.csv, .mmd or .svg.');
      world.write(to, text);
      world.tell(`Wrote ${to}`);
    },
  },
  check: {
    use: 'FILE...',
    about: 'Say whether files can be read as boards, and what in them leads nowhere.',
    words: [1, Infinity],
    run({ words }, world) {
      let fine = true;
      for (const f of words) {
        const bad: string[] = [];
        try {
          const { board, parsed } = openBoard(world, f);
          for (const b of board.blocks) {
            if (!parsed.given.has(b.id)) bad.push(`a link names "${b.title}", which is not among the blocks`);
            for (const r of b.refs ?? [])
              if (r.board === HERE && r.block && !find(board, r.block))
                bad.push(`${name(b)} points to ${r.block}, which is not there`);
          }
          if (!bad.length) world.print(`${f}: ${board.blocks.length} blocks, ${board.links.length} links`);
        } catch (e) {
          if (!(e instanceof Stop)) throw e;
          bad.push(e.message);
        }
        for (const b of bad) world.print(`${f}: ${b}`);
        fine &&= !bad.length;
      }
      return fine;
    },
  },
  review: {
    use: 'FILE',
    about: 'Lay a board out as the app does, and say what makes it hard to read.',
    words: [1, 1],
    run(said, world) {
      const { board } = openBoard(world, said.words[0]),
        found = review(prepare(board));
      for (const line of found) world.print(line);
      if (!found.length) world.print('Nothing stands out.');
    },
  },
  guide: {
    use: '',
    about: 'Print how the Markdown format works, for an AI that is to write a board.',
    words: [0, 0],
    run: (_, world) => world.print(GUIDE),
  },
};
