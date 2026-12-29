// A board as it is drawn.
import type { Block, Box, Dot, Link, LookName, Point, Ref, Spot } from '@mindmapper/format';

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
  /** What a live list shows, and where it starts. Lines without a ref head a group or say how many more there are. */
  listed?: { y: number; lines: (Spot & { text: string; ref?: Ref; head?: true })[] };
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
