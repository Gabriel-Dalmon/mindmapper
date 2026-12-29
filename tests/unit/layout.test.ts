import { describe, expect, test } from 'vitest';
import { arrange, reflow } from '../../src/core/spacing';
import { kidsOf, rootOf, within } from '../../src/core/tree';
import { layout } from '../../src/core/layout';
import { randomColor } from '../../src/core/palette';
import { wrap } from '../../src/core/text';
import { parse } from '../../src/core/markdown';
import { STRUCTURES } from '../../src/core/clean';
import { prepare } from '../../src/core/store';
import { TEMPLATES } from '../../src/core/templates';
import type { Content } from '../../src/core/types';

/** Pairs of neighbours that cover each other. */
function overlaps(b: Content) {
  const out: string[] = [];
  for (const root of [null, ...b.blocks.filter((x) => x.graph).map((x) => x.id)]) {
    const m = layout(b, root);
    for (const p of [root, ...m.keys()]) {
      const ks = kidsOf(b, p).filter((k) => m.get(k.id)?.visible);
      ks.forEach((k, i) => {
        for (const o of ks.slice(i + 1)) {
          const r = m.get(k.id)!,
            s = m.get(o.id)!;
          if (r.x < s.x + s.w && s.x < r.x + r.w && r.y < s.y + s.h && s.y < r.y + r.h)
            out.push(`${k.title}/${o.title}`);
        }
      });
    }
  }
  return out;
}
const read = (t: string) => prepare(parse(t));

describe('Arranging', () => {
  for (const [name, text] of Object.entries(TEMPLATES)) {
    test(`${name} opens without overlaps`, () => expect(overlaps(read(text))).toEqual([]));
    for (const structure of STRUCTURES)
      test(`${name} arranged as ${structure}`, () => {
        const b = read(text);
        b.structure = structure;
        arrange(b);
        expect(overlaps(b)).toEqual([]);
        const once = JSON.stringify(b);
        arrange(b);
        expect(JSON.stringify(b)).toBe(once); // arranging again changes nothing
      });
  }
  test('a flow runs downwards', () => {
    const b = read('Structure: flow\n- [a] A\n- [b] B\n- [c] C\n## Links\n- a -> b\n- b -> c');
    const [a, bb, c] = b.blocks;
    expect(a.y).toBeLessThan(bb.y);
    expect(bb.y).toBeLessThan(c.y);
  });
  test('couples in a tree stand side by side above their child', () => {
    const b = read('Structure: tree\n- [a] A\n- [b] B\n- [c] C\n## Links\n- a -- b: married\n- a -> c\n- b -> c');
    const [a, bb, c] = b.blocks;
    expect(a.y).toBe(bb.y);
    expect(c.y).toBeGreaterThan(a.y);
  });
});

describe('Editing', () => {
  test('a card that grows pushes its neighbours aside', () => {
    const b = read('- [a] A\n- [b] B\n- [c] C\n  - [d] D');
    b.detail = 'full';
    b.blocks[0].note = 'many words '.repeat(60);
    b.blocks[3].note = 'many words '.repeat(60);
    reflow(b, 'a');
    reflow(b, 'd');
    expect(overlaps(b)).toEqual([]);
  });
  test('knows what is inside what', () => {
    const b = read('- [a] A [subgraph]\n  - [b] B\n    - [c] C');
    expect(within(b, 'c', 'a')).toBe(true);
    expect(within(b, 'a', 'c')).toBe(false);
    expect(rootOf(b, 'c')).toBe('a');
    expect(rootOf(b, 'a')).toBe(null);
  });
  test('a new block never repeats the colour before it, or stays plain', () => {
    const b = read('- [a] A {coral}');
    for (let i = 0; i < 60; i++) expect(['plain', 'coral']).not.toContain(randomColor(b.blocks));
  });
});

test('very long text without spaces is wrapped quickly and cut off', () => {
  const t = performance.now(),
    lines = wrap('x'.repeat(200_000), '16px x', 140);
  expect(lines.length).toBeLessThan(210);
  expect(performance.now() - t).toBeLessThan(500);
});
