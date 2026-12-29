import { useState } from 'react';
import { nameOf, rootOf, fieldColumns, find, must, pathOf, kindKey, rulesOf, type Block } from '@mindmapper/format';
import { patterns } from '../core/projects';
import { insideOf, topsOf, type Side } from '@mindmapper/layout';
import { kindHints } from '../core/structures';
import { isEnter } from '../dom';
import { openPanel, plural, toast, untitled } from '../state/messages';
import { setEntrance } from '../state/edits';
import { startLink } from '../state/moving';
import {
  alignPicked,
  eachPicked,
  groupPicked,
  movePicked,
  setField,
  setKinds,
  spacePicked,
  tidyPicked,
} from '../state/several';
import { useBoard, useDoing } from '../state/ui';
import { Button, Check, Chips, Field, Row, TextInput } from '../ui/controls';
import { Icon, type IconName } from '../ui/Icon';
import { undo } from '../core/store';
import { Sheet } from './Sheet';
import { Swatches } from './Swatches';

const SIDES: [Side, string][] = [
  ['left', 'Left edges'],
  ['centre', 'Centres'],
  ['right', 'Right edges'],
  ['top', 'Top edges'],
  ['middle', 'Middles'],
  ['bottom', 'Bottom edges'],
];
const Tool = (p: { icon: IconName; name: string; off: boolean; onPick: () => void }) => (
  <Button className="ic" aria-label={p.name} title={p.name} disabled={p.off} onClick={p.onPick}>
    <Icon name={p.icon} />
  </Button>
);
/** One field with the same value on every block. */
function FieldForAll({ blocks }: { blocks: Block[] }) {
  const board = useBoard(),
    [name, setName] = useState(''),
    [value, setValue] = useState(''),
    theirs = fieldColumns(blocks).map(([, n]) => n),
    names = fieldColumns(board.blocks, theirs)
      .map(([, n]) => n)
      .filter((n) => n !== name);
  const give = () => {
    if (!setField(name, value)) return;
    toast(`${name.trim()} set on ${plural(blocks.length, 'block')}`, 'Undo', undo);
    setName('');
    setValue('');
  };
  return (
    <div role="group" aria-label="Set a field">
      <div className="cap">Set a field</div>
      <Chips typing items={names.slice(0, 12)} onPick={setName} />
      <div className="frow">
        <TextInput
          className="fname"
          value={name}
          placeholder="Name"
          aria-label="Name"
          autoCapitalize="none"
          enterKeyHint="next"
          onText={setName}
        />
        <TextInput
          className="fvalue"
          value={value}
          placeholder="Value"
          aria-label="Value"
          enterKeyHint="done"
          onText={setValue}
          onKeyDown={(e) => isEnter(e) && give()}
        />
        <Button disabled={!name.trim()} onClick={give}>
          Set
        </Button>
      </div>
    </div>
  );
}
/** What several blocks can be given at once. */
export function Several() {
  const board = useBoard(),
    picked = useDoing('pick')?.ids ?? new Set<string>(),
    blocks = [...picked].map((id) => find(board, id)).filter((b) => !!b),
    kinds = new Set(blocks.map((b) => kindKey(b.kind))),
    [text, setText] = useState(kinds.size === 1 ? blocks[0].kind : '');
  if (!blocks.length)
    return (
      <Sheet title="Edit blocks">
        <p>Nothing selected.</p>
      </Sheet>
    );
  const rules = rulesOf(board),
    shown = new Set(blocks.map((b) => (!b.ownColor && rules.color(b.kind)) || b.color)),
    tops = topsOf(board, picked),
    own = insideOf(board, tops),
    inside = rootOf(board, tops[0]), // what is chosen together lies on one canvas
    parents = new Set(tops.map((id) => must(board, id).parent ?? '')),
    known = [...new Set([...board.blocks.map((b) => b.kind), ...(patterns(board).kinds ?? []).map((p) => p.name)])],
    names = [...known, ...kindHints(board).filter((k) => !known.includes(k))].filter((k) => k && k !== text);
  const give = (kind: string) => {
    setText(kind);
    if (kinds.size > 1 || kindKey(kind) !== [...kinds][0]) setKinds(kind);
  };
  return (
    <Sheet title={`Edit ${plural(blocks.length, 'block')}`}>
      <Row>
        <Button onClick={() => startLink(tops)}>Link to…</Button>
        <Button onClick={groupPicked}>Group in a new block</Button>
        <Button onClick={() => openPanel({ name: 'moveOut', ids: tops })}>Move to board…</Button>
      </Row>
      <div className="cap">Line up</div>
      <div className="row tools" role="group" aria-label="Line up">
        {SIDES.map(([side, name]) => (
          <Tool key={side} icon={side} name={name} off={tops.length < 2} onPick={() => alignPicked(side)} />
        ))}
      </div>
      <Row>
        <Tool icon="across" name="Space evenly across" off={tops.length < 3} onPick={() => spacePicked('x')} />
        <Tool icon="down" name="Space evenly down" off={tops.length < 3} onPick={() => spacePicked('y')} />
        <Button disabled={tops.length < 2} onClick={tidyPicked}>
          Tidy
        </Button>
      </Row>
      <div className="cap">Colour</div>
      <Swatches
        id="several"
        value={shown.size === 1 ? [...shown][0] : ''}
        onPick={(c, key) => {
          eachPicked((it) => Object.assign(it, { color: c, ownColor: true }), key);
        }}
      />
      <Field label="Kind">
        <TextInput
          id="f-kinds"
          value={text}
          placeholder={kinds.size > 1 ? 'Different kinds' : 'room, person, street…'}
          onText={(t) => setText(t.replace(/[()]/g, ''))}
          onKeyDown={(e) => isEnter(e) && e.currentTarget.blur()}
          onBlur={() => (text.trim() || kinds.size === 1) && give(text.trim())}
        />
      </Field>
      <Chips typing items={names.slice(0, 12)} onPick={give} />
      <FieldForAll blocks={blocks} />
      {inside && (
        <Check checked={blocks.every((b) => b.entrance)} onPick={(on) => setEntrance([...picked], on)}>
          Entrances
          <small>Walking into {nameOf(board, inside)} shows only its entrances.</small>
        </Check>
      )}
      <Field label="Placed in">
        <select
          id="f-parents"
          value={parents.size === 1 ? [...parents][0] : '?'}
          onChange={(e) => movePicked(e.target.value || null)}
        >
          {parents.size > 1 && (
            <option value="?" disabled>
              Different places
            </option>
          )}
          <option value="">{board.name}</option>
          {board.blocks
            .filter((b) => !own.has(b.id))
            .map((b) => (
              <option key={b.id} value={b.id}>
                {[pathOf(board, b), untitled(b)].filter(Boolean).join(' / ')}
              </option>
            ))}
        </select>
      </Field>
    </Sheet>
  );
}
