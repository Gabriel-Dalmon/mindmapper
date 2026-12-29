// The rule of a live list: where it looks, what it takes and how it shows that. New blocks can be added to it here.
import {
  fieldColumns,
  grouped,
  groupName,
  listed,
  poolOf,
  kindKey,
  keyOf,
  shownValue,
  find,
  must,
  low,
  type Block,
  type Condition,
  type ListPlace,
  type LiveList,
} from '@mindmapper/format';
import { useState } from 'react';
import { addToList } from '../core/addtolist';
import { projectOf } from '../core/projects';
import { reflow } from '@mindmapper/layout';
import { change } from '../core/store';
import { isEnter } from '../dom';
import { plural, toast, undoToast, untitled } from '../state/messages';
import { visit } from '../state/moving';
import { useBoards } from '../state/stored';
import { useBoard } from '../state/ui';
import { Button, Chips, Field, ListRow, Row, Segmented, TextInput } from '../ui/controls';

const SHOWN = 30;
/** Each name once, the one written first. */
const names = (all: string[]) => [...new Map(all.filter((n) => n.trim()).map((n) => [low(n), n.trim()])).values()];

export function setList(id: string, list: LiveList | null, key = '') {
  change((b) => {
    const it = must(b, id);
    if (list) it.list = list;
    else delete it.list;
    reflow(b, id);
  }, key);
}
export function ListField({ b, list }: { b: Block; list: LiveList }) {
  const board = useBoard();
  useBoards(); // it may list what is on others
  const { id } = b,
    up = find(board, b.parent),
    home = projectOf(board.id),
    pool = poolOf(board, id, list.from),
    found = listed(board, b),
    kinds = names([list.kind ?? '', ...pool.map((x) => x.b.kind)]).sort((x, y) => x.localeCompare(y)),
    ofKind = pool.filter((x) => !list.kind || kindKey(x.b.kind) === kindKey(list.kind)),
    fields = fieldColumns(ofKind.map((x) => x.b)).map(([, n]) => n),
    withOwn = (own?: string) => names([...fields, own ?? '']);
  const where = list.where ?? [],
    /** What a field says in the blocks the list may take. */
    said = (field: string) =>
      names(
        ofKind.flatMap((x) =>
          x.b.fields.filter((f) => low(f.name) === low(field)).map((f) => shownValue(x.board, x.b, f)),
        ),
      );
  const set = (part: { [K in keyof LiveList]?: LiveList[K] | undefined }, key = '') => {
    const next = { ...list, ...part };
    for (const k of Object.keys(next) as (keyof LiveList)[]) if (!next[k]) delete next[k];
    setList(id, next, key);
  };
  /** Puts `c` in place of condition `i`, or takes that out. */
  const setWhere = (i: number, c: Condition | null, key?: string) => {
    const all = where.toSpliced(i, 1, ...(c ? [c] : []));
    set({ where: all.length ? all : undefined }, key);
  };
  return (
    <div role="group" aria-label="Live list">
      <h3>Lists</h3>
      <div className="pair">
        <Field label="From">
          <select
            id="f-from"
            value={list.from ?? ''}
            onChange={(e) => set({ from: (e.target.value || undefined) as ListPlace | undefined })}
          >
            <option value="">This board</option>
            <option value="inside">Inside this block</option>
            {(up || list.from === 'around') && <option value="around">Inside {up ? untitled(up) : 'the board'}</option>}
            {(home || list.from === 'project') && <option value="project">{home?.name ?? 'The project'}</option>}
          </select>
        </Field>
        <Field label="Of kind">
          <select id="f-lkind" value={list.kind ?? ''} onChange={(e) => set({ kind: e.target.value })}>
            <option value="">Any kind</option>
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
      </div>
      {[...where, null].map((c, i) => (
        <Where
          key={i}
          n={i}
          word={!i ? 'Where' : c && isEither(c, where.slice(0, i)) ? 'Or' : 'And'}
          c={c}
          fields={withOwn(c?.field)}
          values={c ? said(c.field) : []}
          onSet={(next, typing) => setWhere(i, next, typing ? `list${id} ${i}` : '')}
        />
      ))}
      <div className="pair">
        <Field label="Show beside name">
          <select
            id="f-lshow"
            value={list.show ?? ''}
            onChange={(e) =>
              set({ show: e.target.value, sort: e.target.value || list.sort === 'name' ? list.sort : undefined })
            }
          >
            <option value="">Nothing</option>
            {withOwn(list.show).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </Field>
        <Field label="Sort by">
          <select
            id="f-lsort"
            value={list.sort ?? ''}
            onChange={(e) => set({ sort: (e.target.value || undefined) as LiveList['sort'] })}
          >
            <option value="">Order on the board</option>
            <option value="name">Name</option>
            {list.show && <option value="shown">{list.show}</option>}
          </select>
        </Field>
      </div>
      <Field label="Group by">
        <select id="f-lgroup" value={list.group ?? ''} onChange={(e) => set({ group: e.target.value })}>
          <option value="">Nothing</option>
          {withOwn(list.group).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </Field>
      <p role="status">{found.length ? plural(found.length, 'block') + ' found' : 'Nothing found'}</p>
      {grouped(found.slice(0, SHOWN)).map(({ name, entries }) => (
        <div key={name}>
          {list.group && <h3>{groupName(list, name)}</h3>}
          <ul>
            {entries.map(({ ref, b: it, board: on, value }) => (
              <ListRow
                key={keyOf(ref)}
                title={untitled(it)}
                sub={[value, on !== board && on.name].filter(Boolean).join(', ')}
                onPick={() => visit(ref, false)}
              />
            ))}
          </ul>
        </div>
      ))}
      {found.length > SHOWN && <p>And {found.length - SHOWN} more.</p>}
      <AddTo id={id} list={list} groups={list.group ? said(list.group) : []} />
      <Row>
        <Button
          onClick={() => {
            setList(id, null);
            undoToast('List removed');
          }}
        >
          Remove the list
        </Button>
      </Row>
    </div>
  );
}

/** Whether a condition only adds another value that an earlier one may have. */
const isEither = (c: Condition, before: Condition[]) =>
  !c.not && !!c.value && before.some((x) => !x.not && x.value && low(x.field) === low(c.field));

/** One condition. The last one is empty, and picking a field there adds it. */
function Where(p: {
  n: number;
  word: string;
  c: Condition | null;
  fields: string[];
  values: string[];
  onSet: (c: Condition | null, typing?: boolean) => void;
}) {
  const { c, n } = p;
  return (
    <>
      <Field label={p.word}>
        <select
          id={'f-lfield' + n}
          value={c?.field ?? ''}
          onChange={(e) => p.onSet(e.target.value ? { field: e.target.value } : null)}
        >
          <option value="">{n ? 'No other condition' : 'Any fields'}</option>
          {p.fields.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </Field>
      {c && (
        <>
          <Segmented
            label="Is or is not"
            options={[
              ['is', 'is'],
              ['not', 'is not'],
            ]}
            value={c.not ? 'not' : 'is'}
            onPick={(k) => p.onSet(asked(c.field, c.value, k === 'not'))}
          />
          <TextInput
            id={'f-lvalue' + n}
            value={c.value ?? ''}
            placeholder="Any value"
            aria-label="Value"
            enterKeyHint="done"
            onText={(value) => p.onSet(asked(c.field, value, c.not), true)}
            onKeyDown={(e) => isEnter(e) && e.currentTarget.blur()}
          />
          <Chips
            typing
            items={p.values.filter((v) => low(v) !== low(c.value)).slice(0, 12)}
            onPick={(value) => p.onSet(asked(c.field, value, c.not))}
          />
        </>
      )}
    </>
  );
}
const asked = (field: string, value?: string, not?: boolean): Condition => ({
  field,
  ...(value && { value }),
  ...(not && { not: true as const }),
});

/** Adds blocks that have what the list asks for, one after the other. */
function AddTo({ id, list, groups }: { id: string; list: LiveList; groups: string[] }) {
  const [title, setTitle] = useState(''),
    [group, setGroup] = useState('');
  const add = () => {
    if (!title.trim()) return;
    if (addToList(id, title.trim(), group).taken) undoToast('Block added');
    else toast('Added to the board. It is not on the list, because it does not meet every condition.');
    setTitle('');
  };
  return (
    <>
      <Field label={`New ${list.kind || 'block'}`}>
        <TextInput
          id="f-ladd"
          value={title}
          placeholder="Name"
          enterKeyHint="done"
          onText={setTitle}
          onKeyDown={(e) => isEnter(e) && add()}
        />
      </Field>
      {groups.length > 0 && (
        <Field label={list.group!}>
          <select id="f-laddto" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">As the list asks</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </Field>
      )}
      <Row>
        <Button typing disabled={!title.trim()} onClick={add}>
          Add to list
        </Button>
      </Row>
    </>
  );
}
