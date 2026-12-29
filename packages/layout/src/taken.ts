// What room is taken, for asking about many places on a large board.
import type { Box } from '@mindmapper/format';

const CELL = 256;
export class Taken {
  /** Boxes by the squares of a grid they touch, so that only those nearby are looked at. */
  private readonly cells = new Map<string, Box[]>();
  private near({ x, y, w, h }: Box) {
    const keys: string[] = [];
    for (let i = Math.floor(x / CELL); i <= Math.floor((x + w) / CELL); i++)
      for (let j = Math.floor(y / CELL); j <= Math.floor((y + h) / CELL); j++) keys.push(i + ' ' + j);
    return keys;
  }
  add(b: Box) {
    for (const k of this.near(b)) {
      const cell = this.cells.get(k);
      if (cell) cell.push(b);
      else this.cells.set(k, [b]);
    }
  }
  free(b: Box) {
    return !this.near(b).some((k) =>
      this.cells.get(k)?.some((o) => b.x + b.w > o.x && b.x < o.x + o.w && b.y + b.h > o.y && b.y < o.y + o.h),
    );
  }
}
