import { arrange, reflow } from '../core/spacing';
import { find, kidsOf, nameOf, pathOf, rootOf, within, must } from '../core/tree';
import { change } from '../core/store';
import { $ } from '../dom';
import type { Link } from '../core/types';
import { closePanel, openPanel, untitled } from '../state/messages';
import { duplicate, flatten, makeSubgraph, moveInto, removeBlocks } from '../state/edits';
import { enter, jump, startLink, tapLink } from '../state/moving';
import { startWalk } from '../state/walking';
import { useBoard } from '../state/ui';
import { Button, Check, Field, ListRow, Row, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { FieldsEditor } from './FieldsEditor';
import { KindField, KindPattern } from './Kind';
import { ListField, setList } from './ListField';
import { LookField } from './LookField';
import { NoteField } from './NoteField';
import { Refs } from './Refs';
import { ShapeField } from './ShapeField';
import { Sheet } from './Sheet';
import { Named } from './Suggested';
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
  const kids = kidsOf(board, id),
    root = rootOf(board, id);
  return (
    <Sheet
      title="Edit block"
      tools={
        <Button className="ic" aria-label="Duplicate" onClick={() => duplicate(id)}>
          <Icon name="copy" />
        </Button>
      }
    >
      <Field label="Name">
        <TextInput
          id="f-title"
          value={b.title}

          autoFocus={focus}
          onText={rename}
          onKeyDown={(e) => e.key === 'Enter' && closePanel()}
        />
      </Field>
      {b.list && <ListField b={b} list={b.list} />}
      <KindField b={b} />
      <FieldsEditor id={id} />
      <KindPattern b={b} />
      <NoteField id={id} part="note" label="Note" value={b.note} placeholder="Type @ to mention a block" />
      <NoteField id={id} part="detail" label="Hidden note" value={b.detail} placeholder="Never shown on the card" />
      <LookField b={b} />
      <ShapeField b={b} />
      <h3>Links</h3>
      <LinkList id={id} />
      <Row>
        <Button onClick={() => startLink([id])}>Link to…</Button>
        <Button onClick={() => openPanel({ name: 'path', id })}>Find a path…</Button>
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
      {!b.list && (
        <>
          <h3>Live list</h3>
          <p>Shows other blocks by kind or field, and keeps itself up to date.</p>
          <Row>
            <Button
              onClick={() => {
                setList(id, kids.length ? { from: 'inside' } : {});
                $('sheet').scrollTop = 0;
              }}
            >
              List blocks here
            </Button>
          </Row>
        </>
      )}
      <h3>Subgraph</h3>
      {!b.graph && <p>Gives this block a map of its own.</p>}
      <Row>
        {b.graph ? (
          <Button look="fill" onClick={() => enter(id)}>
            Open subgraph
          </Button>
        ) : (
          <Button onClick={() => makeSubgraph(id)}>Make subgraph</Button>
        )}
        <Button onClick={() => openPanel({ name: 'insert', into: id })}>Insert a board…</Button>
        {b.graph && <Button onClick={() => flatten(id)}>Show contents on card</Button>}
      </Row>
      {root && (
        <Check
          checked={!!b.entrance}
          onPick={(on) =>
            change((x) => {
              const it = must(x, id);
              if (on) it.entrance = true;
              else delete it.entrance;
              reflow(x, id);
            })
          }
        >
          Entrance
          <small>Walking into {nameOf(board, root)} shows only its entrances.</small>
        </Check>
      )}
      <Field label="Placed in">
        <select id="f-parent" value={b.parent ?? ''} onChange={(e) => moveInto([id], e.target.value || null)}>
          <option value="">{board.name}</option>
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
        <Button onClick={() => openPanel({ name: 'moveOut', ids: [id] })}>Move to board…</Button>
        <Button onClick={() => openPanel({ name: 'compare', id, also: [] })}>Compare…</Button>
        <Button onClick={() => startWalk(id)}>Walk from here</Button>
        <Button look="bad" onClick={() => removeBlocks([id])}>
          Delete
        </Button>
      </Row>
    </Sheet>
  );
}

function LinkList({ id }: { id: string }) {
  const board = useBoard(),
    links = board.links.filter((l) => l.from === id || l.to === id);
  if (!links.length) return <p>No links yet.</p>;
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
        title={sign + (other ? nameOf(board, other) : 'a spot on the map')}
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
