import { run, VERSION } from '@mindmapper/cli';
import about from '../../packages/cli/package.json';
import { fileText, HERE, must, readBoard, type Board, type Loose } from '@mindmapper/format';
import { compare } from '@mindmapper/layout';
import { beforeEach, describe, expect, test } from 'vitest';

const PLAIN = `# Saga

- [t] Town (place)
  - [i] Inn (place)
- [r] Find the ring (quest)
  status: open
  owner: Sam
- [d] Slay the dragon (quest)
  status: done
- r -> d: then
`;
const PLACED = `# Saga
Fields of quest: status, owner {all coral}

## Blocks
- [t] Town (place) @0,0
  > Quiet
- [r] Find the ring (quest) @300,0
  status: open

## Links
- t -> r: near
`;
let files: Record<string, string>, out: string, err: string;
const sh = (...args: string[]) => {
  out = err = '';
  return run(
    args,
    {
      read: (n) => files[n],
      write: (n, t) => void (files[n] = t),
      print: (t) => void (out += t + '\n'),
      tell: (t) => void (out += t + '\n'),
    },
    (t) => void (err += t),
  );
};
const board = (name = 'a.md') => readBoard(files[name])!,
  whole = (name = 'a.md'): Board => ({ ...board(name), id: HERE, updated: 0 });
beforeEach(() => (files = { 'a.md': PLAIN, 'b.md': PLACED }));

describe('reading', () => {
  test('show prints a board or a part of it, with ids', () => {
    expect(sh('show', 'a.md')).toBe(0);
    expect(out).toContain('- [r] Find the ring (quest)\n    status: open'.replace('    ', '  '));
    sh('show', 'a.md', 'town');
    expect(out).toContain('[i] Inn');
    expect(out).not.toContain('ring');
    sh('show', 'a.md', '--json');
    expect((JSON.parse(out) as Loose).blocks).toHaveLength(4);
  });
  test('find says where, and fails when there is nothing', () => {
    expect(sh('find', 'sam', 'a.md', 'b.md')).toBe(0);
    expect(out).toBe('a.md: [r] Find the ring (owner: Sam)\n');
    expect(sh('find', 'nobody', 'a.md')).toBe(1);
  });
  test('list takes conditions and groups', () => {
    sh('list', 'a.md', '--kind', 'quest', '--where', 'status!=done', '--show', 'owner');
    expect(out).toBe('[r] Find the ring: Sam\n');
    sh('list', 'a.md', '--where', '!status');
    expect(out).toBe('[t] Town\n[i] Inn\n');
    sh('list', 'a.md', '--kind', 'quest', '--group', 'status');
    expect(out).toBe('open:\n  [r] Find the ring\ndone:\n  [d] Slay the dragon\n');
    sh('list', 'a.md', '--in', 'Town');
    expect(out).toBe('[i] Inn\n');
  });
  test('check finds what leads nowhere', () => {
    expect(sh('check', 'a.md', 'b.md')).toBe(0);
    files['c.md'] = PLAIN + '- r -> Tavern\n';
    files['e.md'] = '';
    expect(sh('check', 'c.md', 'e.md')).toBe(1);
    expect(out).toContain('c.md: a link names "Tavern"');
    expect(out).toContain('e.md: There is no board in e.md.');
  });
});
describe('changing', () => {
  test('a board without positions gets none, and one with them keeps them', () => {
    expect(sh('set', 'a.md', 'r', 'status=done', 'reward=10=ten', '--title', 'Hide the ring', '--drop', 'owner')).toBe(
      0,
    );
    expect(must(board(), 'r')).toMatchObject({
      title: 'Hide the ring',
      fields: [
        { name: 'status', value: 'done' },
        { name: 'reward', value: '10=ten' },
      ],
    });
    expect(files['a.md']).not.toContain('@');
    sh('add', 'b.md', 'Tower', '--kind', 'quest', '--from', 'Town', '--label', 'east', 'owner=Ada');
    const b = board('b.md'),
      it = b.blocks.at(-1)!;
    expect([must(b, 't').x, must(b, 'r').x]).toEqual([0, 300]);
    expect(it).toMatchObject({ title: 'Tower', kind: 'quest' });
    expect(it.y).toBeGreaterThan(40); // clear of the others
    expect(Object.fromEntries(it.fields.map((f) => [f.name, f.value]))).toEqual({ status: '', owner: 'Ada' });
    expect(b.links.at(-1)).toMatchObject({ from: 't', to: it.id, label: 'east' });
    expect(b.kinds![0]).toMatchObject({ name: 'quest', color: 'coral' });
  });
  test('blocks are moved, removed and linked', () => {
    for (const f of ['a.md', 'b.md']) {
      expect(sh('move', f, 'r', '--in', 't')).toBe(0);
      expect(must(board(f), 'r').parent).toBe('t');
      expect(sh('move', f, 't', '--in', 'r')).toBe(1);
      sh('move', f, 'r');
      expect(must(board(f), 'r').parent).toBeNull();
    }
    sh('link', 'a.md', 'r', 'd', '--two-way');
    expect(board().links).toMatchObject([{ from: 'r', to: 'd', dir: '<->', label: 'then' }]);
    sh('link', 'a.md', 't', 'd', '--label', 'east');
    expect(board().links).toHaveLength(2);
    sh('unlink', 'a.md', 'd', 'r');
    expect(board().links).toMatchObject([{ from: 't', to: 'd' }]);
    sh('remove', 'a.md', 't');
    expect(out).toContain('and 1 inside it');
    expect(board().blocks.map((b) => b.id)).toEqual(['r', 'd']);
    expect(board().links).toEqual([]);
  });
  test('merge keeps what is missing unless told otherwise', () => {
    files['ai.md'] = '# Saga\n- [t] Town (place)\n- Tower\n- Town -> Tower: road\n';
    const was = files['b.md'];
    sh('merge', 'b.md', 'ai.md', '--dry-run', '--delete');
    expect(out).toContain('added: Tower');
    expect(files['b.md']).toBe(was);
    sh('merge', 'b.md', 'ai.md');
    expect(out).toContain('missing, kept: Find the ring');
    expect(board('b.md').blocks.map((b) => b.title)).toEqual(['Town', 'Find the ring', 'Tower']);
    expect(must(board('b.md'), 't')).toMatchObject({ x: 0, y: 0, note: 'Quiet' });
    sh('merge', 'b.md', 'ai.md', '--delete');
    expect(board('b.md').blocks.map((b) => b.title)).toEqual(['Town', 'Tower']);
  });
  test('nothing is written when nothing changes', () => {
    sh('set', 'b.md', 't', '--title', 'Town'); // written once in the usual form
    const was = files['b.md'];
    sh('set', 'b.md', 't', '--title', 'Town');
    expect(out).toBe('Nothing to change.\n');
    expect(files['b.md']).toBe(was);
  });
  test('a theme and looks stay, with or without positions', () => {
    files['t.md'] = '# T\nFields of quest: status {all coral}\n\n- [q] Ring (quest)\n- [t] Town\n';
    sh('set', 't.md', 'q', 'status=open');
    expect(board('t.md').kinds![0]).toMatchObject({ name: 'quest', color: 'coral' });
    expect(files['t.md']).not.toContain('@');
    files['l.md'] = '# T\n- [q] Ring\n- [t] Town\n\n## Links\n- q -> t: road\n  ~ dotted\n';
    sh('set', 'l.md', 'q', 'status=open');
    expect(board('l.md').links[0]).toMatchObject({ line: 'dotted' });
  });
  test('convert goes to JSON and back without a difference', () => {
    sh('convert', 'b.md', 'b.json');
    sh('convert', 'b.json', 'c.md');
    expect(compare(whole('b.md'), board('c.md')).items).toEqual([]);
    sh('set', 'b.json', 't', 'size=4');
    expect(files['b.json']).toMatch(/^\{/);
    sh('convert', 'b.md', 'b.csv');
    expect(files['b.csv']).toContain('Find the ring');
    sh('convert', 'b.md', 'd.md', '--content');
    expect(files['d.md']).not.toContain('@');
    expect(sh('convert', 'b.md', 'b.doc')).toBe(1);
  });
});
describe('how it looks', () => {
  const FLOW = `# Shop
Structure: flow
Fields of screen: {all blue}

- [a] Open <app> (start)
- [b] Home (screen)
- [c] Pay (screen) [subgraph]
  - [d] Card (screen)
- a -> b: go & look
- b -> c
`;
  test('a picture of the board, of a subgraph or of all', () => {
    files['f.md'] = FLOW;
    expect(sh('convert', 'f.md', 'f.svg')).toBe(0);
    expect(out).toMatch(/Wrote f.svg, \d+ by \d+/);
    expect(files['f.svg']).toMatch(/^<svg .*<\/svg>\n$/s);
    expect(files['f.svg']).toContain('Open &lt;app&gt;');
    expect(files['f.svg']).toContain('go &amp; look');
    expect(files['f.svg']).toContain('#8fc7ff'); // from the theme
    expect(files['f.svg']).not.toContain('>Card<');
    sh('convert', 'f.md', 'pay.svg', '--in', 'Pay');
    expect(files['pay.svg']).toContain('>Card<');
    sh('convert', 'f.md', 'g.svg', '--all');
    expect(files['g-c.svg']).toBe(files['pay.svg']);
    expect(files['f.md']).toBe(FLOW);
    expect(sh('convert', 'f.md', 'x.svg', '--in', 'Home')).toBe(1);
    expect(sh('convert', 'f.md', 'x.md', '--all')).toBe(1);
  });
  test('review finds nothing in a clear board', () => {
    files['f.md'] = FLOW;
    expect(sh('review', 'f.md')).toBe(0);
    expect(out).toBe('Nothing stands out.\n');
  });
  test.each([
    ['the link a -> c runs behind [b] B', '- [a] A @0,0\n- [b] B @0,200\n- [c] C @0,400\n- a -> c'],
    ['[a] A and [b] B lie over each other', '- [a] A @0,0\n- [b] B @20,10'],
    ['overlap', '- [a] A @0,0\n- [b] B @0,120\n- a -> b: there\n- b -> a: back'],
    ['covers part of', '- [a] A @0,0\n- [b] B @200,0\n- a -> b: a wide label'],
    ['nothing leads to [b] B', 'Structure: flow\n- [a] A (start)\n- [b] B\n- [c] C\n- a -> c\n- b -> c'],
    ['[c] C is not linked to anything', 'Structure: states\n- [a] A (start)\n- [b] B\n- [c] C\n- a -> b'],
    ['is there twice', '- [a] A\n- [b] B\n- a -> b: x\n- a -> b: x'],
    ['subgraph with nothing inside', '- [a] A [subgraph]\n- [b] B'],
    ['31 blocks are in sight on the board', Array.from({ length: 31 }, (_, i) => `- N${i}`).join('\n')],
  ])('review says: %s', (said, text) => {
    files['f.md'] = '# Board\n' + text + '\n';
    sh('review', 'f.md');
    expect(out).toContain(said);
  });
});
describe('what cannot be done is said, and changes nothing', () => {
  test.each([
    [1, 'Several blocks are called "Twin"', 'set', 'twin.md', 'Twin', 'a=1'],
    [1, 'There is no block "Moon"', 'set', 'a.md', 'Moon', 'a=1'],
    [1, 'is not a field', 'set', 'a.md', 'r', 'open'],
    [1, 'is not a condition', 'list', 'a.md', '--where', '=x'],
    [1, 'only a part of a board', 'set', 'part.md', 't', 'a=1'],
    [1, 'This would be lost: Some more words.', 'set', 'doc.md', 'Milk', 'a=1'],
    [1, 'is a backup', 'show', 'backup.json'],
    [2, 'no command "fly"', 'fly'],
    [2, 'mindmapper set FILE BLOCK', 'set', 'a.md'],
    [2, 'mindmapper add FILE TITLE', 'add', 'a.md', 'X', '--colour', 'red'],
  ] as [number, string, ...string[]][])('%i: %s', (code, said, ...args: string[]) => {
    Object.assign(files, {
      'twin.md': '- Twin\n- twin\n',
      'part.md': '# Town\nPart of: Saga\n\n- [t] Town\n',
      'doc.md': '# Notes\n\n- Milk\n\nSome more words.\n',
      'backup.json': '{"format": "mindmapper-backup"',
    });
    const was = structuredClone(files);
    expect(sh(...args)).toBe(code);
    expect(err).toContain(said);
    expect(files).toEqual(was);
  });
  test('it says its version, that of the package', () => {
    expect(sh('--version')).toBe(0);
    expect(out).toBe(`Mindmapper command line ${about.version}\n`);
    expect(VERSION).toBe(about.version);
  });
  test('help is there for every command', () => {
    expect(sh()).toBe(0);
    expect(sh('help', 'list')).toBe(0);
    expect(out).toContain('--where');
    expect(sh('set', '--help')).toBe(0);
    expect(fileText(whole(), 'a.md', { layout: false })).toContain('Saga');
  });
});
