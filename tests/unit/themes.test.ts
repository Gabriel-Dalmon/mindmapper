import { describe, expect, it } from 'vitest';
import { COLORS } from '../../src/core/palette';
import { variables } from '../../src/themes/apply';
import type { Shade, Theme } from '../../src/themes/theme';
import { THEMES } from '../../src/themes/themes';

const themes: [string, Theme][] = Object.entries(THEMES),
  modes = ['light', 'dark'] as const;
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe.each(themes)('the %s theme', (_, t) => {
  it.each(modes)('has text that can be read in %s mode', (mode) => {
    const c = (name: keyof Theme['colors']) => {
      const v: Shade = t.colors[name];
      return typeof v === 'string' ? v : v[mode === 'light' ? 0 : 1];
    };
    const pairs = [
      ['ink', 'bg'],
      ['ink', 'panel'],
      ['ink', 'field'],
      ['soft', 'bg'],
      ['soft', 'panel'],
      ['hot', 'panel'],
      ['bg', 'hot'],
      ['on-accent', 'accent'],
      ['on-bar', 'bar'],
    ] as const;
    for (const [text, on] of pairs) expect(contrast(c(text), c(on)), `${text} on ${on}`).toBeGreaterThanOrEqual(4.5);
  });
  it('gives every block colour a full six-digit code, light enough for dark text', () => {
    expect(Object.keys(t.blocks).sort()).toEqual([...COLORS].sort());
    for (const c of Object.values(t.blocks)) {
      expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrast(c, '#211d2e'), c).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('sets the same variables as every other theme', () => {
    expect(Object.keys(variables(t))).toEqual(Object.keys(variables(THEMES.classic)));
  });
});
