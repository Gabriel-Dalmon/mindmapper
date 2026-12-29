import { pictureOf } from '../core/pictures';
import type { Block } from '@mindmapper/format';

/** The picture of a block, where it is shown large. */
export function Picture({ b }: { b: Block }) {
  const src = pictureOf(b.picture);
  return src ? <img className="shown" src={src} alt="" /> : null;
}
