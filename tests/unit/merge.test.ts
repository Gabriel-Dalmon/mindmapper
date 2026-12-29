import { describe, expect, test } from 'vitest';
import { parse, toMarkdown } from '../../src/core/markdown';
import { apply, compare } from '../../src/core/merge';
import { prepare } from '../../src/core/store';
import type { Board } from '../../src/core/types';

const board = (): Board => ({
  ...prepare(
    parse(`# Plan
- [a] Draft (step)
  status: open
  > Keep me
- [b] Review
  - [c] Checklist
## Links
- a -> b: then
## Inbox
- An idea`),
  ),
  id: 'one',
  updated: 1,
});
const review = (b: Board, change: (text: string) => string) => compare(b, parse(change(toMarkdown(b))));
const shown = (p: ReturnType<typeof compare>) => p.items.map((i) => [i.group, i.what, i.title, i.sub]);

describe('Reviewing an edited copy', () => {
  test('an untouched export differs in nothing', () => {
    const b = board();
    for (const layout of [true, false]) expect(compare(b, parse(toMarkdown(b, { layout }))).items).toEqual([]);
  });
  test('names each difference', () => {
    const p = review(board(), (t) =>
      t.replace('status: open', 'status: done').replace('Review', 'Check').replace(': then', ': next'),
    );
    expect(shown(p)).toEqual([
      ['changed', 'block', 'Draft', 'status: open → done'],
      ['changed', 'block', 'Review', 'renamed to Check'],
      ['changed', 'link', expect.stringContaining('Draft'), 'link: then → next'],
    ]);
  });
  test('applies what is ticked and leaves positions alone', () => {
    const b = board(),
      was = b.blocks.map((x) => [x.id, x.x, x.y]);
    apply(
      b,
      review(b, (t) => t.replace('status: open', 'status: done')),
    );
    expect(b.blocks[0].fields).toEqual([{ name: 'status', value: 'done' }]);
    expect(b.blocks[0].note).toBe('Keep me');
    expect(b.blocks.map((x) => [x.id, x.x, x.y])).toEqual(was);
  });
  test('what is missing stays unless it is ticked', () => {
    const b = board(),
      p = review(b, (t) => t.replace(/^ *- \[c\].*\n/m, ''));
    expect(p.items.filter((i) => i.group === 'removed').map((i) => i.on)).toEqual([false]);
    apply(b, p);
    expect(b.blocks).toHaveLength(3);
    p.items.forEach((i) => (i.on = true));
    apply(b, p);
    expect(b.blocks.map((x) => x.id)).toEqual(['a', 'b']);
  });
  test('adds blocks with their links and moves blocks', () => {
    const b = board();
    apply(b, compare(b, parse('# Plan\n- [a] Draft (step)\n  - [c] Checklist\n- [n] New\n## Links\n- n -> a: feeds')));
    const by = Object.fromEntries(b.blocks.map((x) => [x.title, x]));
    expect(by.Checklist.parent).toBe('a');
    expect(by.New.parent).toBe(null);
    expect(b.links.map((l) => [l.from, l.to, l.label])).toContainEqual([by.New.id, 'a', 'feeds']);
    expect(b.blocks.every((x) => Number.isFinite(x.x) && Number.isFinite(x.y))).toBe(true);
  });
  test('two blocks may swap places without one swallowing the other', () => {
    const b = board();
    apply(b, compare(b, parse('# Plan\n- [c] Checklist\n  - [b] Review\n- [a] Draft (step)')));
    for (const x of b.blocks) expect(x.parent).not.toBe(x.id);
    const seen = (id: string | null, n = 0): number =>
      id && n < 9 ? seen(b.blocks.find((x) => x.id === id)!.parent, n + 1) : n;
    for (const x of b.blocks) expect(seen(x.id)).toBeLessThan(9);
  });
});
