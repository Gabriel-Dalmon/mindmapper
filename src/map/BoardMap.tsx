import { useEffect, useRef } from 'react';
import { S } from '../core/store';
import { keyOf } from '../core/refs';
import { edges } from '../core/edges';
import { find, nameOf, rootOf } from '../core/tree';
import { pathBetween } from '../core/path';
import type { Board, Detail, Link, Ref } from '../core/types';
import { closePanel, openPanel, undoToast } from '../state/messages';
import { createAt, linkBlocks, setDetail } from '../state/edits';
import { editBlock, endTask, enter, select, tapLink, visit } from '../state/moving';
import { placeIdea } from '../state/inbox';
import { doing, ui, useBoard, useThemed, useUi, type Task, type Ui } from '../state/ui';
import { Button, Segmented } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { arrowsWith, topsOf } from '../core/several';
import { shift } from '../core/links';
import { startPicking } from '../state/several';
import { BlockCard } from './BlockCard';
import { scene, sceneLinks } from './scene';
import { useSight } from './sight';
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
    if (sorting() !== null) return handlers.tap(id);
    const is = (r?: Ref) => !!r && keyOf(r) === key,
      ref = find(S.board, id)?.refs?.find(is),
      entry = scene()
        .get(id)
        ?.listed?.lines.find((l) => is(l.ref))?.ref;
    if (ref) visit(ref);
    else if (entry) visit(entry, false);
    else handlers.tap(id);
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
    const { from } = doing('link')!;
    if (id && from.length === 1 && from[0] === id) return;
    endTask();
    if (id) linkBlocks(from, id);
    else createAt(p, from);
  },
  drawTo,
};

/** The board with some of its arrows moved, for showing only. */
function shifted(board: Board, ids: Set<string>, dx: number, dy: number): Board {
  const links = board.links.map((l) => (ids.has(l.id) ? { ...l } : l));
  shift(
    links.filter((l) => ids.has(l.id)),
    dx,
    dy,
  );
  return { ...board, links };
}
function World() {
  const board = useThemed(),
    { root, looks, sel, link, lift, panel, task, aim } = useUi(),
    shaping = doing('shape', { task }),
    drawing = doing('arrow', { task }),
    picked = doing('pick', { task })?.ids,
    // the path on show in its panel
    way = panel?.name === 'path' && panel.to ? pathBetween(board, panel.id, panel.to, panel.arrows) : null;
  const map = scene(); // also depends on root, looks and tint, read above, as do the links
  const sight = useSight(map.size);
  const at = lift
    ? new Map(
        [...lift.frozen].map(([id, r]) => [id, lift.set.has(id) ? { ...r, x: r.x + lift.dx, y: r.y + lift.dy } : r]),
      )
    : map;
  // while they are carried, arrows that go along are drawn where they will be
  const along = picked && arrowsWith(board, map, root, topsOf(board, picked)),
    moved = lift && along && lift.tops.length > 1 ? shifted(board, along, lift.dx, lift.dy) : board;
  const still = sceneLinks(),
    goes = (l: Link) => !!lift && (lift.set.has(l.from) || lift.set.has(l.to) || !!along?.has(l.id)),
    rerouted = new Map((lift ? edges(moved, at, root, goes) : []).map((e) => [e.link.id, e])),
    lines = lift ? still.map((e) => rerouted.get(e.link.id) ?? e) : still,
    drawn = lines.filter(sight.link);
  const near = way
    ? new Set(way.map((l) => l.id))
    : new Set(lines.filter((e) => sel && !shaping && (e.a === sel || e.b === sel)).flatMap((e) => [e.a, e.b]));
  const held = !lift && !shaping && !drawing && lines.find((e) => e.link.id === link);
  const tone = (e: (typeof lines)[number]): Tone =>
    way
      ? way.some((l) => l.link === e.link.id)
        ? 'on'
        : 'dim'
      : along?.has(e.link.id) || link === e.link.id || (sel && (e.a === sel || e.b === sel))
        ? 'on'
        : sel || link
          ? 'dim'
          : '';
  return (
    <>
      <div id="world" className={shaping ? 'world shaping' : 'world'}>
        <Bounds board={board} root={root} map={map} still={!!(sel || shaping || lift)} />
        <svg id="lines" className="lines" aria-hidden="true">
          {drawn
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
            id !== shaping?.id &&
            (id === sel || lift?.set.has(id) || sight.block(r)) && (
              <BlockCard
                key={id}
                r={r}
                selected={sel === id}
                picked={!!picked?.has(id)}
                near={near.has(id)}
                lift={lift?.set.has(id) ? lift : null}
                drop={lift?.into === id || aim === id}
                looks={looks}
              />
            ),
        )}
        {drawn.map(
          (e) =>
            e.link.label && (
              <LinkLabel key={e.link.id} id={e.link.id} tone={tone(e)} x={e.x} y={e.y} text={e.link.label} />
            ),
        )}
        <div id="around" hidden />
        {lift?.guides.map((g) => (
          <i
            key={`${g.x} ${g.y} ${g.w}`}
            className={g.w ? 'guide flat' : 'guide'}
            style={{ transform: `translate(${g.x}px,${g.y}px)`, width: g.w || undefined, height: g.h || undefined }}
          />
        ))}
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
/** What to do next, in one line. */
function said(board: Board, task: Task) {
  switch (task.name) {
    case 'arrow':
      return task.first ? 'Tap where it ends' : 'Tap where the arrow starts';
    case 'pick':
      return task.ids.size
        ? `${task.ids.size} selected. Drag one to move them`
        : 'Drag to select. Two fingers move the map';
    case 'link': {
      const [id, ...more] = task.from,
        from = more.length ? `${task.from.length} blocks` : nameOf(board, id);
      return `Tap a block to link from ${from}, or empty space for a new one${rootOf(board, id) ? '. Use the path above to link outside this subgraph' : ''}`;
    }
    case 'shape':
      if (task.placing) return task.dots.length < 3 ? 'Tap to place dots' : 'Tap the first dot to close it';
      if (task.at !== null) return 'Drag to move it';
      return task.link ? 'Drag a dot. Small ones add a bend' : 'Drag a dot. Small ones bend the side';
  }
}
function Banner() {
  const board = useBoard(),
    task = useUi((s) => s.task);
  return (
    <div id="banner" role="status" hidden={!task}>
      {task && said(board, task)}
    </div>
  );
}
const LEVELS: [Detail, string][] = [
  ['names', 'Names'],
  ['summary', 'Summary'],
  ['full', 'Full'],
];
const busy = (s: Ui) => !!(s.sel || s.link || s.task);
/** How much every card shows until it is opened up. */
function DetailSwitch() {
  const board = useBoard(),
    root = useUi((s) => s.root),
    off = useUi(busy) || !board.blocks.some((b) => b.parent === root);
  return (
    <div id="detail" hidden={off}>
      <Button className="ic" aria-label="Find" onClick={() => openPanel({ name: 'find' })}>
        <Icon name="find" />
      </Button>
      <Button className="ic" aria-label="Select several" onClick={() => startPicking()}>
        <Icon name="select" />
      </Button>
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
