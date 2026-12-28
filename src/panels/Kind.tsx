// A block's kind, and what every new block of that kind starts with.
import { useEffect, useLayoutEffect, useRef, type FocusEvent } from 'react';
import { covers, dropPattern, patternFrom, patternOf, styleKind } from '../core/kinds';
import { must, reflow } from '../core/layout';
import { giveKind, patterns, project } from '../core/projects';
import { change, keepStep, S } from '../core/store';
import { kindHints } from '../core/structures';
import type { Block, Board, Project, Theme } from '../core/types';
import { $, isEnter } from '../dom';
import { toast } from '../state/actions';
import { saveProject, useProject } from '../state/projects';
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
  if (keepStep(stepOf(id))) edit(id, giveKind, stepOf(id));
}

export function KindField({ b }: { b: Block }) {
  const board = useBoard(),
    { id } = b,
    input = useRef<HTMLInputElement>(null),
    held = useRef<{ el: Element; top: number } | null>(null);
  const used = [...new Set([...board.blocks.map((x) => x.kind), ...(patterns(board).kinds ?? []).map((p) => p.name)])]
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
              giveKind(board, it);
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
    home = useProject(),
    known = patternOf(patterns(board), kind),
    has = known && (known.fields.length || (known.color && !known.linked)) ? known : undefined, // how they look is shown elsewhere
    mine = patternFrom(b);
  if (!kind || (!has && !mine.fields.length)) return null;
  // In a project it holds for every board there.
  const inProject = (said: string, fn: (p: Project) => void) => {
    const next = structuredClone(home!);
    fn(next);
    saveProject(next);
    toast(said, 'Undo', () => saveProject({ ...(project(home!.id) ?? home!), kinds: home!.kinds }));
  };
  const put = (to: Theme) => styleKind(to, kind, { fields: mine.fields });
  /** The fields go, and a colour that only new ones got. How they all look is the theme's. */
  const forget = (from: Theme) => {
    const { look, linked, color } = patternOf(from, kind) ?? {};
    dropPattern(from, kind);
    styleKind(from, kind, { look, color: linked && color });
  };
  const save = () => (home ? inProject(`Saved for every board in ${home.name}`, (p) => put(p)) : change((x) => put(x)));
  const drop = () => {
    if (patternOf(board, kind)) change((x) => forget(x));
    if (home && patternOf(home, kind)) inProject('Removed', (p) => forget(p));
  };
  if (!has)
    return (
      <div className="said pattern">
        <Button onClick={save}>Start every new “{kind}” with these fields</Button>
      </div>
    );
  const same = covers(mine, has),
    color = has.color && !has.linked ? ' and a colour' : '';
  return (
    <div className="said pattern">
      <span>
        Every new “{kind}”{home && patternOf(home, kind) ? ` in ${home.name}` : ''} starts with{' '}
        {same ? 'these fields' + color : has.fields.length ? has.fields.join(', ') + color : 'a colour'}.
      </span>
      {!same && mine.fields.length > 0 && <Button onClick={save}>Update</Button>}
      {!b.fields.length && has.fields.length > 0 && <Button onClick={() => edit(b.id, giveKind)}>Use here</Button>}
      <Button aria-label="Remove pattern" onClick={drop}>
        Remove
      </Button>
    </div>
  );
}
