import { beforeEach, describe, expect, test, vi } from 'vitest';
import { done, makeBackup, readBackup, restoreBoards, status, touched, type Found } from '../../src/core/backup';
import { bare, removeTemplate, saveTemplate, templates } from '../../src/core/own';
import * as store from '../../src/core/store';

const PLAN = {
  name: 'Plan',
  structure: 'flow',
  detail: 'full',
  inbox: ['An idea'],
  kinds: [{ name: 'task', fields: ['owner'] }],
  blocks: [
    {
      id: 'a',
      title: 'Draft',
      kind: 'task',
      note: 'Long',
      detail: 'Secret',
      color: 'blue',
      x: 5,
      y: 6,
      w: 200,
      graph: true,
      fields: [{ name: 'owner', value: 'Sam' }],
    },
    { id: 'b', title: 'Inside', parent: 'a', x: 0, y: 0 },
    { id: 'c', title: 'Review', x: 5, y: 300 },
  ],
  links: [{ from: 'a', to: 'c', dir: '->', label: 'then' }],
};
const open = (text: string) => {
  const got = readBackup(text);
  if ('error' in got) throw new Error(got.error);
  return got;
};
const plan = (f: Found) => f.items.map((i) => [i.template ? 'template' : 'board', i.board.name, i.on, i.how]);
beforeEach(() => {
  for (const k of Object.keys(localStorage)) localStorage.removeItem(k);
  store.create(PLAN);
});

describe('Templates', () => {
  test('are kept apart from boards', () => {
    saveTemplate({ ...store.S.board, name: 'Mine' }, 't1');
    expect(store.list().map((b) => b.name)).toEqual(['Plan']);
    expect(store.dump()).toHaveLength(1);
    expect(templates().map((t) => [t.id, t.name])).toEqual([['t1', 'Mine']]);
    expect(JSON.parse(localStorage.getItem('blockplan.template.t1')!)).toMatchObject({ id: 't1', kinds: PLAN.kinds });
  });
  test('start boards of their own', () => {
    saveTemplate(store.S.board, 't1');
    const was = localStorage.getItem('blockplan.template.t1'),
      id = store.create(templates()[0]);
    expect(id).not.toBe('t1');
    store.change((b) => (b.blocks[0].title = 'Changed'));
    expect(localStorage.getItem('blockplan.template.t1')).toBe(was);
    expect(store.S.board.kinds).toEqual(PLAN.kinds);
  });
  test('may keep only the structure', () => {
    const { board } = store.S,
      b = bare(board);
    expect(b.inbox).toEqual([]);
    expect(b.blocks[0]).toEqual({ ...board.blocks[0], note: '', detail: '', fields: [{ name: 'owner', value: '' }] });
    expect([b.links, b.kinds, b.structure, b.detail]).toEqual([board.links, board.kinds, 'flow', 'full']);
    expect(board.blocks[0].note).toBe('Long');
  });
  test('come back after deleting, and a damaged one hides no other', () => {
    saveTemplate(store.S.board, 't1');
    localStorage.setItem('blockplan.template.bad', '{"blo');
    const back = removeTemplate('t1');
    expect(templates()).toEqual([]);
    back();
    expect(templates().map((t) => t.id)).toEqual(['t1']);
  });
});

describe('Backups', () => {
  test('carry templates, beside the boards an earlier version reads', () => {
    saveTemplate({ ...store.S.board, name: 'Mine' }, 't1');
    const made = makeBackup(),
      data = JSON.parse(made.text);
    expect([made.count.boards, made.count.templates]).toEqual([1, 1]);
    expect(data).toMatchObject({ format: 'mindmapper-backup', version: 1 });
    expect(data.boards.map((b: { name: string }) => b.name)).toEqual(['Plan']);

    removeTemplate('t1');
    const found = open(made.text);
    expect(plan(found)).toEqual([
      ['board', 'Plan', false, 'both'],
      ['template', 'Mine', true, 'both'],
    ]);
    const did = restoreBoards(found.items.filter((i) => i.on))!;
    expect(did.ids).toEqual([]); // no board was touched
    expect(templates()).toMatchObject([{ id: 't1', name: 'Mine', blocks: { length: 3 } }]);
    expect(store.list()).toHaveLength(1);
    expect(did.back()).toBe(true);
    expect(templates()).toEqual([]);
  });
  test('without templates look as they always did, and still open', () => {
    const { text } = makeBackup();
    expect(Object.keys(JSON.parse(text))).toEqual(['format', 'version', 'created', 'boards']);
    expect(open(text).items).toMatchObject([{ template: false, same: true }]);
  });
  test('a template and a board with the same id do not touch each other', () => {
    const { id } = store.S.board;
    saveTemplate({ ...store.S.board, name: 'Mine' }, id);
    const found = open(makeBackup().text);
    expect(found.items.map((i) => i.same)).toEqual([true, true]);
    saveTemplate({ ...store.S.board, name: 'Newer' }, id);
    const [, item] = open(makeBackup().text.replace('"Newer"', '"Older"')).items;
    restoreBoards([
      { ...item, how: 'replace' },
      { ...item, how: 'both' },
    ]);
    expect(templates().map((t) => t.name)).toEqual(['Older', 'Older (restored)']);
    expect(store.list().map((b) => b.name)).toEqual(['Plan']);
  });
  test('damaged ones are counted for what they are', () => {
    localStorage.setItem('blockplan.template.bad', '{"blo');
    expect(makeBackup().damaged).toEqual({ boards: 0, templates: 1 });
    const text = JSON.stringify({ format: 'mindmapper-backup', boards: [PLAN], templates: [null, { blocks: 3 }] });
    expect(open(text)).toMatchObject({ bad: { boards: 0, templates: 2 }, items: { length: 1 } });
    expect(open(JSON.stringify({ format: 'mindmapper-backup', boards: [PLAN], templates: 'x' })).items).toHaveLength(1);
  });
  test('a full browser restores nothing at all', () => {
    saveTemplate({ ...store.S.board, name: 'Mine' }, 't1');
    const { items } = open(makeBackup().text);
    for (const k of Object.keys(localStorage)) localStorage.removeItem(k);
    const real = localStorage.setItem.bind(localStorage),
      full = vi.spyOn(localStorage, 'setItem').mockImplementation((k, v) => {
        if (k.startsWith('blockplan.template.')) throw new Error('full');
        real(k, v);
      });
    expect(restoreBoards(items)).toBe(null);
    expect(saveTemplate(store.S.board)).toBe(false);
    full.mockRestore();
    expect(store.dump()).toEqual([]);
    expect(templates()).toEqual([]);
  });
  test('a template saved since the last one counts as a change', () => {
    vi.useFakeTimers({ now: Date.now() + 1000 });
    done(makeBackup());
    expect(status()).toMatchObject({ changed: '', due: false });
    vi.advanceTimersByTime(1000);
    saveTemplate(store.S.board, 't1');
    touched();
    expect(status()).toMatchObject({ changed: '1 template', due: false });
    vi.advanceTimersByTime(8 * 864e5);
    expect(status().due).toBe(true);
    done(makeBackup());
    expect(status()).toMatchObject({ changed: '', due: false });
    vi.useRealTimers();
  });
});

describe('refs in templates', () => {
  const refsOf = (blocks: { id: string; refs?: unknown }[]) => blocks.find((b) => b.id === 'a')!.refs;
  beforeEach(() => {
    store.change((b) => {
      b.blocks.find((x) => x.id === 'a')!.refs = [
        { board: b.id, block: 'c', title: 'Plan / Review' },
        { board: 'elsewhere', title: 'World' },
      ];
    });
  });
  test('those within the board follow each board started from it, the others stay', () => {
    const first = store.S.board.id;
    saveTemplate(store.S.board, 't1');
    expect(refsOf(store.S.board.blocks)).toMatchObject([{ board: first }, { board: 'elsewhere' }]);
    const id = store.create(templates()[0]);
    expect(id).not.toBe(first);
    expect(refsOf(store.S.board.blocks)).toMatchObject([{ board: id, block: 'c' }, { board: 'elsewhere' }]);
  });
  test('the structure alone keeps only those within the board', () => {
    saveTemplate(bare(store.S.board), 't1');
    const id = store.create(templates()[0]);
    expect(refsOf(store.S.board.blocks)).toMatchObject([{ board: id, block: 'c' }]);
    expect(refsOf(store.S.board.blocks)).toHaveLength(1);
  });
  test('a restored template keeps them, whatever id it gets', () => {
    saveTemplate(store.S.board, 't1');
    const { text } = makeBackup();
    saveTemplate({ ...templates()[0], name: 'Changed' }, 't1');
    restoreBoards(
      open(text)
        .items.filter((i) => i.template)
        .map((i) => ({ ...i, on: true, how: 'both' as const })),
    );
    expect(templates()).toHaveLength(2);
    const id = store.create(templates().find((t) => t.name.includes('restored'))!);
    expect(refsOf(store.S.board.blocks)).toMatchObject([{ board: id, block: 'c' }, { board: 'elsewhere' }]);
  });
});
