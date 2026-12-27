// The data every module shares. A board is stored as JSON in exactly this shape.
export type Direction = '->' | '<->' | '--';
export type Detail = 'names' | 'summary' | 'full';
export type Structure = 'free' | 'tree' | 'flow' | 'states';

export interface Field {
  name: string;
  value: string;
}
/** Points to another board, or to one block on any board. Not a Link: those join blocks on one canvas. */
export interface Ref {
  board: string;
  block?: string;
  /** What it was called when it was made, for when the target cannot be found. */
  title: string;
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
  /** Left out when there are none. */
  refs?: Ref[];
}
export interface Link {
  id: string;
  from: string;
  to: string;
  dir: Direction;
  label: string;
}
/** What new blocks of a kind start with. */
export interface KindPattern {
  name: string;
  fields: string[];
  color?: string;
}
/** What a board says, without its place in storage. */
export interface Content {
  name: string;
  structure: Structure;
  detail: Detail;
  blocks: Block[];
  links: Link[];
  inbox: string[];
  /** Left out when there are none. */
  kinds?: KindPattern[];
}
export interface Board extends Content {
  id: string;
  updated: number;
}
/** Boards that belong together, with where each stands on the project's map. */
export interface Project {
  id: string;
  name: string;
  updated: number;
  boards: { id: string; x?: number; y?: number }[];
  /** What new blocks of a kind start with on every board in it. */
  kinds?: KindPattern[];
}
/** A link that leaves an exported part: `other` is the end outside it. */
export interface OutsideLink extends Link {
  other: string;
  title: string;
}
export interface Part extends Content {
  id?: string;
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
