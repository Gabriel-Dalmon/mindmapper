// Boards in files, as the commands use them.
import {
  fileText,
  find,
  HERE,
  isBackup,
  isLoose,
  lookOf,
  low,
  plainText,
  readBoard,
  readProject,
  type Block,
  type Board,
  type Parsed,
} from '@mindmapper/format';

/** What went wrong, in words for whoever typed the command. */
export class Stop extends Error {}
/** Everything outside: files by name ('-' is what is piped in), and what is printed. */
export interface World {
  read(name: string): string;
  write(name: string, text: string): void;
  print(text: string): void;
  /** Says what was done, apart from a board that is piped out. */
  tell(text: string): void;
}
export interface Opened {
  name: string;
  text: string;
  board: Board;
  parsed: Parsed;
  /** Whether it says where its blocks stand. One that does not is not given positions. */
  placed: boolean;
}
export function openBoard(world: World, name: string): Opened {
  const text = plainText(world.read(name)),
    parsed = readBoard(text);
  if (!parsed) {
    if (isBackup(text))
      throw new Stop(`${name} is a backup of several boards. Export one board, or keep it in a file.`);
    if (readProject(text)) throw new Stop(`${name} holds a whole project. Export one of its boards instead.`);
    throw new Stop(`There is no board in ${name}.`);
  }
  const { given, hasStructure: _, isPart: __, ...content } = parsed;
  return {
    name,
    text,
    parsed,
    board: { ...content, id: HERE, updated: 0 },
    placed:
      [...given.values()].some((g) => g.pos || g.size || g.color) ||
      content.blocks.some((b) => b.look || b.border || b.shape) ||
      content.links.some((l) => isLoose(l) || Object.keys(lookOf(l)).length),
  };
}
const isJSON = (text: string) => text.trimStart().startsWith('{'),
  written = ({ board, text, placed }: Opened) => fileText(board, isJSON(text) ? 'a.json' : 'a.md', { layout: placed }),
  wordsIn = (text: string) => text.toLowerCase().match(/\p{L}{2,}/gu) ?? [];
/** Any text can be read as an outline, so this finds the first line that would not come back when it is written. */
function lostFrom(file: Opened) {
  if (isJSON(file.text)) return null;
  const kept = new Set(wordsIn(written(file))),
    // headings, defaults, and what is worked out again each time
    own = /^\s*(#{2,} (blocks|links|relations|connections|inbox)\b|<!--.*-->\s*$|= |=> |(structure|detail): )/i;
  return (
    file.text
      .split('\n')
      .find((l) => !own.test(l) && wordsIn(l.replace('{plain}', '')).some((w) => !kept.has(w)))
      ?.trim() ?? null
  );
}
/** The same, for a command that writes it back. */
export function openToChange(world: World, name: string) {
  const file = openBoard(world, name);
  if (file.parsed.isPart) throw new Stop(`${name} holds only a part of a board, so it can be merged but not changed.`);
  const lost = lostFrom(file);
  if (lost) throw new Stop(`${name} was not changed, because it holds more than a board. This would be lost: ${lost}`);
  return file;
}
/** In the format it is in already, whatever it is called. False when nothing changed. */
export function saveBoard(world: World, file: Opened) {
  const { name, text } = file;
  const now = written(file);
  if (now === text && name !== '-') return false;
  world.write(name, now);
  return now !== text;
}
/** A block by its id, or by its title when no other has the same. */
export function blockOf(board: Board, said: string): Block {
  const by = find(board, said) ?? find(board, said.replace(/^\[(.*)\]$/, '$1'));
  if (by) return by;
  const all = board.blocks.filter((b) => low(b.title) === low(said));
  if (all.length === 1) return all[0];
  throw new Stop(
    all.length
      ? `Several blocks are called "${said}". Use an id: ${all.map((b) => b.id).join(', ')}.`
      : `There is no block "${said}". "mindmapper show" lists them with their ids.`,
  );
}
