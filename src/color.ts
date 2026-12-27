// Colour picker that lives inside a card: drag for shade, slide for hue, or type a code.
import type { Point } from './types';
interface Hsv {
  h: number;
  s: number;
  v: number;
}
export function toHsv(hex: string): Hsv {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
    v = Math.max(r, g, b),
    d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: v ? d / v : 0, v };
}
export function toHex({ h, s, v }: Hsv) {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return '#' + f(5) + f(3) + f(1);
}
export function readHex(text: string) {
  const m = text
    .trim()
    .toLowerCase()
    .match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (!m) return null;
  return '#' + (m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]);
}
const STEPS: Record<string, Point | undefined> = {
  ArrowLeft: [-0.05, 0],
  ArrowRight: [0.05, 0],
  ArrowUp: [0, 0.05],
  ArrowDown: [0, -0.05],
};
let last: Hsv | null = null; // greys and black carry no hue, so remember the one being used

export function colorPicker(hex: string, onpick: (hex: string) => void) {
  let c = last && toHex(last) === hex ? last : toHsv(hex);
  const el = document.createElement('div');
  el.className = 'picker';
  el.innerHTML =
    '<div class="sv" id="f-shade" tabindex="0" role="slider" aria-label="Shade" aria-valuemin="0" aria-valuemax="100"><i></i></div><input class="hue" id="f-hue" type="range" min="0" max="359" step="1" aria-label="Hue"><div class="line"><span class="now"></span><input id="f-hex" aria-label="Colour code" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="7"></div>';
  const sv = el.querySelector<HTMLElement>('.sv')!,
    hue = el.querySelector<HTMLInputElement>('.hue')!,
    code = el.querySelector<HTMLInputElement>('#f-hex')!,
    dot = sv.firstChild as HTMLElement;
  const draw = (typing = false) => {
    const now = toHex(c);
    el.style.setProperty('--hue', `hsl(${c.h} 100% 50%)`);
    el.style.setProperty('--now', now);
    dot.style.left = c.s * 100 + '%';
    dot.style.top = (1 - c.v) * 100 + '%';
    hue.value = String(Math.round(c.h) % 360);
    if (!typing) code.value = now;
    sv.setAttribute('aria-valuenow', String(Math.round(c.s * 100)));
    sv.setAttribute('aria-valuetext', `Saturation ${Math.round(c.s * 100)}%, brightness ${Math.round(c.v * 100)}%`);
  };
  const pick = (typing = false) => {
    last = c;
    draw(typing);
    onpick(toHex(c));
  };
  const unit = (v: number) => Math.min(1, Math.max(0, v));
  const at = (e: PointerEvent) => {
    const r = sv.getBoundingClientRect();
    c = { ...c, s: unit((e.clientX - r.left) / r.width), v: 1 - unit((e.clientY - r.top) / r.height) };
    pick();
  };
  let held: number | null = null;
  sv.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    held = e.pointerId;
    try {
      sv.setPointerCapture(e.pointerId);
    } catch {}
    at(e);
  });
  sv.addEventListener('pointermove', (e) => {
    if (e.pointerId === held) at(e);
  });
  for (const t of ['pointerup', 'pointercancel']) sv.addEventListener(t, () => (held = null));
  // Without this, letting go mid-drag starts a browser fling, and the next tap (Undo, Done) only stops that fling.
  sv.addEventListener(
    'touchmove',
    (e) => {
      if (e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  sv.addEventListener('keydown', (e) => {
    const d = STEPS[e.key];
    if (d) {
      e.preventDefault();
      c = { ...c, s: unit(c.s + d[0]), v: unit(c.v + d[1]) };
      pick();
    }
  });
  hue.addEventListener('input', () => {
    c = { ...c, h: +hue.value };
    pick();
  });
  code.addEventListener('input', () => {
    const x = readHex(code.value);
    if (x && code.value.replace('#', '').length === 6) {
      c = toHsv(x);
      pick(true);
    }
  });
  code.addEventListener('change', () => {
    const x = readHex(code.value);
    if (x) c = toHsv(x);
    if (x) pick();
    else draw();
  });
  code.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') code.blur();
  });
  draw();
  return el;
}
