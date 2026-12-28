import { WIDTHS } from '../core/links';

/** Thicknesses and lines to choose from, for one link or in a theme. */
export const THICK = ['Thin', 'Normal', 'Thick', 'Wide'].map((t, i) => [String(WIDTHS[i]), t] as const),
  LINE = [
    ['solid', 'Solid'],
    ['dashed', 'Dashed'],
    ['dotted', 'Dotted'],
  ] as const;
