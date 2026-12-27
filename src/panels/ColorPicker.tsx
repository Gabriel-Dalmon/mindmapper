import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent, useEffect, useRef } from 'react';
import { readHex, toHex, toHsv, type Hsv } from '../core/color';

const STEPS: Record<string, [s: number, v: number] | undefined> = {
  ArrowLeft: [-0.05, 0],
  ArrowRight: [0.05, 0],
  ArrowUp: [0, 0.05],
  ArrowDown: [0, -0.05],
};
const unit = (v: number) => Math.min(1, Math.max(0, v)),
  percent = (v: number) => Math.round(v * 100);

/** Lives inside a card: drag for shade, slide for hue, or type a code. */
export function ColorPicker({ value, onPick }: { value: string; onPick: (hex: string) => void }) {
  const [own, setOwn] = useState(() => toHsv(value)),
    [typed, setTyped] = useState<string | null>(null),
    el = useRef<HTMLDivElement>(null),
    shade = useRef<HTMLDivElement>(null),
    held = useRef<number | null>(null);
  // Greys and black carry no hue, so the one being used is remembered here.
  const c = toHex(own) === value ? own : toHsv(value);
  const pick = (next: Hsv) => {
    setOwn(next);
    onPick(toHex(next));
  };
  useEffect(() => {
    el.current!.scrollIntoView({ block: 'nearest' });
    // Without this, letting go mid-drag starts a browser fling, and the next tap (Undo, Done) only stops that fling.
    const stop = (e: TouchEvent) => e.cancelable && e.preventDefault(),
      sv = shade.current!;
    sv.addEventListener('touchmove', stop, { passive: false });
    return () => sv.removeEventListener('touchmove', stop);
  }, []);
  const at = (e: PointerEvent) => {
    const r = shade.current!.getBoundingClientRect();
    pick({ ...c, s: unit((e.clientX - r.left) / r.width), v: 1 - unit((e.clientY - r.top) / r.height) });
  };
  const down = (e: PointerEvent) => {
    if (e.button > 0) return;
    held.current = e.pointerId;
    try {
      shade.current!.setPointerCapture(e.pointerId);
    } catch {}
    at(e);
  };
  const release = () => (held.current = null);
  const nudge = (e: KeyboardEvent) => {
    const d = STEPS[e.key];
    if (!d) return;
    e.preventDefault();
    pick({ ...c, s: unit(c.s + d[0]), v: unit(c.v + d[1]) });
  };
  const type = (text: string) => {
    setTyped(text);
    const x = readHex(text);
    if (x && text.trim().replace('#', '').length === 6) pick(toHsv(x));
  };
  const settle = () => {
    const x = readHex(typed ?? '');
    if (x && x !== value) pick(toHsv(x));
    setTyped(null);
  };
  return (
    <div className="picker" ref={el} style={{ '--hue': `hsl(${c.h} 100% 50%)`, '--now': toHex(c) } as CSSProperties}>
      <div
        className="sv"
        id="f-shade"
        ref={shade}
        tabIndex={0}
        role="slider"
        aria-label="Shade"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent(c.s)}
        aria-valuetext={`Saturation ${percent(c.s)}%, brightness ${percent(c.v)}%`}
        onPointerDown={down}
        onPointerMove={(e) => e.pointerId === held.current && at(e)}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={nudge}
      >
        <i style={{ left: c.s * 100 + '%', top: (1 - c.v) * 100 + '%' }} />
      </div>
      <input
        className="hue"
        id="f-hue"
        type="range"
        min="0"
        max="359"
        step="1"
        aria-label="Hue"
        value={Math.round(c.h) % 360}
        onChange={(e) => pick({ ...c, h: +e.target.value })}
      />
      <div className="line">
        <span className="now" />
        <input
          id="f-hex"
          aria-label="Colour code"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={7}
          value={typed ?? toHex(c)}
          onChange={(e) => type(e.target.value)}
          onBlur={settle}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </div>
    </div>
  );
}
