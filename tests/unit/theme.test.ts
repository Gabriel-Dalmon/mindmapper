import { dump, remove } from '../../src/core/storage';
import { beforeEach, describe, expect, test } from 'vitest';
import { clean } from '../../src/core/clean';
import { parse, toMarkdown } from '../../src/core/markdown';
import { part } from '../../src/core/part';
import { toJSON } from '../../src/core/json';
import { styleKind, styleLink } from '../../src/core/kinds';
import { layout } from '../../src/core/layout';
import { apply, compare } from '../../src/core/merge';
import {
  createProject,
  moveBoard,
  patterns,
  project,
  projectOf,
  saveProject,
  withPatterns,
} from '../../src/core/projects';
import { quickAdd } from '../../src/core/quickadd';
import * as store from '../../src/core/store';
import { addTheme, flat, freeKind, freeLabel, readTheme, rulesOf, themed, themeText } from '../../src/core/theme';
import type { Board, Loose } from '../../src/core/types';

const THEME = {
  kinds: [{ name: 'person', fields: ['born'], color: 'lilac', linked: true as const, look: 'portrait' as const }],
  linkStyles: [{ name: 'road', color: '#aa8855', width: 18, line: 'dashed' as const }],
};
const MAP: Loose = {
  name: 'Map',
  blocks: [
    { id: 'a', title: 'Ada', kind: 'Person', color: 'coral', x: 0, y: 0 },
    { id: 'b', title: 'Ben', kind: 'person', color: 'blue', ownColor: true, x: 300, y: 0 },
    { id: 'c', title: 'Inn', kind: 'place', color: 'green', x: 600, y: 0 },
  ],
  links: [
    { from: 'a', to: 'b', dir: '--', label: 'Road' },
    { from: 'b', to: 'c', dir: '--', label: 'road', color: 'plain', line: 'solid' },
    { from: 'a', to: 'c', dir: '->', label: 'knows' },
  ],
};
const make = (more: Loose = {}): Board => ({
  ...store.prepare(clean(JSON.parse(JSON.stringify({ ...MAP, ...THEME, ...more })))),
  id: 'map',
  updated: 1,
});
const colors = (b: Board) => themed(b).blocks.map((x) => x.color),
  lines = (b: Board) => themed(b).links.map(({ color, width, line }) => ({ color, width, line }));
beforeEach(() => {
  for (const { id } of dump('blockplan.')) remove('blockplan.' + id);
});

describe('Drawing by a theme', () => {
  test('goes by kind and label, and never over what one block or link says', () => {
    const b = make();
    expect(colors(b)).toEqual(['lilac', 'blue', 'green']);
    expect(lines(b)).toEqual([
      { color: '#aa8855', width: 18, line: 'dashed' },
      { color: undefined, width: 18, line: undefined },
      { color: undefined, width: undefined, line: undefined },
    ]);
    expect(b.blocks[0].color).toBe('coral'); // its own is still there for when the theme goes
    expect(themed(b).blocks[0]).toBe(themed(b).blocks[0]);
    expect(themed(b).links[2]).toBe(b.links[2]);
  });
  test('a board without one stays the very same', () => {
    const b = make({ kinds: [{ name: 'person', fields: [], color: 'lilac' }], linkStyles: [], links: [] });
    expect(themed(b)).toBe(b); // that colour is only what new ones start with, as it always was
  });
  test('the board goes before its project, one thing at a time', () => {
    store.create({ ...MAP, linkStyles: [{ name: 'road', width: 7 }] }, 'map');
    const p = project(createProject('Saga', ['map']))!;
    saveProject({ ...p, ...THEME });
    const b = () => store.S.board;
    expect(colors(b())).toEqual(['lilac', 'blue', 'green']);
    expect(lines(b())[0]).toEqual({ color: '#aa8855', width: 7, line: 'dashed' });
    store.change((x) => styleKind(x, 'person', { color: 'yellow' }));
    expect(rulesOf(b()).color('PERSON')).toBe('yellow');
    expect(rulesOf(b()).look('person')).toBe('portrait');
    expect(patterns(b()).kinds).toMatchObject([{ color: 'yellow', linked: true, look: 'portrait', fields: ['born'] }]);
    expect(patterns(b()).linkStyles).toEqual([{ name: 'road', color: '#aa8855', width: 7, line: 'dashed' }]);
  });
  test('leaving a project keeps the look, and joining one does not restyle its boards', () => {
    store.create(MAP, 'map');
    const id = createProject('Saga', ['map'])!;
    saveProject({ ...project(id)!, ...THEME });
    moveBoard('map', null);
    expect(colors(store.S.board)).toEqual(['lilac', 'blue', 'green']);
    expect(lines(store.S.board)[0].width).toBe(18);
    const other = createProject('Other')!;
    moveBoard('map', other);
    expect(projectOf('map')!.kinds).toEqual([{ name: 'person', fields: ['born'] }]);
    expect(projectOf('map')).not.toHaveProperty('linkStyles');
  });
  test('blocks and links can be made to follow again', () => {
    const b = make();
    freeKind(b, 'PERSON');
    freeLabel(b, 'road');
    expect(colors(b)).toEqual(['lilac', 'lilac', 'green']);
    expect(lines(b)[1]).toEqual(lines(b)[0]);
  });
  test('a colour typed with a new block is its own', () => {
    store.create({ name: 'New', ...THEME });
    quickAdd('- Cy (person) {green}\n- Di (person)', { root: null, into: null, centre: { x: 0, y: 0 } });
    expect(colors(store.S.board)).toEqual(['green', 'lilac']);
  });
});

describe('Changing it', () => {
  test('is repaired instead of trusted, and goes when it says nothing', () => {
    const b = make({
      kinds: [
        { name: 'x', linked: true },
        { name: 'y', color: 'red', linked: 1 },
      ],
      linkStyles: [
        null,
        4,
        { name: '' },
        { name: 'a', color: 'url(x)' },
        { name: ' b  c ', width: 7 },
        { name: 'B C', width: 1 },
      ],
    });
    expect(b).not.toHaveProperty('kinds');
    expect(b.linkStyles).toEqual([{ name: 'b c', width: 7 }]);
    styleLink(b, 'B c', { width: undefined });
    expect(b).not.toHaveProperty('linkStyles');
    styleKind(b, 'room', { color: 'blue' });
    styleKind(b, 'Room', { color: undefined });
    expect(b).not.toHaveProperty('kinds');
  });
  test('another theme is added to it', () => {
    const t = readTheme('```json\n' + themeText('Saga', THEME) + '\n```')!;
    expect(t).toEqual({ name: 'Saga', ...THEME });
    expect(readTheme(toJSON(make()))).toBeNull();
    expect(readTheme('nonsense')).toBeNull();
    const b = make({
      kinds: [
        { name: 'Person', fields: ['age'] },
        { name: 'place', fields: ['size'] },
      ],
      linkStyles: [],
    });
    addTheme(b, { kinds: [{ name: 'person', fields: [], color: 'blue', linked: true }], linkStyles: THEME.linkStyles });
    expect(b.kinds).toEqual([
      { name: 'person', fields: ['age'], color: 'blue', linked: true },
      { name: 'place', fields: ['size'] },
    ]);
    expect(b.linkStyles).toEqual(THEME.linkStyles);
  });
});

describe('Exporting', () => {
  test('with the theme and the layout, everything comes back', () => {
    const b = make();
    for (const text of [toMarkdown(b, { layout: true }), toJSON(b)]) {
      const got = parse(text);
      expect({ kinds: got.kinds, linkStyles: got.linkStyles }).toEqual(THEME);
      expect(colors({ ...got, id: 'x', updated: 1 })).toEqual(['lilac', 'blue', 'green']);
      expect(got.links).toEqual(b.links);
      expect(compare(b, got).items).toEqual([]);
    }
  });
  test('without the theme, the layout spells it out for each', () => {
    const b = make();
    for (const text of [toMarkdown(b, { layout: true, theme: false }), toJSON(b, { theme: false })]) {
      expect(text).not.toMatch(/linked|all lilac|linkStyles|Links called/);
      const got = parse(text);
      expect(got.blocks.map((x) => x.color)).toEqual(['lilac', 'blue', 'green']);
      expect(got.blocks[0].look).toBe('portrait');
      expect(got.links[0]).toMatchObject({ color: '#aa8855', width: 18, line: 'dashed' });
      expect(got.kinds).toEqual([{ name: 'person', fields: ['born'] }]);
      expect(compare(b, got).items).toEqual([]); // nothing looks different, so nothing to review
    }
  });
  test('the theme goes along without the layout too, or not at all', () => {
    const b = make();
    expect(toMarkdown(b, { theme: true })).toContain(
      'Fields of person: born {all lilac} [portrait]\nLinks called road: #aa8855 18 dashed\n',
    );
    expect(toMarkdown(b, { theme: true })).not.toContain('@0,0');
    expect(parse(toMarkdown(b, { theme: true }))).toMatchObject(THEME);
    expect(toMarkdown(b) + toJSON(b, { layout: false })).not.toMatch(/lilac|18|dashed/);
    expect(part(b, 'c')).toMatchObject({ kinds: [], linkStyles: [] });
  });
  test('a project’s theme goes along with its board, and out of it when left out', () => {
    store.create(MAP, 'map');
    const id = createProject('Saga', ['map'])!;
    saveProject({ ...project(id)!, ...THEME });
    const b = withPatterns(store.S.board);
    expect(parse(toJSON(b))).toMatchObject(THEME);
    expect(parse(toJSON(b, { theme: false })).blocks[0].color).toBe('lilac');
    expect(flat(b)).not.toHaveProperty('linkStyles');
  });
  test('names with odd signs come back', () => {
    const b = make({ linkStyles: [{ name: 'a: b\\ in x', width: 7 }] });
    expect(parse(toMarkdown(b, { theme: true })).linkStyles).toEqual(b.linkStyles);
  });
  test('a changed theme is reviewed and applied', () => {
    const b = make(),
      p = compare(b, parse(toMarkdown(b, { theme: true }).replace(' 18 ', ' 7 ').replace('all lilac', 'all blue')));
    expect(p.items.map((i) => [i.group, i.title])).toEqual([
      ['changed', 'Fields of person'],
      ['changed', 'Links called road'],
    ]);
    apply(b, p);
    expect(colors(b)[0]).toBe('blue');
    expect(lines(b)[0].width).toBe(7);
  });
});

describe('Borders and kinds on cards', () => {
  const border = { width: 4, color: '#aa8855', line: 'dashed' as const },
    town = { name: 'town', fields: [], border, tag: true },
    b = {
      ...clean({
        kinds: [town],
        blocks: [
          { id: 'a', title: 'A', kind: 'town', x: 0, y: 0 },
          { id: 'c', title: 'C', kind: 'town', x: 0, y: 100, border: { width: 0 } },
          { id: 'd', title: 'D', kind: 'sea', x: 0, y: 200, border: { width: 2, line: 'solid', color: 'plain' } },
        ],
      }),
      id: 'x',
      updated: 1,
    };
  test('come from the kind unless a block says otherwise, even that it has none', () => {
    expect(themed(b).blocks.map((x) => x.border)).toEqual([border, undefined, { width: 2 }]);
    expect(themed(b).blocks[1]).not.toHaveProperty('border');
    expect(themed(b).blocks[0]).toBe(themed(b).blocks[0]); // or every card would be drawn again
    const map = layout(b);
    expect(['a', 'd'].map((id) => map.get(id)!.kind)).toEqual([['town'], []]);
    freeKind(b, 'sea');
    expect(b.blocks[2]).not.toHaveProperty('border');
  });
  test('come back from JSON and Markdown, and a project’s can be hidden on one board', () => {
    for (const text of [toJSON(b), toMarkdown(b, { layout: true })]) {
      expect(parse(text).kinds).toEqual([town]);
      expect(parse(text).blocks.map((x) => x.border)).toEqual([undefined, { width: 0 }, undefined]);
    }
    const p = { ...b, kinds: [{ name: 'town', fields: [], tag: false }] };
    expect(parse(toMarkdown(p, { layout: true })).kinds).toEqual(p.kinds);
    expect(layout(p).get('a')!.kind).toEqual([]);
  });
  test('are part of an update', () => {
    const next = parse(toJSON(b).replace('"width": 0', '"width": 6'));
    const plan = compare(b, next);
    expect(plan.items.map((i) => [i.title, i.sub])).toEqual([['C', 'border']]);
  });
});
