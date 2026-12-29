// Where one looks on a surface that moves with every frame of a gesture, so it is drawn straight to the page and never through React.
import { get, put } from '../core/storage';
import type { Box } from '../core/types';

const FAR = 0.12,
  NEAR = 3;
export class Looking {
  x = 0;
  y = 0;
  z = 1;
  private frame: DOMRect | null = null;
  private later?: ReturnType<typeof setTimeout>;
  constructor(
    /** What it is looked at on. */
    private readonly stage: () => HTMLElement,
    /** The key it is remembered under. */
    private readonly key: () => string,
    private readonly paint: (at: Looking) => void,
  ) {
    addEventListener('resize', this.forgetFrame);
  }
  /** Where the stage is on the page. Kept, because asking during a gesture is slow. */
  box = () => (this.frame ||= this.stage().getBoundingClientRect());
  forgetFrame = () => void (this.frame = null);
  draw() {
    this.paint(this);
    const key = this.key(),
      at = JSON.stringify([this.x, this.y, this.z]);
    clearTimeout(this.later);
    this.later = setTimeout(() => put(key, at), 300);
  }
  move(dx: number, dy: number) {
    this.x += dx;
    this.y += dy;
    this.draw();
  }
  zoom(k: number, cx: number, cy: number) {
    const r = this.box(),
      z = Math.min(NEAR, Math.max(FAR, this.z * k)),
      x = cx - r.left,
      y = cy - r.top;
    this.x = x - ((x - this.x) * z) / this.z;
    this.y = y - ((y - this.y) * z) / this.z;
    this.z = z;
    this.draw();
  }
  /** Shows all of `b` in the middle of `within`, a part of the stage. */
  fit(b: Box, within: Omit<Box, 'x'>, { most, dx, dy }: { most: number; dx: number; dy: number }) {
    const z = Math.min(most, Math.max(FAR, Math.min((within.w - dx) / b.w, (within.h - dy) / b.h)));
    this.z = z;
    this.x = (within.w - b.w * z) / 2 - b.x * z;
    this.y = within.y + (within.h - b.h * z) / 2 - b.y * z;
    this.draw();
  }
  /** Goes back to where it was last looked at. False when it never was. */
  restore() {
    try {
      const v: unknown = JSON.parse(get(this.key()) ?? 'null');
      if (Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)) {
        [this.x, this.y, this.z] = v as number[];
        this.draw();
        return true;
      }
    } catch {}
    return false;
  }
}
