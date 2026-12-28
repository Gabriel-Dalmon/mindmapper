// What is on screen but not part of a board. Components read it with useUi, everything else with ui.getState().
import { useMemo, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import type { Found, Made } from '../core/backup';
import type { Named } from '../core/rename';
import type { ProjectText } from '../core/projecttext';
import { themed, type NamedTheme } from '../core/theme';
import type { Dot, Parsed, RectMap, Spot } from '../core/types';
import { onChange, S } from '../core/store';
import type { Mode } from '../themes/theme';
import type { ThemeId } from '../themes/themes';

/** The panel that is open, with what it needs to know. */
export type Panel =
  | { name: 'block'; id: string; focus?: boolean; refs?: boolean }
  | { name: 'link'; id: string; focus?: boolean }
  | { name: 'add'; parent: string | null }
  | { name: 'next'; start: string }
  /** The blocks chosen together. */
  | { name: 'several' }
  | { name: 'point'; id: string }
  | { name: 'moveOut'; id: string }
  | { name: 'path'; id: string; to?: string; arrows?: boolean }
  | { name: 'suggested'; id: string }
  | { name: 'compare'; id: string; also: string[]; adding?: boolean }
  | { name: 'starter'; id: string }
  | { name: 'present' }
  | { name: 'paste'; parent: string | null }
  | { name: 'insert'; into: string | null }
  | { name: 'capture' }
  | { name: 'sort'; at: number; said?: string }
  | { name: 'send'; at: number }
  | { name: 'boards'; rename?: boolean; find?: boolean }
  | { name: 'templates'; id?: string }
  | { name: 'export' }
  | { name: 'import' }
  | { name: 'review'; inc: Parsed; from?: ProjectText }
  | { name: 'project'; id: string; focus?: boolean }
  | { name: 'exportProject'; id: string }
  | { name: 'exportBlocks'; id: string }
  | { name: 'addRow'; id: string }
  | { name: 'importProject'; got: ProjectText }
  | { name: 'copyBackup'; made: Made }
  | { name: 'restore'; text: string }
  | { name: 'found'; found: Found }
  /** `id`: a project, or null for the open board. */
  | { name: 'theme'; id: string | null }
  | { name: 'useTheme'; id: string | null; got?: NamedTheme }
  /** `id`: a project, or null for the open board. `back`: where it was opened from. */
  | { name: 'rename'; what: Named; from: string; to?: string; id: string | null; back?: Panel }
  | { name: 'problem' };

/** A block being carried by a finger. */
export interface Lift {
  id: string;
  dx: number;
  dy: number;
  /** The layout when it was picked up. */
  frozen: RectMap;
  /** The block and everything inside it. */
  set: Set<string>;
  /** All that are carried, when it is one of several. */
  tops?: string[];
  /** The block it would be dropped into. */
  into: string | null;
}
/** A shape being drawn or changed. Its dots stand where they are on the canvas. */
export interface Shaping {
  /** The block that gets it, or null for a new one in `parent`. */
  id: string | null;
  /** Or the link whose line it is. Its dots then run from one end to the other, and the ends stay put. */
  link?: string;
  parent: string | null;
  color: string;
  dots: Dot[];
  closed: boolean;
  /** The chosen dot. */
  at: number | null;
  past: { dots: Dot[]; closed: boolean }[];
}
export interface Toast {
  text: string;
  label?: string;
  run?: () => unknown;
}
/** What a project can show in place of its map. */
export type ProjectPage = 'blocks' | 'dates';
export interface Ui {
  /** The board all of this belongs to. */
  board: string | null;
  /** The subgraph on screen, or null for the board itself. */
  root: string | null;
  /** Selected block, selected link, and the block a new link starts from. */
  sel: string | null;
  link: string | null;
  linking: string | null;
  /** The blocks chosen together, or null when not choosing several. */
  picked: Set<string> | null;
  lift: Lift | null;
  shaping: Shaping | null;
  /** An arrow being drawn, and where it starts: on a block, or at a place. */
  drawing: { first?: { id: string; p: Spot } } | null;
  /** The block that the end of a link in hand would be tied to. */
  aim: string | null;
  panel: Panel | null;
  /** What a sorted idea becomes. */
  filing: 'block' | 'note';
  /** The places walked through, oldest first, or null when not walking. */
  walk: string[] | null;
  /** The blocks on other boards this walk came from, latest last. */
  over: { board: string; block: string }[];
  /** Everywhere this walk has been, and what is typed but not in the note yet. */
  been: Set<string>;
  jot: string;
  /** What is being presented, and how far along. */
  show: { ids: string[]; at: number } | null;
  /** The project whose map is open, over the board's. */
  atlas: string | null;
  /** That project shows its list of blocks, or their timeline, in place of its map. */
  list: false | ProjectPage;
  /** Outline and table are open. */
  views: boolean;
  /** Cards are coloured by this: 'kind' or 'f:<field>'. */
  tint: string | null;
  toast: Toast | null;
  /** A backup is overdue. */
  due: boolean;
  theme: ThemeId;
  mode: Mode;
  /** Goes up when text must be measured again, and when boards other than the open one changed. */
  looks: number;
  boards: number;
}
export const useUi = create<Ui>()(() => ({
  board: null,
  root: null,
  sel: null,
  link: null,
  linking: null,
  picked: null,
  lift: null,
  shaping: null,
  drawing: null,
  aim: null,
  panel: null,
  filing: 'block',
  walk: null,
  over: [],
  been: new Set(),
  jot: '',
  show: null,
  atlas: null,
  list: false,
  views: false,
  tint: null,
  toast: null,
  due: false,
  theme: 'classic',
  mode: 'auto',
  looks: 0,
  boards: 0,
}));
export const ui = useUi;
export const useBoard = () => useSyncExternalStore(onChange, () => S.board);
/** The open board in the colours of its theme, for showing only. */
export function useThemed() {
  const board = useBoard(),
    looks = useUi((s) => s.looks);
  return useMemo(() => themed(board), [board, looks]); // eslint-disable-line react-hooks/exhaustive-deps -- a project may change
}
