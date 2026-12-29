import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { find, nameOf, pathOf, waysInto } from '../core/tree';
import { listed } from '../core/livelist';
import { hexOf, inkOn } from '../core/palette';
import { keyOf, targetOf } from '../core/refs';
import { themed } from '../core/theme';
import { shownFields } from '../core/totals';
import type { Block, Board, Link, Ref } from '../core/types';
import { endWalk, keepJot, walkBack, walkOver, walkReturn, walkTo } from '../state/walking';
import { untitled } from '../state/messages';
import { useReach } from '../state/refs';
import { ui, useThemed, useUi } from '../state/ui';
import { Button, TextArea } from '../ui/controls';
import { Guarded } from '../ui/Guarded';
import { Picture } from '../ui/Picture';
import { Tagged } from '../ui/Tagged';

const colours = ({ color }: Pick<Block, 'color'> = { color: 'plain' }) =>
  ({ '--c': hexOf(color), '--t': inkOn(color) }) as CSSProperties;

/** The breadcrumb leaves out loops: returning to a place cuts what came after it. */
function pathWalked(trail: string[]) {
  const path: { id: string; i: number }[] = [];
  trail.forEach((id, i) => {
    const at = path.findIndex((x) => x.id === id);
    if (at >= 0) path.length = at;
    path.push({ id, i });
  });
  return path;
}
function Trail({ board, trail }: { board: Board; trail: string[] }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    el.current!.scrollLeft = 1e5;
  }, [trail]);
  return (
    <div className="trail" role="navigation" aria-label="Your trail" ref={el}>
      {pathWalked(trail).flatMap(({ id, i }) =>
        i < trail.length - 1
          ? [
              <Button key={id} onClick={() => walkBack(i)}>
                {nameOf(board, id)}
              </Button>,
              <i key={id + ' next'} aria-hidden="true">
                ›
              </i>,
            ]
          : [
              <span key={id} aria-current="step">
                {nameOf(board, id)}
              </span>,
            ],
      )}
    </div>
  );
}
/** A way to another block. */
function Door({ to, how }: { to: Block; how: string }) {
  const been = useUi((s) => s.been.has(to.id));
  return (
    <Button className="door" style={colours(to)} onClick={() => walkTo(to.id)}>
      {how && <small>{how}</small>}
      <b>{untitled(to)}</b>
      {been && <small className="been">visited</small>}
    </Button>
  );
}
/** The ways a block's refs lead: to blocks on this board, and to other boards. */
function RefDoors({ refs, here }: { refs?: Ref[]; here: string }) {
  const boards = useReach(refs).map(themed),
    [mine, others] = [true, false].map((same) => (refs ?? []).filter((r) => (r.board === here) === same));
  const door = (r: Ref) => {
    const to = targetOf(boards, r);
    if (!to)
      return (
        <Button key={keyOf(r)} className="door" disabled>
          <small>Not found</small>
          <b>{r.title}</b>
        </Button>
      );
    if (to.b && r.board === here) return <Door key={keyOf(r)} to={to.b} how={to.b.kind} />;
    return (
      <Button key={keyOf(r)} className="door" style={colours(to.b)} onClick={() => walkOver(r)}>
        <small>{to.b ? to.board.name : 'Whole board'}</small>
        <b>{to.b ? untitled(to.b) : to.board.name}</b>
      </Button>
    );
  };
  return (
    <>
      <Doors title="Shortcuts">{mine.map(door)}</Doors>
      <Doors title="Shortcuts to other boards">{others.map(door)}</Doors>
    </>
  );
}
const Doors = ({ title, children }: { title: string; children: ReactNode[] }) =>
  children.length ? (
    <>
      <h3>{title}</h3>
      <div className="doors">{children}</div>
    </>
  ) : null;

function Here({ board, b }: { board: Board; b: Block }) {
  const name = useRef<HTMLHeadingElement>(null),
    jot = useUi((s) => s.jot),
    path = pathOf(board, b);
  const focus = () => name.current!.focus({ preventScroll: true });
  useEffect(focus, []);
  const { id } = b,
    mine = board.links.filter((l) => l.from === id || l.to === id),
    into = (l: Link) => l.dir === '->' && l.to === id,
    up = find(board, b.parent);
  const follow = (r: Ref) => (r.board === board.id && find(board, r.block) ? walkTo(r.block!) : walkOver(r));
  const via = (l: Link) => {
    const to = find(board, l.from === id ? l.to : l.from),
      sign = l.dir === '<->' ? '↔ ' : into(l) ? '← ' : l.dir === '->' ? '→ ' : '';
    return to && <Door key={l.id} to={to} how={sign + l.label} />;
  };
  return (
    <div className="page">
      <div className="here" style={colours(b)}>
        <Picture b={b} />
        <small>{[b.kind, path && 'in ' + path].filter(Boolean).join(', ')}</small>
        <h2 tabIndex={-1} ref={name}>
          {untitled(b)}
        </h2>
        {b.fields.length > 0 && (
          <dl>
            {shownFields(board, b).map((f) => (
              <div key={f.name}>
                <dt>{f.name}</dt>
                <dd>{f.value || '–'}</dd>
              </div>
            ))}
          </dl>
        )}
        {b.note && (
          <p>
            <Tagged text={b.note} refs={b.refs} onPick={follow} />
          </p>
        )}
        {b.detail && (
          <details>
            <summary>Hidden note</summary>
            <p>
              <Tagged text={b.detail} refs={b.refs} onPick={follow} />
            </p>
          </details>
        )}
      </div>
      <div className="ways">
        <div className="line">
          <TextArea
            id="f-jot"
            rows={1}
            value={jot}
            placeholder="Add to the note"
            aria-label="Add to this note"
            onText={(jot) => ui.setState({ jot })}
          />
          <Button
            look="fill"
            onClick={() => {
              keepJot();
              focus();
            }}
          >
            Add
          </Button>
        </div>
        <Doors title="Go to">{mine.filter((l) => !into(l)).map(via)}</Doors>
        <Doors title="Comes from">{mine.filter(into).map(via)}</Doors>
        <Doors title="On the list">
          {listed(board, b)
            .slice(0, 60)
            .map(({ board: on, b: to, ref, value }) =>
              on === board ? (
                <Door key={keyOf(ref)} to={to} how={value} />
              ) : (
                <Button key={keyOf(ref)} className="door" style={colours(to)} onClick={() => walkOver(ref)}>
                  <small>{[value, on.name].filter(Boolean).join(', ')}</small>
                  <b>{untitled(to)}</b>
                </Button>
              ),
            )}
        </Doors>
        <Doors title="Inside">
          {waysInto(board, b).map((k) => (
            <Door key={k.id} to={k} how={k.kind} />
          ))}
        </Doors>
        {up && <Doors title="Part of">{[<Door key={up.id} to={up} how={up.kind} />]}</Doors>}
        <RefDoors refs={b.refs} here={board.id} />
        {!mine.length && !b.refs && <p>No links yet.</p>}
      </div>
    </div>
  );
}
/** One block at a time, moving along its links. */
export function Walk() {
  const board = useThemed(),
    trail = useUi((s) => s.walk),
    over = useUi((s) => s.over.length > 0),
    b = find(board, trail?.at(-1) ?? null);
  useEffect(() => {
    addEventListener('pagehide', keepJot);
    return () => removeEventListener('pagehide', keepJot);
  }, []);
  return (
    <section id="walk" role="dialog" aria-modal="true" aria-label="Walk mode" hidden={!trail}>
      {trail && b && (
        <Guarded part="walk" onClose={endWalk}>
          <Trail board={board} trail={trail} />
          <Here key={trail.length + b.id} board={board} b={b} />
          <div className="foot">
            <Button disabled={trail.length < 2 && !over} onClick={walkReturn}>
              ← Back
            </Button>
            <Button onClick={() => endWalk('link')}>Link</Button>
            <Button onClick={() => endWalk('edit')}>Edit</Button>
            <Button look="fill" onClick={() => endWalk()}>
              Map
            </Button>
          </div>
        </Guarded>
      )}
    </section>
  );
}
