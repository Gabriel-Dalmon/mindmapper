// A block's kind, and what every new block of that kind starts with.
import { useEffect, useLayoutEffect, useRef, type FocusEvent } from 'react';
import { covers, dropPattern, followKind, patternFrom, patternOf, setPattern } from '../core/kinds';
import { must, reflow } from '../core/layout';
import { change, keepStep, S } from '../core/store';
import { kindHints } from '../core/structures';
import type { Block, Board } from '../core/types';
import { $, isEnter } from '../dom';
import { useBoard } from '../state/ui';
import { Button, Chips, Field, TextInput } from '../ui/controls';

const stepOf = (id: string) => 'kind' + id;
function edit(id: string, fn: (b: Board, it: Block) => void, key = '') {
  change((b) => {
    fn(b, must(b, id));
    reflow(b, id);
  }, key);
}
/** Runs once a typed kind is whole, so a shorter kind passed on the way never counts. Part of the same undo step. */
function typed(id: string) {
  if (keepStep(stepOf(id))) edit(id, followKind, stepOf(id));
}

export function KindField({ b }: { b: Block }) {
  const board = useBoard(),
    { id } = b,
    input = useRef<HTMLInputElement>(null),
    held = useRef<{ el: Element; top: number } | null>(null);
  const used = [...new Set([...board.blocks.map((x) => x.kind), ...(board.kinds ?? []).map((p) => p.name)])]
      .filter((k) => k && k !== b.kind)
      .slice(0, 12),
    kinds = [...used, ...kindHints(board).filter((k) => k !== b.kind && !used.includes(k))];
  useEffect(() => () => typed(id), [id]); // closing the card tells a focused field nothing
  const leave = (e: FocusEvent) => {
    const el = e.relatedTarget,
      was = S.board;
    typed(id);
    held.current = el && S.board !== was ? { el, top: el.getBoundingClientRect().top } : null;
  };
  // Fields may just have appeared above whatever was pressed: keep it under the finger.
  useLayoutEffect(() => {
    const to = held.current;
    held.current = null;
    if (to?.el.isConnected) $('sheet').scrollTop += to.el.getBoundingClientRect().top - to.top;
  }, [b]);
  return (
    <>
      <Field label="Kind">
        <TextInput
          id="f-kind"
          ref={input}
          value={b.kind}
          placeholder="room, person, street…"
          onText={(t) => edit(id, (_, it) => (it.kind = t.replace(/[()]/g, '')), stepOf(id))}
          onKeyDown={(e) => isEnter(e) && e.currentTarget.blur()}
          onBlur={leave}
        />
      </Field>
      <Chips
        typing // or leaving the field would settle the half-typed kind first
        items={kinds}
        onPick={(k) => {
          edit(
            id,
            (board, it) => {
              it.kind = k;
              followKind(board, it);
            },
            stepOf(id),
          );
          input.current!.blur();
        }}
      />
    </>
  );
}

/** One quiet line under the fields: makes them what the kind starts with, or says what that is. */
export function KindPattern({ b }: { b: Block }) {
  const board = useBoard(),
    kind = b.kind.trim(),
    has = patternOf(board, kind),
    mine = patternFrom(b);
  if (!kind || (!has && !mine.fields.length)) return null;
  const save = () => change((x) => setPattern(x, mine));
  if (!has)
    return (
      <div className="said pattern">
        <Button onClick={save}>
          Start every new “{kind}” with these fields{mine.color && ' and this colour'}
        </Button>
      </div>
    );
  const same = covers(mine, has),
    color = has.color ? ' and colour' : '';
  return (
    <div className="said pattern">
      <span>
        Every new “{kind}” starts with{' '}
        {same ? 'these fields' + color : has.fields.length ? has.fields.join(', ') + color : 'a colour'}.
      </span>
      {!same && mine.fields.length > 0 && <Button onClick={save}>Update</Button>}
      {!b.fields.length && has.fields.length > 0 && <Button onClick={() => edit(b.id, followKind)}>Use here</Button>}
      <Button aria-label="Remove pattern" onClick={() => change((x) => dropPattern(x, kind))}>
        Remove
      </Button>
    </div>
  );
}
