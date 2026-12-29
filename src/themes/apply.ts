// Puts a theme to work: CSS variables for everything on the page, and the card palette and font for the map.
import { setFont } from '@mindmapper/layout';
import { setPalette } from '@mindmapper/format';
import type { Mode, Shade, Theme } from './theme';

const css = (v: Shade) => (typeof v === 'string' ? v : `light-dark(${v[0]}, ${v[1]})`);
export const variables = (t: Theme): Record<string, string> => ({
  ...Object.fromEntries(Object.entries(t.colors).map(([k, v]) => ['--' + k, css(v)])),
  ...Object.fromEntries(Object.entries(t.shape).map(([k, v]) => ['--' + k, v])),
  '--font': t.font,
});
export function applyTheme(theme: Theme, mode: Mode) {
  const { style } = document.documentElement;
  style.colorScheme = mode === 'auto' ? 'light dark' : mode;
  for (const [k, v] of Object.entries(variables(theme))) style.setProperty(k, v);
  const bar = theme.colors.bar;
  document
    .querySelector('meta[name=theme-color]')
    ?.setAttribute('content', typeof bar === 'string' ? bar : bar[mode === 'dark' ? 1 : 0]);
  setPalette(theme.blocks);
  setFont(theme.font);
}
