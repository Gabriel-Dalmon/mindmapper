// The colours of blocks.
import type { Block } from './types.ts';

export const COLORS = ['plain', 'yellow', 'coral', 'blue', 'green', 'lilac'] as const;
export type ColorName = (typeof COLORS)[number];
export type Palette = Record<ColorName, string>;
let palette: Palette = {
  plain: '#e9e6f0',
  yellow: '#ffd84d',
  coral: '#ff9f8a',
  blue: '#8fc7ff',
  green: '#8edcae',
  lilac: '#ceb9ff',
};
const named = (c: string): c is ColorName => (COLORS as readonly string[]).includes(c);
// A block colour is one of the names above or a custom "#rrggbb".
export const isColor = (c: string) => named(c) || /^#[0-9a-f]{6}$/.test(c);
// The colour a new block starts with: any default except plain, and never the same as the block added just before it.
export const randomColor = (blocks: Block[]) => {
  const last = blocks.at(-1)?.color,
    some = COLORS.filter((c) => c !== 'plain' && c !== last);
  return some[Math.floor(Math.random() * some.length)];
};
export const hexOf = (c: string) => (named(c) ? palette[c] : isColor(c) ? c : palette.plain);
export function inkOn(c: string) {
  // dark or white text, whichever contrasts more
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hexOf(c).slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (l + 0.05) / 0.0637 >= 1.05 / (l + 0.05) ? '#211d2e' : '#ffffff';
} // call when the font arrives
/** The theme's colours, for what is worked out or drawn outside CSS. */
export const setPalette = (colors: Palette) => void (palette = colors);
