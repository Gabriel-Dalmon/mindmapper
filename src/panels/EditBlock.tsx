import { arrange, find, kidsOf, nameOf, pathOf, reflow, rootOf, within, must } from '../core/layout';
import { change } from '../core/store';
import type { Link } from '../core/types';
import {
  closePanel,
  duplicate,
  enter,
  flatten,
  jump,
  makeSubgraph,
  moveInto,
  openPanel,
  removeBlock,
  startLink,
  tapLink,
  untitled,
} from '../state/actions';
import { useBoard } from '../state/ui';
import { Button, Field, ListRow, Row, TextInput } from '../ui/controls';
import { FieldsEditor } from './FieldsEditor';
import { KindField, KindPattern } from './Kind';
import { LookField } from './LookField';
import { NoteField } from './NoteField';
import { Refs } from './Refs';
import { ShapeField } from './ShapeField';
import { Sheet } from './Sheet';
import { Named } from './Suggested';
import { Swatches } from './Swatches';
import { Totals } from './Totals';

export function EditBlock({ id, focus, refs }: { id: string; focus?: boolean; refs?: boolean }) {
  const board = useBoard(),
    b = find(board, id);
  if (!b) return null;
  const rename = (title: string) =>
    change((x) => {
      must(x, id).title = title;
      reflow(x, id);
    }, 'title' + id);
  const kids = kidsOf(board, id);
  return (
    <Sheet title="Edit block">
      <Field label="Name">
        <TextInput
          id="f-title"
          value={b.title}
          placeholder="Name this block"
          autoFocus={focus}
          onText={rename}
          onKeyDown={(e) => e.key === 'Enter' && closePanel()}
        />
      </Field>
      <KindField b={b} />
      <FieldsEditor id={id} />
      <KindPattern b={b} />
      <NoteField
        id={id}
        part="note"
        label="Note"
        value={b.note}
        placeholder="Anything worth remembering. @ names a block"
      />
      <NoteField
        id={id}
        part="detail"
        label="Hidden note"
        value={b.detail}
        placeholder="Only shown here, when the card is open"
      />
      <Swatches
        id={id}
        value={b.color}
        onPick={(c, key) =>
          change((x) => {
            must(x, id).color = c;
          }, key)
        }
      />
      <LookField b={b} />
      <ShapeField b={b} />
      <h3>Links</h3>
      <LinkList id={id} />
      <Row>
        <Button onClick={() => startLink(id)}>Link to…</Button>
        <Button onClick={() => openPanel({ name: 'path', id })}>Find a path to…</Button>
      </Row>
      <Refs id={id} show={refs} />
      <Named id={id} />
      {kids.length > 0 && (
        <>
          <h3>Inside</h3>
          <ul>
            {kids.map((k) => (
              <ListRow key={k.id} title={untitled(k)} sub={k.kind} onPick={() => jump(k.id)} />
            ))}
          </ul>
        </>
      )}
      <Totals b={b} />
      <h3>Subgraph</h3>
      <p>
        {b.graph
          ? 'This block holds a whole graph on its own canvas.'
          : 'Give this block its own canvas, with a whole graph inside.'}
      </p>
      <Row>
        {b.graph ? (
          <Button look="fill" onClick={() => enter(id)}>
            Open subgraph
          </Button>
        ) : (
          <Button onClick={() => makeSubgraph(id)}>Make a subgraph</Button>
        )}
        <Button onClick={() => openPanel({ name: 'insert', into: id })}>Put a saved board inside…</Button>
        {b.graph && <Button onClick={() => flatten(id)}>Show contents here</Button>}
      </Row>
      <Field label="Placed in">
        <select id="f-parent" value={b.parent ?? ''} onChange={(e) => moveInto(id, e.target.value || null)}>
          <option value="">The board itself</option>
          {board.blocks
            .filter((x) => !within(board, x.id, id))
            .map((x) => (
              <option key={x.id} value={x.id}>
                {[pathOf(board, x), untitled(x)].filter(Boolean).join(' / ')}
              </option>
            ))}
        </select>
      </Field>
      <Row>
        {kids.length > 1 && (
          <Button
            onClick={() =>
              change((x) => {
                arrange(x, id);
                reflow(x, id);
              })
            }
          >
            Tidy contents
          </Button>
        )}
        <Button onClick={() => openPanel({ name: 'moveOut', id })}>Move to another board…</Button>
        <Button onClick={() => openPanel({ name: 'compare', id, also: [] })}>Compare with…</Button>
        <Button onClick={() => duplicate(id)}>Duplicate</Button>
        <Button look="bad" onClick={() => removeBlock(id)}>
          Delete
        </Button>
      </Row>
    </Sheet>
  );
}

function LinkList({ id }: { id: string }) {
  const board = useBoard(),
    links = board.links.filter((l) => l.from === id || l.to === id);
  if (!links.length) return <p>Not linked to anything yet.</p>;
  const line = (l: Link) => {
    const out = l.from === id,
      other = out ? l.to : l.from,
      sign = l.dir === '->' ? (out ? '→ ' : '← ') : l.dir === '<->' ? '↔ ' : '— ',
      far =
        other &&
        rootOf(board, other) !== rootOf(board, id) &&
        'in ' + (pathOf(board, must(board, other)) || board.name);
    return (
      <ListRow
        key={l.id}
        title={sign + (other ? nameOf(board, other) : 'a place on the map')}
        sub={[l.label, far].filter(Boolean).join(', ')}
        onPick={() => (other ? jump(other) : tapLink(l.id))}
      >
        <Button look="act" onClick={() => tapLink(l.id)}>
          Edit
        </Button>
      </ListRow>
    );
  };
  return <ul>{links.map(line)}</ul>;
}
