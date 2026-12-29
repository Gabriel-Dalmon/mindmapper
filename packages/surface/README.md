# @mindmapper/surface

A surface that pans and zooms by touch or mouse, with cards on it to tap or move. No dependencies, no framework, and nothing about boards.

```ts
import { attach, Looking } from '@mindmapper/surface';

const view = new Looking(
  () => stage, // the element that is looked at
  () => ({ get: () => localStorage.getItem('view'), put: (v) => localStorage.setItem('view', v) }),
  ({ x, y, z }) => (world.style.transform = `translate(${x}px,${y}px) scale(${z})`),
);
const stop = attach(stage, view, { tap: open, drop: ({ id, dx, dy }) => move(id, dx, dy) });
```

Cards are elements with a `data-id`. Set `touch-action: none` on the stage.

- `snap` finds the small step that lines a box up with others, and the lines that show it.
- `between`, `onLeave` and `noLateClicks` deal with two fingers and with faults of phone browsers, for gestures of your own.
