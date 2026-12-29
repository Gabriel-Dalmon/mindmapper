import { describe, expect, test } from 'vitest';
import { clean } from '../../src/core/clean';
import { parse, toMarkdown } from '../../src/core/markdown';
import { part } from '../../src/core/part';
import { toBlocksCSV, toLinksCSV } from '../../src/core/csv';
import { toJSON } from '../../src/core/json';
import { toMermaid } from '../../src/core/mermaid';
import { prepare } from '../../src/core/store';
import { TEMPLATES } from '../../src/core/templates';
import type { Content } from '../../src/core/types';

const PLAN = `# Launch
Structure: flow

- [a] Draft (step)
  status: in progress
  owner: Sam
  > First line
  > second line
  >> Only for us
  - [b] Outline (task) {coral}
- [c] Review [subgraph]
  - [d] Checklist

## Links
- a -> c: then
- b -- d: same person
- c <-> a

## Inbox
- Ask about dates
`;
const read = (text: string) => prepare(parse(text));
/** All that a person wrote, without positions. */
const said = (b: Content) => ({
  name: b.name,
  structure: b.structure,
  blocks: b.blocks.map(({ title, kind, note, detail, fields, color, graph }) => ({
    title,
    kind,
    note,
    detail,
    fields,
    color,
    graph: !!graph,
  })),
  links: b.links.map(({ from, to, dir, label }) => [from, dir, to, label]),
  inbox: b.inbox,
});

describe('Markdown', () => {
  test('reads blocks, fields, notes, links and ideas', () => {
    const b = parse(PLAN);
    expect(b.name).toBe('Launch');
    expect(b.structure).toBe('flow');
    expect(b.blocks.map((x) => [x.id, x.title, x.kind, x.parent])).toEqual([
      ['a', 'Draft', 'step', null],
      ['b', 'Outline', 'task', 'a'],
      ['c', 'Review', '', null],
      ['d', 'Checklist', '', 'c'],
    ]);
    expect(b.blocks[0]).toMatchObject({
      note: 'First line\nsecond line',
      detail: 'Only for us',
      fields: [
        { name: 'status', value: 'in progress' },
        { name: 'owner', value: 'Sam' },
      ],
    });
    expect(b.blocks[2].graph).toBe(true);
    expect(b.links.map((l) => [l.from, l.dir, l.to, l.label])).toEqual([
      ['a', '->', 'c', 'then'],
      ['b', '--', 'd', 'same person'],
      ['c', '<->', 'a', ''],
    ]);
    expect(b.inbox).toEqual(['Ask about dates']);
  });
  test('reads a plain indented list', () => {
    const b = parse('Kitchen\nHall\n  Coat closet\nKitchen -- Hall: door');
    expect(b.blocks.map((x) => x.title)).toEqual(['Kitchen', 'Hall', 'Coat closet']);
    expect(b.blocks[2].parent).toBe(b.blocks[1].id);
    expect(b.links).toHaveLength(1);
    expect(b.links[0]).toMatchObject({ dir: '--', label: 'door' });
  });
  test('gives new ids to blocks whose id is taken', () => {
    const b = parse('- [a] One\n- [b] Two\n## Links\n- a -> b', ['a']);
    expect(b.blocks[0].id).not.toBe('a');
    expect(b.links[0].from).toBe(b.blocks[0].id);
  });
  test('leaves hidden notes out when asked', () => {
    expect(toMarkdown(read(PLAN))).toContain('Only for us');
    expect(toMarkdown(read(PLAN), { hidden: false })).not.toContain('Only for us');
  });
});

describe('Nothing is lost on the way out and back', () => {
  const boards = { Plan: PLAN, ...TEMPLATES };
  for (const [name, text] of Object.entries(boards)) {
    test(`${name}, as Markdown with layout`, () => {
      const b = read(text),
        back = parse(toMarkdown(b, { layout: true }));
      expect(said(back)).toEqual(said(b));
      expect(back.blocks.map((x) => [x.x, x.y])).toEqual(b.blocks.map((x) => [x.x, x.y]));
    });
    test(`${name}, as JSON`, () => {
      const b = read(text);
      expect(said(parse(toJSON(b)))).toEqual(said(b));
    });
  }
  test('text that looks like the format itself', () => {
    const b = prepare(
      clean({
        name: '# Odd',
        blocks: [
          { id: 'x', title: '[y] Not an id (really) {coral}', note: '- not a block\n## Links', x: 0, y: 0 },
          { id: 'y', title: 'A -> B: c', kind: 'kind', x: 0, y: 200, fields: [{ name: 'url', value: 'http://a.b/c' }] },
        ],
      }),
    );
    expect(said(parse(toMarkdown(b, { layout: true })))).toEqual(said(b));
    expect(said(parse(toJSON(b)))).toEqual(said(b));
  });
});

describe('Other exports', () => {
  test('Mermaid draws groups, links and labels', () => {
    const t = toMermaid(read(PLAN));
    expect(t).toMatch(/^flowchart/m);
    expect(t).toContain('subgraph');
    expect(t).toContain('then');
  });
  test('states become a state diagram', () => {
    expect(toMermaid(read(TEMPLATES['State chart']))).toMatch(/^stateDiagram-v2/m);
  });
  test('tables have one column per field and quote what needs it', () => {
    const b = read('- [a] One, two\n  size: 4"\n- [b] Three\n## Links\n- a -> b: next');
    const [head, first] = toBlocksCSV(b).split(/\r?\n/);
    expect(head).toContain('size');
    expect(first).toContain('"One, two"');
    expect(first).toContain('"4"""');
    expect(toLinksCSV(b)).toContain('next');
  });
  test('a part keeps to itself and names the links that leave it', () => {
    const p = part(read(PLAN), 'c');
    expect(p.blocks.map((b) => b.id)).toEqual(['c', 'd']);
    expect(p.links).toHaveLength(0);
    expect(p.outside).toHaveLength(3);
  });
});

describe('Damaged data', () => {
  test('is repaired instead of trusted', () => {
    const b = clean({
      structure: 'spiral',
      blocks: [
        null,
        { id: 'a', title: 5, parent: 'b', color: 'url(evil)' },
        { id: 'b', title: 'B', parent: 'a', x: 'NaN', w: -4 },
        { id: 'c', title: 'C', parent: 'gone', fields: [{ name: 'k', value: 1 }, { name: 'K', value: 2 }, 7] },
      ],
      links: [{ from: 'a', to: 'gone' }, { from: 'a', to: 'b', dir: '??' }, null],
      inbox: ['idea', 3],
    });
    expect(b.structure).toBe('free');
    expect(b.blocks).toHaveLength(3);
    const by = new Map(b.blocks.map((x) => [x.id, x]));
    for (const x of b.blocks) {
      let p = x.parent,
        n = 0;
      while (p && n++ < 9) p = by.get(p)!.parent;
      expect(n).toBeLessThan(9); // no block sits inside itself
      expect(x.color).not.toContain('url');
    }
    expect(by.get('c')).toMatchObject({ parent: null, fields: [{ name: 'k', value: '1' }] });
    expect(b.links).toHaveLength(1);
    expect(b.links[0].dir).toBe('->');
    expect(b.inbox).toEqual(['idea']);
  });
  test('names from Object do no harm', () => {
    const b = clean({ blocks: [{ id: '__proto__', title: 'constructor', color: 'toString' }], links: [] });
    expect(b.blocks).toHaveLength(1);
    expect(b.blocks[0].color).not.toBe('toString');
  });
});
