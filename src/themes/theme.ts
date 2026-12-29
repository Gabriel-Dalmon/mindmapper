import type { Palette } from '@mindmapper/format';

/** One value for both modes, or one for light and one for dark. */
export type Shade = string | [light: string, dark: string];

/** Everything the look is made of. A theme fills in all of it, so nothing can be forgotten; CSS reads each as `--name`. */
export interface Theme {
  label: string;
  colors: {
    /** The map and other large surfaces, and the dots on the map. */
    bg: Shade;
    dot: Shade;
    /** Text, and the quieter kind. */
    ink: Shade;
    soft: Shade;
    /** Cards that slide in and the toolbar; boxes to type in; dividers. */
    panel: Shade;
    field: Shade;
    line: Shade;
    /** Selection, warnings and what is being linked. Text on it is `bg`. */
    hot: Shade;
    /** The main action, and the text on it. */
    accent: Shade;
    'on-accent': Shade;
    /** The strip along the top, and the text on it. */
    bar: Shade;
    'on-bar': Shade;
    /** The lower edge of cards. */
    edge: Shade;
    shadow: Shade;
  };
  /** What the named block colours look like. Boards store only the names. */
  blocks: Palette;
  shape: {
    /** Corners of cards on the map, of buttons and fields, and of panels. */
    'radius-card': string;
    'radius-control': string;
    'radius-panel': string;
    'line-width': string;
  };
  /**
   * The map measures its text in this font, so a wider one makes taller cards and may crowd boards arranged before.
   * A web font also needs an @font-face in styles/font.css.
   */
  font: string;
}
export type Mode = 'auto' | 'light' | 'dark';
