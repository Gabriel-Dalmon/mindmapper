import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createProject, project, projectOf, projects } from '../../src/core/projects';
import { BOARD, dump, get, kept, onStored, PROJECT, put, remove, TEMPLATE } from '../../src/core/storage';
import * as store from '../../src/core/store';

beforeEach(() => {
  for (const { id } of dump('')) remove(id);
  store.create({ name: 'One', blocks: [{ id: 'a', title: 'A' }] }, 'one');
});
describe('What is stored', () => {
  test('is worked out again only when its own group changes', () => {
    const read = vi.fn(() => dump(BOARD).length),
      count = kept([BOARD], read);
    expect([count(), count()]).toEqual([1, 1]);
    put(TEMPLATE + 't', '{}');
    put('blockplan.view.one', '[0,0,1]');
    count();
    expect(read).toHaveBeenCalledTimes(1);
    const back = remove(BOARD + 'one');
    expect(count()).toBe(0);
    back();
    expect(count()).toBe(1);
  });
  test('says which group changed, and nothing for where the screen was', () => {
    const heard: string[] = [],
      end = onStored((g) => heard.push(g));
    put(PROJECT + 'p', '{}');
    put('blockplan.view.one', '[0,0,1]');
    store.change((b) => (b.name = 'Two'));
    end();
    put(BOARD + 'x', '{}');
    expect(heard).toEqual([PROJECT, BOARD]);
  });
});
describe('Boards that are read', () => {
  test('stay the same objects until they change, and cannot be changed in place', () => {
    store.create({ name: 'Two' }, 'two');
    const list = store.list(),
      one = list.find((b) => b.id === 'one')!;
    expect(store.list()).toBe(list);
    expect(() => one.blocks.push(one.blocks[0])).toThrow();
    store.edit('two', (b) => (b.name = 'Zwei'));
    expect(store.list()).not.toBe(list);
    expect(store.boardOf('one')).toBe(one);
    expect(store.boardOf('two')!.name).toBe('Zwei');
    store.edit('one', (b) => b.inbox.push('An idea'));
    expect(one.inbox).toEqual([]);
    expect(store.boardOf('one')!.inbox).toEqual(['An idea']);
    expect(store.boardOf('none')).toBeNull();
    expect(store.edit('none', () => {})).toBe(false);
  });
  test('an edit that comes to nothing is no step to undo, and what it left alone is kept', () => {
    store.change((b) => b.blocks.push({ ...b.blocks[0], id: 'b' }));
    const [a, b] = store.S.board.blocks,
      steps = store.S.undo.length,
      raw = get(BOARD + 'one');
    store.change((x) => (x.blocks[0] = { ...x.blocks[0], look: undefined }));
    expect([store.S.undo.length, get(BOARD + 'one')]).toEqual([steps, raw]);
    store.change((x) => (x.blocks[1].title = 'B'));
    expect(store.S.board.blocks[0]).toBe(a);
    expect(store.S.board.blocks[1]).not.toBe(b);
    store.change((x) => x.blocks.reverse());
    expect(store.S.board.blocks.map((k) => k.id)).toEqual(['b', 'a']);
  });
});
test('projects are found by their boards', () => {
  const id = createProject('Saga', ['one'])!;
  expect(projectOf('one')).toBe(project(id));
  expect(projects()).toBe(projects());
  remove(PROJECT + id);
  expect(projectOf('one')).toBeUndefined();
});
