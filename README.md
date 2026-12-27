# Mindmapper

A touch-first board editor for structuring what you know: plans, app flows, state charts, family trees and maps. Blocks nest, carry fields and notes, and link to each other. Boards export as Markdown an AI can read and edit, JSON, tables, Mermaid or a picture.

**Open it: <https://gabriel-dalmon.github.io/mindmapper/>**

Everything runs in the browser. Boards are kept in that browser's storage and are never sent anywhere, so use **Boards → Back up all boards** now and then.

## Moving boards from another address

Browsers keep storage per address, so boards made elsewhere, such as in the earlier Claude artifact, do not show up here by themselves:

1. There, open **Boards** and choose **Back up all boards**. Save the file or copy the text.
2. Here, open **Boards → Restore…** and choose the file or paste the text.

## Development

Needs Node 22 or newer. Strict TypeScript, built with Vite, with no runtime dependencies.

```bash
npm ci
npx playwright install chromium
npm run dev
```

| Command         | What it does                                                    |
| --------------- | --------------------------------------------------------------- |
| `npm run dev`   | Serves the app and reloads on change                            |
| `npm run build` | Checks types and builds into `dist`                             |
| `npm test`      | Unit tests: formats, layout, review of imports, storage         |
| `npm run e2e`   | Browser tests by touch, on the contents of `dist` (build first) |
| `npm run check` | Everything the workflows check                                  |

### Where things are

| File                                   | Holds                                                     |
| -------------------------------------- | --------------------------------------------------------- |
| `src/types.ts`                         | The board's data, and what feature modules get (`App`)    |
| `src/store.ts`                         | Saving, undo, and every edit (`change`)                   |
| `src/layout.ts`, `src/arrange.ts`      | Sizes and positions of cards; tree, flow and state charts |
| `src/canvas.ts`                        | Drawing the map, and gestures                             |
| `src/formats.ts`                       | Reading and writing every format; `clean` for any input   |
| `src/merge.ts`, `src/exchange.ts`      | Comparing an import with a board; export and import       |
| `src/app.ts`                           | Panels, toolbar, walk mode, and starting up               |
| `src/views.ts`, `src/fields.ts`, other | One feature each, handed an `App`                         |

The storage keys start with `blockplan.`, the app's first name. Changing them, or the shape of a saved board, would lose people's boards.

## Branches and releases

`master` is the default branch and holds what is released, so a fresh clone starts there. New work starts from `main`.

1. Work on a topic branch made from `main` (`git switch -c feat/… origin/main`; also `fix/…`, `docs/…`). Every push is checked.
2. Merge it into `main`.
3. When `main` is ready to release, push it to `master`:

   ```bash
   git push origin main:master
   ```

The **Release** workflow then checks the code again and puts that build on the `gh-pages` branch, which GitHub Pages serves. If a check fails, the site stays as it was. Never commit to `master` or `gh-pages` by hand.
