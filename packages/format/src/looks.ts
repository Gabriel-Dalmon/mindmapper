// How a card looks: said by the block itself, else by the board for its kind, else by the project. Every block is the same
// kind of thing underneath; a look only changes how it is drawn.
import type { Field, KindPattern, LookName, Theme } from './types.ts';

export const LOOKS: [LookName, string][] = [
  ['card', 'Card'],
  ['portrait', 'Portrait'],
  ['label', 'Label'],
];
export const isLook = (v: unknown): v is LookName => LOOKS.some(([k]) => k === v);
export const kindKey = (kind: unknown) =>
  (typeof kind === 'string' ? kind : '').replace(/[()]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** What the app itself suggests for a kind, the first time a board uses it. From then on it is the board's to change. */
const FIRST: Record<string, Omit<KindPattern, 'name'> | undefined> = {
  person: { fields: ['born', 'died'], look: 'portrait' },
  character: { fields: [], look: 'portrait' },
};
export const firstPattern = (kind: string): KindPattern | undefined => {
  const p = Object.hasOwn(FIRST, kindKey(kind)) ? FIRST[kindKey(kind)] : undefined;
  return p && { ...structuredClone(p), name: kind.trim() };
};

/** The theme of a board's project. projects.ts fills this in, because layout may not read storage itself. */
let ofProject: (id: string) => Theme | undefined = () => undefined;
export const readProjectThemes = (fn: typeof ofProject) => void (ofProject = fn);
export const themeOfProject = (id: string) => ofProject(id);

/** The look of each kind on a board. */
export function kindLooks(board: Theme & { id?: string }): (kind: string) => LookName {
  const by = new Map<string, LookName>();
  for (const p of [...((board.id && ofProject(board.id)?.kinds) || []), ...(board.kinds ?? [])])
    if (p.look) by.set(kindKey(p.name), p.look);
  return (kind) => (by.size && by.get(kindKey(kind))) || 'card';
}

/** Which kinds are written on their cards. */
export function kindTags(board: Theme & { id?: string }): (kind: string) => boolean {
  const by = new Map<string, boolean>();
  for (const p of [...((board.id && ofProject(board.id)?.kinds) || []), ...(board.kinds ?? [])])
    if (p.tag !== undefined) by.set(kindKey(p.name), p.tag);
  return (kind) => (by.size > 0 && by.get(kindKey(kind))) || false;
}

export const BORN = /^(born|birth|birth ?date|date of birth|né|née|naissance)$/i,
  DIED = /^(died|death|death ?date|date of death|mort|morte|décès|décédée?)$/i;
export const isLife = (f: Field) => BORN.test(f.name) || DIED.test(f.name);
/** "1820 – 1890" from the fields that hold the dates of a life, or ''. A full date is shortened to its year. */
export function lifeOf(fields: Field[]) {
  const at = (is: RegExp) => {
      const v = fields.find((f) => is.test(f.name))?.value.trim() ?? '';
      return (/^\d{1,4}[-/. ]\d{1,2}[-/. ]\d{1,4}$/.test(v) && v.match(/\d{4}/)?.[0]) || v;
    },
    [from, to] = [at(BORN), at(DIED)];
  return from || to ? `${from} – ${to}`.trim() : '';
}
