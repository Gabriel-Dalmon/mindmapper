// Where the project's map is looking.
import { bounds } from '../core/layout';
import type { RectMap } from '../core/types';
import { $ } from '../dom';
import { ui } from '../state/ui';
import { Looking } from './looking';

export const atlasCamera = new Looking(
  () => $('astage'),
  () => 'blockplan.view.project.' + ui.getState().atlas,
  ({ x, y, z }) => ($('aworld').style.transform = `translate(${x}px,${y}px) scale(${z})`),
);
export function fitAtlas(map: RectMap) {
  const b = bounds(map),
    { width: w, height: h } = $('astage').getBoundingClientRect();
  if (b) atlasCamera.fit(b, { y: 0, w, h }, { most: 1.1, dx: 40, dy: 48 });
}
