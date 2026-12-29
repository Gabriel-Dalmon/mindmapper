import {
  become,
  clean,
  fileText,
  mergeBoards,
  must,
  oval,
  readBoard,
  type Board,
  type Loose,
} from '@mindmapper/format';
import { describe, expect, test } from 'vitest';

const board = (raw: Loose): Board => ({ ...clean(raw), id: 'x', updated: 1 }),
  text = (b: Board) => fileText(b, 'a.md', { pictures: true }),
  /** As a file gives it, which is how the app hands boards over. */
  read = (b: Board): Board => {
    const it = board({});
    become(it, readBoard(text(b))!, true);
    return it;
  };
const BASE = read(
  board({
    name: 'Vale',
    inbox: ['One', 'Two'],
    kinds: [{ name: 'place', fields: ['ruler'], color: 'blue' }],
    blocks: [
      { id: 'a', title: 'Mill', kind: 'place', x: 0, y: 0, note: 'Old', fields: [{ name: 'ruler', value: 'Ann' }, { name: 'size', value: '4' }] }, // prettier-ignore
      { id: 'b', title: 'Keep', x: 0, y: 200, color: 'coral', w: 200, picture: 'abcdefgh1234' },
      { id: 'c', title: 'Cellar', parent: 'b', x: 0, y: 0, detail: 'Secret' },
      { id: 'd', title: 'Lake', x: 400, y: 0, shape: oval(), w: 200, h: 100 },
    ],
    links: [
      { from: 'a', to: 'b', dir: '->', label: 'road' },
      { from: 'b', to: 'd', dir: '--', label: '' },
    ],
  }),
);
const edit = (fn: (b: Board) => void) => {
    const b = structuredClone(BASE);
    fn(b);
    return read(b);
  },
  merge = (here: Board, there: Board, theirs?: string[]) => mergeBoards(BASE, here, there, new Set(theirs)),
  titles = (b: Board) => b.blocks.map((x) => x.title);

/** With its links, as the app does. */
const drop = (b: Board, ...ids: string[]) => {
  b.blocks = b.blocks.filter((x) => !ids.includes(x.id));
  b.links = b.links.filter((l) => !ids.includes(l.from) && !ids.includes(l.to));
};
/** One change each, none of which has to do with another. */
const EDITS: [string, (b: Board) => void][] = [
  ['name', (b) => (b.name = 'Dale')],
  ['structure', (b) => (b.structure = 'tree')],
  ['title', (b) => (must(b, 'a').title = 'Water mill')],
  ['note', (b) => (must(b, 'a').note = 'New\nlines')],
  ['no field', (b) => must(b, 'a').fields.pop()],
  ['field', (b) => (must(b, 'a').fields[0].value = 'Bea')],
  ['new field', (b) => must(b, 'b').fields.push({ name: 'age', value: '900' })],
  ['no colour', (b) => (must(b, 'b').color = 'plain')],
  ['no size', (b) => delete must(b, 'b').w],
  ['no picture', (b) => delete must(b, 'b').picture],
  ['border', (b) => (must(b, 'b').border = { width: 3 })],
  ['no secret', (b) => (must(b, 'c').detail = '')],
  ['moved out', (b) => Object.assign(must(b, 'c'), { parent: null, x: 700, y: 0 })],
  ['moved', (b) => (must(b, 'a').x = 50)],
  ['no shape', (b) => delete must(b, 'd').shape],
  ['label', (b) => (b.links[0].label = 'path')],
  ['look of a link', (b) => (b.links[1].width = 5)],
  ['new link', (b) => b.links.push({ id: 'l9', from: 'd', to: 'a', dir: '->', label: '' })],
  ['idea', (b) => b.inbox.push('Three')],
  ['no idea', (b) => b.inbox.shift()],
  ['kind', (b) => (b.kinds![0].color = 'lilac')],
  ['ref', (b) => (must(b, 'd').refs = [{ board: 'other', title: 'Other' }])],
];
describe('two versions of a board', () => {
  test('what only one side changed is taken, whichever side it is', () => {
    for (const [name, fn] of EDITS) {
      const now = edit(fn);
      expect(text(now), name).not.toBe(text(BASE));
      for (const got of [merge(now, BASE), merge(BASE, now)]) {
        expect(got.clashes, name).toEqual([]);
        expect(text(got.board), name).toBe(text(now));
      }
    }
  });
  test('any two changes to different things both hold, and both devices end up the same', () => {
    for (const [i, [one, f]] of EDITS.entries())
      for (const [two, g] of EDITS.slice(i + 1)) {
        const both = edit((b) => (f(b), g(b))),
          [a, b] = [merge(edit(f), edit(g)), merge(edit(g), edit(f))];
        expect([...a.clashes, ...b.clashes], `${one}, ${two}`).toEqual([]);
        // the order of links and fields is the other side's
        const lines = (x: Board) => text(x).split('\n').sort();
        expect(lines(a.board), `${one}, ${two}`).toEqual(lines(both));
        expect(lines(b.board), `${two}, ${one}`).toEqual(lines(both));
      }
  });
  test('the same change on both sides is no clash', () => {
    for (const [name, f] of EDITS) {
      const got = merge(edit(f), edit(f));
      expect(got.clashes, name).toEqual([]);
      expect(text(got.board), name).toBe(text(edit(f)));
    }
  });
  test('where both changed the same thing someone chooses, and the rest is merged all the same', () => {
    const here = edit((b) => ((must(b, 'a').note = 'Here'), (must(b, 'a').fields[0].value = 'Bea'), (b.name = 'Dale'))),
      there = edit((b) => ((must(b, 'a').note = 'There'), (must(b, 'a').fields[0].value = 'Cid'), (must(b, 'b').color = 'green'))), // prettier-ignore
      got = merge(here, there);
    expect(got.clashes).toEqual([
      { key: 'a note', title: 'Mill', what: 'Note', here: 'Here', there: 'There' },
      { key: 'a field ruler', title: 'Mill', what: 'ruler', here: 'Bea', there: 'Cid' },
    ]);
    const { board: it } = merge(here, there, ['a note']);
    expect(must(it, 'a')).toMatchObject({ note: 'There', fields: [{ value: 'Bea' }, { value: '4' }] });
    expect([it.name, must(it, 'b').color]).toEqual(['Dale', 'green']);
  });
  test('a block deleted on one side and changed on the other is asked about; only moved, it goes', () => {
    const gone = edit((b) => drop(b, 'a')),
      changed = edit((b) => (must(b, 'a').note = 'New')),
      moved = edit((b) => (must(b, 'a').x = 90));
    const { board: it, clashes } = merge(gone, moved);
    expect([clashes.length, it.blocks.length, it.links.length]).toEqual([0, 3, 1]);
    expect(merge(changed, gone).clashes).toMatchObject([{ key: 'a gone', here: 'Changed', there: 'Deleted' }]);
    expect(titles(merge(changed, gone).board)).toContain('Mill');
    expect(titles(merge(changed, gone, ['a gone']).board)).not.toContain('Mill');
    expect(titles(merge(gone, changed).board)).not.toContain('Mill');
    expect(titles(merge(gone, changed, ['a gone']).board)).toContain('Mill');
  });
  test('a new block outlives the one it was put in', () => {
    const gone = edit((b) => drop(b, 'b', 'c')),
      more = edit((b) => b.blocks.push({ ...must(b, 'c'), id: 'n', title: 'New', parent: 'c' }));
    for (const got of [merge(gone, more), merge(more, gone)]) {
      expect(must(got.board, 'n').parent).toBeNull();
      expect(titles(got.board).sort()).toEqual(['Lake', 'Mill', 'New']);
    }
  });
  test('two new blocks with the same id stay two, with what belongs to each', () => {
    const add = (title: string) =>
        edit((b) => {
          b.blocks.push({ ...must(b, 'c'), id: 'b5', title, parent: null });
          b.links.push({ id: 'l9', from: 'a', to: 'b5', dir: '->', label: title });
          must(b, 'd').refs = [{ board: 'x', block: 'b5', title }];
        }),
      { board: it, renamed, moved } = merge(add('Tower'), add('Well'));
    const id = renamed.get('b5')!;
    expect([must(it, 'b5').title, must(it, id).title]).toEqual(['Well', 'Tower']);
    expect(moved).toEqual(['d', id]); // d points to both now
    expect(it.links.filter((l) => l.from === 'a').map((l) => [l.to, l.label])).toEqual(expect.arrayContaining([['b5', 'Well'], [id, 'Tower']])); // prettier-ignore
    expect(
      must(it, 'd')
        .refs!.map((r) => r.block)
        .sort(),
    ).toEqual([id, 'b5'].sort());
  });
  test('blocks put into each other do not make a loop', () => {
    const into = (a: string, b: string) => edit((x) => (must(x, a).parent = b)),
      { board: it } = merge(into('a', 'b'), into('b', 'a'));
    expect(it.blocks.filter((b) => !b.parent)).not.toHaveLength(0);
    expect(readBoard(text(it))!.blocks).toHaveLength(4);
  });
  test('without knowing where they came from nothing counts as deleted, and differences are asked about', () => {
    const got = mergeBoards(
      null,
      edit((b) => (drop(b, 'a'), (must(b, 'd').title = 'Sea'))),
      edit((b) => (b.inbox = ['One', 'Three'])),
    );
    expect(titles(got.board).sort()).toEqual(['Cellar', 'Keep', 'Mill', 'Sea']);
    expect(got.board.inbox.sort()).toEqual(['One', 'Three', 'Two']);
    expect(got.clashes.map((c) => c.key)).toEqual(['d title']);
  });
});
