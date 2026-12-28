import { useState } from 'react';
import { find, must, pathOf } from '../core/layout';
import { kindKey } from '../core/looks';
import { patterns } from '../core/projects';
import { insideOf, topsOf } from '../core/several';
import { kindHints } from '../core/structures';
import { rulesOf } from '../core/theme';
import { isEnter } from '../dom';
import { plural, untitled } from '../state/actions';
import { eachPicked, groupPicked, movePicked, setKinds } from '../state/several';
import { useBoard, useUi } from '../state/ui';
import { Button, Chips, Field, Row, TextInput } from '../ui/controls';
import { Sheet } from './Sheet';
import { Swatches } from './Swatches';

/** What several blocks can be given at once. */
export function Several() {
  const board = useBoard(),
    picked = useUi((s) => s.picked),
    blocks = [...(picked ?? [])].map((id) => find(board, id)).filter((b) => !!b),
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
    tops = topsOf(board, picked!),
    own = insideOf(board, tops),
    parents = new Set(tops.map((id) => must(board, id).parent ?? '')),
    known = [...new Set([...board.blocks.map((b) => b.kind), ...(patterns(board).kinds ?? []).map((p) => p.name)])],
    names = [...known, ...kindHints(board).filter((k) => !known.includes(k))].filter((k) => k && k !== text);
  const give = (kind: string) => {
    setText(kind);
    if (kinds.size > 1 || kindKey(kind) !== [...kinds][0]) setKinds(kind);
  };
  return (
    <Sheet title={`Edit ${plural(blocks.length, 'block')}`}>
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
      <div className="cap">Colour</div>
      <Swatches
        id="several"
        value={shown.size === 1 ? [...shown][0] : ''}
        onPick={(c, key) => {
          eachPicked((it) => Object.assign(it, { color: c, ownColor: true }), key);
        }}
      />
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
      <Row>
        <Button onClick={groupPicked}>Group in a new block</Button>
      </Row>
    </Sheet>
  );
}
