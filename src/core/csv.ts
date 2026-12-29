// Blocks and links as tables.
import type { Block, Part } from './types';
import { shownValue } from './totals';
import { refsOut } from './refs';
import { joining } from './links';
import type { Want } from './part';
import { one } from './words';
import { DIRS } from './markdown';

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
