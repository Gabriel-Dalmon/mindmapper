// Reading text nobody wrote for this app: lists from chats and notes, tables from spreadsheets, minutes of meetings.
// It guesses; the person then sees every line and puts right what was guessed wrong.
import { cleanFields } from './formats';
import { newId, S } from './store';
import type { Block, Field, Parsed } from './types';

export interface Line {
  text: string;
  depth: number;
  /** A block of its own, or part of the note of the block above. */
  as: 'block' | 'note';
  on: boolean;
  kind: string;
  note: string;
  fields: Field[];
}
const line = (text: string, depth: number, more: Partial<Line> = {}): Line => ({
  text,
  depth,
  as: 'block',
  on: true,
  kind: '',
  note: '',
  fields: [],
  ...more,
});

/** Cells of a text with one separator, quotes as spreadsheets write them. */
function cells(text: string, sep: string) {
  const rows: string[][] = [[]];
  let cell = '',
    quoted = false;
  const end = () => {
    rows.at(-1)!.push(cell.trim());
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell.trim()) {
      quoted = true;
      cell = '';
    } else if (c === sep) end();
    else if (c === '\n') {
      end();
      rows.push([]);
    } else cell += c;
  }
  end();
  return quoted ? [] : rows.filter((r) => r.some(Boolean));
}
/** Rows and columns, or null when the text is no table. */
function table(text: string): string[][] | null {
  const lines = text.split('\n').filter((l) => l.trim());
  if (lines.length < 2) return null;
  if (lines.every((l) => /^\s*\|.*\|\s*$/.test(l))) {
    const rows = lines.map((l) =>
      l
        .trim()
        .slice(1, -1)
        .split(/(?<!\\)\|/)
        .map((c) =>
          c
            .replace(/\\([\\|])/g, '$1')
            .replace(/<br\s*\/?>/g, '\n')
            .trim(),
        ),
    );
    return rows.filter((r) => !r.every((c) => /^:?-+:?$/.test(c)));
  }
  for (const sep of ['\t', ';', ',']) {
    const rows = cells(text, sep),
      wide = rows[0]?.length ?? 0;
    if (wide < 2 || rows.length < 2) continue;
    if (sep !== '\t' && wide < 3 && lines[0].includes(sep + ' ')) continue; // "Bread, milk"
    // sentences have commas too: there every row has to have as many cells, and the first must look like headings
    const even = rows.filter((r) => r.length === wide).length;
    if (sep === '\t' ? even * 2 > rows.length : even === rows.length && headed(rows[0]) && !BULLET.test(lines[0]))
      return rows;
  }
  return null;
}
const headed = (row: string[]) =>
  new Set(row.map((c) => c.toLowerCase())).size === row.length &&
  row.every((c) => c && c.length < 40 && !/^[\d.,€$£%\s-]+$/.test(c));

const NAMES = /^(name|title|task|item|subject|nom|titre)$/i,
  KINDS = /^(kind|type|category|genre)$/i,
  NOTES = /^(notes?|description|comments?|details?|remarks?)$/i;
function fromTable(rows: string[][]): Line[] {
  const head = headed(rows[0]) ? rows[0] : null,
    names = head ?? rows[0].map((_, i) => `column ${i + 1}`),
    at = (re: RegExp) => names.findIndex((n) => re.test(n)),
    id = at(/^id$/i),
    up = at(/^parent$/i),
    kind = at(KINDS),
    note = at(NOTES);
  let title = at(NAMES);
  if (title < 0) title = names.findIndex((_, i) => ![id, up, kind, note].includes(i));
  if (title < 0) title = 0;
  const own = new Set([title, kind, note, ...(id >= 0 && up >= 0 ? [id, up, at(/^path$/i)] : [])]);
  const body = head ? rows.slice(1) : rows,
    read = (r: string[], depth: number) =>
      line(r[title] || 'Untitled', depth, {
        kind: r[kind] ?? '',
        note: r[note] ?? '',
        fields: cleanFields(names.flatMap((name, i) => (own.has(i) || !r[i] ? [] : [{ name, value: r[i] }]))),
      });
  if (id < 0 || up < 0) return body.map((r) => read(r, 0));
  // a table this app exported says what is inside what
  const ids = new Set(body.map((r) => r[id])),
    out: Line[] = [],
    done = new Set<string[]>();
  const walk = (parent: string | null, depth: number) => {
    for (const r of body)
      if (!done.has(r) && (parent === null ? !ids.has(r[up]) || r[up] === r[id] : r[up] === parent)) {
        done.add(r);
        out.push(read(r, depth));
        walk(r[id], depth + 1);
      }
  };
  walk(null, 0);
  return [...out, ...body.filter((r) => !done.has(r)).map((r) => read(r, 0))];
}

const BULLET = /^(\s*)(?:[-*+•◦▪‣·–—]|\(?\d{1,3}[.)]|\(?[a-zA-Z][.)])\s+(.*)$/,
  PAIR = /^([\p{L}][\p{L}\p{N} _-]{0,23}):\s+(\S.*)$/u;
const bare = (s: string) =>
  s
    .replace(/(\*\*|__|`)(.+?)\1/g, '$2')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)')
    .replace(/\s+/g, ' ')
    .trim();
const isProse = (s: string) => s.length > 90 || (s.length > 50 && /[.!?]$/.test(s)) || /[.!?] \p{Lu}/u.test(s);

function fromList(text: string): Line[] {
  const out: Line[] = [];
  let top = 0, // depth of what stands under the last heading
    ends = 0, // where headings that end in a colon hang from
    steps: number[] = []; // how far each open level is indented
  for (const raw of text.split('\n')) {
    if (!raw.trim() || /^\s*(-{3,}|={3,}|\*{3,}|_{3,})\s*$/.test(raw)) continue;
    const head = raw.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/),
      mark = raw.match(BULLET),
      last = out.at(-1);
    if (head) {
      const depth = Math.min(head[1].length - 1, last ? last.depth + 1 : 0);
      out.push(line(bare(head[2]), depth));
      top = ends = depth + 1;
      steps = [];
      continue;
    }
    const wide = raw.replace(/\t/g, '    ').match(/^ */)![0].length,
      box = (mark ? mark[2] : raw.trim()).match(/^\[([ xX✓])\]\s+(.*)$/),
      said = bare(box ? box[2] : mark ? mark[2] : raw),
      pair = said.match(PAIR);
    if (!said) continue;
    const block = last && out.findLast((l) => l.as === 'block');
    // "Owner: Sam" under a line, without a bullet of its own
    if (!mark && !box && block && pair && steps.length && !isProse(said)) {
      block.fields = cleanFields([...block.fields, { name: pair[1], value: pair[2] }]);
      continue;
    }
    if (!mark && !box && isProse(said)) {
      if (block) out.push(line(said, block.depth + 1, { as: 'note' }));
      else {
        const first =
          said.match(/^.{1,70}?[.!?:](?= |$)/)?.[0].replace(/[.:]$/, '') ??
          said.slice(0, 60).replace(/\s\S*$/, '') + '…';
        out.push(line(first, 0, { note: said }));
        steps = [wide];
      }
      continue;
    }
    if (!mark && !box && said.endsWith(':') && said.length < 60) {
      out.push(line(said.slice(0, -1).trim(), ends));
      top = ends + 1;
      steps = [];
      continue;
    }
    while (steps.length && wide < steps.at(-1)!) steps.pop();
    if (!steps.length || wide > steps.at(-1)!) steps.push(wide);
    out.push(
      line(mark || box ? said.replace(/:$/, '') : said, top + steps.length - 1, {
        fields: box ? [{ name: 'status', value: box[1].trim() ? 'done' : 'to do' }] : [],
      }),
    );
  }
  return out;
}
export function readAnything(source: string): Line[] {
  const text = source.replace(/\r\n?/g, '\n').replace(/[\u200b\ufeff]/g, ''),
    rows = table(text.trim());
  return rows ? fromTable(rows) : settleDepth(fromList(text));
}

const isBlock = (l: Line) => l.on && l.as === 'block';
/** No line stands more than one level below the block above it. */
export function settleDepth(lines: Line[]): Line[] {
  let deep = -1;
  return lines.map((l) => {
    const depth = Math.max(0, Math.min(l.depth, deep + 1));
    if (isBlock(l)) deep = depth;
    return depth === l.depth ? l : { ...l, depth };
  });
}
/** Moves a line in or out, with everything under it. */
export function shiftLine(lines: Line[], i: number, d: 1 | -1) {
  let end = i + 1;
  while (end < lines.length && lines[end].depth > lines[i].depth) end++;
  return settleDepth(lines.map((l, k) => (k >= i && k < end ? { ...l, depth: Math.max(0, l.depth + d) } : l)));
}

/** The lines that are ticked, as blocks with ids that are free on the open board. */
export function linesToBlocks(lines: Line[]): Parsed {
  const blocks: Block[] = [],
    open: Block[] = [];
  for (const l of settleDepth(lines)) {
    if (!l.on) continue;
    if (l.as === 'note' && blocks.length) {
      const it = blocks.at(-1)!,
        more = [l.text, ...l.fields.map((f) => `${f.name}: ${f.value}`), l.note].filter(Boolean).join('\n');
      it.note = it.note ? it.note + '\n' + more : more;
      continue;
    }
    const b = {
      id: newId({ blocks: [...S.board.blocks, ...blocks] }),
      title: l.text.replace(/\s+/g, ' ').trim(),
      kind: l.kind.replace(/[()]/g, '').trim(),
      note: l.note,
      detail: '',
      fields: structuredClone(l.fields),
      color: 'plain',
      parent: l.depth ? (open[l.depth - 1]?.id ?? null) : null,
      open: true,
    } as unknown as Block; // no position yet: `prepare` finds one
    blocks.push(b);
    open.length = l.depth;
    open[l.depth] = b;
  }
  const { structure, detail } = S.board;
  return {
    name: '',
    structure,
    detail,
    blocks,
    links: [],
    inbox: [],
    given: new Map(),
    hasStructure: false,
    isPart: false,
  };
}
