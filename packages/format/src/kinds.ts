// What a theme is made of: a pattern for each kind of block, and a style for each label of a link.
import { fieldName } from './words.ts';
import { cleanBorder, readBorder, sameBorder, writeBorder } from './border.ts';
import { isColor } from './palette.ts';
import { isLook, kindKey as key } from './looks.ts';
import { cleanLine, readLook } from './links.ts';
import type { Block, Border, KindPattern, LinkStyle, Loose, LookName, Theme } from './types.ts';

const nameOf = (kind: unknown) =>
  (typeof kind === 'string' ? kind : '').replace(/[()]/g, '').replace(/\s+/g, ' ').trim();

const says = (p: KindPattern) => p.fields.length > 0 || !!p.color || styles(p);
/** It says how its blocks are drawn. */
export const styles = (p: KindPattern) => !!(p.linked || p.look || p.border || p.tag !== undefined);

/** Unknown data in, patterns out. The first of two for the same kind wins. */
export function cleanKinds(list: unknown): KindPattern[] {
  const out: KindPattern[] = [];
  for (const k of Array.isArray(list) ? list : []) {
    const name = nameOf(k?.name),
      fields = new Map<string, string>(),
      color = String(k?.color).toLowerCase();
    if (!name || patternOf({ kinds: out }, name)) continue;
    for (const f of Array.isArray(k.fields) ? k.fields : []) {
      const n = typeof f === 'string' ? fieldName(f) : '';
      if (n && !fields.has(n.toLowerCase())) fields.set(n.toLowerCase(), n);
    }
    const p: KindPattern = { name, fields: [...fields.values()] };
    if (isColor(color)) p.color = color;
    if (p.color && k.linked === true) p.linked = true;
    if (isLook(k.look)) p.look = k.look;
    const border = cleanBorder(k.border);
    if (border) p.border = border;
    if (typeof k.tag === 'boolean') p.tag = k.tag;
    if (says(p)) out.push(p);
  }
  return out;
}
export const patternOf = (board: Pick<Theme, 'kinds'>, kind: string) =>
  key(kind) ? board.kinds?.find((p) => key(p.name) === key(kind)) : undefined;
export const patternFrom = (b: Block): KindPattern => ({
  name: nameOf(b.kind),
  fields: b.fields.map((f) => f.name),
});
/** Whether `p` already says all that `q` does. A colour left out says nothing. */
export const covers = (p: KindPattern, q: KindPattern) =>
  p.fields.map(key).join('\n') === q.fields.map(key).join('\n') &&
  (!q.color || (q.color === p.color && !q.linked === !p.linked)) &&
  (!q.look || q.look === p.look) &&
  (!q.border || sameBorder(q.border, p.border)) &&
  (q.tag === undefined || q.tag === p.tag);

/* These edit the board they are given, so call them inside change(). */
export function setPattern(board: Theme, p: KindPattern) {
  const old = patternOf(board, p.name);
  board.kinds = old ? board.kinds!.map((k) => (k === old ? p : k)) : [...(board.kinds ?? []), p];
}
export function dropPattern(board: Theme, kind: string) {
  const left = board.kinds?.filter((k) => key(k.name) !== key(kind));
  if (left?.length) board.kinds = left;
  else delete board.kinds;
}
/** Changes part of what a kind says and nothing else about it. What is undefined goes. A colour set here is every block's. */
export function styleKind(
  board: Theme,
  kind: string,
  set: { look?: LookName; color?: string; border?: Border; tag?: boolean; fields?: string[] },
) {
  const p: KindPattern = { ...(patternOf(board, kind) ?? { name: nameOf(kind), fields: [] }) };
  if ('fields' in set) p.fields = set.fields ?? [];
  if ('look' in set) p.look = set.look;
  if ('border' in set) p.border = set.border;
  if ('tag' in set) p.tag = set.tag;
  if ('color' in set) {
    p.color = set.color;
    p.linked = set.color ? true : undefined;
  }
  for (const k of ['look', 'color', 'linked', 'border', 'tag'] as const) if (p[k] === undefined) delete p[k];
  if (!p.name) return;
  if (says(p)) setPattern(board, p);
  else dropPattern(board, kind);
}

/* The same for links, by their label */
const labelOf = (s: unknown) => (typeof s === 'string' ? s : '').replace(/\s+/g, ' ').trim();
const tells = ({ name: _, ...s }: LinkStyle) => Object.keys(s).length > 0;
export const styleOf = (board: Theme, label: string) =>
  key(label) ? board.linkStyles?.find((s) => key(s.name) === key(label)) : undefined;
export function cleanLinkStyles(list: unknown): LinkStyle[] {
  const out: LinkStyle[] = [];
  for (const s of (Array.isArray(list) ? list : []) as Loose[]) {
    const it = { name: labelOf(s?.name), ...(s ? cleanLine(s) : {}) };
    if (key(it.name) && tells(it) && !styleOf({ linkStyles: out }, it.name)) out.push(it);
  }
  return out;
}
/** What is undefined goes; a style that says nothing any more goes as a whole. */
export function styleLink(board: Theme, label: string, set: Partial<LinkStyle>) {
  const old = styleOf(board, label),
    it: LinkStyle = { ...(old ?? { name: labelOf(label) }), ...set };
  for (const k of ['color', 'width', 'line'] as const) if (it[k] === undefined) delete it[k];
  const list = board.linkStyles ?? [],
    next = old ? list.map((s) => (s === old ? it : s)) : [...list, it],
    left = tells(it) ? next : next.filter((s) => s !== it);
  if (left.length) board.linkStyles = left;
  else delete board.linkStyles;
}
export function dropStyle(board: Theme, label: string) {
  const left = board.linkStyles?.filter((s) => key(s.name) !== key(label));
  if (left?.length) board.linkStyles = left;
  else delete board.linkStyles;
}
/** Brings along the patterns of `from` for kinds that `board` has none for. */
export function bringPatterns(board: Theme, from: Theme) {
  for (const p of from.kinds ?? []) if (!patternOf(board, p.name)) setPattern(board, p);
  for (const s of from.linkStyles ?? []) if (!styleOf(board, s.name)) styleLink(board, s.name, s);
}
/** Gives a block what its kind starts with. One that has fields is left as it is. */
export function followKind(board: Theme, b: Block) {
  const p = patternOf(board, b.kind);
  if (!p || b.fields.length) return;
  b.fields = p.fields.map((name) => ({ name, value: '' }));
  if (p.color && !p.linked) b.color = p.color;
}

/* One line of Markdown for each, "all" before a colour that every one has: "Fields of character: age, role {lilac}". A backslash keeps a sign that is part of a name. */
const LINE = /^fields of ((?:\\.|[^:\\])+):(.*)$/i,
  plain = (s: string) => s.replace(/\\(.)/g, '$1').trim();
export const writePattern = (p: KindPattern, look: boolean) =>
  [
    `Fields of ${p.name.replace(/[\\:]/g, '\\$&')}:`,
    p.fields.map((f) => f.replace(/[\\,{[]/g, '\\$&')).join(', '),
    look && p.color && `{${p.linked ? 'all ' : ''}${p.color}}`,
    look && p.look && `[${p.look}]`,
    look && p.border && `[border ${writeBorder(p.border)}]`,
    look && p.tag !== undefined && `[kind ${p.tag ? 'shown' : 'hidden'}]`,
  ]
    .filter(Boolean)
    .join(' ');
export function readPattern(line: string): KindPattern | null {
  const m = line.match(LINE);
  if (!m) return null;
  const [, list, all, color, look, border, tag] = m[2].match(
    /^(.*?)(?:\s\{(all )?(#?\w+)\})?(?:\s\[(\w+)\])?(?:\s\[border ([^\]]+)\])?(?:\s\[kind (shown|hidden)\])?\s*$/,
  )!;
  return {
    name: plain(m[1]),
    fields: (list.match(/(?:\\.|[^,\\])+/g) ?? []).map(plain),
    color,
    linked: all ? true : undefined,
    look: isLook(look) ? look : undefined,
    border: border ? readBorder(border) : undefined,
    tag: tag ? tag === 'shown' : undefined,
  };
}

/* "Links called road: coral 18 dashed" */
export const writeLinkStyle = ({ name, color, width, line }: LinkStyle) =>
  `Links called ${name.replace(/[\\:]/g, '\\$&')}: ${[color, width, line].filter(Boolean).join(' ')}`;
export function readLinkStyle(text: string): Loose | null {
  const m = text.match(/^links called ((?:\\.|[^:\\])+):(.*)$/i);
  return m && { ...readLook(m[2]), name: plain(m[1]) };
}
