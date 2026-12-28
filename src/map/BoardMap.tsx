import { useEffect, useRef } from 'react';
import { change, S } from '../core/store';
import { keyOf } from '../core/refs';
import { edges, find, nameOf, rootOf } from '../core/layout';
import { pathBetween } from '../core/path';
import type { Detail } from '../core/types';
import {
  addLink,
  closePanel,
  createAt,
  editBlock,
  enter,
  placeIdea,
  select,
  setDetail,
  tapLink,
  undoToast,
  visit,
} from '../state/actions';
import { ui, useBoard, useThemed, useUi, type Ui } from '../state/ui';
import { Segmented } from '../ui/controls';
import { BlockCard } from './BlockCard';
import { scene } from './camera';
import { attach, type Handlers } from './gestures';
import { Legend } from './Legend';
import { Bounds, ShapeEditor } from './ShapeEditor';
import { drawTo } from '../state/links';
import { LinkGrips, LinkLabel, LinkLine, type Tone } from './Links';
import { ToastBar } from './Tools';

const now = ui.getState;
/** While ideas are sorted, a tap on the map files the one on show. */
const sorting = () => {
  const { panel } = now();
  return panel?.name === 'sort' ? panel.at : null;
};
const handlers: Handlers = {
  enter,
  select() {
    if (sorting() === null) closePanel();
  },
  tap(id) {
    const at = sorting();
    if (at !== null) return placeIdea(at, now().filing, id);
    const { sel, panel } = now();
    select(id);
    if (sel === id || panel) editBlock(id);
  },
  tapRef(id, key) {
    const ref = find(S.board, id)?.refs?.find((r) => keyOf(r) === key);
    if (sorting() !== null || !ref) return handlers.tap(id);
    visit(ref);
  },
  tapLink(id) {
    if (sorting() === null) tapLink(id);
  },
  clear(p) {
    const at = sorting();
    if (at !== null) return placeIdea(at, now().filing, null, p);
    select(null);
    closePanel();
  },
  create(p) {
    if (sorting() === null) createAt(p);
  },
  moved(_, into) {
    undoToast(into && into !== now().root ? `Moved into ${nameOf(S.board, into)}` : 'Moved out');
  },
  linkTo(id, p) {
    const from = now().linking;
    if (!from || id === from) return;
    ui.setState({ linking: null });
    if (!id) return createAt(p, from);
    let made = '';
    change((b) => {
      made = addLink(b, from, id).id;
    });
    tapLink(made, true);
  },
  drawTo,
};

function World() {
  const board = useThemed(),
    { root, looks, sel, link, lift, panel, shaping, drawing, aim } = useUi(),
    // the path on show in its panel
    way = panel?.name === 'path' && panel.to ? pathBetween(board, panel.id, panel.to, panel.arrows) : null;
  const map = scene(); // also depends on root, looks and tint, read above
  const at = lift
    ? new Map(
        [...lift.frozen].map(([id, r]) => [id, lift.set.has(id) ? { ...r, x: r.x + lift.dx, y: r.y + lift.dy } : r]),
      )
    : map;
  const lines = edges(board, at, root),
    near = way
      ? new Set(way.map((l) => l.id))
      : new Set(lines.filter((e) => sel && !shaping && (e.a === sel || e.b === sel)).flatMap((e) => [e.a, e.b]));
  const held = !lift && !shaping && !drawing && lines.find((e) => e.link.id === link);
  const tone = (e: (typeof lines)[number]): Tone =>
    way
      ? way.some((l) => l.link === e.link.id)
        ? 'on'
        : 'dim'
      : link === e.link.id || (sel && (e.a === sel || e.b === sel))
        ? 'on'
        : sel || link
          ? 'dim'
          : '';
  return (
    <>
      <div id="world" className={shaping ? 'world shaping' : 'world'}>
        <Bounds board={board} root={root} map={map} still={!!(sel || shaping || lift)} />
        <svg id="lines" className="lines" aria-hidden="true">
          {lines
            .filter((e) => e.link.id !== shaping?.link)
            .map((e) => (
              <LinkLine
                key={e.link.id}
                id={e.link.id}
                tone={tone(e)}
                d={e.d}
                tip={e.tip}
                color={e.link.color}
                width={e.link.width}
                line={e.link.line}
                looks={looks}
              />
            ))}
        </svg>
        {[...(lift?.frozen ?? map)].map(
          ([id, r]) =>
            r.visible &&
            id !== shaping?.id && (
              <BlockCard
                key={id}
                r={r}
                selected={sel === id}
                near={near.has(id)}
                lift={lift?.set.has(id) ? lift : null}
                drop={lift?.into === id || aim === id}
                looks={looks}
              />
            ),
        )}
        {lines.map(
          (e) =>
            e.link.label && (
              <LinkLabel key={e.link.id} id={e.link.id} tone={tone(e)} x={e.x} y={e.y} text={e.link.label} />
            ),
        )}
        {shaping && <ShapeEditor shaping={shaping} />}
        {held && <LinkGrips edge={held} />}
        {drawing?.first && (
          <i
            className="dot soft on"
            style={{ transform: `translate(${drawing.first.p.x}px,${drawing.first.p.y}px)` }}
          />
        )}
      </div>
      <div id="empty" hidden={map.size > 0 || lines.length > 0 || !!shaping || !!drawing}>
        <b>{root ? 'Empty subgraph' : 'Empty board'}</b>
        <span>Double-tap to add a block, or use Add to type a list.</span>
      </div>
    </>
  );
}
function Banner() {
  const board = useBoard(),
    from = useUi((s) => s.linking),
    shaping = useUi((s) => s.shaping),
    drawing = useUi((s) => s.drawing);
  return (
    <div id="banner" role="status" hidden={!from && !shaping && !drawing}>
      {drawing && (drawing.first ? 'Tap where it ends' : 'Tap where the arrow starts')}
      {shaping &&
        (!shaping.closed
          ? shaping.dots.length < 3
            ? 'Tap to place dots'
            : 'Tap the first dot to close it'
          : shaping.at === null
            ? shaping.link
              ? 'Drag a dot. Small ones add a bend'
              : 'Drag a dot. Small ones bend the side'
            : 'Drag to move it')}
      {from &&
        `Tap a block to link from ${nameOf(board, from)}, or empty space for a new one${rootOf(board, from) ? '. Use the path above to link outside this subgraph' : ''}`}
    </div>
  );
}
const LEVELS: [Detail, string][] = [
  ['names', 'Names'],
  ['summary', 'Summary'],
  ['full', 'Full'],
];
const busy = (s: Ui) => !!(s.sel || s.link || s.linking || s.shaping || s.drawing);
/** How much every card shows until it is opened up. */
function DetailSwitch() {
  const board = useBoard(),
    root = useUi((s) => s.root),
    off = useUi(busy) || !board.blocks.some((b) => b.parent === root);
  return (
    <div id="detail" hidden={off}>
      <Segmented label="Detail on cards" options={LEVELS} value={board.detail} onPick={setDetail} />
    </div>
  );
}
export function BoardMap({ inert }: { inert: boolean }) {
  const stage = useRef<HTMLElement>(null),
    atlas = useUi((s) => s.atlas); // it shows the messages while it is open
  useEffect(() => attach(stage.current!, handlers), []);
  return (
    <main id="stage" aria-label="Board canvas" ref={stage} inert={inert}>
      <div id="grid" />
      <World />
      <Banner />
      <DetailSwitch />
      <Legend />
      {!atlas && <ToastBar />}
    </main>
  );
}
