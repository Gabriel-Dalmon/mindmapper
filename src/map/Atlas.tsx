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
import { ProjectTimeline } from '../views/Timeline';
import { openList } from '../views/list';
import { BlockCard } from './BlockCard';
import { attach, type Lift } from './drag';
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
  if (list === 'dates') return <ProjectTimeline p={p} />;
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
