// Suggestions for a block's fields, and rows that cannot be saved on the board yet.
import { get, put } from './storage';
import { patternOf } from './kinds';
import { find } from './layout';
import type { Content, Field } from './types';

export const low = (s: unknown) =>
  String(s || '')
    .trim()
    .toLowerCase();
// Most used first; `list` may repeat.
const ranked = (list: string[]) => {
  const n = new Map<string, { t: string; n: number }>();
  for (const t of list) {
    if (!t) continue;
    const k = low(t),
      x = n.get(k);
    if (x) x.n++;
    else n.set(k, { t, n: 1 });
  }
  return [...n.values()].sort((a, b) => b.n - a.n).map((x) => x.t);
};
export function suggestNames(board: Content, id: string) {
  const kind = low(find(board, id)?.kind),
    others = board.blocks.filter((b) => b.id !== id && (!kind || low(b.kind) === kind));
  // what the kind's pattern names comes first, in its order
  const first = patternOf(board, kind)?.fields ?? [],
    known = new Set(first.map(low));
  return [
    ...first,
    ...ranked(others.flatMap((b) => (b.fields || []).map((f) => f.name))).filter((n) => !known.has(low(n))),
  ];
}
export const suggestValues = (board: Content, id: string, name: string) =>
  ranked(
    board.blocks
      .filter((b) => b.id !== id)
      .flatMap((b) => (b.fields || []).filter((f) => low(f.name) === low(name)).map((f) => f.value)),
  );
/** Reads "name: value", with or without a bullet. */
export const split = (text: string): Field => {
  const t = text.replace(/^\s*[-*] /, ''),
    i = t.indexOf(':');
  return i < 0 ? { name: t.trim(), value: '' } : { name: t.slice(0, i).trim(), value: t.slice(i + 1).trim() };
};

const DRAFTS = 'blockplan.fieldrows';
const drafts = (): Record<string, Field[] | undefined> => {
  try {
    return JSON.parse(get(DRAFTS) ?? '{}') || {};
  } catch {
    return {};
  }
};
export function readDraft(slot: string): Field[] {
  const rows = drafts()[slot];
  return Array.isArray(rows) ? rows.map((r) => ({ name: String(r?.name ?? ''), value: String(r?.value ?? '') })) : [];
}
export function writeDraft(slot: string, rows: Field[]) {
  const { [slot]: _, ...rest } = drafts();
  put(DRAFTS, JSON.stringify(Object.fromEntries([...Object.entries(rest), [slot, rows]].slice(-20))));
}
export function deleteDraft(slot: string) {
  const { [slot]: old, ...rest } = drafts();
  if (old) put(DRAFTS, JSON.stringify(rest));
}
