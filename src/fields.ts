// Rows of "name: value" in a block's card. The rows live here while being typed; only clean ones reach the board,
// so a nameless or repeated row is kept as a draft instead of being lost or saved wrongly.
import type { App, Block, Content, Field } from './types';
import { h, hold, type Props } from './dom';
import { cleanFields, fieldName } from './formats';
import { find, reflow } from './layout';
const DRAFTS = 'blockplan.fieldrows',
  low = (s: unknown) =>
    String(s || '')
      .trim()
      .toLowerCase();
let serial = 0;

// Most used first; `list` may repeat.
const ranked = (list: string[]) => {
  const n = new Map<string, { t: string; n: number }>();
  for (const t of list) {
    if (!t) continue;
    const k = low(t),
      x = n.get(k);
    if (x) x.n++;
    else n.set(k, { t, n: 1 });
  }
  return [...n.values()].sort((a, b) => b.n - a.n).map((x) => x.t);
};
export function suggestNames(board: Content, id: string) {
  const kind = low(find(board, id)?.kind),
    others = board.blocks.filter((b) => b.id !== id && (!kind || low(b.kind) === kind));
  return ranked(others.flatMap((b) => (b.fields || []).map((f) => f.name)));
}
export const suggestValues = (board: Content, id: string, name: string) =>
  ranked(
    board.blocks
      .filter((b) => b.id !== id)
      .flatMap((b) => (b.fields || []).filter((f) => low(f.name) === low(name)).map((f) => f.value)),
  );
export const fieldText = (b: Block) => (b.fields || []).map((f) => f.name + ': ' + f.value).join(' ');
export const fieldList = (b: Block) =>
  b.fields?.length
    ? h(
        'dl',
        {},
        b.fields.map((f) => h('div', {}, h('dt', {}, f.name), h('dd', {}, f.value || '–'))),
      )
    : null;

const split = (text: string): Field => {
  const t = text.replace(/^\s*[-*] /, ''),
    i = t.indexOf(':');
  return i < 0 ? { name: t.trim(), value: '' } : { name: t.slice(0, i).trim(), value: t.slice(i + 1).trim() };
};

interface Inputs {
  name: HTMLInputElement;
  value: HTMLInputElement;
  up: HTMLButtonElement;
  row: HTMLElement;
}
/** One line of the editor; `el` is there once it has been drawn. */
interface Row extends Field {
  n: number;
  el?: Inputs;
}
type Side = 'name' | 'value';

/** Call `refresh` when the block's kind changes. */
export function fieldsEditor(app: App, id: string): { el: HTMLElement; refresh(): void } {
  const { store, S, change } = app,
    slot = S.board.id + '/' + id;
  const drafts = (): Record<string, Field[] | undefined> => {
    try {
      return JSON.parse(store.get(DRAFTS) ?? '{}') || {};
    } catch {
      return {};
    }
  };
  const make = ({ name = '', value = '' }: Partial<Field>): Row => ({
    n: ++serial,
    name: String(name),
    value: String(value),
  });
  const saved = cleanFields(find(S.board, id)?.fields),
    old = drafts()[slot],
    draft = Array.isArray(old) ? old : [];
  // A draft still matching the board is taken whole. After an undo only its nameless rows are added back.
  const same = JSON.stringify(cleanFields(draft)) === JSON.stringify(saved);
  const rows = (draft.length && same ? draft : [...saved, ...draft.filter((r) => !fieldName(r?.name) && r?.value)]).map(
    make,
  );
  let active: { r: Row; part: Side } | null = null; // { row, part } being typed in

  const list = h('div', { className: 'frows' }),
    strip = h('div', { className: 'row chips fstrip' }),
    warn = h('p', { className: 'fwarn', role: 'status', hidden: true });
  const el = h(
    'div',
    { className: 'fields', role: 'group', 'aria-label': 'Fields' },
    h('div', { className: 'cap' }, 'Fields'),
    strip,
    list,
    warn,
  );

  function commit(row?: Row) {
    // typing in one row undoes as one step; adding, moving and removing are steps of their own
    change(
      (b) => {
        const it = find(b, id);
        if (it) {
          it.fields = cleanFields(rows);
          reflow(b, id);
        }
      },
      row ? 'field' + id + row.n : '',
    );
    const all = drafts();
    delete all[slot];
    if (cleanFields(rows).length < rows.filter((r) => r.name.trim() || r.value.trim()).length)
      all[slot] = rows.map(({ name, value }) => ({ name, value }));
    const keys = Object.keys(all);
    while (keys.length > 20) delete all[keys.shift()!];
    store.put(DRAFTS, JSON.stringify(all));
    check();
  }
  function check() {
    const seen = new Set<string>(),
      notes: string[] = [];
    for (const r of rows) {
      const k = low(fieldName(r.name)),
        twice = k && seen.has(k),
        bare = !k && r.value.trim();
      if (k) seen.add(k);
      r.el?.name.setAttribute('aria-invalid', String(!!(twice || bare)));
      if (twice) notes.push(`“${r.name.trim()}” is already used above, so this one is not saved yet.`);
      else if (bare) notes.push('A value needs a name to be saved.');
    }
    warn.hidden = !notes.length;
    warn.textContent = notes[0] || '';
    rows.forEach((r, i) => {
      if (r.el) r.el.up.disabled = !i;
    });
  }
  const write = (r: Row, name: string, value: string) => {
    r.name = name;
    r.value = value;
    if (!r.el) return;
    if (r.el.name.value !== name) r.el.name.value = name;
    if (r.el.value.value !== value) r.el.value.value = value;
  };
  function fill(r: Row, items: Field[]) {
    // first item goes into this row when it is free, the rest follow it
    const at = rows.indexOf(r);
    let next = at + 1,
      end = r;
    items.forEach((it, i) => {
      if (!i && !r.value.trim()) return write(r, it.name, it.value);
      end = make(it);
      rows.splice(next++, 0, end);
    });
    draw();
    commit();
    end.el?.value.focus();
  }
  function build(r: Row): Inputs {
    const input = (part: Side, label: string, extra: Props<'input'>) =>
      h('input', {
        id: `f-${part}-${r.n}`,
        className: 'f' + part,
        value: r[part],
        'aria-label': label,
        placeholder: label,
        autocomplete: 'off',
        onfocus: () => {
          active = { r, part };
          suggest();
        },
        onblur: () => {
          if (active?.r === r && active.part === part) {
            active = null;
            suggest();
          }
        },
        ...extra,
      });
    const name = input('name', 'Name', {
      enterKeyHint: 'next',
      autocapitalize: 'none',
      oninput: () => {
        // "status: done" typed or dropped in here belongs to both boxes
        if (name.value.includes(':')) {
          const s = split(name.value);
          write(r, s.name, s.value || r.value);
          commit(r);
          value.focus();
        } else {
          r.name = name.value;
          commit(r);
          suggest();
        }
      },
      onkeydown: (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          value.focus();
        } else if (e.key === 'Backspace' && !name.value && !value.value) {
          e.preventDefault();
          drop(r);
        }
      },
      onpaste: (e) => paste(e, r),
    });
    const value = input('value', 'Value', {
      enterKeyHint: 'next',
      oninput: () => {
        r.value = value.value;
        commit(r);
        suggest();
      },
      onkeydown: (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          if (r.name.trim()) add();
          else name.focus();
        }
      },
      onpaste: (e) => paste(e, r),
    });
    const up = h(
      'button',
      {
        type: 'button',
        className: 'fbtn',
        'aria-label': 'Move field up',
        onclick: () => {
          const i = rows.indexOf(r);
          if (i < 1) return;
          [rows[i - 1], rows[i]] = [r, rows[i - 1]];
          draw();
          commit();
          (up.disabled ? value : up).focus({ preventScroll: true });
        },
      },
      '↑',
    );
    const del = h(
      'button',
      { type: 'button', className: 'fbtn', 'aria-label': 'Remove field', onclick: () => drop(r) },
      '×',
    );
    return { name, value, up, row: h('div', { className: 'frow' }, name, value, up, del) };
  }
  function paste(e: ClipboardEvent, r: Row) {
    const text = e.clipboardData?.getData('text') || '',
      lines = text.split(/\r?\n/).filter((t) => t.trim());
    if (lines.length < 2 || !lines.every((t) => t.includes(':'))) return; // one line is handled as typing
    e.preventDefault();
    fill(r, lines.map(split));
  }
  function drop(r: Row) {
    const i = rows.indexOf(r);
    rows.splice(i, 1);
    active = null;
    draw();
    commit();
    suggest();
  }
  function add(name = '') {
    let r = rows.find((x) => !x.name.trim() && !x.value.trim());
    if (!r) {
      r = make({});
      rows.push(r);
    }
    r.name = name;
    draw();
    write(r, name, r.value);
    if (name) commit(r);
    else check();
    r.el?.[name ? 'value' : 'name'].focus();
  }
  function draw() {
    // rows already on screen are kept, so typing is never interrupted
    const want = rows.map((r) => (r.el ||= build(r)).row);
    for (const x of [...list.children] as HTMLElement[]) if (!want.includes(x)) x.remove();
    want.forEach((x, i) => {
      if (list.children[i] !== x) list.insertBefore(x, list.children[i] || null);
    });
    check();
  }
  // One strip in a fixed place: names normally, values while a value is being typed. Pressing a chip keeps the keyboard up.
  const chip = (text: string, onclick: () => void, cls = '') =>
    h('button', { type: 'button', className: cls, onpointerdown: hold, onmousedown: hold, onclick }, text);
  let shown = '';
  function suggest() {
    const now = active,
      used = new Set(rows.filter((x) => x !== now?.r || now.part !== 'name').map((x) => low(x.name)));
    let items: string[] = [],
      act = (n: string) => add(n),
      label = 'Suggested names';
    if (now?.part === 'value' && now.r.name.trim()) {
      const r = now.r;
      const all = suggestValues(S.board, id, r.name).filter((v) => low(v) !== low(r.value)),
        hit = all.filter((v) => low(v).includes(low(r.value)));
      items = hit.length ? hit : all;
      act = (v) => {
        write(r, r.name, v);
        commit(r);
        suggest();
      };
      label = 'Suggested values';
    }
    if (!items.length) {
      const r = now?.part === 'name' ? now.r : null;
      items = suggestNames(S.board, id).filter((n) => !used.has(low(n)));
      if (r) items = items.filter((n) => low(n).includes(low(r.name)) && low(n) !== low(r.name));
      act = r
        ? (n) => {
            write(r, n, r.value);
            commit(r);
            r.el?.value.focus();
          }
        : (n) => add(n);
      label = 'Suggested names';
    }
    items = items.slice(0, 12);
    const sig = JSON.stringify([label, now?.part, now?.r.n, items]);
    if (sig === shown) return;
    shown = sig;
    strip.setAttribute('aria-label', label);
    strip.replaceChildren(
      chip('+ Field', () => add(), 'plus'),
      ...items.map((t) => chip(t, () => act(t))),
    );
    strip.scrollLeft = 0;
  }
  draw();
  suggest();
  return { el, refresh: suggest };
}
