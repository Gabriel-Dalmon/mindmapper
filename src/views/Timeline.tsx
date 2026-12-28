// Blocks drawn along a line of time, in a band for each kind. React makes the bars; where they lie changes with every
// frame of a gesture, so `Line` moves them itself.
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { bandsOf, barsOf, goesOn, pack, ticks, type Band, type Bar } from '../core/bars';
import { matches } from '../core/cells';
import { hexOf, inkOn } from '../core/layout';
import { boardsIn } from '../core/projects';
import { themed } from '../core/theme';
import type { Project } from '../core/types';
import { attach } from '../map/drag';
import { ToastBar } from '../map/Tools';
import { useBoards } from '../panels/Search';
import { jump, openPanel, plural, untitled } from '../state/actions';
import { showBoard } from '../state/projects';
import { useThemed, useUi } from '../state/ui';
import { Button, Chips, TextInput } from '../ui/controls';
import { closeList, useList, showRows } from './list';
import { ProjectPages } from './ProjectPages';
import { closeViews, useView } from './state';

const ROW = 40,
  HEAD = 26,
  AXIS = 32,
  DOT = 16,
  TAIL = 72;
interface Item {
  bar: Bar;
  el: HTMLElement;
  text: HTMLElement;
  /** How wide its words are. */
  w: number;
  row: number;
}
class Line {
  /** Where time 0 lies, how far down, and how many pixels one unit of time takes. */
  x = 0;
  y = 0;
  z = 1;
  private bands: { el: HTMLElement; items: Item[]; high: number }[] = [];
  private high = 0;
  private room = { w: 0, h: 0 };
  constructor(
    private readonly stage: HTMLElement,
    private readonly scale: string,
    bands: Band[],
  ) {
    const by = new Map([...stage.querySelectorAll<HTMLElement>('[data-id]')].map((el) => [el.dataset.id, el]));
    this.bands = [...stage.querySelectorAll<HTMLElement>('.tband')].map((el, i) => ({
      el,
      high: 0,
      items: bands[i].bars.map((bar) => {
        const it = by.get(bar.key)!,
          text = it.querySelector<HTMLElement>('span')!;
        return { bar, el: it, text, w: text.offsetWidth, row: 0 };
      }),
    }));
    this.measure();
  }
  measure() {
    this.room = { w: this.stage.clientWidth, h: this.stage.clientHeight };
  }
  private get all() {
    return this.bands.flatMap((b) => b.items);
  }
  private limits() {
    const all = this.all;
    return [Math.min(...all.map((i) => i.bar.from)), Math.max(...all.map((i) => i.bar.to))];
  }
  /** The widest zoom shows all three times over; the closest, a day or one step at a time. */
  private bound(z: number) {
    const [a, b] = this.limits(),
      most = this.scale === 'date' ? 140 / 864e5 : this.scale === 'time' ? 20 : 160;
    return Math.min(most, Math.max(Math.min(most, this.room.w / 3 / Math.max(b - a, 1)), z));
  }
  /** All of it, with the names beside the last ones as far as that leaves room for the bars. */
  fit() {
    const [a, b] = this.limits(),
      room = this.room.w - 36,
      most = b > a ? room / (b - a) : 0;
    this.z = this.bound(most);
    const over = () => {
      this.x = 24 - a * this.z;
      return this.all.some((it) => {
        if (it.bar.open === 'to' && goesOn(it.bar, this.scale)) return false;
        const [l, w] = this.place(it);
        return l + (it.w + 16 <= w ? w : w + it.w + 6) > this.room.w - 8;
      });
    };
    while (b > a && over() && this.z > most * 0.45) this.z = this.bound(this.z * 0.95);
    this.x = b > a ? 24 - a * this.z : this.room.w / 3 - a * this.z;
    this.y = 0;
    this.settle();
  }
  /** Left edge and width of a bar on screen. */
  private place({ bar }: Item): [number, number] {
    const left = this.x + bar.from * this.z,
      on = goesOn(bar, this.scale),
      wide = ((on ?? bar.to) - bar.from) * this.z;
    if (bar.open && on === null) return bar.open === 'to' ? [left, TAIL] : [left - TAIL, TAIL];
    return bar.from === bar.to && !bar.open ? [left - DOT / 2, DOT] : [left, Math.max(DOT, wide)];
  }
  /** Gives every bar a row in which nothing touches it, for the zoom of now. */
  settle() {
    for (const band of this.bands) {
      const rows = pack(
        band.items.map((it) => {
          const [l, w] = this.place(it);
          return [l, l + (it.w + 16 <= w ? w : w + it.w + 10)];
        }),
      );
      band.items.forEach((it, i) => (it.row = rows[i]));
      band.high = HEAD + ROW * Math.max(1, ...rows.map((r) => r + 1)) + 6;
    }
    this.high = this.bands.reduce((n, b) => n + b.high, AXIS + 72); // clear of the buttons
    this.draw();
  }
  zoom(k: number, cx: number, _cy?: number) {
    const x = cx - this.stage.getBoundingClientRect().left,
      z = this.bound(this.z * k);
    this.x = x - ((x - this.x) * z) / this.z;
    this.z = z;
    this.draw();
  }
  draw() {
    const { w: wide, h } = this.room,
      [a, b] = this.limits();
    // something is always in sight
    this.x = Math.min(wide - 60 - a * this.z, Math.max(60 - b * this.z, this.x));
    this.y = Math.min(0, Math.max(Math.min(0, h - this.high), this.y));
    let top = AXIS + this.y;
    for (const { el, items, high } of this.bands) {
      el.style.transform = `translateY(${top}px)`;
      el.style.height = high + 'px';
      top += high;
      for (const it of items) {
        const [l, w] = this.place(it),
          inside = it.w + 16 <= w,
          // the name of a long bar stays in sight while any of the bar is
          text = inside ? Math.max(8, Math.min(w - it.w - 8, 8 - l)) : w + 6;
        it.el.hidden = l > wide || l + w + (inside ? 0 : it.w + 6) < 0;
        if (it.el.hidden) continue;
        // a browser draws no element millions of pixels wide
        const from = Math.max(l, -400),
          to = Math.min(l + w, wide + 400);
        it.el.style.transform = `translate(${from}px,${HEAD + it.row * ROW}px)`;
        it.el.style.width = Math.max(DOT, to - from) + 'px';
        it.text.style.transform = `translateX(${text + l - from}px)`;
        it.el.classList.toggle('beside', !inside);
      }
    }
    this.axis();
  }
  private axis() {
    const axis = this.stage.querySelector('.taxis')!,
      now = Date.now(),
      { w } = this.room,
      marks = ticks(this.scale, (-40 - this.x) / this.z, (w - this.x) / this.z, this.z).map(({ at, text }) => {
        const i = document.createElement('i');
        i.textContent = text;
        i.style.transform = `translateX(${this.x + at * this.z}px)`;
        return i;
      });
    if (this.scale === 'date') {
      const i = document.createElement('i'),
        x = this.x + now * this.z;
      i.className = 'today';
      i.textContent = 'Today';
      i.style.transform = `translateX(${x}px)`;
      if (x >= 0 && x <= w) marks.push(i);
    }
    axis.replaceChildren(...marks);
    this.stage.querySelector('.tgrid')!.replaceChildren(
      ...marks.map((m) => {
        const i = document.createElement('i');
        i.className = m.className;
        i.style.transform = m.style.transform;
        return i;
      }),
    ); // behind the bars
  }
  /** Brings a bar into view, for someone moving through them by keyboard. */
  reveal(key: string) {
    this.stage.scrollTo(0, 0); // the browser moves what it focuses its own way
    let top = AXIS;
    for (const band of this.bands) {
      const it = band.items.find((i) => i.bar.key === key);
      if (it) {
        const [l, w] = this.place(it),
          y = top + HEAD + it.row * ROW;
        if (l + w < 40 || l > this.room.w - 60) this.x += this.room.w / 3 - l;
        if (y + this.y < AXIS || y + this.y + ROW > this.room.h) this.y = this.room.h / 2 - y;
        return this.draw();
      }
      top += band.high;
    }
  }
}

/** What was looked at last, so that coming back or a change elsewhere does not lose the place. */
const seen = new Map<string, { x: number; y: number; z: number }>();
function Drawn({
  place,
  scale,
  bars,
  onOpen,
}: {
  place: string;
  scale: string;
  bars: Bar[];
  onOpen: (b: Bar) => void;
}) {
  const stage = useRef<HTMLDivElement>(null),
    line = useRef<Line>(null),
    last = useRef({ bars, onOpen }),
    looks = useUi((s) => s.looks),
    bands = useMemo(() => bandsOf(bars), [bars]),
    named = bands.length > 1 || !!bands[0]?.kind;
  const open = (key: string) => {
    const bar = last.current.bars.find((b) => b.key === key);
    if (bar) last.current.onOpen(bar);
  };
  useLayoutEffect(() => {
    last.current = { bars, onOpen };
  });
  useLayoutEffect(() => {
    const el = stage.current!,
      l = (line.current = new Line(el, scale, bands)),
      was = seen.get(place);
    if (was) {
      Object.assign(l, was);
      l.settle();
    } else l.fit();
    const resized = new ResizeObserver(() => {
      l.measure();
      l.settle();
    });
    resized.observe(el);
    const stop = attach(el, l, { tap: open, rest: () => l.settle() });
    return () => {
      seen.set(place, { x: l.x, y: l.y, z: l.z });
      resized.disconnect();
      stop();
    };
  }, [bands, scale, place, looks]);
  const by = (k: number) => {
    const l = line.current!,
      r = stage.current!.getBoundingClientRect();
    l.zoom(k, r.left + r.width / 2);
    l.settle();
  };
  return (
    <div className="tline">
      <div className="tstage" ref={stage}>
        <div className="tgrid" aria-hidden="true" />
        {bands.map((band) => (
          <section key={band.kind} className="tband" aria-label={band.kind || 'No kind'}>
            <h3>{band.kind || (named ? 'No kind' : '')}</h3>
            {band.bars.map((bar) => (
              <button
                key={bar.key}
                type="button"
                data-id={bar.key}
                className={
                  'tbar' + (bar.from === bar.to && !bar.open ? ' point' : '') + (bar.open ? ' open-' + bar.open : '')
                }
                style={{ '--c': hexOf(bar.b.color), '--t': inkOn(bar.b.color) } as CSSProperties}
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && line.current!.reveal(bar.key)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  open(bar.key);
                }}
              >
                <span>
                  {untitled(bar.b)} <small>{[bar.said, bar.board].filter(Boolean).join(' · ')}</small>
                </span>
              </button>
            ))}
          </section>
        ))}
        <div className="taxis" aria-hidden="true" />
      </div>
      <div className="tzoom">
        <Button aria-label="Zoom out" onClick={() => by(1 / 1.6)}>
          −
        </Button>
        <Button aria-label="Zoom in" onClick={() => by(1.6)}>
          +
        </Button>
        <Button onClick={() => line.current!.fit()}>Fit</Button>
      </div>
    </div>
  );
}
const NAMES: Record<string, string> = { date: 'Dates', time: 'Times of day' },
  nameOf = (scale: string) => NAMES[scale] ?? scale[0].toUpperCase() + scale.slice(1);
/** The timeline with what is missing from it, and a choice where boards count time in more than one way. */
function Timeline(p: { place: string; found: ReturnType<typeof barsOf>; query: string; onOpen: (b: Bar) => void }) {
  const { scales, without } = p.found,
    [picked, pick] = useState(''),
    [scale, bars] = scales.find(([k]) => k === picked) ?? scales[0] ?? [];
  if (!scale || !bars)
    return (
      <p className="vnone">
        {p.query
          ? 'No block with a date matches.'
          : 'Give blocks a field with a date and they are drawn here. Two fields, such as start and end or born and died, make a bar. So does 1914–1918 in one field.'}
      </p>
    );
  return (
    <>
      {scales.length > 1 && (
        <Chips
          label="Kind of time"
          items={scales.map(([k]) => nameOf(k))}
          value={nameOf(scale)}
          onPick={(t) => pick(scales.find(([k]) => nameOf(k) === t)![0])}
        />
      )}
      <Drawn key={p.place + scale} place={p.place + scale} scale={scale} bars={bars} onOpen={p.onOpen} />
      {without.length > 0 && <p className="tnone">{plural(without.length, 'block')} without a date</p>}
    </>
  );
}
/** The open board, as one of its views. */
export function BoardTimeline() {
  const board = useThemed(),
    query = useView((s) => s.query),
    found = useMemo(() => barsOf([{ board, blocks: board.blocks.filter((b) => matches(b, query)) }]), [board, query]);
  return (
    <Timeline key={board.id} place={board.id} found={found} query={query} onOpen={(bar) => closeViews(bar.b.id)} />
  );
}
/** Every board of a project on one line. */
export function ProjectTimeline({ p }: { p: Project }) {
  const all = useBoards(),
    query = useList((s) => s.query),
    looks = useUi((s) => s.looks),
    boards = useMemo(() => boardsIn(p, all).map(themed), [p, all, looks]), // eslint-disable-line react-hooks/exhaustive-deps -- its theme
    found = useMemo(
      () =>
        barsOf(
          boards.map((board) => ({ board, name: board.name, blocks: board.blocks.filter((b) => matches(b, query)) })),
        ),
      [boards, query],
    );
  return (
    <>
      <div className="vtop">
        <h1>{p.name}</h1>
        <Button onClick={() => openPanel({ name: 'project', id: p.id })}>Edit</Button>
        <Button look="fill" onClick={closeList}>
          Map
        </Button>
      </div>
      <div className="vtools">
        <TextInput
          id="f-list"
          type="search"
          value={query}
          placeholder="Search names, kinds, notes, fields"
          aria-label="Search"
          onText={(query) => showRows({ query })}
        />
        <ProjectPages p={p} page="dates" />
      </div>
      <div className="vbody timeline">
        <Timeline
          place={'project ' + p.id}
          found={found}
          query={query}
          onOpen={(bar) => {
            const [board, block] = bar.key.split('/');
            if (showBoard(board)) jump(block);
          }}
        />
      </div>
      <ToastBar />
    </>
  );
}
