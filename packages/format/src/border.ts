// The border of a block. It goes as one: whatever a block or a kind says of its border counts in place of the whole of it.
import { isColor } from './palette.ts';
import { dashOf, readLook } from './links.ts';
import type { Border, Loose } from './types.ts';

/** Widths to choose from; 0 is none. */
export const BORDERS = [0, 1, 2, 3, 4, 6, 8, 12] as const;

export function cleanBorder(raw: Loose | null | undefined): Border | undefined {
  const width = raw?.width == null || raw.width === '' ? NaN : Number(raw.width);
  if (!raw || !Number.isFinite(width) || width < 0) return undefined;
  const color = String(raw.color).toLowerCase(),
    out: Border = { width: Math.min(20, Math.round(width * 10) / 10) };
  if (isColor(color) && color !== 'plain') out.color = color;
  if (raw.line === 'dashed' || raw.line === 'dotted') out.line = raw.line;
  return out;
}
export const sameBorder = (a?: Border, b?: Border) =>
  a === b || (!!a && !!b && a.width === b.width && a.color === b.color && (a.line ?? 'solid') === (b.line ?? 'solid'));
/** "3 blue dashed" */
export const writeBorder = (b: Border) => [b.width, b.color, b.line].filter((x) => x !== undefined).join(' ');
export const readBorder = (text: string) => cleanBorder(readLook(text));
/** SVG's dash pattern, for a line without round ends. */
export const borderDash = ({ line, width }: Border) =>
  line === 'dotted' ? `${width} ${width}` : line && dashOf(line, width);
