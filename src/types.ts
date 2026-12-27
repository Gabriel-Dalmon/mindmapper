// The data every module shares. A board is stored as JSON in exactly this shape.
export type Direction = '->' | '<->' | '--';
export type Detail = 'names' | 'summary' | 'full';
export type Structure = 'free' | 'tree' | 'flow' | 'states';

export interface Field {
  name: string;
  value: string;
}
export interface Block {
  id: string;
  title: string;
  kind: string;
  note: string;
  /** The hidden note, shown only when the card is opened. */
  detail: string;
  fields: Field[];
  /** A name from COLORS or "#rrggbb". */
  color: string;
  parent: string | null;
  /** Position inside the parent; `prepare` fills it in for blocks that arrive without one. */
  x: number;
  y: number;
  w?: number;
  h?: number;
  open: boolean;
  /** Its contents have a canvas of their own. */
  graph?: boolean;
  /** Shown in full whatever the board's detail level. */
  full?: true;
}
export interface Link {
  id: string;
  from: string;
  to: string;
  dir: Direction;
  label: string;
}
/** What a board says, without its place in storage. */
export interface Content {
  name: string;
  structure: Structure;
  detail: Detail;
  blocks: Block[];
  links: Link[];
  inbox: string[];
}
export interface Board extends Content {
  id: string;
  updated: number;
}
/** A link that leaves an exported part: `other` is the end outside it. */
export interface OutsideLink extends Link {
  other: string;
  title: string;
}
export interface Part extends Content {
  partOf?: string;
  outside?: OutsideLink[];
}
/** What a text really spelled out about a block, so that silence never overwrites what a board already has. */
export interface Given {
  id: boolean;
  color: boolean;
  pos: boolean;
  size: boolean;
}
export interface Parsed extends Content {
  given: Map<string, Given>;
  hasStructure: boolean;
  isPart: boolean;
}

/** Untrusted data on its way into `clean`: nothing about it may be assumed. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Loose = Record<string, any>;

export type Point = [x: number, y: number];
export interface Spot {
  x: number;
  y: number;
}
export interface Size {
  w: number;
  h: number;
}
export type Box = Spot & Size;

/** A block as drawn: absolute position, wrapped text and where each part of the card starts. */
export interface Rect extends Box {
  b: Block;
  depth: number;
  visible: boolean;
  mini: { y: number; h: number; rects: (Box & { color: string })[] } | null;
  head: number;
  box: boolean;
  corner: '' | 'enter' | 'open' | 'shut';
  open: boolean;
  title: string[];
  kind: string[];
  rows: string[];
  note: string[];
  marks: string[];
  kindY: number;
  rowsY: number;
  noteY: number;
  marksY: number;
  inner: Rect[];
}
export type RectMap = Map<string, Rect>;
/** All that `layout` needs to know of a board. */
export type Drawable = Pick<Content, 'blocks' | 'links'> & Partial<Pick<Content, 'detail' | 'structure'>>;
export interface Edge extends Spot {
  link: Link;
  /** SVG path. */
  d: string;
  a: string;
  b: string;
}

/** How the map is shown right now. */
export interface View {
  /** The subgraph on screen, or null for the board itself. */
  root: string | null;
  x: number;
  y: number;
  z: number;
  /** Selected block, selected link, and the block a new link starts from. */
  sel: string | null;
  link: string | null;
  linking: string | null;
}

/** What feature modules get from app.ts. They take it as an argument instead of importing that file. */
export interface App {
  store: typeof import('./store');
  S: typeof import('./store').S;
  V: View;
  change: typeof import('./store').change;
  sheet: HTMLElement;
  h: typeof import('./dom').h;
  btn: typeof import('./dom').btn;
  field: typeof import('./dom').field;
  row: typeof import('./dom').row;
  /** Opens the panel. `redraw` runs after a change made elsewhere; panels sharing a `key` keep their scroll position. */
  show(title: string, kids: import('./dom').Kid[], redraw?: () => void, key?: string): void;
  close(): void;
  toast(text: string, label?: string, fn?: () => unknown, ms?: number): void;
  undoToast(text: string): void;
  /** Runs an undo or redo and redraws the open panel. */
  step(f: () => void): void;
  refresh(): void;
  render(): void;
  fit(): void;
  centre(id: string): void;
  middle(visible?: boolean): Spot;
  /** Shows a block on the map; `jump` also opens its card. */
  go(id: string): void;
  jump(id: string): void;
  nameOf(id: string): string;
  pathOf(b: Block): string;
  editBlock(id: string, focus?: boolean): void;
  editLink(id: string): void;
  createAt(p: Spot, from?: string): void;
  addLink(b: Content, from: string, to: string): string;
  startLink(id: string): void;
  removeBlock(id: string): void;
  enter(id: string | null): void;
  opened(): void;
  boardsSheet(): void;
  clip(text: string, box?: HTMLTextAreaElement): Promise<void>;
  /** True only if the file was handed over. */
  download(ext: string, data: string | null | Blob | Promise<Blob | null>, name?: string): Promise<boolean>;
  foldAll(open: boolean): void;
  tidy(): void;
  /** Everything to switch off while a full-screen view is open. */
  behind: HTMLElement[];
}
