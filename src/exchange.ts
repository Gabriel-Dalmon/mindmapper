// Export and import panels.
import type { App, Parsed } from './types';
import { btn, field, h } from './dom';
import { toMarkdown, toJSON, toMermaid, toBlocksCSV, toLinksCSV, toPNG, parse, part, GUIDE } from './formats';
import { isBackup, restoreSheet } from './backup';
import { compare, apply, type Difference } from './merge';

/* Export */
type Format = 'ai' | 'json' | 'csv' | 'mermaid';
const ORDER: Format[] = ['ai', 'json', 'csv', 'mermaid'];
const FORMATS: Record<Format, [name: string, about: string]> = {
  ai: ['For AI', 'An outline people and AIs can read. An edited copy can be imported back.'],
  json: ['JSON', 'For other apps and backups. Content and layout are kept apart.'],
  csv: ['Tables', 'For spreadsheets: one row per block or link, one column per field.'],
  mermaid: ['Mermaid', 'For tools that draw Mermaid diagrams.'],
};
interface Options {
  format: Format;
  aiLayout: boolean;
  jsonLayout: boolean;
  hidden: boolean;
  table: 'blocks' | 'links';
}
const START: Options = { format: 'ai', aiLayout: false, jsonLayout: true, hidden: true, table: 'blocks' };
function options(store: App['store']): Options {
  try {
    const o: Options = { ...START, ...JSON.parse(store.get('blockplan.export') ?? '{}') };
    return FORMATS[o.format] ? o : { ...START };
  } catch {
    return { ...START };
  }
}
let scope: string | null = null; // null for the whole board, or the id of one block

export function exportSheet(app: App) {
  const { store, S, V, show } = app,
    o = options(store),
    redraw = () => exportSheet(app),
    set = (change: Partial<Options>) => {
      Object.assign(o, change);
      store.put('blockplan.export', JSON.stringify(o));
      redraw();
    };
  const seg = <K extends string | null>(label: string, list: [K, string][], now: K, pick: (k: K) => void) =>
    h(
      'div',
      { className: 'seg', role: 'group', 'aria-label': label },
      list.map(([k, t]) =>
        h('button', { type: 'button', 'aria-pressed': String(k === now), onclick: () => pick(k) }, t),
      ),
    );
  const check = (id: string, text: string, on: boolean, pick: (on: boolean) => void) =>
    h(
      'label',
      { className: 'check' },
      h('input', { type: 'checkbox', id, checked: on, onchange: (e) => pick(e.target.checked) }),
      h('span', {}, text),
    );
  const parts: [string | null, string][] = [[null, 'Whole board']];
  if (V.root) parts.push([V.root, 'This subgraph']);
  if (V.sel && V.sel !== V.root) parts.push([V.sel, 'Selected block']);
  if (!parts.some(([k]) => k === scope)) scope = null;
  const board = part(S.board, scope),
    key = o.format === 'ai' ? 'aiLayout' : 'jsonLayout',
    want = { layout: o[key], hidden: o.hidden };
  const WRITE: Record<Format, () => [ext: string, text: string]> = {
    ai: () => ['md', toMarkdown(board, want)],
    json: () => ['json', toJSON(board, want)],
    mermaid: () => ['txt', toMermaid(board)],
    csv: () => (o.table === 'links' ? ['links.csv', toLinksCSV(board)] : ['blocks.csv', toBlocksCSV(board, want)]),
  };
  const [ext, text] = WRITE[o.format]();
  const box = h('textarea', {
    id: 'f-out',
    className: 'code',
    readOnly: true,
    value: text,
    'aria-label': 'Exported text',
  });
  show(
    'Export',
    [
      seg(
        'Format',
        ORDER.map((k) => [k, FORMATS[k][0]]),
        o.format,
        (k) => set({ format: k }),
      ),
      h('p', {}, FORMATS[o.format][1]),
      parts.length > 1
        ? seg('What to export', parts, scope, (k) => {
            scope = k;
            redraw();
          })
        : null,
      board.outside?.length
        ? h(
            'p',
            {},
            `${board.outside.length} link${board.outside.length > 1 ? 's' : ''} to the rest of the board ${o.format === 'mermaid' ? 'not included' : 'listed for context'}.`,
          )
        : null,
      o.format === 'csv'
        ? seg(
            'Table',
            [
              ['blocks', 'Blocks'],
              ['links', 'Links'],
            ],
            o.table,
            (k) => set({ table: k }),
          )
        : null,
      o.format === 'ai' || o.format === 'json'
        ? check('f-layout', 'Include layout (positions, sizes, colours)', o[key], (v) => set({ [key]: v }))
        : null,
      o.format !== 'mermaid' && !(o.format === 'csv' && o.table === 'links') && board.blocks.some((b) => b.detail)
        ? check('f-hidden', 'Include hidden notes', o.hidden, (v) => set({ hidden: v }))
        : null,
      box,
      h(
        'div',
        { className: 'row' },
        btn('Copy', () => app.clip(text, box), 'fill'),
        btn(o.format === 'csv' ? 'Save table' : `Save .${ext}`, () =>
          app.download(ext, o.format === 'csv' ? '\ufeff' + text : text),
        ),
        S.board.blocks.length
          ? btn(V.root ? 'Save picture of this subgraph' : 'Save picture', () =>
              app.download('png', toPNG(S.board, V.root)),
            )
          : null,
        btn('Import…', () => importSheet(app)),
      ),
    ],
    redraw,
    'export',
  );
}

/* Import */
let draft = '';
export function importSheet(app: App) {
  const { show, store } = app;
  const box = h('textarea', {
    id: 'f-import',
    className: 'code',
    value: draft,
    placeholder: '# My plan\n- Hall\n  size: 4x5 m\n- Kitchen\n- Hall -- Kitchen: door',
    oninput: (e) => {
      draft = e.target.value;
    },
  });
  const read = (): Parsed | undefined => {
    if (isBackup(box.value)) {
      restoreSheet(app, box.value);
      return;
    }
    draft = box.value;
    try {
      const d = parse(box.value);
      if (d.blocks.length || d.inbox.length) return d;
    } catch {}
    app.toast('No blocks found. Paste the Markdown or JSON format.');
    return;
  };
  show('Import', [
    h('p', {}, 'Paste Markdown or JSON, for example what an AI wrote back to you.'),
    box,
    h(
      'div',
      { className: 'row' },
      btn(
        'Open as new board',
        () => {
          const d = read();
          if (d) {
            draft = '';
            store.create(d);
            app.close();
            app.opened();
          }
        },
        'fill',
      ),
      btn('Update this board…', () => {
        const d = read();
        if (d) review(app, d);
      }),
    ),
    h('p', {}, 'Updating shows every difference first, and you choose what to accept.'),
    field(
      'Or open a file',
      h('input', {
        id: 'f-file',
        type: 'file',
        accept: '.md,.json,.txt',
        onchange: async (e) => {
          const f = e.target.files?.[0];
          if (f) draft = box.value = await f.text();
        },
      }),
    ),
    h('h3', {}, 'Have an AI write a board'),
    h('p', {}, 'Copy these format instructions into any chat, then add what you want planned.'),
    h(
      'div',
      { className: 'row' },
      btn('Copy instructions', () => app.clip(GUIDE)),
    ),
  ]);
}

function review(app: App, inc: Parsed) {
  const { S, V, show, change } = app,
    plan = compare(S.board, inc),
    count = () => plan.items.filter((i) => i.on).length;
  if (!plan.items.length) return app.toast('Nothing differs from this board');
  const go = btn(
    '',
    () => {
      change((b) => apply(b, plan));
      draft = '';
      V.link = null;
      app.close();
      app.refresh();
      app.undoToast('Board updated');
    },
    'fill',
  );
  const tally = () => {
    const n = count();
    go.textContent = `Accept ${n} change${n === 1 ? '' : 's'}`;
    go.disabled = !n;
  };
  const group = (key: Difference['group'], title: string, about?: string) => {
    const list = plan.items.filter((i) => i.group === key);
    if (!list.length) return null;
    const boxes = list.map((i, n) =>
      h('input', {
        type: 'checkbox',
        id: `f-${key}-${n}`,
        checked: i.on,
        onchange: (e) => {
          i.on = e.target.checked;
          tally();
          label();
        },
      }),
    );
    const all = btn('', () => {
        const v = !list.every((i) => i.on);
        list.forEach((i, n) => {
          i.on = boxes[n].checked = v;
        });
        tally();
        label();
      }),
      label = () => {
        all.textContent = list.every((i) => i.on) ? 'Untick all' : 'Tick all';
      };
    label();
    return [
      h('div', { className: 'grp' }, h('h3', {}, `${title} (${list.length})`), all),
      about && h('p', {}, about),
      h(
        'ul',
        {},
        list.map((i, n) =>
          h(
            'li',
            {},
            h('label', { className: 'check' }, boxes[n], h('span', {}, i.title, i.sub && h('small', {}, i.sub))),
          ),
        ),
      ),
    ];
  };
  tally();
  show(
    'Review changes',
    [
      h(
        'div',
        { className: 'row' },
        go,
        btn('Back', () => importSheet(app)),
      ),
      group('added', 'New'),
      group('changed', 'Changed'),
      group('removed', 'Missing from the import', 'Kept unless you tick them. Ticked items are deleted.'),
    ],
    () => review(app, inc),
    'review',
  );
}
