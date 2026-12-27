import * as guard from './guard'; // first, so it is listening before anything can go wrong
import './styles/font.css';
import './styles/app.css';
import './styles/views.css';
import type { App, Block, Board, Content, Direction, Link, Spot } from './types';
import { $, btn, field, h, hold, row, type Kid } from './dom';
import * as store from './store';
import { S, change, newId } from './store';
import { V, init, render, fit, restore, centre, middle } from './canvas';
import {
  find,
  must,
  kidsOf,
  within,
  rootOf,
  forgetText,
  reflow,
  freeSpot,
  arrange,
  layout,
  COLORS,
  WIDTH,
  hexOf,
  inkOn,
  randomColor,
} from './layout';
import { parse } from './formats';
import * as exchange from './exchange';
import { detailSwitch } from './detail';
import { colorPicker } from './color';
import { fieldsEditor, fieldList } from './fields';
import { nextSheet, nameChips } from './create';
import { initViews, openViews, viewKey } from './views';
import { reminder, section, startBackup } from './backup';
import { TEMPLATES, STARTERS } from './templates';
import { structurePicker, kindHints } from './structures';
const sheet = $('sheet');
const nameOf = (id: string) => find(S.board, id)?.title || 'Untitled';
const pathOf = (b: Block) => {
  const p: string[] = [];
  for (let x = find(S.board, b.parent); x; x = find(S.board, x.parent)) p.unshift(x.title || 'Untitled');
  return p.join(' / ');
};

let toastT: ReturnType<typeof setTimeout>;
function toast(text: string, label = '', fn?: () => unknown, ms = 5000) {
  clearTimeout(toastT);
  $('toast').replaceChildren(
    h('span', {}, text),
    ...(label
      ? [
          btn(label, () => {
            $('toast').hidden = true;
            fn?.();
          }),
        ]
      : []),
  );
  $('toast').hidden = false;
  toastT = setTimeout(() => ($('toast').hidden = true), ms);
}
const undoToast = (text: string) => toast(text, 'Undo', () => step(store.undo));

/* Panels */
// On phones the card hangs from the top: the keyboard rises over the map, never over the fields, and nothing shifts under a finger.
let tall = [0, 0];
function dock() {
  if (tall[0] !== innerWidth) tall = [innerWidth, 0];
  tall[1] = Math.max(tall[1], innerHeight); // the height without a keyboard
  const top = $('stage').offsetTop,
    wide = innerWidth >= 800;
  sheet.style.top = wide ? '' : top + 'px';
  sheet.style.maxHeight = wide ? '' : Math.round((tall[1] - top - 65) * 0.64) + 'px';
}
addEventListener('resize', dock);
let panelKey = '',
  sorting: number | null = null; // sorting: which inbox idea is waiting for a place
let panel: (() => void) | null = null; // function that redraws the open panel after a change made elsewhere
function show(title: string, kids: Kid[], redraw?: () => void, key = title) {
  const keep = !sheet.hidden && key === panelKey ? sheet.scrollTop : 0;
  panelKey = key;
  if (key !== 'sort') sorting = null;
  sheet.replaceChildren(
    h('div', { className: 'top' }, h('h2', {}, title), btn('Done', close, 'act')),
    ...h('div', {}, kids).childNodes,
  );
  sheet.hidden = false;
  dock();
  sheet.scrollTop = keep;
  panel = redraw || null;
}
function close() {
  sorting = mixing = null;
  sheet.hidden = true;
  sheet.replaceChildren();
  panel = null;
}
const go = (id: string) => {
  V.root = rootOf(S.board, id);
  change((b) => {
    for (let p = find(b, must(b, id).parent); p && !p.graph; p = find(b, p.parent))
      if (p.open === false) {
        p.open = true;
        reflow(b, p.id);
      }
  });
  V.sel = id;
  V.link = null;
  refresh();
};
const jump = (id: string) => {
  go(id);
  editBlock(id);
  centre(id);
};

let mixing: string | null = null; // the block whose colour picker is open
function setColor(id: string, c: string) {
  // a whole drag undoes in one step, however long it takes
  const key = 'mix' + id;
  if (S.key === key) S.at = Date.now();
  change((b) => {
    must(b, id).color = c;
  }, key);
  for (const b of sheet.querySelectorAll('.sw [aria-pressed]'))
    b.setAttribute('aria-pressed', String(b.getAttribute('aria-label') === c));
}
const rainbow = (id: string) =>
  h('button', {
    type: 'button',
    className: 'pick',
    'aria-label': 'Custom colour',
    'aria-expanded': String(mixing === id),
    onclick: () => {
      mixing = mixing === id ? null : id;
      editBlock(id);
      if (mixing) sheet.querySelector('.picker')?.scrollIntoView({ block: 'nearest' });
    },
  });
function editBlock(id: string, focus = false) {
  const b = find(S.board, id);
  if (!b) return close();
  const set = (k: 'title' | 'kind' | 'note' | 'detail' | 'color', v: string) =>
    change((x) => {
      must(x, id)[k] = v;
      reflow(x, id);
    }, k + id);
  const title = h('input', {
    id: 'f-title',
    value: b.title,
    placeholder: 'Name this block',
    autocomplete: 'off',
    oninput: (e) => set('title', e.target.value),
    onkeydown: (e) => e.key === 'Enter' && close(),
  });
  const kind = h('input', {
    id: 'f-kind',
    value: b.kind,
    placeholder: 'room, person, street…',
    autocomplete: 'off',
    oninput: (e) => {
      set('kind', e.target.value.replace(/[()]/g, ''));
      fields.refresh();
    },
  });
  const fields = fieldsEditor(app, id);
  const kinds = [...new Set(S.board.blocks.map((x) => x.kind).filter((k) => k && k !== b.kind))].slice(0, 12);
  for (const k of kindHints(S.board)) if (k !== b.kind && !kinds.includes(k)) kinds.push(k);
  const links = S.board.links.filter((l) => l.from === id || l.to === id),
    kids = kidsOf(S.board, id);
  const move = h(
    'select',
    {
      id: 'f-parent',
      onchange: (e) => {
        const p = e.target.value || null;
        change((x) => {
          const it = must(x, id),
            m = layout(x).get(id)!;
          it.parent = null;
          const probe = { ...x, blocks: x.blocks.filter((k) => k.id !== id) };
          const c = p ? { x: 0, y: 0 } : { x: m.x, y: m.y };
          Object.assign(it, freeSpot(probe, p, m.w, m.h, c.x, c.y));
          it.parent = p;
          reflow(x, id);
        });
        jump(id);
      },
    },
    h('option', { value: '' }, 'The board itself'),
    S.board.blocks
      .filter((x) => !within(S.board, x.id, id))
      .map((x) =>
        h(
          'option',
          { value: x.id, selected: x.id === b.parent },
          [pathOf(x), x.title || 'Untitled'].filter(Boolean).join(' / '),
        ),
      ),
  );
  const links2 = (l: Link) => {
    const o = l.from === id ? l.to : l.from;
    return [l.label, rootOf(S.board, o) !== rootOf(S.board, id) && 'in ' + (pathOf(must(S.board, o)) || S.board.name)]
      .filter(Boolean)
      .join(', ');
  };
  show(
    'Edit block',
    [
      field('Name', title),
      field('Kind', kind),
      kinds.length
        ? h(
            'div',
            { className: 'row chips' },
            kinds.map((k) =>
              btn(k, () => {
                kind.value = k;
                set('kind', k);
                fields.refresh();
              }),
            ),
          )
        : null,
      fields.el,
      field(
        'Note',
        h('textarea', {
          id: 'f-note',
          value: b.note,
          placeholder: 'Anything worth remembering',
          oninput: (e) => set('note', e.target.value),
        }),
      ),
      field(
        'Hidden note',
        h('textarea', {
          id: 'f-detail',
          value: b.detail || '',
          placeholder: 'Only shown here, when the card is open',
          oninput: (e) => set('detail', e.target.value),
        }),
      ),
      h(
        'div',
        { className: 'row sw', role: 'group', 'aria-label': 'Colour' },
        ...[
          Object.keys(COLORS),
          null,
          [...new Set(S.board.blocks.map((x) => x.color).filter((c) => c.startsWith('#')))].slice(0, 13),
        ].map((group) =>
          !group
            ? rainbow(id)
            : group.map((c) =>
                h('button', {
                  type: 'button',
                  'aria-label': c,
                  'aria-pressed': String(b.color === c),
                  style: `--c:${hexOf(c)}`,
                  onclick: () => {
                    set('color', c);
                    editBlock(id);
                  },
                }),
              ),
        ),
      ),
      mixing === id ? colorPicker(hexOf(b.color), (c) => setColor(id, c)) : null,
      h('h3', {}, 'Links'),
      links.length
        ? h(
            'ul',
            {},
            links.map((l) => {
              const other = l.from === id ? l.to : l.from,
                sign = l.dir === '->' ? (l.from === id ? '→ ' : '← ') : l.dir === '<->' ? '↔ ' : '— ';
              return row(
                sign + nameOf(other),
                links2(l),
                () => jump(other),
                btn('Edit', () => tapLink(l.id), 'act'),
              );
            }),
          )
        : h('p', {}, 'Not linked to anything yet.'),
      h(
        'div',
        { className: 'row' },
        btn('Link to…', () => startLink(id)),
      ),
      kids.length
        ? [
            h('h3', {}, 'Inside'),
            h(
              'ul',
              {},
              kids.map((k) => row(k.title || 'Untitled', k.kind, () => jump(k.id))),
            ),
          ]
        : null,
      h('h3', {}, 'Subgraph'),
      h(
        'p',
        {},
        b.graph
          ? 'This block holds a whole graph on its own canvas.'
          : 'Give this block its own canvas, with a whole graph inside.',
      ),
      h(
        'div',
        { className: 'row' },
        b.graph
          ? btn('Open subgraph', () => enter(id), 'fill')
          : btn('Make a subgraph', () => {
              change((x) => {
                must(x, id).graph = true;
                reflow(x, id);
              });
              enter(id);
            }),
        btn('Put a saved board inside…', () => boardPicker(id)),
        b.graph ? btn('Show contents here', () => flatten(id)) : null,
      ),
      field('Placed in', move),
      h(
        'div',
        { className: 'row' },
        kids.length > 1
          ? btn('Tidy contents', () => {
              change((x) => {
                arrange(x, id);
                reflow(x, id);
              });
            })
          : null,
        btn('Duplicate', () => copy(id)),
        btn('Delete', () => removeBlock(id), 'bad'),
      ),
    ],
    () => editBlock(id),
    'block ' + id,
  );
  if (focus) title.focus();
}
const linkOf = (b: Content, id: string) => b.links.find((l) => l.id === id)!;
const ARROWS: [Direction, string][] = [
  ['->', '→ One-way'],
  ['--', '— Plain'],
  ['<->', '↔ Two-way'],
];
function editLink(id: string) {
  const l = S.board.links.find((x) => x.id === id);
  if (!l) return close();
  const set = (patch: Partial<Pick<Link, 'label' | 'dir'>>) =>
    change(
      (b) => {
        Object.assign(linkOf(b, id), patch);
      },
      Object.keys(patch).join() + id,
    );
  show(
    'Edit link',
    [
      h(
        'div',
        { className: 'ends' },
        h(
          'ul',
          {},
          row(nameOf(l.from), 'From', () => jump(l.from)),
          row(nameOf(l.to), 'To', () => jump(l.to)),
        ),
        tool('swap', 'Swap', () => {
          change((b) => {
            const x = linkOf(b, id);
            [x.from, x.to] = [x.to, x.from];
          });
          editLink(id);
        }),
      ),
      field(
        'Label',
        h('input', {
          id: 'f-label',
          value: l.label,
          placeholder: 'door, married, road…',
          autocomplete: 'off',
          oninput: (e) => set({ label: e.target.value }),
          onkeydown: (e) => e.key === 'Enter' && close(),
        }),
      ),
      nameChips(app, l.label, (n) => {
        set({ label: n });
        editLink(id);
      }),
      h('div', { className: 'cap', id: 'dir-cap' }, 'Arrow type'),
      h(
        'div',
        { className: 'seg', role: 'group', 'aria-labelledby': 'dir-cap' },
        ARROWS.map(([d, t]) =>
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': String(l.dir === d),
              onclick: () => {
                set({ dir: d });
                store.put('blockplan.dir', d);
                editLink(id);
              },
            },
            t,
          ),
        ),
      ),
      h(
        'div',
        { className: 'row' },
        btn(
          'Delete link',
          () => {
            change((b) => {
              b.links = b.links.filter((x) => x.id !== id);
            });
            V.link = null;
            close();
            refresh();
            undoToast('Link deleted');
          },
          'bad',
        ),
      ),
    ],
    () => editLink(id),
    'link ' + id,
  );
}
function addSheet(parent = V.root) {
  const inner = !!parent && parent !== V.root;
  const box = h('textarea', {
    id: 'f-add',
    rows: 5,
    value: store.get('blockplan.draft') || '',
    placeholder: 'Kitchen\nHall\n  Coat closet\nKitchen -- Hall: door',
    oninput: (e) => store.put('blockplan.draft', e.target.value),
  });
  const add = () => {
    if (!box.value.trim()) return box.focus();
    let got: ReturnType<typeof parse>;
    try {
      got = parse(
        box.value,
        S.board.blocks.map((b) => b.id),
      );
    } catch {
      return toast('That text could not be read');
    }
    if (!got.blocks.length) return toast('Write at least one block name');
    // A link line may name a block that is already on the board.
    for (const n of [...got.blocks]) {
      const old =
        !n.parent &&
        got.links.some((l) => l.from === n.id || l.to === n.id) &&
        !kidsOf(got, n.id).length &&
        !box.value.split('\n').some((l) => l.trim().replace(/^[-*] /, '') === n.title) &&
        S.board.blocks.find((b) => b.title.toLowerCase() === n.title.toLowerCase());
      if (old) {
        got.blocks.splice(got.blocks.indexOf(n), 1);
        for (const l of got.links) {
          if (l.from === n.id) l.from = old.id;
          if (l.to === n.id) l.to = old.id;
        }
      }
    }
    got.blocks.forEach((n, i) => {
      if (!got.given.get(n.id)?.color) n.color = randomColor(i ? got.blocks.slice(0, i) : S.board.blocks);
    }); // a colour written in the text wins
    got.structure = S.board.structure;
    got.detail = S.board.detail;
    store.prepare(got);
    const tops = got.blocks.filter((b) => !b.parent);
    change((b) => {
      if (tops.length) {
        const m = layout(got),
          x0 = Math.min(...tops.map((t) => t.x)),
          y0 = Math.min(...tops.map((t) => t.y)),
          w = Math.max(...tops.map((t) => t.x + m.get(t.id)!.w)) - x0,
          hh = Math.max(...tops.map((t) => t.y + m.get(t.id)!.h)) - y0,
          c = inner ? { x: 0, y: 0 } : middle();
        const at = freeSpot(b, parent, w, hh, inner ? 0 : c.x - w / 2, inner ? 0 : c.y - hh / 2);
        for (const t of tops) {
          t.x += Math.round(at.x) - x0;
          t.y += Math.round(at.y) - y0;
          t.parent = parent;
        }
      }
      b.blocks.push(...got.blocks);
      let n = b.links.length;
      for (const l of got.links) {
        do n++;
        while (b.links.some((x) => x.id === 'l' + n));
        b.links.push({ ...l, id: 'l' + n });
      }
      if (inner && parent) {
        must(b, parent).open = true;
        reflow(b, parent);
      }
    });
    store.put('blockplan.draft', '');
    close();
    if (tops.length) {
      V.sel = tops.length === 1 ? tops[0].id : inner ? parent : null;
      refresh();
      if (V.sel) centre(V.sel);
      else fit();
    }
    undoToast(got.blocks.length === 1 ? 'Block added' : `${got.blocks.length} blocks added`);
  };
  show(inner ? `Add inside ${nameOf(parent)}` : 'Add blocks', [
    h(
      'p',
      {},
      'One block per line. Indent a line to put it inside the one above. Link two with A -> B: label, or A -- B.',
    ),
    box,
    h(
      'div',
      { className: 'row' },
      btn('Add to board', add, 'fill'),
      btn('Indent line', () => {
        const s = box.selectionStart,
          i = box.value.lastIndexOf('\n', s - 1) + 1;
        box.setRangeText('  ', i, i, 'end');
        box.selectionStart = box.selectionEnd = s + 2;
        box.focus();
        store.put('blockplan.draft', box.value);
      }),
      inner ? null : btn('Saved board as subgraph…', () => boardPicker(null)),
    ),
  ]);
  box.focus();
}
const tidyBoard = () => {
  change((b) => arrange(b, V.root));
  fit();
};
const foldAll = (open: boolean) => {
  change((b) => {
    for (const x of b.blocks) if (!x.graph && kidsOf(b, x.id).length) x.open = open;
    if (open) for (const x of b.blocks) if (!kidsOf(b, x.id).length) reflow(b, x.id);
  });
  fit();
};

function boardsSheet() {
  const all = store.list(),
    swap = (id: string) => {
      store.open(id);
      close();
      opened();
    };
  show(
    'Boards',
    [
      reminder(app),
      field(
        'Name of this board',
        h('input', {
          id: 'f-board',
          value: S.board.name,
          autocomplete: 'off',
          oninput: (e) =>
            change((b) => {
              b.name = e.target.value.trim() || 'Untitled board';
            }, 'name'),
        }),
      ),
      structurePicker(app, boardsSheet),
      h('h3', {}, 'Start a new board'),
      h(
        'div',
        { className: 'row' },
        btn(
          'Blank',
          () => {
            store.create({ name: 'New board' });
            opened();
            boardsSheet();
            $<HTMLInputElement>('f-board').select();
          },
          'fill',
        ),
        btn('Import…', importSheet),
      ),
      h(
        'div',
        { className: 'starters' },
        STARTERS.map(([purpose, names]) =>
          h(
            'div',
            { role: 'group', 'aria-label': purpose },
            h('span', {}, purpose),
            h(
              'div',
              { className: 'row' },
              names.map((n) =>
                btn(n, () => {
                  store.create(parse(TEMPLATES[n]));
                  close();
                  opened();
                }),
              ),
            ),
          ),
        ),
      ),
      h('h3', {}, 'Your boards'),
      h(
        'ul',
        {},
        all.map((b) => {
          const li = row(
            b.name,
            `${b.blocks.length} blocks, ${b.links.length} links, ${b.inbox.length ? plural(b.inbox.length) + ', ' : ''}${new Date(b.updated).toLocaleDateString()}`,
            () => swap(b.id),
            btn(
              'Copy',
              () => {
                store.create({ ...b, name: b.name + ' copy' });
                opened();
                boardsSheet();
              },
              'act',
            ),
            btn(
              'Delete',
              () => {
                const back = store.remove(b.id),
                  cur = b.id === S.board.id;
                if (cur) {
                  const next = store.list()[0];
                  if (next) store.open(next.id);
                  else store.create({ name: 'New board' });
                  opened();
                }
                boardsSheet();
                toast(`Deleted ${b.name}`, 'Undo', () => {
                  back();
                  if (cur) {
                    store.open(b.id);
                    opened();
                  }
                  if (!sheet.hidden) boardsSheet();
                });
              },
              'act',
            ),
          );
          if (b.id === S.board.id) li.className = 'cur';
          return li;
        }),
      ),
      section(app),
      h('div', { className: 'row' }, btn('Report a problem', problemSheet)),
    ],
    boardsSheet,
  );
}
function problemSheet() {
  const box = h('textarea', {
    id: 'f-report',
    className: 'code',
    readOnly: true,
    value: guard.report(S.board),
    'aria-label': 'Problem report',
  });
  show('Report a problem', [
    h(
      'p',
      {},
      'If the app stopped responding, copy this and send it to whoever helps you with it. It lists recent taps and technical details, not what you wrote on your boards.',
    ),
    h(
      'div',
      { className: 'row' },
      btn('Copy report', () => clip(box.value, box), 'fill'),
    ),
    box,
  ]);
}
const importSheet = () => exchange.importSheet(app);

/* Export */
async function clip(text: string, box?: HTMLTextAreaElement) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
  } catch {
    if (!box) {
      box = h('textarea', { className: 'code', readOnly: true, value: text });
      sheet.append(box);
    }
    box.focus();
    box.select();
    toast('Copy was blocked. The text is selected, so copy it by hand.');
  }
}
// Resolves to true only if the file was handed over.
async function download(ext: string, data: string | null | Blob | Promise<Blob | null>, name = S.board.name) {
  try {
    const file = (name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'board') + '.' + ext,
      made = await data;
    if (made === null) throw new Error('nothing to save');
    const a = h('a', { download: file, href: URL.createObjectURL(new Blob([made])) });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('File ready');
    return true;
  } catch {
    toast('The file could not be made. Use Copy.');
    return false;
  }
}
const exportSheet = () => exchange.exportSheet(app);

/* Quick capture: ideas go into the board's inbox now and get a place later */
const plural = (n: number) => `${n} idea${n === 1 ? '' : 's'}`;
function captureSheet() {
  const ul = h('ul'),
    sort = btn('', () => sortSheet(0), 'fill');
  const input = h('input', {
    id: 'f-idea',
    value: store.get('blockplan.idea') || '',
    placeholder: 'What is on your mind?',
    autocomplete: 'off',
    enterKeyHint: 'done',
    'aria-label': 'New idea',
    oninput: (e) => store.put('blockplan.idea', e.target.value),
    onkeydown: (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        keep(input.value);
      }
    },
    onpaste: (e) => {
      const t = e.clipboardData?.getData('text') || '';
      if (/\n/.test(t.trim())) {
        e.preventDefault();
        keep(input.value + '\n' + t);
      }
    },
  });
  const keep = (text: string) => {
    const got = text
      .split('\n')
      .map((t) => t.replace(/^\s*[-*] /, '').trim())
      .filter(Boolean);
    if (got.length) {
      change((b) => {
        b.inbox.unshift(...got.reverse());
      });
      input.value = '';
      store.put('blockplan.idea', '');
      draw();
    }
    input.focus();
  };
  const draw = () => {
    const all = S.board.inbox;
    sort.textContent = `Sort ${plural(all.length)}`;
    sort.hidden = !all.length;
    ul.replaceChildren(
      ...(all.length
        ? all.map((t, i) =>
            row(
              t,
              '',
              () => sortSheet(i),
              btn(
                'Remove',
                () => {
                  change((b) => {
                    b.inbox.splice(i, 1);
                  });
                  draw();
                  undoToast('Idea removed');
                },
                'act',
              ),
            ),
          )
        : [h('li', {}, h('p', {}, 'The inbox is empty. Write a thought, press Enter, and find its place later.'))]),
    );
  };
  // Holding on to the press keeps the keyboard open between ideas.
  const add = h(
    'button',
    {
      type: 'button',
      className: 'fill',
      onpointerdown: hold,
      onmousedown: hold,
      onclick: () => keep(input.value),
    },
    'Keep',
  );
  draw();
  show('Quick capture', [h('div', { className: 'line' }, input, add), h('div', { className: 'row' }, sort), ul], draw);
  input.focus();
}
const FILE_AS = [
  ['block', 'New block'],
  ['note', 'Add to a note'],
] as const;
let fileAs: (typeof FILE_AS)[number][0] = 'block',
  recent: string[] = [];
function sortSheet(i: number, said = '') {
  // `said` reports the last idea here, so no message covers the map you tap next
  const all = S.board.inbox;
  if (!all.length) return close();
  i = Math.min(i, all.length - 1);
  const first = sorting === null;
  V.sel = V.link = V.linking = null;
  const spots = [
    ...new Set([
      ...recent,
      ...S.board.blocks.filter((b) => b.graph || kidsOf(S.board, b.id).length).map((b) => b.id),
      ...S.board.blocks.map((b) => b.id),
    ]),
  ]
    .filter((id) => find(S.board, id))
    .slice(0, 30);
  show(
    `Sort ideas, ${all.length} left`,
    [
      h('input', {
        id: 'f-sort',
        className: 'idea',
        value: all[i],
        'aria-label': 'Idea',
        autocomplete: 'off',
        oninput: (e) =>
          change((b) => {
            b.inbox[i] = e.target.value;
          }, 'idea' + i),
        onkeydown: (e) => e.key === 'Enter' && e.target.blur(),
      }),
      h(
        'div',
        { className: 'seg', role: 'group', 'aria-label': 'File as' },
        FILE_AS.map(([k, t]) =>
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': String(fileAs === k),
              onclick: () => {
                fileAs = k;
                sortSheet(i);
              },
            },
            t,
          ),
        ),
      ),
      said
        ? h(
            'div',
            { className: 'said', role: 'status' },
            h('span', {}, said),
            btn('Undo', () => step(store.undo), 'act'),
          )
        : h(
            'p',
            {},
            fileAs === 'block'
              ? 'Tap a block on the map to put it inside, or empty space to place it there.'
              : 'Tap the block whose note it belongs to.',
          ),
      spots.length
        ? h(
            'div',
            { className: 'row chips' },
            spots.map((id) => btn(nameOf(id), () => file(id))),
          )
        : null,
      h(
        'div',
        { className: 'row' },
        all.length > 1 ? btn('Skip', () => sortSheet((i + 1) % S.board.inbox.length)) : null,
        btn('Other board…', () => sendSheet(i)),
        btn(
          'Remove',
          () => {
            change((b) => {
              b.inbox.splice(i, 1);
            });
            next(i, 'Idea removed');
          },
          'bad',
        ),
      ),
    ],
    () => (S.board.inbox.length ? sortSheet(sorting ?? 0) : close()),
    'sort',
  );
  sorting = i;
  refresh();
  if (first) fit();
}
function next(i: number, text: string) {
  if (S.board.inbox.length) return sortSheet(i >= S.board.inbox.length ? 0 : i, text);
  close();
  refresh();
  undoToast(text + '. Inbox is empty');
}
function file(id: string | null, p?: Spot) {
  const at = sorting ?? 0,
    text = (S.board.inbox[at] || '').trim();
  if (!text) return toast('Write something first');
  if (!id && fileAs === 'note') return toast('Tap a block to add this to its note');
  change((b) => {
    b.inbox.splice(at, 1);
    if (id && fileAs === 'note') {
      const it = must(b, id);
      it.note = it.note ? it.note + '\n' + text : text;
      return reflow(b, id);
    }
    const nb: Block = {
        id: newId(b),
        title: text,
        kind: '',
        note: '',
        detail: '',
        fields: [],
        color: randomColor(b.blocks),
        parent: id || V.root,
        x: 0,
        y: 0,
        open: true,
      },
      m = layout({ detail: b.detail, blocks: [{ ...nb, parent: null }], links: [] }).get(nb.id)!,
      c = id || !p ? { x: 0, y: 0 } : { x: p.x - m.w / 2, y: p.y - m.h / 2 };
    Object.assign(nb, freeSpot(b, nb.parent, m.w, m.h, c.x, c.y));
    b.blocks.push(nb);
    reflow(b, nb.id);
  });
  if (id) recent = [id, ...recent.filter((x) => x !== id)].slice(0, 5);
  next(at, id ? `${fileAs === 'note' ? 'Added to the note of' : 'Put inside'} ${nameOf(id)}` : 'Placed on the board');
}
function sendSheet(at: number) {
  const all = store.list().filter((b) => b.id !== S.board.id),
    text = S.board.inbox[at];
  show('Move idea to a board', [
    h(
      'p',
      {},
      all.length
        ? `“${text}” goes to that board's inbox.`
        : 'There is no other board yet. Make one from the Boards menu.',
    ),
    h(
      'ul',
      {},
      all.map((b) =>
        row(b.name, b.inbox.length ? plural(b.inbox.length) + ' waiting' : '', () => {
          if (!text.trim() || !store.giveIdea(b.id, text)) return toast('That could not be moved');
          change((x) => {
            x.inbox.splice(at, 1);
          });
          if (S.board.inbox.length) sortSheet(at);
          else close();
          toast(`Moved to ${b.name}`);
        }),
      ),
    ),
  ]);
}

/* Walk mode: one block at a time, moving along its links */
const walk = $('walk'),
  rest = ['boards', 'undo', 'redo', 'export', 'crumbs', 'stage', 'bar', 'sheet'].map((id) => $(id));
let trail: string[] = [],
  jot: { id: string; box: HTMLTextAreaElement } | null = null;
const been = new Set<string>(),
  trailKey = () => 'blockplan.walk.' + S.board.id;
const savedTrail = (): string[] => {
  try {
    return JSON.parse(store.get(trailKey()) ?? '[]').filter((id: string) => find(S.board, id));
  } catch {
    return [];
  }
};
function startWalk(id?: string | null) {
  const old = savedTrail(),
    linked = S.board.links[0]?.from;
  if (!id) {
    id = old.at(-1) || linked || S.board.blocks[0]?.id;
    if (!id) return toast('Add a block first, then walk through the board');
  }
  trail = old.at(-1) === id ? old : [id];
  been.clear();
  trail.forEach((x) => been.add(x));
  V.linking = null;
  close();
  $('toast').hidden = true;
  walk.hidden = false;
  for (const e of rest) e.inert = true;
  store.put('blockplan.walking', S.board.id);
  drawWalk();
}
// Words typed but not added yet still belong to the block being left.
const keepJot = () => {
  if (!jot) return;
  const { id } = jot,
    text = jot.box.value.trim();
  if (!text || !find(S.board, id)) return;
  jot.box.value = '';
  change((b) => {
    const it = must(b, id);
    it.note = it.note ? it.note + '\n' + text : text;
    reflow(b, id);
  });
};
addEventListener('pagehide', keepJot);
const step1 = (id: string) => {
  keepJot();
  trail.push(id);
  if (trail.length > 60) trail.shift();
  been.add(id);
  drawWalk();
};
const backTo = (i: number) => {
  keepJot();
  trail.length = i + 1;
  drawWalk();
};
function endWalk(then: 'map' | 'edit' | 'link' = 'map') {
  keepJot();
  jot = null;
  const id = trail.at(-1) ?? '';
  walk.hidden = true;
  walk.replaceChildren();
  for (const e of rest) e.inert = false;
  store.put('blockplan.walking', '');
  if (!find(S.board, id)) return refresh();
  if (then === 'edit') return jump(id);
  go(id);
  centre(id);
  if (then === 'link') startLink(id);
}
// `trail` holds every step, for Back. The breadcrumb leaves out loops: returning to a place cuts what came after it.
function pathWalked() {
  const path: { id: string; i: number }[] = [];
  trail.forEach((id, i) => {
    const at = path.findIndex((x) => x.id === id);
    if (at >= 0) path.length = at;
    path.push({ id, i });
  });
  return path;
}
function drawWalk() {
  trail = trail.filter((id) => find(S.board, id)).filter((id, i, all) => id !== all[i - 1]);
  const id = trail.at(-1) ?? '',
    b = find(S.board, id);
  if (!b) return endWalk();
  store.put(trailKey(), JSON.stringify(trail));
  const mine = S.board.links.filter((l) => l.from === id || l.to === id),
    into = (l: Link) => l.dir === '->' && l.to === id;
  const door = (to: string, how: string) => {
    const t = must(S.board, to);
    return h(
      'button',
      {
        type: 'button',
        className: 'door',
        style: `--c:${hexOf(t.color)};--t:${inkOn(t.color)}`,
        onclick: () => step1(to),
      },
      how && h('small', {}, how),
      h('b', {}, t.title || 'Untitled'),
      been.has(to) && h('small', { className: 'been' }, 'visited'),
    );
  };
  const doors = (title: string, list: Kid[]) =>
    list.length ? [h('h3', {}, title), h('div', { className: 'doors' }, list)] : null;
  const via = (l: Link) =>
      door(
        l.from === id ? l.to : l.from,
        (l.dir === '<->' ? '↔ ' : into(l) ? '← ' : l.dir === '->' ? '→ ' : '') + l.label,
      ),
    kids = kidsOf(S.board, id),
    up = find(S.board, b.parent);
  const box = h('textarea', {
    id: 'f-jot',
    rows: 1,
    placeholder: 'Jot something down here',
    'aria-label': 'Add to this note',
  });
  jot = { id, box };
  const name = h('h2', { tabIndex: -1 }, b.title || 'Untitled');
  const crumbs = h(
    'div',
    { className: 'trail', role: 'navigation', 'aria-label': 'Your trail' },
    pathWalked().map(({ id: t, i }) =>
      i < trail.length - 1
        ? [btn(nameOf(t), () => backTo(i)), h('i', { 'aria-hidden': 'true' }, '›')]
        : h('span', { 'aria-current': 'step' }, nameOf(t)),
    ),
  );
  const page = h(
    'div',
    { className: 'page' },
    h(
      'div',
      { className: 'here', style: `--c:${hexOf(b.color)};--t:${inkOn(b.color)}` },
      h('small', {}, [b.kind, pathOf(b) && 'in ' + pathOf(b)].filter(Boolean).join(', ')),
      name,
      fieldList(b),
      b.note && h('p', {}, b.note),
      b.detail && h('details', {}, h('summary', {}, 'Hidden note'), h('p', {}, b.detail)),
    ),
    h(
      'div',
      { className: 'ways' },
      h(
        'div',
        { className: 'line' },
        box,
        btn(
          'Add',
          () => {
            keepJot();
            drawWalk();
          },
          'fill',
        ),
      ),
      doors('Go to', mine.filter((l) => !into(l)).map(via)),
      doors('Leads here', mine.filter(into).map(via)),
      doors(
        'Inside',
        kids.map((k) => door(k.id, k.kind)),
      ),
      up && doors('Step out', [door(up.id, up.kind)]),
      !mine.length && h('p', {}, 'No links from here yet.'),
    ),
  );
  walk.replaceChildren(
    crumbs,
    page,
    h(
      'div',
      { className: 'foot' },
      h('button', { type: 'button', disabled: trail.length < 2, onclick: () => backTo(trail.length - 2) }, '← Back'),
      btn('Link', () => endWalk('link')),
      btn('Edit', () => endWalk('edit')),
      btn('Map', () => endWalk(), 'fill'),
    ),
  );
  crumbs.scrollLeft = 1e5;
  name.focus({ preventScroll: true });
}

/* Subgraphs */
function enter(id: string | null) {
  const at = sorting;
  close();
  $('toast').hidden = true;
  V.root = id;
  V.sel = V.link = null;
  refresh();
  if (at !== null) {
    sortSheet(at);
    fit();
  } else restore();
}
function flatten(id: string) {
  // back to an ordinary block that shows its contents in place
  change((b) => {
    const it = must(b, id),
      ks = kidsOf(b, id);
    it.graph = false;
    it.open = true;
    if (ks.length) {
      const x = Math.min(...ks.map((k) => k.x)),
        y = Math.min(...ks.map((k) => k.y));
      for (const k of ks) {
        k.x -= x;
        k.y -= y;
      }
    }
    reflow(b, id);
  });
  jump(id);
}
function boardPicker(into: string | null) {
  const all = store.list().filter((b) => b.id !== S.board.id && b.blocks.length);
  show('Put a board inside', [
    h(
      'p',
      {},
      all.length
        ? 'The board is copied in as a subgraph. The original stays as it is.'
        : 'There is no other board with blocks yet. Make one from the Boards menu, then come back.',
    ),
    h(
      'ul',
      {},
      all.map((b) => row(b.name, `${b.blocks.length} blocks, ${b.links.length} links`, () => insertBoard(b, into))),
    ),
  ]);
}
function insertBoard(src: Board, into: string | null) {
  const id = into ?? newId(S.board);
  change((b) => {
    if (!into) {
      const c = middle();
      b.blocks.push({
        id,
        title: src.name,
        kind: '',
        note: '',
        detail: '',
        fields: [],
        color: randomColor(b.blocks),
        parent: V.root,
        x: Math.round(c.x - WIDTH / 2),
        y: Math.round(c.y - 40),
        open: true,
      });
    }
    const it = must(b, id),
      old = kidsOf(b, id),
      m = layout(b),
      ids = new Map<string, string>();
    it.graph = true;
    it.title ||= src.name;
    const low = Math.max(...old.map((k) => k.y + m.get(k.id)!.h)) + 40,
      tops = kidsOf(src, null),
      dy = old.length ? low - Math.min(...tops.map((k) => k.y)) : 0;
    for (const s of src.blocks) {
      const n = newId(b);
      ids.set(s.id, n);
      b.blocks.push({ ...s, id: n, y: s.y + (s.parent ? 0 : dy) });
    }
    for (const s of src.blocks) must(b, ids.get(s.id)!).parent = (s.parent && ids.get(s.parent)) || id;
    for (const l of src.links) {
      const k = linkOf(b, addLink(b, ids.get(l.from)!, ids.get(l.to)!));
      k.dir = l.dir;
      k.label = l.label;
    }
    reflow(b, id);
  });
  V.sel = id;
  close();
  refresh();
  centre(id);
  undoToast(`${src.name} is now inside ${nameOf(id)}`);
}
function crumbs() {
  const path: string[] = [];
  for (let r = V.root; r; r = rootOf(S.board, r)) path.unshift(r);
  $('crumbs').hidden = !path.length;
  $('crumbs').replaceChildren(
    ...[null, ...path].map((r) =>
      h(
        'button',
        {
          type: 'button',
          disabled: r === V.root,
          'aria-current': r === V.root ? 'page' : 'false',
          onclick: () => {
            const from = path[r ? path.indexOf(r) + 1 : 0];
            enter(r);
            if (!V.linking && from && sorting === null) {
              V.sel = from;
              refresh();
            }
          },
        },
        r ? nameOf(r) : S.board.name,
      ),
    ),
  );
  $('crumbs').scrollLeft = 1e4;
}

/* Actions */
function createAt(p: Spot, from?: string | null) {
  const id = newId(S.board);
  change((b) => {
    b.blocks.push({
      id,
      title: '',
      kind: '',
      note: '',
      detail: '',
      fields: [],
      color: randomColor(b.blocks),
      parent: V.root,
      x: Math.round(p.x - WIDTH / 2),
      y: Math.round(p.y - 24),
      open: true,
    });
    if (from) addLink(b, from, id);
    reflow(b, id);
  });
  V.sel = id;
  V.link = null;
  refresh();
  editBlock(id, true);
  centre(id);
}
function addLink(b: Content, from: string, to: string) {
  let n = b.links.length + 1;
  while (b.links.some((l) => l.id === 'l' + n)) n++;
  b.links.push({
    id: 'l' + n,
    from,
    to,
    dir: ARROWS.find(([d]) => d === store.get('blockplan.dir'))?.[0] ?? '->',
    label: '',
  });
  return 'l' + n;
}
function startLink(id: string) {
  V.sel = id;
  V.link = null;
  V.linking = id;
  close();
  refresh();
}
function copy(id: string) {
  let fresh = id;
  change((b) => {
    const src = b.blocks.filter((x) => within(b, x.id, id)),
      ids = new Map<string, string>();
    for (const s of src) {
      const n = newId(b);
      ids.set(s.id, n);
      b.blocks.push({ ...s, id: n });
    }
    fresh = ids.get(id)!;
    for (const s of src) {
      const c = must(b, ids.get(s.id)!);
      if (s.id !== id && s.parent) c.parent = ids.get(s.parent)!;
    }
    for (const l of b.links.filter((l) => ids.has(l.from) && ids.has(l.to))) {
      const k = linkOf(b, addLink(b, ids.get(l.from)!, ids.get(l.to)!));
      k.dir = l.dir;
      k.label = l.label;
    }
    const c = must(b, fresh),
      m = layout(b).get(fresh)!;
    c.x += m.w + 14;
    reflow(b, fresh);
  });
  jump(fresh);
}
function removeBlock(id: string) {
  const n = S.board.blocks.filter((x) => within(S.board, x.id, id)).length;
  change((b) => {
    const gone = new Set(b.blocks.filter((x) => within(b, x.id, id)).map((x) => x.id));
    b.blocks = b.blocks.filter((x) => !gone.has(x.id));
    b.links = b.links.filter((l) => !gone.has(l.from) && !gone.has(l.to));
  });
  V.sel = null;
  close();
  refresh();
  undoToast(n > 1 ? `${n} blocks deleted` : 'Block deleted');
}
const tapLink = (id: string) => {
  V.link = id;
  V.sel = null;
  refresh();
  editLink(id);
};

const ICON = {
  next: 'M4 4h10v6H4zM9 10v7h5M14 14h6v6h-6z',
  walk: 'M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7',
  idea: 'M4 13v6h16v-6M4 13l3-8h10l3 8M4 13h5l1 3h4l1-3h5',
  swap: 'M8 4v16M4 16l4 4 4-4M16 20V4M12 8l4-4 4 4',
  into: 'M9 5H5v14h14v-4M13 5h6v6M19 5l-8 8',
  add: 'M12 5v14M5 12h14',
  find: 'M4 6h16M8 12h12M8 18h12',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  edit: 'm4 20 1-5L16 4l4 4L9 19z',
  link: 'M6 18 18 6M10 6h8v8',
  del: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  x: 'M6 6l12 12M18 6 6 18',
};
const tool = (icon: keyof typeof ICON, text: string, onclick: () => unknown, cls = '') => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    p = document.createElementNS(s.namespaceURI, 'path');
  s.setAttribute('viewBox', '0 0 24 24');
  p.setAttribute('d', ICON[icon]);
  s.append(p);
  return h('button', { type: 'button', onclick: () => void onclick(), className: cls }, s, text);
};
const capture = () => {
  const n = S.board.inbox.length,
    b = tool('idea', 'Capture', captureSheet);
  if (n) {
    b.append(h('span', { className: 'count', 'aria-hidden': 'true' }, String(n)));
    b.setAttribute('aria-label', `Capture, ${plural(n)} waiting`);
  }
  return b;
};
let drawnBar = '';
function bar() {
  const id = V.sel,
    graph = !!find(S.board, id)?.graph,
    sig = [V.linking, id, graph, S.board.inbox.length].join();
  $('banner').hidden = !V.linking;
  if (V.linking)
    $('banner').textContent =
      `Tap a block to link from ${nameOf(V.linking)}, or empty space for a new one${rootOf(S.board, V.linking) ? '. Use the path above to link outside this subgraph' : ''}`;
  if (drawnBar === sig) return;
  drawnBar = sig; // never swap a button that is being pressed
  $('bar').replaceChildren(
    ...(V.linking
      ? [
          tool('x', 'Cancel link', () => {
            V.linking = null;
            refresh();
          }),
        ]
      : id
        ? [
            tool('edit', 'Edit', () => {
              editBlock(id);
              centre(id);
            }),
            tool('next', 'Next', () => nextSheet(app, id), 'fill'),
            tool('link', 'Link', () => startLink(id)),
            graph ? tool('into', 'Open', () => enter(id)) : tool('add', 'Inside', () => addSheet(id)),
            tool('walk', 'Walk', () => startWalk(id)),
          ]
        : [
            tool('find', 'Views', () => openViews()),
            capture(),
            tool('add', 'Add', () => addSheet(), 'fill'),
            tool('walk', 'Walk', () => startWalk()),
            tool('fit', 'Fit', fit),
          ]),
  );
}
let shown: string | null = null; // the board opened() last set up; until then V.root still belongs to the previous one
function refresh() {
  $('detail').hidden = !!(V.sel || V.link || V.linking) || !kidsOf(S.board, V.root).length;
  if (shown !== S.board.id) return;
  let lost = false;
  while (V.root && !find(S.board, V.root)?.graph) {
    V.root = rootOf(S.board, V.root);
    lost = true;
  }
  if (V.sel && find(S.board, V.sel) && rootOf(S.board, V.sel) !== V.root) V.sel = null;
  store.put('blockplan.root.' + S.board.id, V.root || '');
  if (V.sel && !find(S.board, V.sel)) V.sel = null;
  if (V.linking && !find(S.board, V.linking)) V.linking = null;
  if (V.link && !S.board.links.some((l) => l.id === V.link)) V.link = null;
  render();
  bar();
  crumbs();
  dock();
  if (lost) restore();
  $('name').textContent = S.board.name;
  $<HTMLButtonElement>('undo').disabled = !S.undo.length;
  $<HTMLButtonElement>('redo').disabled = !S.redo.length;
}
function opened() {
  shown = S.board.id;
  V.sel = V.link = V.linking = null;
  V.root = store.get('blockplan.root.' + S.board.id) || null;
  refresh();
  restore();
}
store.onChange(() => {
  refresh();
  if (!store.saved) toast('This browser is not saving. Export your board before you leave.');
});
const step = (f: () => void) => {
  f();
  if (panel) panel();
};
$('undo').onclick = () => step(store.undo);
$('redo').onclick = () => step(store.redo);
$('boards').onclick = boardsSheet;
$('export').onclick = exportSheet;

init({
  enter,
  select: () => {
    if (sorting !== null) return refresh();
    if (!sheet.hidden) close();
    refresh();
  },
  tap: (id) => {
    if (sorting !== null) return file(id);
    const again = V.sel === id,
      open = !sheet.hidden;
    V.sel = id;
    V.link = null;
    refresh();
    if (again || open) {
      editBlock(id);
      centre(id);
    }
  },
  tapLink: (id) => {
    if (sorting === null) tapLink(id);
  },
  clear: (p) => {
    if (sorting !== null) return file(null, p);
    V.sel = V.link = null;
    close();
    refresh();
  },
  create: (p) => {
    if (sorting === null) createAt(p);
  },
  moved: (_, into) => {
    undoToast(into && into !== V.root ? `Moved into ${nameOf(into)}` : 'Moved out');
  },
  linkTo: (id, p) => {
    const from = V.linking;
    if (id === from) return;
    V.linking = null;
    if (!id) return createAt(p, from);
    if (!from) return;
    let l = '';
    change((b) => {
      l = addLink(b, from, id);
    });
    tapLink(l);
    $('f-label').focus();
  },
});
const NUDGE: Record<string, [x: number, y: number] | undefined> = {
  ArrowLeft: [-12, 0],
  ArrowRight: [12, 0],
  ArrowUp: [0, -12],
  ArrowDown: [0, 12],
};
addEventListener('keydown', (e) => {
  if (viewKey(e)) return;
  if (!walk.hidden) {
    if (e.key === 'Escape') endWalk();
    return;
  }
  if (e.key === 'Escape') {
    if (V.linking) V.linking = null;
    else if (!sheet.hidden) close();
    else if (V.sel || V.link) V.sel = V.link = null;
    else if (V.root) return enter(rootOf(S.board, V.root));
    return refresh();
  }
  const at = e.target as Element;
  if (at.closest('input,textarea,select')) return;
  const mod = e.ctrlKey || e.metaKey,
    id = V.sel,
    el = at.closest<HTMLElement>('[data-id]');
  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    return step(e.shiftKey ? store.redo : store.undo);
  }
  if (mod) return;
  if (el && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    if (V.linking) return;
    const picked = el.dataset.id!;
    V.sel = picked;
    refresh();
    return editBlock(picked, true);
  }
  if (at.closest('button')) return;
  if (id && (e.key === 'Delete' || e.key === 'Backspace')) {
    e.preventDefault();
    removeBlock(id);
  }
  if (e.key === 'w') {
    e.preventDefault();
    return startWalk(id);
  }
  if (e.key === 'c') {
    e.preventDefault();
    captureSheet();
  }
  if (e.key === 'n') {
    e.preventDefault();
    createAt(middle());
  }
  const d = NUDGE[e.key];
  if (id && d) {
    e.preventDefault();
    change((b) => {
      const it = must(b, id);
      it.x += d[0];
      it.y += d[1];
      reflow(b, id);
    }, 'nudge' + id);
  }
});

/* What feature modules get. They export functions taking `app` instead of importing this file. */
const app: App = {
  store,
  S,
  V,
  change,
  sheet,
  h,
  btn,
  field,
  row,
  show,
  close,
  toast,
  undoToast,
  step,
  refresh,
  render,
  fit,
  centre,
  middle,
  go,
  jump,
  nameOf,
  pathOf,
  editBlock,
  editLink,
  createAt,
  addLink,
  startLink,
  removeBlock,
  enter,
  opened,
  boardsSheet,
  clip,
  download,
  foldAll,
  tidy: tidyBoard,
  behind: rest,
};
initViews(app);

const last = store.get('blockplan.open');
if (guard.unsafe) {
  store.create({ name: 'New board' });
  guard.note('safe start');
} // the last board is still in Boards
else if (!(last && store.open(last))) {
  const any = store.list()[0];
  if (any) store.open(any.id);
  else store.create(parse(TEMPLATES.Dungeon));
}
$('detail').append(detailSwitch(app));
opened();
if (store.get('blockplan.walking') === S.board.id) startWalk();
else if (store.get('blockplan.viewing') === S.board.id) openViews();
document.fonts
  ?.load('700 16px Figtree')
  .then(() => document.fonts.ready)
  .then(() => {
    forgetText();
    render();
  })
  .catch(() => {});
startBackup(app);
setTimeout(guard.started, 100);
if (guard.unsafe)
  toast(
    'Your last board would not open, so this is an empty one. Yours is still in Boards.',
    'Report',
    problemSheet,
    20000,
  );
else if (guard.stopped) toast('The app stopped responding last time.', 'Report', problemSheet, 20000);
