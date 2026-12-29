// A theme says how kinds of blocks and labels of links look. A project has one and a board may have its own, which wins.
// Nothing is copied into blocks and links: they are drawn by the theme until they say otherwise themselves.
import { cleanKinds, cleanLinkStyles, patternOf, setPattern, styleOf, styleLink } from './kinds.ts';
import { kindKey, themeOfProject } from './looks.ts';
import { sameBorder } from './border.ts';
import { STYLE_KEYS, USUAL } from './links.ts';
import type { Block, Board, Border, Content, Link, LinkStyle, Loose, LookName, Theme } from './types.ts';

type Themed = Theme & { id?: string };
export interface Rules {
  /** Undefined where the theme says nothing. */
  color(kind: string): string | undefined;
  look(kind: string): LookName | undefined;
  border(kind: string): Border | undefined;
  /** Whether cards say their kind. */
  tag(kind: string): boolean | undefined;
  link(label: string): Partial<LinkStyle>;
}
/** What holds on a board: its own theme over that of its project. */
export function rulesOf(board: Themed): Rules {
  const colors = new Map<string, string>(),
    looks = new Map<string, LookName>(),
    borders = new Map<string, Border>(),
    tags = new Map<string, boolean>(),
    links = new Map<string, Partial<LinkStyle>>();
  for (const t of [board.id ? themeOfProject(board.id) : undefined, board]) {
    for (const p of t?.kinds ?? []) {
      if (p.linked && p.color) colors.set(kindKey(p.name), p.color);
      if (p.look) looks.set(kindKey(p.name), p.look);
      if (p.border) borders.set(kindKey(p.name), p.border);
      if (p.tag !== undefined) tags.set(kindKey(p.name), p.tag);
    }
    for (const s of t?.linkStyles ?? []) links.set(kindKey(s.name), { ...links.get(kindKey(s.name)), ...s });
  }
  return {
    color: (kind) => (colors.size ? colors.get(kindKey(kind)) : undefined),
    look: (kind) => (looks.size ? looks.get(kindKey(kind)) : undefined),
    border: (kind) => (borders.size ? borders.get(kindKey(kind)) : undefined),
    tag: (kind) => (tags.size ? tags.get(kindKey(kind)) : undefined),
    link: (label) => (links.size && links.get(kindKey(label))) || {},
  };
}
/** Whether a block takes its colour from the theme. */
export const follows = (rules: Rules, b: Block) => !b.ownColor && rules.color(b.kind) !== undefined;

/** What a link is drawn with. Undefined is as usual. */
export function linkLook(rules: Rules, l: Link): Pick<Link, 'color' | 'width' | 'line'> {
  const s = rules.link(l.label),
    color = l.color ?? s.color,
    width = l.width ?? s.width,
    line = l.line ?? s.line;
  return {
    color: color === 'plain' ? undefined : color,
    width: width === USUAL ? undefined : width,
    line: line === 'solid' ? undefined : line,
  };
}
const blocks = new WeakMap<Block, Block>(),
  links = new WeakMap<Link, Link>();
/** The board with every colour and line as it is drawn. The same block or link gives the same copy, so only what changed is drawn again. */
export function themed<T extends Content>(board: T): T {
  const rules = rulesOf(board);
  let same = true;
  const paint = (b: Block) => {
    const color = (!b.ownColor && rules.color(b.kind)) || b.color,
      says = b.border ?? rules.border(b.kind),
      border = says?.width ? says : undefined;
    if (color === b.color && border === b.border) return b;
    same = false;
    const old = blocks.get(b);
    if (old?.color === color && sameBorder(old.border, border)) return old;
    const it: Block = { ...b, color, border };
    if (!border) delete it.border;
    blocks.set(b, it);
    return it;
  };
  const line = (l: Link) => {
    const look = linkLook(rules, l);
    if (STYLE_KEYS.every((k) => look[k] === l[k])) return l;
    same = false;
    const old = links.get(l);
    if (old && STYLE_KEYS.every((k) => look[k] === old[k])) return old;
    const it: Link = { ...l, ...look };
    for (const k of STYLE_KEYS) if (it[k] === undefined) delete it[k];
    links.set(l, it);
    return it;
  };
  const drawn = { ...board, blocks: board.blocks.map(paint), links: board.links.map(line) };
  return same ? board : drawn;
}
/** The board with its theme worked into every block and link, for a text that goes without the theme. */
export function flat<T extends Content>(board: T): T {
  const rules = rulesOf(board),
    it = { ...themed(board) };
  it.blocks = it.blocks.map((b) => {
    const look = b.look ?? rules.look(b.kind),
      { look: _, ...rest } = b;
    return look && look !== 'card' ? { ...rest, look } : rest;
  });
  const kinds = it.kinds?.filter((p) => p.fields.length).map(({ name, fields }) => ({ name, fields }));
  delete it.linkStyles;
  if (kinds?.length) it.kinds = kinds;
  else delete it.kinds;
  return it;
}

/* A theme on its own */
const FORMAT = 'mindmapper-theme';
export const themeOf = ({ kinds, linkStyles }: Theme): Theme => ({
  ...(kinds?.length ? { kinds } : {}),
  ...(linkStyles?.length ? { linkStyles } : {}),
});
export const isEmpty = (t: Theme) => !t.kinds?.length && !t.linkStyles?.length;
export const cleanTheme = (raw: Loose | null | undefined): Theme =>
  themeOf({ kinds: cleanKinds(raw?.kinds), linkStyles: cleanLinkStyles(raw?.linkStyles) });
export interface NamedTheme extends Theme {
  name: string;
}
export const themeText = (name: string, t: Theme) =>
  JSON.stringify(
    {
      format: FORMAT,
      version: 1,
      about:
        'how blocks and links look. kinds: by the kind of a block, with its colour, look, border, whether cards show the kind (tag), and the fields a new one starts with. linkStyles: by the label of a link.',
      name,
      ...themeOf(t),
    },
    null,
    2,
  ) + '\n';
/** Null for anything that is not a theme. */
export function readTheme(text: string): NamedTheme | null {
  try {
    const raw = JSON.parse(text.trim().replace(/^```\w*\s*|\s*```$/g, '')) as Loose;
    if (raw?.format !== FORMAT) return null;
    return { name: typeof raw.name === 'string' ? raw.name.trim() : '', ...cleanTheme(raw) };
  } catch {
    return null;
  }
}
/** Works one theme into another. What both speak of becomes as in `from`; the rest stays. */
export function addTheme(to: Theme, from: Theme) {
  for (const p of from.kinds ?? []) {
    const old = patternOf(to, p.name);
    setPattern(to, { ...old, ...p, fields: p.fields.length ? p.fields : (old?.fields ?? []) });
  }
  for (const s of from.linkStyles ?? []) styleLink(to, s.name, { ...styleOf(to, s.name), ...s });
}

/** A block that says something itself of how it looks. */
export const ownLook = (b: Block) => !!(b.ownColor || b.look || b.border);
export function follow(b: Block) {
  delete b.ownColor;
  delete b.look;
  delete b.border;
}
/** How many blocks of a kind, or links of a label, there are, and how many look their own way. */
export function countKind(boards: Board[], kind: string) {
  const all = boards.flatMap((b) => b.blocks).filter((b) => kindKey(b.kind) === kindKey(kind));
  return { all: all.length, own: all.filter(ownLook).length };
}
export const hasOwn = (l: Link) => STYLE_KEYS.some((k) => l[k] !== undefined);
export function countLabel(boards: Board[], label: string) {
  const all = boards.flatMap((b) => b.links).filter((l) => kindKey(l.label) === kindKey(label));
  return { all: all.length, own: all.filter(hasOwn).length };
}
/** Makes every block of a kind on a board look as the theme says. */
export function freeKind(board: Pick<Content, 'blocks'>, kind: string) {
  for (const b of board.blocks) if (kindKey(b.kind) === kindKey(kind)) follow(b);
}
export function freeLabel(board: Pick<Content, 'links'>, label: string) {
  for (const l of board.links) if (kindKey(l.label) === kindKey(label)) for (const k of STYLE_KEYS) delete l[k];
}
