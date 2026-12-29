// A board as a Mermaid diagram.
import type { Block, Content, Link } from './types.ts';
import { within } from './tree.ts';
import { joining } from './links.ts';
import { one } from './words.ts';
import { kidMap } from './markdown.ts';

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
