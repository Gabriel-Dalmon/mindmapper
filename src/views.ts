// Outline and table: the same board as text, for reading and editing a lot of data on a small screen.
import type { App, Block, Board, Content } from './types';
import { btn, h, $, type Kid, type Props } from './dom';
import { find, must, kidsOf, within, reflow, freeSpot, layout, GAP, randomColor } from './layout';
import { fieldName } from './formats';
import { newId } from './store';

const PAGE = 40;
type Tab = 'outline' | 'table';
/** 'title', 'kind', 'links' or 'f:<field name>'. */
type Column = string;
let app: App,
  root: HTMLElement,
  body: HTMLElement,
  tools: HTMLElement,
  foot: HTMLElement,
  undoBtn: HTMLButtonElement,
  tabs: HTMLElement[],
  open = false,
  mine = false,
  sayT: ReturnType<typeof setTimeout>;
let tab: Tab = 'outline',
  query = '',
  kind: string | null = null,
  page = 0,
  sort: { col: Column; dir: 1 | -1 } | null = null,
  order: string[] = [],
  extra: string[] = [],
  last: string | null = null,
  menu: string | null = null,
  adding = false;
let edit: { id: string; col: Column; had: boolean } | null = null; // the cell being typed in; `had` is whether the field existed
let blank: string | null = null; // a row made here and not named yet: dropped if it stays empty
const folded = new Set<string>();

const B = () => app.S.board,
  get = (id: string | null) => find(B(), id),
  low = (s: unknown) => String(s ?? '').toLowerCase();
const fieldOf = (b: Block, name: string) => (b.fields || []).find((f) => low(f.name) === low(name));
const valueOf = (b: Block, col: Column): string =>
  col === 'title'
    ? b.title
    : col === 'kind'
      ? b.kind
      : col === 'links'
        ? String(B().links.filter((l) => l.from === b.id || l.to === b.id).length)
        : fieldOf(b, col.slice(2))?.value || '';
// Own edits update the screen themselves; anything else that changes the board redraws it.
const change = (fn: (b: Board) => void, key?: string) => {
  mine = true;
  try {
    app.change(fn, key);
  } finally {
    mine = false;
  }
  undoBtn.disabled = !app.S.undo.length;
};

export function initViews(a: App) {
  app = a;
  document.body.append(
    (root = h('section', { id: 'views', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Views' })),
  );
  undoBtn = btn('Undo', undo);
  tabs = (['outline', 'table'] as const).map((t) =>
    h(
      'button',
      {
        type: 'button',
        role: 'tab',
        id: 'v-' + t,
        onclick: () => {
          endEdit();
          tab = t;
          menu = null;
          app.store.put('blockplan.viewtab', t);
          reorder();
          draw(true);
        },
      },
      t === 'outline' ? 'Outline' : 'Table',
    ),
  );
  root.append(
    h(
      'div',
      { className: 'vtop' },
      h('div', { className: 'vtabs', role: 'tablist' }, tabs),
      undoBtn,
      h('button', { type: 'button', className: 'fill', onclick: () => leave() }, 'Map'),
    ),
    (tools = h('div', { className: 'vtools' })),
    h('div', { className: 'vbody' }),
    (foot = h('div', { className: 'vfoot' })),
    h('div', { className: 'vsay', role: 'status', hidden: true }),
  );
  body = root.querySelector<HTMLElement>('.vbody')!;
  app.store.onChange(() => {
    if (open && !mine) {
      if (edit && !get(edit.id)) edit = null;
      reorder();
      draw();
    }
  });
}
export function openViews(id: string | null = null) {
  if (app.store.get('blockplan.viewtab') === 'table') tab = 'table';
  try {
    extra = JSON.parse(app.store.get('blockplan.viewcols.' + B().id) ?? '[]') || [];
  } catch {
    extra = [];
  }
  if (!Array.isArray(extra)) extra = [];
  app.close();
  open = true;
  last = id;
  query = '';
  kind = null;
  page = 0;
  sort = edit = menu = blank = null;
  adding = false;
  folded.clear();
  for (const e of app.behind) e.inert = true;
  root.hidden = false;
  app.store.put('blockplan.viewing', B().id);
  reorder();
  draw(true);
}
export function leave(then?: string) {
  endEdit();
  open = false;
  root.hidden = true;
  body.replaceChildren();
  for (const e of app.behind) e.inert = false;
  app.store.put('blockplan.viewing', '');
  if (then) return app.jump(then);
  if (last && get(last)) {
    app.go(last);
    app.centre(last);
  } else app.refresh();
}
function undo() {
  endEdit();
  app.step(app.store.undo);
}
/** Keys while the views are open. Returns true when the board behind must not see them. */
export function viewKey(e: KeyboardEvent) {
  if (!open) return false;
  if (e.key === 'Escape') {
    if (edit) {
      endEdit();
      draw();
    } else if (adding) {
      adding = false;
      draw(true);
    } else leave();
  } else if ((e.ctrlKey || e.metaKey) && low(e.key) === 'z' && !(e.target as Element).closest('input,textarea')) {
    e.preventDefault();
    endEdit();
    app.step(e.shiftKey ? app.store.redo : app.store.undo);
  }
  return true;
}
function say(text: string) {
  const s = root.querySelector<HTMLElement>('.vsay')!;
  s.replaceChildren(
    h('span', {}, text),
    btn('Undo', () => {
      s.hidden = true;
      undo();
    }),
  );
  s.hidden = false;
  clearTimeout(sayT);
  sayT = setTimeout(() => (s.hidden = true), 5000);
}

/* Typing in place */
function setValue(b: Block, col: Column, v: string) {
  if (col === 'title') b.title = v;
  else if (col === 'kind') b.kind = v.replace(/[()]/g, '');
  else {
    const name = col.slice(2),
      f = fieldOf(b, name);
    if (f) f.value = v;
    else if (v) (b.fields ||= []).push({ name, value: v });
  }
}
function endEdit() {
  // tidy what was typed; a new row left empty goes away again
  if (!edit) return;
  const { id, col, had } = edit,
    it = get(id);
  edit = null;
  if (!it) return;
  if (blank === id) {
    blank = null;
    if (!it.title.trim() && !it.kind && !it.note && !(it.fields || []).length && !kidsOf(B(), id).length) {
      change((b) => {
        b.blocks = b.blocks.filter((x) => x.id !== id);
        b.links = b.links.filter((l) => l.from !== id && l.to !== id);
      }, 'cell' + id);
      order = order.filter((x) => x !== id);
      if (last === id) last = null;
      return;
    }
  }
  change(
    (b) => {
      const x = must(b, id),
        v = String(valueOf(x, col)).replace(/\s+/g, ' ').trim();
      setValue(x, col, v);
      if (col.startsWith('f:') && !v && !had) x.fields = x.fields.filter((f) => low(f.name) !== low(col.slice(2)));
      reflow(b, id);
    },
    'cell' + id + col,
  );
}
function startEdit(id: string, col: Column) {
  endEdit();
  const b = get(id);
  if (!b) return draw();
  last = id;
  edit = { id, col, had: col.startsWith('f:') && !!fieldOf(b, col.slice(2)) };
  draw();
}
function editor(b: Block, col: Column, label: string) {
  const multi = col === 'title' && tab === 'outline';
  const make = multi
    ? (p: Props<'input'>) => h('textarea', { ...(p as Props<'textarea'>), rows: 1 })
    : (p: Props<'input'>) => h('input', p);
  return make({
    className: 'vedit',
    value: valueOf(b, col),
    'aria-label': label,
    autocomplete: 'off',
    enterKeyHint: 'next',
    placeholder: col === 'title' ? 'Name' : '',
    oninput: (e) => {
      const v = e.target.value.replace(/\n/g, ' ');
      change(
        (x) => {
          const it = must(x, b.id);
          setValue(it, col, v);
          reflow(x, b.id);
        },
        'cell' + b.id + (blank === b.id ? '' : col),
      );
    },
    onblur: (e) => {
      const el = e.target;
      setTimeout(() => {
        if (
          open &&
          el.isConnected &&
          edit?.id === b.id &&
          edit.col === col &&
          document.activeElement !== el &&
          document.hasFocus()
        ) {
          const gone = blank === b.id;
          endEdit();
          const now = get(b.id);
          if (now) el.replaceWith(still(now, col, label));
          else if (gone) draw();
        }
      }, 0);
    },
    onkeydown: (e) => {
      if (e.isComposing) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        if (tab === 'table') nextCell(b.id, col, 0, 1);
        else if (query || !e.target.value.trim()) {
          endEdit();
          draw();
        } else addBelow(b.id);
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        if (tab === 'table') nextCell(b.id, col, e.shiftKey ? -1 : 1, 0);
        else (e.shiftKey ? outdent : indent)(b.id, true);
      }
    },
  });
}
const still = (b: Block, col: Column, label: string) => {
  const v = valueOf(b, col);
  return h(
    'button',
    {
      type: 'button',
      className: 'vname' + (v ? '' : ' none'),
      'aria-label': `${label}: ${v || 'empty'}. Edit`,
      onclick: () => startEdit(b.id, col),
    },
    v || (col === 'title' ? 'Untitled' : '\u00a0'),
  );
};
const cell = (b: Block, col: Column, label: string) =>
  edit?.id === b.id && edit.col === col ? editor(b, col, label) : still(b, col, label);

/* Moving and adding */
function place(b: Board, id: string, parent: string | null, x = 0, y = 0) {
  // gives a block a free place in its new parent
  const it = must(b, id),
    m = layout(b).get(id)!;
  if (parent && within(b, parent, id)) return false;
  const at = freeSpot({ ...b, blocks: b.blocks.filter((k) => k !== it) }, parent, m.w, m.h, x, y);
  it.parent = parent;
  it.x = at.x;
  it.y = at.y;
  reflow(b, id);
  return true;
}
const after = (b: Content, it: Block, other: Block, before = false) => {
  b.blocks.splice(b.blocks.indexOf(it), 1);
  b.blocks.splice(b.blocks.indexOf(other) + (before ? 0 : 1), 0, it);
};
const sibs = (id: string) => kidsOf(B(), must(B(), id).parent);
const prevOf = (id: string): Block | undefined => {
    const s = sibs(id);
    return s[s.findIndex((b) => b.id === id) - 1];
  },
  nextOf = (id: string): Block | undefined => {
    const s = sibs(id);
    return s[s.findIndex((b) => b.id === id) + 1];
  };
function act(id: string, fn: (b: Board) => void, typing = false) {
  const keep = typing && edit;
  if (!typing) endEdit();
  if (!get(id)) return draw();
  last = id;
  change(fn);
  if (keep) edit = keep;
  draw();
}
function indent(id: string, typing = false) {
  const p = prevOf(id);
  if (!p) return;
  folded.delete(p.id);
  act(
    id,
    (b) => {
      const it = must(b, id);
      if (place(b, id, p.id)) {
        b.blocks.splice(b.blocks.indexOf(it), 1);
        b.blocks.push(it);
      }
    },
    typing,
  );
}
function outdent(id: string, typing = false) {
  const p = get(must(B(), id).parent);
  if (!p) return;
  act(
    id,
    (b) => {
      const it = must(b, id),
        box = must(b, p.id),
        m = layout(b).get(p.id)!;
      if (place(b, id, box.parent || null, box.x + m.w + GAP, box.y)) after(b, it, box);
    },
    typing,
  );
}
const shift = (id: string, d: 1 | -1) => {
  const o = d < 0 ? prevOf(id) : nextOf(id);
  if (o) act(id, (b) => after(b, must(b, id), must(b, o.id), d < 0));
};
function addBelow(id: string | null) {
  const ref = id && get(id);
  endEdit();
  const n = newId(B());
  change((b) => {
    const r = ref && find(b, ref.id),
      parent = r ? r.parent || null : app.V.root,
      c = r ? { x: r.x, y: r.y + layout(b).get(r.id)!.h + GAP } : app.middle();
    const it = {
      id: n,
      title: '',
      kind: (tab === 'table' && kind) || '',
      note: '',
      detail: '',
      fields: [],
      color: randomColor(b.blocks),
      parent: null,
      x: 0,
      y: 0,
      open: true,
    };
    b.blocks.push(it);
    place(b, n, parent, Math.round(c.x), Math.round(c.y));
    if (r) after(b, it, r);
  }, 'cell' + n);
  blank = last = n;
  edit = { id: n, col: 'title', had: false };
  if (menu) menu = null;
  if (tab === 'table') {
    order.push(n);
    page = Math.floor((order.length - 1) / PAGE);
  }
  draw();
}

/* Drawing. The new content goes in and takes the focus before the old leaves, so a phone keeps its keyboard up. */
function draw(all = false) {
  if (!open) return;
  undoBtn.disabled = !app.S.undo.length;
  tabs.forEach((t) => t.setAttribute('aria-selected', String(t.id === 'v-' + tab)));
  body.className = 'vbody ' + tab;
  if (all) drawTools();
  const top = body.scrollTop,
    left = body.scrollLeft,
    old = [...body.childNodes];
  body.append(...(tab === 'outline' ? outline() : table()));
  const el = edit && [...body.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('.vedit')].at(-1);
  if (el) {
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }
  for (const o of old) o.remove();
  body.scrollTop = all ? 0 : top;
  body.scrollLeft = all ? 0 : left;
  if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const add =
      tab === 'outline' ? btn('Add block', () => addBelow(null), 'fill') : btn('Add row', () => addBelow(null), 'fill'),
    pages = Math.ceil(order.length / PAGE);
  const turn = (t: string, d: number, label: string) =>
    h(
      'button',
      {
        type: 'button',
        disabled: page + d < 0 || page + d >= pages,
        'aria-label': label,
        onclick: () => {
          endEdit();
          page += d;
          draw();
          body.scrollTop = 0;
        },
      },
      t,
    );
  foot.replaceChildren(
    add,
    tab === 'table' && pages > 1
      ? h(
          'div',
          { className: 'vpage' },
          turn('←', -1, 'Previous rows'),
          h('span', {}, `${page * PAGE + 1}–${Math.min(order.length, (page + 1) * PAGE)} of ${order.length}`),
          turn('→', 1, 'Next rows'),
        )
      : h('span', { className: 'vcount' }, `${tab === 'table' ? order.length : B().blocks.length} blocks`),
  );
}
function drawTools() {
  const q = h('input', {
    id: 'f-find',
    type: 'search',
    value: query,
    placeholder: 'Search names, kinds, notes, fields',
    'aria-label': 'Search',
    autocomplete: 'off',
    oninput: (e) => {
      query = e.target.value;
      page = 0;
      reorder();
      draw();
      body.scrollTop = 0;
    },
  });
  const kinds = [
    ...new Set(
      B()
        .blocks.map((b) => b.kind)
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b));
  if (kind && !kinds.includes(kind)) kind = null;
  const chip = (t: string, k: string | null) =>
    h(
      'button',
      {
        type: 'button',
        'aria-pressed': String(kind === k),
        onclick: () => {
          endEdit();
          kind = k;
          page = 0;
          reorder();
          draw(true);
        },
      },
      t,
    );
  const board = (t: string, fn: () => void) =>
    btn(t, () => {
      endEdit();
      fn();
      draw();
      say(t + ' done');
    });
  const name = h('input', {
    id: 'f-column',
    placeholder: 'Field name, such as status',
    'aria-label': 'New field name',
    autocomplete: 'off',
    onkeydown: (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addColumn(name.value);
      }
    },
  });
  tools.replaceChildren(
    q,
    tab === 'outline'
      ? h(
          'div',
          { className: 'row chips' },
          btn('Fold list', () => {
            endEdit();
            for (const b of B().blocks) if (kidsOf(B(), b.id).length) folded.add(b.id);
            draw();
          }),
          btn('Unfold list', () => {
            endEdit();
            folded.clear();
            draw();
          }),
          board('Fold all on map', () => app.foldAll(false)),
          board('Unfold all on map', () => app.foldAll(true)),
          board('Tidy board', app.tidy),
        )
      : adding
        ? h(
            'div',
            { className: 'line' },
            name,
            btn('Add field', () => addColumn(name.value), 'fill'),
          )
        : h(
            'div',
            { className: 'row chips', role: 'group', 'aria-label': 'Kind' },
            btn('+ Field', () => {
              endEdit();
              adding = true;
              draw(true);
              $('f-column').focus();
            }),
            chip('All kinds', null),
            kinds.map((k) => chip(k, k)),
          ),
  );
}
const matches = (b: Block) => {
  const s = low(query.trim());
  return (
    !s ||
    low([b.title, b.kind, b.note, b.detail, ...(b.fields || []).flatMap((f) => [f.name, f.value])].join('\n')).includes(
      s,
    )
  );
};

function outline() {
  const out: Kid[] = [],
    s = query.trim();
  const line = (b: Block, d: number) => {
    const kids = kidsOf(B(), b.id).length,
      shut = folded.has(b.id),
      on = menu === b.id;
    const about = [
      b.kind,
      b.graph && 'subgraph',
      shut && `${kids} inside`,
      s && app.pathOf(b) && 'in ' + app.pathOf(b),
      ...(b.fields || []).filter((f) => f.value).map((f) => `${f.name}: ${f.value}`),
    ]
      .filter(Boolean)
      .join(', ');
    out.push(
      h(
        'div',
        { className: 'vrow', role: 'listitem', 'data-row': b.id, style: `--d:${Math.min(d, 8)}` },
        kids && !s
          ? h(
              'button',
              {
                type: 'button',
                className: 'vfold',
                'aria-expanded': String(!shut),
                'aria-label': `${shut ? 'Unfold' : 'Fold'} ${b.title || 'Untitled'}`,
                onclick: () => {
                  endEdit();
                  if (shut) folded.delete(b.id);
                  else folded.add(b.id);
                  draw();
                },
              },
              shut ? '▸' : '▾',
            )
          : h('span', { className: 'vfold', 'aria-hidden': 'true' }, '•'),
        h('div', { className: 'vmain' }, cell(b, 'title', 'Name'), about && h('small', {}, about)),
        h(
          'button',
          {
            type: 'button',
            className: 'vmore',
            'aria-label': `Actions for ${b.title || 'Untitled'}`,
            'aria-expanded': String(on),
            onclick: () => {
              endEdit();
              menu = on ? null : b.id;
              last = b.id;
              draw();
              body.querySelector('.vacts')?.scrollIntoView({ block: 'nearest' });
            },
          },
          '⋯',
        ),
      ),
    );
    if (on) {
      const a = (t: string, fn: () => void, off = false, label = t) =>
        h('button', { type: 'button', disabled: off, 'aria-label': label, onclick: fn }, t);
      out.push(
        h(
          'div',
          { className: 'vacts', role: 'group', 'aria-label': 'Actions' },
          a('Open card', () => leave(b.id)),
          a('↑', () => shift(b.id, -1), !prevOf(b.id), 'Move up'),
          a('↓', () => shift(b.id, 1), !nextOf(b.id), 'Move down'),
          a('⇤ Out', () => outdent(b.id), !b.parent, 'Move out one level'),
          a('⇥ In', () => indent(b.id), !prevOf(b.id), 'Move inside the block above'),
          a('Add below', () => addBelow(b.id)),
        ),
      );
    }
  };
  const walk = (p: string | null, d: number) => {
    for (const b of kidsOf(B(), p)) {
      if (!s || matches(b)) line(b, s ? 0 : d);
      if (s || !folded.has(b.id)) walk(b.id, d + 1);
    }
  };
  walk(null, 0);
  return [
    h(
      'div',
      { className: 'vlist', role: 'list' },
      out.length ? out : h('p', {}, s ? 'No block matches.' : 'No blocks yet. Add one, then press Enter for the next.'),
    ),
  ];
}

function reorder() {
  // rows keep their place while cells are typed in; only sorting, filtering or outside changes move them
  if (!open) return;
  const list = B().blocks.filter((b) => (!kind || b.kind === kind) && matches(b));
  if (sort) {
    const { col, dir } = sort;
    const n = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    const v = new Map(list.map((b) => [b, valueOf(b, col)]));
    list.sort((a, b) => +!v.get(a) - +!v.get(b) || dir * n.compare(v.get(a)!, v.get(b)!));
  }
  order = list.map((b) => b.id);
  page = Math.min(page, Math.max(0, Math.ceil(order.length / PAGE) - 1));
}
function columns(): [col: Column, name: string][] {
  const seen = new Map<string, { name: string; n: number }>(),
    add = (name: string, n: number) => {
      const k = low(name),
        c = seen.get(k);
      if (c) c.n += n;
      else seen.set(k, { name, n });
    };
  for (const id of order) for (const f of get(id)?.fields || []) add(f.name, 1);
  for (const n of extra) add(n, 0);
  if (edit?.col.startsWith('f:')) add(edit.col.slice(2), 0);
  return [
    ['title', 'Name'],
    ['kind', 'Kind'],
    ...[...seen.values()].sort((a, b) => b.n - a.n).map((c): [Column, string] => ['f:' + c.name, c.name]),
    ['links', 'Links'],
  ];
}
function addColumn(text: string) {
  const name = fieldName(text);
  if (!name) return $('f-column').focus();
  const have = columns().find((c) => c[0].startsWith('f:') && low(c[1]) === low(name));
  if (!have) {
    extra.push(name);
    app.store.put('blockplan.viewcols.' + B().id, JSON.stringify(extra));
  }
  adding = false;
  drawTools();
  const id = order[page * PAGE];
  if (id) startEdit(id, 'f:' + (have ? have[1] : name));
  else draw();
}
function nextCell(id: string, col: Column, dx: number, dy: number) {
  const cols = columns()
    .map((c) => c[0])
    .filter((c) => c !== 'links');
  let c = cols.findIndex((k) => low(k) === low(col)) + dx,
    r = order.indexOf(id) + dy;
  if (c < 0) {
    c = cols.length - 1;
    r--;
  }
  if (c >= cols.length) {
    c = 0;
    r++;
  }
  if (r < 0 || r >= order.length) {
    endEdit();
    return draw();
  }
  page = Math.floor(r / PAGE);
  startEdit(order[r], cols[c]);
}
function table() {
  order = order.filter(get);
  const cols = columns();
  if (!order.length)
    return [
      h('p', { className: 'vnone' }, B().blocks.length ? 'No block matches.' : 'No blocks yet. Add a row to start.'),
    ];
  const head = ([c, t]: [Column, string]) => {
    const on = sort && low(sort.col) === low(c) ? sort.dir : 0;
    return h(
      'th',
      { scope: 'col', 'aria-sort': on ? (on > 0 ? 'ascending' : 'descending') : 'none' },
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            endEdit();
            sort = !on ? { col: c, dir: 1 } : on > 0 ? { col: c, dir: -1 } : null;
            page = 0;
            reorder();
            draw();
          },
        },
        t + (on ? (on > 0 ? ' ↑' : ' ↓') : ''),
      ),
    );
  };
  return [
    h(
      'table',
      {},
      h('thead', {}, h('tr', {}, cols.map(head))),
      h(
        'tbody',
        {},
        order.slice(page * PAGE, (page + 1) * PAGE).map((id) => {
          const b = must(B(), id);
          return h(
            'tr',
            { 'data-row': id },
            cols.map(([c, t], i) =>
              !i
                ? h(
                    'th',
                    { scope: 'row' },
                    h(
                      'div',
                      {},
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'vopen',
                          'aria-label': `Open card of ${b.title || 'Untitled'}`,
                          onclick: () => leave(id),
                        },
                        '↗',
                      ),
                      cell(b, c, t),
                    ),
                  )
                : h('td', {}, c === 'links' ? h('span', { className: 'vnum' }, valueOf(b, c)) : cell(b, c, t)),
            ),
          );
        }),
      ),
    ),
  ];
}
