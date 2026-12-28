// A project's own map: a card for each of its boards. Tapping one opens it; a long press, or the mouse, moves it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { atlas, project } from '../core/projects';
import { arrange, bounds, edges, layout } from '../core/layout';
import { get, put } from '../core/store';
import type { Content, Project, RectMap } from '../core/types';
import { useBoards } from '../panels/Search';
import { openPanel, toast } from '../state/actions';
import { closeAtlas, map as atlasMap, saveProject, showBoard, startBoard } from '../state/projects';
import { useUi } from '../state/ui';
import { Button } from '../ui/controls';
import { Guarded } from '../ui/Guarded';
import { Icon } from '../ui/Icon';
import { BlockList } from '../views/BlockList';
import { openList } from '../views/list';
import { BlockCard } from './BlockCard';
import { LinkLabel, LinkLine } from './Links';
import { Tool, ToastBar } from './Tools';

/** Moving with every frame, so outside React. */
class View {
  x = 0;
  y = 0;
  z = 1;
  constructor(
    readonly stage: HTMLElement,
    readonly world: HTMLElement,
    readonly key: string,
  ) {}
  private later?: ReturnType<typeof setTimeout>;
  draw() {
    this.world.style.transform = `translate(${this.x}px,${this.y}px) scale(${this.z})`;
    clearTimeout(this.later);
    this.later = setTimeout(() => put(this.key, JSON.stringify([this.x, this.y, this.z])), 300);
  }
  fit(map: RectMap) {
    const b = bounds(map),
      { width, height } = this.stage.getBoundingClientRect();
    if (!b) return;
    this.z = Math.min(1.1, Math.max(0.12, Math.min((width - 40) / b.w, (height - 48) / b.h)));
    this.x = (width - b.w * this.z) / 2 - b.x * this.z;
    this.y = (height - b.h * this.z) / 2 - b.y * this.z;
    this.draw();
  }
  restore(map: RectMap) {
    try {
      const v = JSON.parse(get(this.key) ?? 'null');
      if (v?.length === 3 && v.every(Number.isFinite)) {
        [this.x, this.y, this.z] = v;
        return this.draw();
      }
    } catch {}
    this.fit(map);
  }
  zoom(k: number, cx: number, cy: number) {
    const r = this.stage.getBoundingClientRect(),
      z = Math.min(3, Math.max(0.12, this.z * k)),
      x = cx - r.left,
      y = cy - r.top;
    this.x = x - ((x - this.x) * z) / this.z;
    this.y = y - ((y - this.y) * z) / this.z;
    this.z = z;
    this.draw();
  }
}
interface Lift {
  id: string;
  dx: number;
  dy: number;
}
interface Handlers {
  tap(id: string): void;
  lift(l: Lift | null): void;
  drop(l: Lift): void;
}
const HOLD = 380,
  SLOP = 8;
/** One finger pans, two zoom, a long press or the mouse picks a card up. */
function attach(el: HTMLElement, view: View, on: Handlers) {
  const pts = new Map<number, { x: number; y: number }>(),
    end = new AbortController(),
    { signal } = end;
  let down: { id: string | null; x: number; y: number; vx: number; vy: number; moved: boolean; mouse: boolean } | null =
      null,
    lift: Lift | null = null,
    hold: ReturnType<typeof setTimeout> | undefined,
    apart: { d: number; x: number; y: number } | null = null;
  const reset = () => {
    clearTimeout(hold);
    pts.clear();
    apart = down = null;
    if (lift) on.lift((lift = null));
  };
  const two = () => {
    const [a, b] = [...pts.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const pick = () => {
    if (!down?.id) return;
    navigator.vibrate?.(12);
    on.lift((lift = { id: down.id, dx: 0, dy: 0 }));
  };
  el.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button || (e.target as Element).closest('#toast')) return;
      if (e.isPrimary) reset(); // a finger whose lifting was never reported must not count
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
      if (pts.size === 2) {
        clearTimeout(hold);
        if (lift) on.lift((lift = null));
        if (down) down.moved = true;
        apart = two();
      } else if (pts.size === 1) {
        const id = (e.target as Element).closest<HTMLElement>('[data-id]')?.dataset.id ?? null,
          mouse = e.pointerType === 'mouse';
        down = { id, x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false, mouse };
        if (id && !mouse) hold = setTimeout(pick, HOLD);
      }
    },
    { signal },
  );
  el.addEventListener(
    'pointermove',
    (e) => {
      const p = pts.get(e.pointerId);
      if (!p || !down) return;
      Object.assign(p, { x: e.clientX, y: e.clientY });
      if (apart && pts.size === 2) {
        const now = two();
        view.x += now.x - apart.x;
        view.y += now.y - apart.y;
        view.zoom(now.d / apart.d, now.x, now.y);
        apart = now;
        return;
      }
      const dx = e.clientX - down.x,
        dy = e.clientY - down.y;
      if (!down.moved) {
        if (Math.hypot(dx, dy) < SLOP) return;
        down.moved = true;
        clearTimeout(hold);
        if (down.mouse && down.id) pick();
      }
      if (lift) on.lift((lift = { ...lift, dx: dx / view.z, dy: dy / view.z }));
      else if (pts.size === 1 && !apart) {
        view.x = down.vx + dx;
        view.y = down.vy + dy;
        view.draw();
      }
    },
    { signal },
  );
  const up = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId)) return;
    clearTimeout(hold);
    if (pts.size) return;
    const was = down,
      held = lift;
    apart = down = lift = null;
    if (held) {
      on.lift(null);
      if (e.type === 'pointerup' && was?.moved) on.drop(held);
    } else if (e.type === 'pointerup' && was?.id && !was.moved) on.tap(was.id);
  };
  el.addEventListener('pointerup', up, { signal });
  el.addEventListener('pointercancel', up, { signal });
  // As on the map: without these a flick swallows the next tap, and a tap clicks whatever appears under it.
  const noClick = (e: Event) => {
    if (e.cancelable && !(e.target as Element).closest('#toast')) e.preventDefault();
  };
  el.addEventListener('touchend', noClick, { signal, passive: false });
  el.addEventListener('touchmove', noClick, { signal, passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) return view.zoom(Math.exp(-e.deltaY / 200), e.clientX, e.clientY);
      view.x -= e.deltaX;
      view.y -= e.deltaY;
      view.draw();
    },
    { signal, passive: false },
  );
  addEventListener('blur', reset, { signal });
  document.addEventListener('visibilitychange', () => document.hidden && reset(), { signal });
  return () => {
    end.abort();
    reset();
  };
}

/** Where every card stands now, so that moving one never moves those that had no place of their own yet. */
const placed = (p: Project, c: Content, moved?: Lift): Project => ({
  ...p,
  boards: p.boards.map((m) => {
    const b = c.blocks.find((k) => k.id === m.id);
    if (!b) return m;
    const by = moved?.id === m.id ? moved : { dx: 0, dy: 0 };
    return { ...m, x: Math.round(b.x + by.dx), y: Math.round(b.y + by.dy) };
  }),
});

function Cards({ p, content }: { p: Project; content: Content }) {
  const looks = useUi((s) => s.looks),
    [lift, setLift] = useState<Lift | null>(null),
    map = useMemo(() => layout(content), [content, looks]), // eslint-disable-line react-hooks/exhaustive-deps -- text sizes
    stage = useRef<HTMLDivElement>(null),
    world = useRef<HTMLDivElement>(null),
    view = useRef<View>(null),
    last = useRef({ p, content, map });
  const keep = (next: Project, said: string) => {
    const old = last.current.p;
    saveProject(next);
    toast(said, 'Undo', () => saveProject({ ...(project(old.id) ?? old), boards: old.boards }));
  };
  const tidy = () => {
    const c = structuredClone(content);
    arrange(c, null);
    keep(placed(p, c), 'Arranged');
    view.current!.fit(layout(c));
  };
  useLayoutEffect(() => {
    last.current = { p, content, map };
    atlasMap.tidy = tidy;
  });
  useLayoutEffect(() => {
    const v = (view.current = new View(stage.current!, world.current!, 'blockplan.view.project.' + p.id));
    v.restore(last.current.map);
    return attach(stage.current!, v, {
      tap: showBoard,
      lift: setLift,
      drop: (l) => keep(placed(last.current.p, last.current.content, l), 'Moved'),
    });
  }, [p.id]);
  const at = lift && new Map(map);
  if (lift && at?.has(lift.id)) {
    const r = at.get(lift.id)!;
    at.set(lift.id, { ...r, x: r.x + lift.dx, y: r.y + lift.dy });
  }
  const shown = at ?? map,
    lines = edges(content, shown);
  return (
    <>
      <div className="astage" ref={stage}>
        <div className="world" ref={world}>
          <svg className="lines" aria-hidden="true">
            {lines.map((e) => (
              <LinkLine key={e.link.id} id={e.link.id} tone="" d={e.d} tip={e.tip} />
            ))}
          </svg>
          {[...shown].map(
            ([id, r]) =>
              r.visible && (
                <BlockCard
                  key={id}
                  r={r}
                  selected={false}
                  near={false}
                  lift={null}
                  drop={lift?.id === id}
                  looks={looks}
                />
              ),
          )}
          {lines.map(
            (e) =>
              e.link.label && <LinkLabel key={e.link.id} id={e.link.id} tone="" x={e.x} y={e.y} text={e.link.label} />,
          )}
        </div>
        {!content.blocks.length && (
          <div className="none">
            <b>No boards yet</b>
            <span>Use Add for a new board, or Edit to bring in ones you have.</span>
          </div>
        )}
        <ToastBar />
      </div>
      <nav aria-label="Project tools">
        <Tool icon="edit" text="Edit" onPick={() => openPanel({ name: 'project', id: p.id })} />
        <Tool icon="views" text="List" onPick={() => openList(p.id)} />
        <Tool
          icon="add"
          text="Add"
          main
          onPick={() => {
            startBoard({ name: 'New board' }, p.id);
            openPanel({ name: 'boards', rename: true });
          }}
        />
        <Tool icon="share" text="Export" onPick={() => openPanel({ name: 'exportProject', id: p.id })} />
        <Tool icon="fit" text="Fit" onPick={() => view.current!.fit(map)} />
      </nav>
    </>
  );
}
function Open({ id }: { id: string }) {
  const changed = useUi((s) => s.boards),
    list = useUi((s) => s.list),
    all = useBoards(),
    p = useMemo(() => project(id), [id, changed]); // eslint-disable-line react-hooks/exhaustive-deps -- reads storage
  const content = useMemo(() => p && atlas(p, all), [p, all]);
  useEffect(() => {
    if (!p) closeAtlas(); // deleted in another tab
  }, [p]);
  if (!p || !content) return null;
  if (list) return <BlockList p={p} />;
  return (
    <>
      <header>
        <Button className="home" aria-label="Boards" onClick={() => openPanel({ name: 'boards' })}>
          <Icon name="menu" />
          <h1>{p.name}</h1>
        </Button>
        <Button look="fill" onClick={closeAtlas}>
          Close
        </Button>
      </header>
      <Cards p={p} content={content} />
    </>
  );
}
export function Atlas() {
  const id = useUi((s) => s.atlas);
  return (
    <section id="atlas" aria-label="Project" hidden={!id}>
      {id && (
        <Guarded part="atlas" onClose={closeAtlas}>
          <Open id={id} />
        </Guarded>
      )}
    </section>
  );
}
