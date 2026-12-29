// What is on screen but not part of a board. Components read it with useUi, everything else with ui.getState().
import { useMemo, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import type { Filed, Kept } from './filed';
import type { Found, Made } from '../core/backup';
import {
  type Clash,
  type Named,
  type ProjectText,
  themed,
  type NamedTheme,
  type Dot,
  type Parsed,
  type Spot,
} from '@mindmapper/format';
import type { Guide } from '@mindmapper/surface';
import type { RectMap } from '@mindmapper/layout';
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
  | { name: 'find'; replace?: boolean }
  | { name: 'point'; id: string }
  | { name: 'moveOut'; ids: string[] }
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
  /** `from`: the project it is part of. */
  | { name: 'review'; inc: Parsed; from?: ProjectText }
  | { name: 'file' }
  | { name: 'folder'; id: string }
  /** `file`: another version of a board's file, in the folder of the project `id`. */
  | { name: 'copy'; id: string; file: string; board: string; clashes: Clash[] }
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

/** Blocks being carried by a finger, held by the one called `id`. */
export interface Lift {
  id: string;
  dx: number;
  dy: number;
  /** The layout when it was picked up. */
  frozen: RectMap;
  /** All that are carried: that block, or every chosen one. */
  tops: string[];
  /** Those and everything inside them. */
  set: Set<string>;
  /** The block it would be dropped into. */
  into: string | null;
  /** What it lines up with now. */
  guides: Guide[];
}
/** A shape being drawn or changed. Its dots stand where they are on the canvas. */
export interface Shaping {
  name: 'shape';
  /** The block that gets it, or null for a new one in `parent`. */
  id: string | null;
  /** Or the link whose line it is. Its dots then run from one end to the other, and the ends stay put. */
  link?: string;
  parent: string | null;
  color: string;
  dots: Dot[];
  /** Dots are still being placed, one by one. After that they are only changed. */
  placing: boolean;
  /** The chosen dot. */
  at: number | null;
  past: Pick<Shaping, 'dots' | 'placing'>[];
}
/** What a tap or a drag on the map does while something is going on there. One at a time: starting another ends it. */
export type Task =
  /** The next block tapped is linked from these. */
  | { name: 'link'; from: string[] }
  /** An arrow being drawn, and where it starts: on a block, or at a place. */
  | { name: 'arrow'; first?: { id: string; p: Spot } }
  /** Several blocks are being chosen. */
  | { name: 'pick'; ids: Set<string> }
  | Shaping;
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
  /** Selected block, selected link. */
  sel: string | null;
  link: string | null;
  task: Task | null;
  lift: Lift | null;
  /** The block that the end of a link in hand would be tied to. */
  aim: string | null;
  panel: Panel | null;
  /** What was last looked for, so that it is still there after a look at what was found. */
  finding: string;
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
  /** The file the open board is kept in as well. */
  filed: Filed | null;
  /** The folder the project on screen is kept in as well. */
  folder: Kept | null;
  theme: ThemeId;
  mode: Mode;
  /** Blocks line up with others while they are moved. Off unless asked for. */
  snap: boolean;
  /** Goes up when everything must be drawn anew: text has other sizes, or a project's theme changed. */
  looks: number;
}
export const useUi = create<Ui>()(() => ({
  board: null,
  root: null,
  sel: null,
  link: null,
  task: null,
  lift: null,
  aim: null,
  panel: null,
  finding: '',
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
  filed: null,
  folder: null,
  theme: 'classic',
  mode: 'auto',
  snap: false,
  looks: 0,
}));
export const ui = useUi;
/** The task going on, if it is this one. */
export const doing = <N extends Task['name']>(name: N, { task }: Pick<Ui, 'task'> = ui.getState()) =>
  task?.name === name ? (task as Extract<Task, { name: N }>) : null;
export const useDoing = <N extends Task['name']>(name: N) => useUi((s) => doing(name, s));
export const useBoard = () => useSyncExternalStore(onChange, () => S.board);
/** The open board in the colours of its theme, for showing only. */
export function useThemed() {
  const board = useBoard(),
    looks = useUi((s) => s.looks);
  return useMemo(() => themed(board), [board, looks]); // eslint-disable-line react-hooks/exhaustive-deps -- a project may change
}
