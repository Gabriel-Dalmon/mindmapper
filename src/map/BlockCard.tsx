import { memo, type CSSProperties } from 'react';
import { borderDash, hexOf, inkOn, keyOf, shapePath, tagged, type Box, type Ref } from '@mindmapper/format';
import { faceless, REF_MARK, type Rect } from '@mindmapper/layout';
import { pictureOf } from '../core/pictures';
import { Icon } from '../ui/Icon';

interface Props {
  r: Rect;
  selected: boolean;
  /** One of several chosen together. */
  picked?: boolean;
  /** Linked to the selected block. */
  near: boolean;
  /** Being carried, and where to. */
  lift: { dx: number; dy: number } | null;
  /** Would take in the block being carried. */
  drop: boolean;
  /** Changes with the theme. */
  looks: number;
}
const Text = ({ kind, lines, top, refs }: { kind: string; lines: string[]; top: number; refs?: Ref[] }) =>
  lines.length ? (
    <pre className={kind} style={{ top }}>
      {refs
        ? tagged(lines.join('\n'), refs).map((p, i) =>
            typeof p === 'string' ? (
              p
            ) : (
              <u key={i} data-ref={keyOf(p.ref)}>
                {p.text}
              </u>
            ),
          )
        : lines.join('\n')}
    </pre>
  ) : null;

function Pic({ at, id }: { at: Box; id?: string }) {
  const src = pictureOf(id),
    place = { left: at.x, top: at.y, width: at.w, height: at.h };
  return src ? (
    <img className="pic" src={src} alt="" draggable={false} style={place} />
  ) : (
    <svg className="pic none-yet" style={place} aria-hidden="true">
      <path d={faceless(0, 0, at.w, at.h)} />
    </svg>
  );
}

function Card({ r, selected, picked, near, lift, drop }: Props) {
  const { b, mini } = r,
    color = hexOf(b.color),
    marks = [
      r.marks.includes('more') && 'has details',
      r.marks.includes('refs') && 'points elsewhere',
      r.marks.includes('hidden') && 'has a hidden note',
    ],
    is = {
      box: r.box,
      shape: b.shape,
      graph: b.graph,
      [r.look]: r.look !== 'card',
      pictured: r.pic,
      lined: b.border,
      shut: r.corner === 'shut',
      sel: selected,
      picked,
      near: near && !selected,
      lift,
      drop,
    };
  const style = {
    '--c': color,
    '--t': inkOn(b.color),
    ...(b.border && {
      '--bw': b.border.width + 'px',
      '--bl': b.border.line ?? 'solid',
      '--bc': b.border.color ? hexOf(b.border.color) : 'var(--ink)',
      '--bd': borderDash(b.border) ?? 'none',
    }),
    width: r.w,
    height: r.h,
    transform: `translate(${r.x + (lift?.dx ?? 0)}px,${r.y + (lift?.dy ?? 0)}px)`,
    zIndex: (r.box || b.shape ? 1 + r.depth : 600) + (lift ? (r.box ? 400 : 100) : 0),
  } as CSSProperties;
  const words = (
    <>
      {r.pic && <Pic at={r.pic} id={b.picture} />}
      <Text kind="t" lines={r.title} top={r.titleY} />
      <Text kind="k" lines={r.kind} top={r.kindY} />
      <Text kind="f" lines={r.rows} top={r.rowsY} />
      <Text kind="n" lines={r.note} top={r.noteY} refs={b.refs} />
      {r.listed && (
        <pre className="n list" style={{ top: r.listed.y }}>
          {r.listed.lines.map(({ text, ref, x, y, head }) => (
            <span
              key={`${x} ${y}`}
              className={head && 'head'}
              data-ref={ref && keyOf(ref)}
              style={{ transform: `translate(${x}px,${y}px)` }}
            >
              {text}
            </span>
          ))}
        </pre>
      )}
      {r.marks.length > 0 && (
        <div className={'marks ' + r.marks.join(' ')} style={{ top: r.marksY }}>
          {r.marks.includes('refs') && (
            <svg viewBox="0 0 9 9" aria-hidden="true">
              <path d={REF_MARK} />
            </svg>
          )}
        </div>
      )}
      {mini && (
        <svg className="mini" style={{ top: mini.y, width: (r.face?.w ?? r.w) - 28, height: mini.h + 1 }}>
          {mini.rects.map((m, i) =>
            m.shape ? (
              <path key={i} d={shapePath(m.shape, m.w, m.h, m.x, m.y)} style={{ fill: hexOf(m.color) }} />
            ) : (
              <rect
                key={i}
                x={m.x + 0.5}
                y={m.y + 0.5}
                width={Math.max(1, m.w - 1)}
                height={Math.max(1, m.h - 1)}
                rx={2}
                style={{ fill: hexOf(m.color) }}
              />
            ),
          )}
        </svg>
      )}
      {r.corner && (
        <div className="fold">
          <Icon name={r.corner === 'enter' ? 'into' : 'fold'} />
        </div>
      )}
    </>
  );
  return (
    <div
      data-id={b.id}
      className={
        'b' +
        Object.entries(is)
          .map(([k, on]) => (on ? ' ' + k : ''))
          .join('')
      }
      style={style}
      tabIndex={0}
      role="button"
      aria-label={[b.title || 'Untitled', ...marks].filter(Boolean).join(', ')}
    >
      {b.shape && r.face ? (
        <>
          <svg className="body" aria-hidden="true">
            <path d={shapePath(b.shape, r.w, r.h)} />
          </svg>
          <div
            className="face"
            style={{ width: r.face.w, height: r.face.h, transform: `translate(${r.face.x}px,${r.face.y}px)` }}
          >
            {words}
          </div>
        </>
      ) : (
        words
      )}
      {selected && r.open && <div className="size" />}
      {selected && (
        <div className="grip">
          <Icon name="move" />
        </div>
      )}
    </div>
  );
}
/** All of a rectangle that shows, apart from the block itself. */
const seen = (r: Rect) =>
  JSON.stringify([
    r.x,
    r.y,
    r.w,
    r.h,
    r.depth,
    r.box,
    r.corner,
    r.open,
    r.mini,
    r.title,
    r.kind,
    r.rows,
    r.note,
    r.listed,
    r.marks,
    r.marksY,
    r.face,
    r.look,
    r.pic,
    r.titleY,
  ]);
/** A block on the map. Drawn again only when something about it changed, so big boards stay quick. */
export const BlockCard = memo(
  Card,
  (a, b) =>
    a.selected === b.selected &&
    a.picked === b.picked &&
    a.near === b.near &&
    a.drop === b.drop &&
    a.looks === b.looks &&
    a.lift === b.lift &&
    (a.r === b.r || (a.r.b === b.r.b && seen(a.r) === seen(b.r))),
);
