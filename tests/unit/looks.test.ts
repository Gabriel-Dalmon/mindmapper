import { put, dump, remove } from '../../src/core/storage';
import { beforeEach, describe, expect, test } from 'vitest';
import { damagedNote, makeBackup, readBackup, restoreBoards, type Found } from '../../src/core/backup';
import { clean } from '../../src/core/clean';
import { parse, toMarkdown } from '../../src/core/markdown';
import { toJSON } from '../../src/core/json';
import { styleKind } from '../../src/core/kinds';
import { layout } from '../../src/core/layout';
import { kindLooks, lifeOf } from '../../src/core/looks';
import { bare } from '../../src/core/own';
import { keep, pictureOf, sweep } from '../../src/core/pictures';
import { createProject, giveKind, patterns, project, saveProject } from '../../src/core/projects';
import { quickAdd } from '../../src/core/quickadd';
import * as store from '../../src/core/store';
import type { Board, Loose } from '../../src/core/types';

const PIC = 'data:image/jpeg;base64,/9j/4AAQ';
const kay = (more: Loose = {}): Loose => ({ id: 'k', title: 'Kay', kind: 'person', x: 0, y: 0, ...more }),
  board = (data: Loose = {}, id = 'cast'): Board => ({
    ...store.prepare(clean({ name: 'Cast', blocks: [kay()], ...data })),
    id,
    updated: 1,
  });
/** An empty browser. Through the store, as the app itself would. */
const empty = () => {
  for (const { id } of dump('blockplan.')) remove('blockplan.' + id);
};
beforeEach(empty);

describe('What says how a block looks', () => {
  const PERSON = { name: 'Person', fields: [], look: 'portrait' };
  const of = (b: Board) => layout(b).get('k')!.look;
  test('is the block, then the board, then the project', () => {
    store.create({ name: 'Cast', blocks: [kay()] }, 'cast');
    expect(of(store.S.board)).toBe('card'); // boards from before stay as they were
    const p = structuredClone(project(createProject('Saga', ['cast'])))!;
    styleKind(p, 'person', { look: 'label' });
    saveProject(p);
    expect(of(store.S.board)).toBe('label');
    store.change((b) => styleKind(b, 'PERSON', { look: 'portrait' }));
    expect(of(store.S.board)).toBe('portrait');
    expect(patterns(store.S.board).kinds).toMatchObject([{ name: 'person', look: 'portrait' }]);
    store.change((b) => (b.blocks[0].look = 'card'));
    expect(of(store.S.board)).toBe('card');
    store.change((b) => {
      delete b.blocks[0].look;
      styleKind(b, 'person', { look: undefined });
    });
    expect(store.S.board).not.toHaveProperty('kinds');
    expect(of(store.S.board)).toBe('label');
  });
  test('the first person on a board brings the dates and the frame; later ones follow the board', () => {
    const b = board({ blocks: [] }),
      one = clean({ blocks: [kay()] }).blocks[0];
    giveKind(b, one);
    b.blocks.push(one);
    expect(one.fields.map((f) => f.name)).toEqual(['born', 'died']);
    expect(kindLooks(b)('person')).toBe('portrait');
    const old = board({ blocks: [kay(), kay({ id: 'z', kind: 'person' })] });
    giveKind(old, old.blocks[1]);
    expect(old).not.toHaveProperty('kinds');
    store.create({ name: 'New' });
    quickAdd('- Ada (person)\n- Ben (person)\n- Inn (place)', { root: null, into: null, centre: { x: 0, y: 0 } });
    expect(store.S.board.kinds).toMatchObject([{ name: 'person', look: 'portrait' }]);
    const [a, c] = store.S.board.blocks.map((x) => layout(store.S.board).get(x.id)!);
    expect(a.look).toBe('portrait');
    expect(a.x + a.w <= c.x || a.y + a.h <= c.y).toBe(true);
  });
  test('comes back from JSON and Markdown, and says nothing without the layout', () => {
    const b = board({ kinds: [PERSON], blocks: [kay({ look: 'label', picture: 'abcdefgh1234' })] });
    for (const text of [toJSON(b), toMarkdown(b, { layout: true })]) {
      expect(parse(text).kinds).toEqual([PERSON]);
      expect(parse(text).blocks[0].look).toBe('label');
    }
    expect(parse(toJSON(b)).blocks[0].picture).toBe('abcdefgh1234');
    expect(toMarkdown(b) + toJSON(b, { layout: false })).not.toMatch(/portrait|label|abcdefgh/);
    expect(clean({ blocks: [kay({ look: 'huge', picture: '"><script>' })] }).blocks[0]).not.toHaveProperty('look');
    expect(clean({ blocks: [kay({ picture: '../x' })] }).blocks[0]).not.toHaveProperty('picture');
  });
});

describe('Drawing it', () => {
  const life = (born: string, died = '') =>
    lifeOf([
      { name: 'Born', value: born },
      { name: 'date of death', value: died },
    ]);
  test('a portrait reads the dates of a life', () => {
    expect(life('1820', '1890')).toBe('1820 – 1890');
    expect(life('1820-05-03', '3/6/1890')).toBe('1820 – 1890');
    expect(life('c. 1820')).toBe('c. 1820 –');
    expect(life('', '44 BC')).toBe('– 44 BC');
    expect(life('')).toBe('');
    const fields = [
        { name: 'born', value: '1820' },
        { name: 'role', value: 'smith' },
      ],
      r = layout(board({ blocks: [kay({ look: 'portrait', fields })] })).get('k')!;
    expect(r.kind).toEqual(['1820 –']);
    expect(r.rows).toEqual(['role: smith']);
    expect(r.pic!.y + r.pic!.h).toBeLessThan(r.titleY);
  });
  test('a card has room for its picture, and sizing it by hand sizes the picture', () => {
    const size = (more: Loose) => layout(board({ blocks: [kay(more)] })).get('k')!,
      plain = size({}),
      shown = size({ picture: 'abcdefgh1234' }),
      tall = size({ picture: 'abcdefgh1234', w: 168, h: shown.h + 60 });
    expect(plain.pic).toBeUndefined();
    expect(shown.h - plain.h).toBeGreaterThan(80);
    expect(tall.h).toBe(shown.h + 60);
    expect(tall.pic!.h).toBe(shown.pic!.h + 60);
  });
  test('a label with blocks inside is a card, and a drawn shape stays a shape', () => {
    const shape = [0, 1, 2].map((i) => ({ x: i * 500, y: i % 2 ? 0 : 1000 }));
    const at = (blocks: Loose[]) => layout(board({ blocks })).get('k')!.look;
    expect(at([kay({ look: 'label' }), { id: 'i', title: 'In', parent: 'k', x: 0, y: 0 }])).toBe('card');
    expect(at([kay({ look: 'portrait', shape })])).toBe('card');
  });
});

describe('Pictures', () => {
  test('travel in a backup and come back once', async () => {
    const id = (await keep(PIC))!,
      made = () => makeBackup().text;
    await keep(PIC); // nothing uses this one
    store.create({ name: 'Cast', blocks: [kay({ picture: id })] }, 'cast');
    const text = made();
    expect(JSON.parse(text).pictures).toEqual({ [id]: PIC });
    empty();
    const bad = text.replace('"pictures":{', '"pictures":{"abcdefgh9999":"javascript:x",');
    const found = readBackup(bad) as Found;
    expect(Object.keys(found.pictures)).toEqual([id]);
    const did = restoreBoards(found.items, [], [], found.pictures)!;
    expect(await did.pictures).toBe(true);
    expect(pictureOf(id)).toBe(PIC);
    expect(makeBackup().missing).toBe(0);
    remove('blockplan.picture.' + id);
    expect(damagedNote(makeBackup())).toBe('. 1 picture could not be included');
  });
  test('go when nothing has used them for a day, and are no part of a bare structure', async () => {
    const old = (Date.now() - 3 * 864e5).toString(36),
      [used, loose] = [old + 'aaaa', old + 'bbbb'];
    for (const id of [used, loose]) put('blockplan.picture.' + id, PIC);
    const fresh = (await keep(PIC))!;
    store.create({ name: 'Cast', blocks: [kay({ picture: used })] }, 'cast');
    sweep();
    expect([used, loose, fresh].map((id) => !!pictureOf(id))).toEqual([true, false, true]);
    expect(bare(store.S.board).blocks[0]).not.toHaveProperty('picture');
  });
});
