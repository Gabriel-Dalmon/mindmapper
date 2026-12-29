# @mindmapper/format

What a Mindmapper board is, and every way to read and write one. No dependencies; works in browsers and in Node.

```ts
import { listed, parse, toJSON, toMarkdown } from '@mindmapper/format';

const board = parse(text); // Markdown, JSON or a plain bulleted list
toMarkdown(board, { layout: true }); // with positions and looks, so nothing is lost
toJSON(board);
```

| For                     | Use                                                                               |
| ----------------------- | --------------------------------------------------------------------------------- |
| Unknown data            | `clean` makes a board of anything, and leaves out what it is not                  |
| Reading and writing     | `parse`, `toMarkdown`, `toJSON`, `toBlocksCSV`, `toLinksCSV`, `toMermaid`, `part` |
| What is on a board      | `find`, `kidsOf`, `pathOf`, `rootOf`, `search`                                    |
| Live lists and totals   | `listed` says what a list holds, `shownFields` has totals worked out              |
| Themes                  | `rulesOf`, `themed`                                                               |
| Changing text and names | `renameOn`, `replaceOn`                                                           |

Blocks that a text gives no position have none after `parse`. `prepare` from `@mindmapper/layout` places them.
