// Rows of "name: value" in a block's card. The rows live here while being typed; only clean ones reach the board,
// so a nameless or repeated row is kept as a draft instead of being lost or saved wrongly.
import { useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { withPatterns } from '../core/projects';
import { deleteDraft, readDraft, split, suggestNames, suggestValues, writeDraft } from '../core/fields';
import { cleanFields } from '../core/clean';
import { fieldName, low } from '../core/words';
import { find, must } from '../core/tree';
import { reflow } from '../core/spacing';
import { uses } from '../core/rename';
import { change } from '../core/store';
import type { Field } from '../core/types';
import { isEnter } from '../dom';
import { openPanel, toast } from '../state/messages';
import { useBoard } from '../state/ui';
import { Button } from '../ui/controls';

interface RowData extends Field {
  n: number;
}
type Side = 'name' | 'value';
interface Spot {
  n: number;
  part: Side;
}
let serial = 0;
const make = ({ name = '', value = '' }: Partial<Field> = {}): RowData => ({ n: ++serial, name, value }),
  same = (a: Field[], b: Field[]) => JSON.stringify(cleanFields(a)) === JSON.stringify(cleanFields(b));
/** A draft still matching the board is taken whole. After an undo only its nameless rows are added back. */
function firstRows(slot: string, saved: Field[]) {
  const draft = readDraft(slot);
  return (
    draft.length && same(draft, saved) ? draft : [...saved, ...draft.filter((r) => !fieldName(r.name) && r.value)]
  ).map(make);
}
/** What is wrong with the rows, by row, and in words. */
function check(rows: RowData[]) {
  const seen = new Set<string>(),
    bad = new Set<number>(),
    notes: string[] = [];
  for (const r of rows) {
    const k = low(fieldName(r.name)),
      twice = k && seen.has(k),
      bare = !k && r.value.trim();
    if (k) seen.add(k);
    if (twice || bare) bad.add(r.n);
    if (twice) notes.push(`“${r.name.trim()}” is already used above, so this one is not saved yet.`);
    else if (bare) notes.push('A value needs a name to be saved.');
  }
  return { bad, note: notes[0] };
}

export function FieldsEditor({ id }: { id: string }) {
  const board = useBoard(),
    slot = board.id + '/' + id,
    saved = find(board, id)?.fields ?? [];
  const [rows, setRows] = useState(() => firstRows(slot, saved)),
    [active, setActive] = useState<Spot | null>(null),
    aim = useRef<Spot | null>(null),
    was = useRef(''); // the name of a field before it was typed over
  // The board moved on without this editor, by an undo for example.
  // A row just opened stays, because it may be the one being typed in.
  const current = same(rows, saved) ? rows : [...firstRows(slot, saved), ...rows.filter((r) => !r.name && !r.value)];
  if (current !== rows) setRows(current);

  // Runs before the tap or key press is over, so a phone keeps its keyboard open.
  useLayoutEffect(() => {
    const to = aim.current;
    aim.current = null;
    if (to) document.getElementById(`f-${to.part}-${to.n}`)?.focus();
  });
  /** Typing in one row undoes as one step; adding, moving and removing are steps of their own. */
  function commit(next: RowData[], typedIn?: RowData) {
    setRows(next);
    change(
      (b) => {
        must(b, id).fields = cleanFields(next);
        reflow(b, id);
      },
      typedIn ? 'field' + id + typedIn.n : '',
    );
    const filled = next.filter((r) => r.name.trim() || r.value.trim());
    if (cleanFields(next).length < filled.length)
      writeDraft(
        slot,
        next.map(({ name, value }) => ({ name, value })),
      );
    else deleteDraft(slot);
  }
  const write = (r: RowData, patch: Partial<Field>) =>
    commit(
      current.map((x) => (x.n === r.n ? { ...x, ...patch } : x)),
      r,
    );
  const focus = (r: { n: number }, part: Side) => (aim.current = { n: r.n, part });
  function type(r: RowData, part: Side, text: string) {
    // "status: done" typed or dropped into the name belongs to both boxes
    if (part === 'name' && text.includes(':')) {
      const s = split(text);
      focus(r, 'value');
      write(r, { name: s.name, value: s.value || r.value });
    } else write(r, { [part]: text });
  }
  function add(name = '') {
    const free = current.find((x) => !x.name.trim() && !x.value.trim()),
      r = { ...(free ?? make()), name },
      next = free ? current.map((x) => (x === free ? r : x)) : [...current, r];
    focus(r, name ? 'value' : 'name');
    if (name) commit(next, r);
    else setRows(next);
  }
  function drop(r: RowData) {
    setActive(null);
    commit(current.filter((x) => x !== r));
  }
  function up(r: RowData) {
    const i = current.indexOf(r),
      next = [...current];
    [next[i - 1], next[i]] = [r, next[i - 1]];
    commit(next);
  }
  function paste(e: ClipboardEvent, r: RowData) {
    const lines = e.clipboardData
      .getData('text')
      .split(/\r?\n/)
      .filter((t) => t.trim());
    if (lines.length < 2 || !lines.every((t) => t.includes(':'))) return; // one line is handled as typing
    e.preventDefault();
    // the first goes into this row when it is free, the rest follow it
    const got = lines.map(split).map(make),
      i = current.indexOf(r),
      here = r.value.trim() ? [r, ...got] : [{ ...r, name: got[0].name, value: got[0].value }, ...got.slice(1)];
    focus(here.at(-1)!, 'value');
    commit([...current.slice(0, i), ...here, ...current.slice(i + 1)]);
  }
  function key(e: KeyboardEvent, r: RowData, part: Side) {
    const at = (p: Side) => document.getElementById(`f-${p}-${r.n}`)!;
    if (isEnter(e)) {
      e.preventDefault();
      if (part === 'name') at('value').focus();
      else if (r.name.trim()) add();
      else at('name').focus();
    } else if (e.key === 'Backspace' && part === 'name' && !r.name && !r.value) {
      e.preventDefault();
      drop(r);
    }
  }
  /** Other blocks may want the new name as well. */
  function offer(name: string) {
    const from = was.current,
      to = fieldName(name);
    if (!from || !to || low(from) === low(to) || current.some((x) => low(x.name) === low(from))) return;
    if (uses([board], 'field', from))
      toast(`Rename “${from}” on other blocks too?`, 'Rename…', () =>
        openPanel({ name: 'rename', what: 'field', from, to, id: null, back: { name: 'block', id } }),
      );
  }
  const { bad, note } = check(current);
  const input = (r: RowData, part: Side) => (
    <input
      id={`f-${part}-${r.n}`}
      className={'f' + part}
      value={r[part]}
      aria-label={part === 'name' ? 'Name' : 'Value'}
      placeholder={part === 'name' ? 'Name' : 'Value'}
      aria-invalid={part === 'name' ? bad.has(r.n) : undefined}
      autoComplete="off"
      autoCapitalize={part === 'name' ? 'none' : undefined}
      enterKeyHint="next"
      onChange={(e) => type(r, part, e.target.value)}
      onFocus={() => {
        setActive({ n: r.n, part });
        if (part === 'name') was.current = r.name.trim();
      }}
      onBlur={() => {
        setActive((a) => (a?.n === r.n && a.part === part ? null : a));
        if (part === 'name') offer(r.name);
      }}
      onKeyDown={(e) => key(e, r, part)}
      onPaste={(e) => paste(e, r)}
    />
  );
  return (
    <div className="fields" role="group" aria-label="Fields">
      <div className="cap">Fields</div>
      <Suggestions
        id={id}
        rows={current}
        active={active}
        onAdd={add}
        onFill={(r, part, text) => {
          focus(r, 'value');
          write(r, { [part]: text });
        }}
      />
      <div className="frows">
        {current.map((r, i) => (
          <div className="frow" key={r.n}>
            {input(r, 'name')}
            {input(r, 'value')}
            <Button className="fbtn" aria-label="Move field up" disabled={!i} onClick={() => up(r)}>
              ↑
            </Button>
            <Button className="fbtn" aria-label="Remove field" onClick={() => drop(r)}>
              ×
            </Button>
          </div>
        ))}
      </div>
      <p className="fwarn" role="status" hidden={!note}>
        {note}
      </p>
    </div>
  );
}
/** One strip in a fixed place: names normally, values while a value is being typed. */
function Suggestions(p: {
  id: string;
  rows: RowData[];
  active: Spot | null;
  onAdd: (name?: string) => void;
  onFill: (r: RowData, part: Side, text: string) => void;
}) {
  const board = useBoard(),
    r = p.rows.find((x) => x.n === p.active?.n),
    part = r && p.active?.part;
  let items: string[] = [],
    label = 'Suggested values',
    act = (t: string) => p.onFill(r!, 'value', t);
  if (r && part === 'value' && r.name.trim()) {
    const all = suggestValues(board, p.id, r.name).filter((v) => low(v) !== low(r.value)),
      hit = all.filter((v) => low(v).includes(low(r.value)));
    items = hit.length ? hit : all;
  }
  if (!items.length) {
    const typing = part === 'name' ? r : undefined,
      used = new Set(p.rows.filter((x) => x !== typing).map((x) => low(x.name)));
    label = 'Suggested names';
    items = suggestNames(withPatterns(board), p.id).filter((n) => !used.has(low(n)));
    if (typing) items = items.filter((n) => low(n).includes(low(typing.name)) && low(n) !== low(typing.name));
    act = typing ? (t) => p.onFill(typing, 'name', t) : p.onAdd;
  }
  return (
    <div className="row chips fstrip" aria-label={label} key={label + part + r?.n}>
      <Button typing className="plus" onClick={() => p.onAdd()}>
        + Field
      </Button>
      {items.slice(0, 12).map((t) => (
        <Button typing key={t} onClick={() => act(t)}>
          {t}
        </Button>
      ))}
    </div>
  );
}
