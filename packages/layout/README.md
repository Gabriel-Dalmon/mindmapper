# @mindmapper/layout

Where everything on a Mindmapper board goes. It only works out numbers and SVG paths, so any program can draw them.

```ts
import { edges, layout, prepare } from '@mindmapper/layout';

const board = prepare({ ...parse(text), id: 'plan', updated: 0 }); // places blocks that have no position
const map = layout(board); // block id -> rectangle, wrapped text and where each part of the card starts
const lines = edges(board, map); // SVG paths of the links, their arrow heads and labels
```

- `arrange`, `reflow`, `freeSpot` and `align` move blocks and make room for them. They change the board they are given.
- `compare` and `apply` take a changed text back into a board. What was there keeps its place.
- `toPNG` draws a picture, in a browser only. `toSVG` works anywhere, without the pictures of blocks.

In a browser, text is measured with the fonts given to `setFont`. Elsewhere its width is estimated; `measureWith` takes a function that knows better.
