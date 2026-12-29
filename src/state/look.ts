// How the app itself looks and behaves, as chosen in Boards.
import { get, put } from '../core/storage';
import { forgetText } from '@mindmapper/layout';
import { applyTheme } from '../themes/apply';
import type { Mode } from '../themes/theme';
import { THEMES, type ThemeId } from '../themes/themes';
import { ui } from './ui';

const set = ui.setState,
  now = ui.getState;

/* The look */
const isTheme = (id: string | null): id is ThemeId => !!id && Object.hasOwn(THEMES, id),
  isMode = (m: string | null): m is Mode => m === 'auto' || m === 'light' || m === 'dark';
export function setLookTo(look: { theme?: ThemeId; mode?: Mode }) {
  const { theme, mode, looks } = { ...now(), ...look };
  applyTheme(THEMES[theme], mode);
  put('blockplan.theme', theme);
  put('blockplan.mode', mode);
  set({ theme, mode, looks: looks + 1 });
}
export function startLook() {
  const theme = get('blockplan.theme'),
    mode = get('blockplan.mode');
  const look = { theme: isTheme(theme) ? theme : ('classic' as const), mode: isMode(mode) ? mode : ('auto' as const) };
  applyTheme(THEMES[look.theme], look.mode);
  set({ ...look, snap: get('blockplan.snap') === 'on' });
}
/** Text was measured with another font until now. */
export function remeasure() {
  forgetText();
  set({ looks: now().looks + 1 });
}

/** Whether a block that is moved lines up with others. */
export function setSnap(snap: boolean) {
  put('blockplan.snap', snap ? 'on' : '');
  set({ snap });
}
