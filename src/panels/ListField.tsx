// The rule of a live list: where it looks, what it takes and how it shows that.
import { fieldColumns } from '../core/cells';
import { listed, poolOf } from '../core/livelist';
import { kindKey } from '../core/looks';
import { projectOf } from '../core/projects';
import { keyOf } from '../core/refs';
import { reflow } from '../core/spacing';
import { change } from '../core/store';
import { shownValue } from '../core/totals';
import { find, must } from '../core/tree';
import { low } from '../core/words';
import type { Block, ListPlace, LiveList } from '../core/types';
import { isEnter } from '../dom';
import { plural, undoToast, untitled } from '../state/messages';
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
    withOwn = (own?: string) => names([...fields, own ?? '']),
    values = list.field
      ? names(
          ofKind.flatMap((x) =>
            x.b.fields.filter((f) => low(f.name) === low(list.field)).map((f) => shownValue(x.board, x.b, f)),
          ),
        ).filter((v) => low(v) !== low(list.value))
      : [];
  const set = (part: { [K in keyof LiveList]?: LiveList[K] | undefined }, key = '') => {
    const next = { ...list, ...part };
    for (const k of Object.keys(next) as (keyof LiveList)[]) if (!next[k]) delete next[k];
    setList(id, next, key);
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
      <Field label="Where">
        <select
          id="f-lfield"
          value={list.field ?? ''}
          onChange={(e) => set({ field: e.target.value, value: undefined, not: undefined })}
        >
          <option value="">Any fields</option>
          {withOwn(list.field).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </Field>
      {list.field && (
        <>
          <Segmented
            label="Is or is not"
            options={[
              ['is', 'is'],
              ['not', 'is not'],
            ]}
            value={list.not ? 'not' : 'is'}
            onPick={(k) => set({ not: k === 'not' || undefined })}
          />
          <TextInput
            id="f-lvalue"
            value={list.value ?? ''}
            placeholder="Any value"
            aria-label="Value"
            enterKeyHint="done"
            onText={(value) => set({ value }, 'list' + id)}
            onKeyDown={(e) => isEnter(e) && e.currentTarget.blur()}
          />
          <Chips typing items={values.slice(0, 12)} onPick={(value) => set({ value })} />
        </>
      )}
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
      <p role="status">{found.length ? plural(found.length, 'block') + ' found' : 'Nothing found'}</p>
      <ul>
        {found.slice(0, SHOWN).map(({ ref, b: it, board: on, value }) => (
          <ListRow
            key={keyOf(ref)}
            title={untitled(it)}
            sub={[value, on !== board && on.name].filter(Boolean).join(', ')}
            onPick={() => visit(ref, false)}
          />
        ))}
      </ul>
      {found.length > SHOWN && <p>And {found.length - SHOWN} more.</p>}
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
