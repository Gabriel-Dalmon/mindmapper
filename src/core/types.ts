// The data every module shares. A board is stored as JSON in exactly this shape.
export type Direction = '->' | '<->' | '--';
export type Detail = 'names' | 'summary' | 'full';
export type LookName = 'card' | 'portrait' | 'label';
export type LineStyle = 'solid' | 'dashed' | 'dotted';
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
/** One dot of a drawn shape. `in` and `out` pull the line on either side of it, measured from the dot. */
export interface Dot extends Spot {
  in?: Point;
  out?: Point;
  /** The line runs smoothly through it. */
  soft?: true;
}
export interface Border {
  /** In pixels; 0 is none, for a block that goes against its theme. */
  width: number;
  /** As dark as text when left out. */
  color?: string;
  line?: LineStyle;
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
  /** Someone chose that colour for this block, so a theme's colour for its kind does not count here. */
  ownColor?: true;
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
  /** Drawn instead of a card, in thousandths of `w` and `h`. What is inside is placed from the shape's own corner. */
  shape?: Dot[];
  /** Where the shape lies around the contents of its subgraph, once someone has set it. Its height follows from its width. */
  area?: { x: number; y: number; w: number };
  /** Only when it looks other than its kind does. */
  look?: LookName;
  /** Only when it differs from that of its kind. */
  border?: Border;
  /** It shows the blocks this rule finds. See livelist.ts. */
  list?: LiveList;
  /** While walking, one of the ways into the subgraph it is in. Without any, all of what is inside is shown. */
  entrance?: true;
  /** The id of a picture, kept apart from boards. See pictures.ts. */
  picture?: string;
}
/** Where a list looks: in its own block, in the block around it, or on every board of the project. Left out for its board. */
export type ListPlace = 'inside' | 'around' | 'project';
export interface LiveList {
  from?: ListPlace;
  kind?: string;
  /** The field it goes by. Without a `value`, any value will do. */
  field?: string;
  value?: string;
  not?: true;
  /** The field that is shown beside each name. */
  show?: string;
  /** As on the board when left out. */
  sort?: 'name' | 'shown';
}
export interface Link {
  id: string;
  /** Blocks. '' for an end tied to nothing, which then lies at `start` or `end` on the canvas. */
  from: string;
  to: string;
  dir: Direction;
  label: string;
  start?: Spot;
  end?: Spot;
  /** The subgraph it lies in, when neither end is tied to a block. Left out for the board itself. */
  on?: string;
  /** How it looks; each is left out when it is as the theme says, or else as usual. `width` is in pixels. */
  color?: string;
  width?: number;
  line?: LineStyle;
  /** Where it bends, relative to its two ends. See links.ts. */
  via?: Bend[];
  /** Bends are corners, not curves. */
  angled?: true;
}
/** Where a line bends: how far along and to which side. Four more numbers are the pulls into it and out of it, set by hand; all zero is a corner. */
export type Bend = Point | [number, number, number, number, number, number];
/** What a theme says of a kind: what new blocks of it start with, and how they all look. */
export interface KindPattern {
  name: string;
  fields: string[];
  /** The colour a new one starts with or, when `linked`, that of every block of this kind without a colour of its own. */
  color?: string;
  linked?: true;
  /** How every block of this kind looks, unless it says otherwise itself. */
  look?: LookName;
  border?: Border;
  /** Cards say which kind they are. False only against a project that says they do. */
  tag?: boolean;
}
/** How links with this label look, where they do not say otherwise themselves. */
export interface LinkStyle {
  name: string;
  color?: string;
  width?: number;
  line?: LineStyle;
}
/** Each is left out when there are none. */
export interface Theme {
  kinds?: KindPattern[];
  linkStyles?: LinkStyle[];
}
/** What a board says, without its place in storage. */
export interface Content extends Theme {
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
/** Boards that belong together, with where each stands on the project's map. */
export interface Project extends Theme {
  id: string;
  name: string;
  updated: number;
  boards: { id: string; x?: number; y?: number }[];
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
  /** The board it is taken from. */
  source?: Content & { id?: string };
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
  mini: { y: number; h: number; rects: (Box & { color: string; shape?: Dot[] })[] } | null;
  head: number;
  box: boolean;
  corner: '' | 'enter' | 'open' | 'shut';
  open: boolean;
  look: LookName;
  /** Where its picture goes, from its own corner. */
  pic?: Box;
  title: string[];
  /** Where its name starts, and how high each line of it is. */
  titleY: number;
  lh: number;
  kind: string[];
  rows: string[];
  note: string[];
  marks: string[];
  kindY: number;
  rowsY: number;
  noteY: number;
  marksY: number;
  /** What a live list shows, and where it starts. The last line may only say how many more there are. */
  listed?: { y: number; lines: { text: string; ref?: Ref }[] };
  inner: Rect[];
  /** How far it is drawn from where the board has it, and where its contents are measured from. */
  sx: number;
  sy: number;
  ox: number;
  oy: number;
  /** For a shape: its outline, and where its text goes. Both from its own corner. */
  poly?: Point[];
  face?: Box;
}
export type RectMap = Map<string, Rect>;
/** All that `layout` needs to know of a board. */
export type Drawable = Pick<Content, 'blocks' | 'links'> &
  Partial<Pick<Board, 'id' | 'name' | 'kinds' | 'linkStyles' | 'detail' | 'structure'>> & { source?: Drawable };
export interface Edge extends Spot {
  link: Link;
  /** SVG paths: the line, and its arrowheads. */
  d: string;
  tip: string;
  /** The blocks it is seen to join, '' for a loose end. */
  a: string;
  b: string;
  /** The line itself: both ends, and the bends between them. */
  dots: Dot[];
  /** What its bends are measured from. */
  frame: [Point, Point];
}
