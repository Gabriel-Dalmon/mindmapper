import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { find, hexOf, inkOn, kidsOf, nameOf, pathOf } from '../core/layout';
import type { Block, Board, Link } from '../core/types';
import { endWalk, keepJot, untitled, walkBack, walkTo } from '../state/actions';
import { ui, useBoard, useUi } from '../state/ui';
import { Button, TextArea } from '../ui/controls';
import { Guarded } from '../ui/Guarded';

const colours = (b: Block) => ({ '--c': hexOf(b.color), '--t': inkOn(b.color) }) as CSSProperties;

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
  const via = (l: Link) => {
    const to = find(board, l.from === id ? l.to : l.from),
      sign = l.dir === '<->' ? '↔ ' : into(l) ? '← ' : l.dir === '->' ? '→ ' : '';
    return to && <Door key={l.id} to={to} how={sign + l.label} />;
  };
  return (
    <div className="page">
      <div className="here" style={colours(b)}>
        <small>{[b.kind, path && 'in ' + path].filter(Boolean).join(', ')}</small>
        <h2 tabIndex={-1} ref={name}>
          {untitled(b)}
        </h2>
        {b.fields.length > 0 && (
          <dl>
            {b.fields.map((f) => (
              <div key={f.name}>
                <dt>{f.name}</dt>
                <dd>{f.value || '–'}</dd>
              </div>
            ))}
          </dl>
        )}
        {b.note && <p>{b.note}</p>}
        {b.detail && (
          <details>
            <summary>Hidden note</summary>
            <p>{b.detail}</p>
          </details>
        )}
      </div>
      <div className="ways">
        <div className="line">
          <TextArea
            id="f-jot"
            rows={1}
            value={jot}
            placeholder="Jot something down here"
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
        <Doors title="Leads here">{mine.filter(into).map(via)}</Doors>
        <Doors title="Inside">
          {kidsOf(board, id).map((k) => (
            <Door key={k.id} to={k} how={k.kind} />
          ))}
        </Doors>
        {up && <Doors title="Step out">{[<Door key={up.id} to={up} how={up.kind} />]}</Doors>}
        {!mine.length && <p>No links from here yet.</p>}
      </div>
    </div>
  );
}
/** One block at a time, moving along its links. */
export function Walk() {
  const board = useBoard(),
    trail = useUi((s) => s.walk),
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
            <Button disabled={trail.length < 2} onClick={() => walkBack(trail.length - 2)}>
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
