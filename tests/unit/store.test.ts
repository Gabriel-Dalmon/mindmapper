import { BOARD, put, remove } from '../../src/core/storage';
import { expect, test } from 'vitest';
import * as store from '../../src/core/store';

const named = (name: string) => ({ name, blocks: [{ id: 'a', title: 'A', x: 0, y: 0 }] });

test('boards are saved under the keys the first version used', () => {
  const id = store.create(named('One'));
  expect(localStorage.getItem('blockplan.open')).toBe(id);
  expect(JSON.parse(localStorage.getItem('blockplan.board.' + id)!)).toMatchObject({ id, name: 'One' });
});
test('edits undo and redo, and quick ones of a kind undo together', () => {
  store.create(named('One'));
  const title = () => store.S.board.blocks[0].title,
    set = (t: string, key?: string) => store.change((b) => (b.blocks[0].title = t), key);
  set('B');
  set('C', 'title');
  set('Ca', 'title');
  set('Cat', 'title');
  store.undo();
  expect(title()).toBe('B');
  store.undo();
  expect(title()).toBe('A');
  store.redo();
  store.redo();
  expect(title()).toBe('Cat');
});
test('a deleted board comes back exactly', () => {
  const id = store.create(named('Gone')),
    raw = localStorage.getItem('blockplan.board.' + id),
    back = remove(BOARD + id);
  expect(store.list().some((b) => b.id === id)).toBe(false);
  back();
  expect(localStorage.getItem('blockplan.board.' + id)).toBe(raw);
});
test('a damaged board does not hide the others', () => {
  const id = store.create(named('Fine'));
  put('blockplan.board.broken', '{"blocks":');
  expect(store.list().some((b) => b.id === id)).toBe(true);
  expect(store.open('broken')).toBe(false);
  expect(store.S.board.id).toBe(id);
});
