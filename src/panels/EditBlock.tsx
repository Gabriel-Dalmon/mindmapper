import { useState, type CSSProperties } from 'react';
import { arrange, COLORS, find, hexOf, kidsOf, nameOf, pathOf, reflow, rootOf, within, must } from '../core/layout';
import { change, keepStep } from '../core/store';
import { kindHints } from '../core/structures';
import type { Block, Link } from '../core/types';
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
import { Button, Chips, Field, ListRow, Row, TextArea, TextInput } from '../ui/controls';
import { ColorPicker } from './ColorPicker';
import { FieldsEditor } from './FieldsEditor';
import { Refs } from './Refs';
import { Sheet } from './Sheet';

export function EditBlock({ id, focus, refs }: { id: string; focus?: boolean; refs?: boolean }) {
  const board = useBoard(),
    b = find(board, id);
  if (!b) return null;
  const set = (k: 'title' | 'kind' | 'note' | 'detail', v: string) =>
    change((x) => {
      must(x, id)[k] = v;
      reflow(x, id);
    }, k + id);
  const used = [...new Set(board.blocks.map((x) => x.kind))].filter((k) => k && k !== b.kind).slice(0, 12),
    kinds = [...used, ...kindHints(board).filter((k) => k !== b.kind && !used.includes(k))],
    kids = kidsOf(board, id);
  return (
    <Sheet title="Edit block">
      <Field label="Name">
        <TextInput
          id="f-title"
          value={b.title}
          placeholder="Name this block"
          autoFocus={focus}
          onText={(t) => set('title', t)}
          onKeyDown={(e) => e.key === 'Enter' && closePanel()}
        />
      </Field>
      <Field label="Kind">
        <TextInput
          id="f-kind"
          value={b.kind}
          placeholder="room, person, street…"
          onText={(t) => set('kind', t.replace(/[()]/g, ''))}
        />
      </Field>
      <Chips items={kinds} onPick={(k) => set('kind', k)} />
      <FieldsEditor id={id} />
      <Field label="Note">
        <TextArea id="f-note" value={b.note} placeholder="Anything worth remembering" onText={(t) => set('note', t)} />
      </Field>
      <Field label="Hidden note">
        <TextArea
          id="f-detail"
          value={b.detail}
          placeholder="Only shown here, when the card is open"
          onText={(t) => set('detail', t)}
        />
      </Field>
      <Colours b={b} />
      <h3>Links</h3>
      <LinkList id={id} />
      <Row>
        <Button onClick={() => startLink(id)}>Link to…</Button>
      </Row>
      <Refs id={id} show={refs} />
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
        <Button onClick={() => duplicate(id)}>Duplicate</Button>
        <Button look="bad" onClick={() => removeBlock(id)}>
          Delete
        </Button>
      </Row>
    </Sheet>
  );
}

function Colours({ b }: { b: Block }) {
  const board = useBoard(),
    [mixing, setMixing] = useState<string[] | null>(null),
    custom = [...new Set(board.blocks.map((x) => x.color).filter((c) => c.startsWith('#')))].slice(0, 13);
  // While mixing, the swatches stay as they were: a new one could push the picker away under the finger.
  const swatches = mixing ?? custom;
  const set = (c: string, key: string) => {
    keepStep(key); // a whole drag in the picker undoes in one step, however long it takes
    change((x) => {
      must(x, b.id).color = c;
    }, key);
  };
  const swatch = (c: string) => (
    <Button
      key={c}
      aria-label={c}
      aria-pressed={b.color === c}
      style={{ '--c': hexOf(c) } as CSSProperties}
      onClick={() => set(c, 'color' + b.id)}
    />
  );
  return (
    <>
      <div className="row sw" role="group" aria-label="Colour">
        {COLORS.map(swatch)}
        <Button
          className="pick"
          aria-label="Custom colour"
          aria-expanded={!!mixing}
          onClick={() => setMixing(mixing ? null : custom)}
        />
        {swatches.map(swatch)}
      </div>
      {mixing && <ColorPicker value={hexOf(b.color)} onPick={(c) => set(c, 'mix' + b.id)} />}
    </>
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
      far = rootOf(board, other) !== rootOf(board, id) && 'in ' + (pathOf(board, must(board, other)) || board.name);
    return (
      <ListRow
        key={l.id}
        title={sign + nameOf(board, other)}
        sub={[l.label, far].filter(Boolean).join(', ')}
        onPick={() => jump(other)}
      >
        <Button look="act" onClick={() => tapLink(l.id)}>
          Edit
        </Button>
      </ListRow>
    );
  };
  return <ul>{links.map(line)}</ul>;
}
