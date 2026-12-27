import { describe, expect, it } from 'vitest';
import { clean } from '../../src/core/formats';
import { marked, search, wordsOf } from '../../src/core/search';
import type { Board, Loose } from '../../src/core/types';

const make = (id: string, data: Loose): Board => ({ ...clean(data), id, updated: 1 });
const town = make('town', {
    name: 'Harbour town',
    inbox: ['Smugglers use the crypt'],
    blocks: [
      { id: 'a', title: 'Old mill', note: 'The miller hides a silver key under the wheel', detail: 'He is a ghost' },
      { id: 'b', title: 'Café Zoé', kind: 'tavern', fields: [{ name: 'owner', value: 'Mira' }] },
      { id: 'c', title: 'Cellar', parent: 'b' },
    ],
    links: [{ id: 'l1', from: 'a', to: 'b', dir: '->', label: 'muddy road' }],
  }),
  temple = make('temple', { name: 'Temple', blocks: [{ id: 'k', title: 'Key room' }], links: [] });
const ids = (q: string, open = 'town') =>
  search([town, temple], q, open).map((f) => [f.board.id, ...f.hits.map((h) => h.id)]);

describe('Searching all boards', () => {
  it('puts names before notes, whichever board is open', () => {
    expect(ids('key')).toEqual([
      ['temple', 'k'],
      ['town', 'a'],
    ]);
  });
  it('ignores capitals and accents, and wants every word', () => {
    expect(ids('cafe ZOE')).toEqual([['town', 'b']]);
    expect(ids('tavern mira')).toEqual([['town', 'b']]);
    expect(ids('tavern key')).toEqual([]);
    expect(ids('  ')).toEqual([]);
  });
  it('finds links, ideas and boards by name', () => {
    expect(ids('muddy')).toEqual([['town', 'l1']]);
    expect(ids('smugglers')).toEqual([['town', '0']]);
    expect(search([town, temple], 'temple', 'town')).toMatchObject([{ named: true, hits: [] }]);
  });
  it('says where it was found, without giving a hidden note away', () => {
    const [hit] = search([town], 'silver', 'town')[0].hits;
    expect(hit.text).toContain('silver key');
    expect(search([town], 'cellar', 'town')[0].hits[0].path).toBe('Café Zoé');
    expect(search([town], 'ghost', 'town')[0].hits[0].text).toBe('In the hidden note');
  });
  it('marks what was found in the original text', () => {
    expect(marked('Café Zoé', wordsOf('fe'))).toEqual([
      { text: 'Ca', hit: false },
      { text: 'fé', hit: true },
      { text: ' Zoé', hit: false },
    ]);
  });
});
