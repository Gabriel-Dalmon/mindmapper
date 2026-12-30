# Mindmapper

A touch-first board editor for structuring what you know: plans, app flows, state charts, family trees and maps. Blocks nest, carry fields and notes, link to each other, and can point to other boards or blocks on them. Boards that belong together form a project, with a map of its own. Boards export as Markdown an AI can read and edit, JSON, tables, Mermaid or a picture.

**Open it: <https://gabriel-dalmon.github.io/mindmapper/>**

Everything runs in the browser. Boards are kept in that browser's storage and are never sent anywhere, so use **Boards → Back up all boards** now and then.

New to the project? [docs/OVERVIEW.md](docs/OVERVIEW.md) says what it is for, what was decided and why, and where it stands.

## Moving boards from another address

Browsers keep storage per address, so boards made elsewhere, such as in the earlier Claude artifact, do not show up here by themselves:

1. There, open **Boards** and choose **Back up all boards**. Save the file or copy the text.
2. Here, open **Boards → Restore…** and choose the file or paste the text.

## Development

Needs Node 22 or newer. React 19 with strict TypeScript, built with Vite. Zustand holds what is on screen, and themes are plain CSS variables.

```bash
npm ci
npx playwright install chromium
npm run dev
```

| Command                 | What it does                                                    |
| ----------------------- | --------------------------------------------------------------- |
| `npm run dev`           | Serves the app and reloads on change                            |
| `npm run build`         | Checks types and builds into `dist`                             |
| `npm test`              | Unit tests: formats, layout, imports, storage, themes           |
| `npm run e2e`           | Browser tests by touch, on the contents of `dist` (build first) |
| `npm run test:packages` | Builds the packages and uses them from plain Node               |
| `npm run build:cli`     | Packs the command line into `dist`, part of `npm run build`     |
| `npm run check`         | All checks: format, lint, build, unit and browser tests         |

### Where things are

| Folder              | Holds                                                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `packages/format`   | What a board is, and reading and writing it: Markdown, JSON, tables, themes, live lists, search                             |
| `packages/layout`   | Sizes and positions, the routes of links, making room, merging a text back, pictures                                        |
| `packages/cli`      | The command line for boards in files                                                                                        |
| `packages/surface`  | Panning, zooming and moving cards by touch or mouse                                                                         |
| `skills/mindmapper` | A skill that teaches an AI agent to turn an idea or an app's code into a readable board; it uses the installed command line |
| `src/core`          | What the app adds: storage and undo (`storage`, `store`), projects, templates, backups. Knows nothing of the screen         |
| `src/state`         | What is on screen (`ui`), and everything a person can do: `edits`, `moving`, `walking`, `several`, `projects` and others    |
| `src/map`           | The map: blocks and links as components, the camera, touch and mouse                                                        |
| `src/ui`            | Buttons, fields, lists and other parts everything else is built from                                                        |
| `src/panels`        | One component per panel                                                                                                     |
| `src/views`         | Outline and table                                                                                                           |
| `src/walk`          | Walk mode                                                                                                                   |
| `src/themes`        | The themes                                                                                                                  |
| `src/styles`        | One stylesheet per part, each in its own cascade layer                                                                      |

### Packages

`packages/*` are npm packages of their own (npm workspaces) that other programs can use; each has a README. They know nothing of the app: `format` and `surface` need nothing, `layout` needs `format`, and `cli` needs both. They are not published and marked private. To use them elsewhere, run `npm run build:packages`, then `npm pack -w @mindmapper/format` gives a file that `npm install` takes.

`packages/cli` is a command, `mindmapper`, for boards in files. Install it with `npm install -g https://gabriel-dalmon.github.io/mindmapper/mindmapper-cli.tgz`; the same line updates it. Each release puts that file beside the app (`scripts/pack-cli.mjs`). To run it from here instead, `npm run build:packages`, then `npx mindmapper help`. With a board kept in a file and open in the app, what it changes shows up on the map. It does not write to a file that would lose something by it. See [its README](packages/cli/README.md).

The app and the tests use their sources directly, through the `source` condition in each `package.json`, so nothing has to be built first. What needs the app is handed in: `layout` learns of projects through `readProjectThemes()` and `readProjectBoards()`, `toPNG()` is given the pictures, and `Looking` where to keep its view.

An edit goes through `change()`, which makes a new board and keeps every untouched block as the same object. That is what lets `BlockCard` skip drawing blocks that did not change. Panning and zooming move the map directly, without React (`packages/surface/src/looking.ts`).

Every write to storage goes through `src/core/storage.ts`, which tells whoever listens which group of keys changed. What is made of stored data with `kept()` is worked out again only then, and components read it with `useStored()` or `useBoards()`. So an edit never has to say that lists should be drawn again.

What a person is in the middle of on the map, such as linking, drawing a shape or choosing several blocks, is one `task` in `src/state/ui.ts`. There is one at a time, and starting another ends it.

### Links and refs

A link joins two blocks on one board and is drawn. A ref (`Block.refs`, `packages/format/src/refs.ts`) points to another board, or to a block on any board, and may outlive its target. In exported Markdown it is a line under the block:

`=> <board>[/<block>] Name`

The board is `this` for what is in the same text, since a text gets its board id only when it is opened.

`src/core/move.ts` moves a block to another board: refs to it follow on every board, and it can stay behind as a pointer.

### Projects

A project (`src/core/projects.ts`) names a set of boards and says where each stands on the project's own map, `src/map/Atlas.tsx`. It has a storage key of its own and boards do not mention it, so earlier versions and backups are unaffected. A board is in one project at most. What a kind starts with is shared by all boards of a project; `patterns()` works it out.

Its list (`src/core/blocklist.ts`, `src/views/BlockList.tsx`) shows the blocks of all its boards in one table to filter, sort, edit and export. An edit goes to the block's own board, open or not.

An end of a link can also be tied to nothing and lie at a place on the canvas. A link's colour, thickness, dashes and bends are part of the layout: in Markdown they are a line starting with `~` under the link.

A link's line is shaped with the same tools as a drawn block ("Edit shape…", `src/state/shape.ts`). Each bend is a place relative to the two ends; four more numbers hold the curve when it was pulled by hand, all zero for a corner.

Several blocks are chosen with a box: the button beside the detail switch, a long press on the empty map, or Shift and a drag. One finger then draws the box and two move the map. What is chosen is moved, edited, duplicated, exported or deleted together (`packages/layout/src/several.ts`, `src/state/several.ts`). They can also be lined up, spaced out, tidied where they stand, given a field, linked to one block, or moved to another board. Edits take a list of blocks, so one block and several go the same way (`packages/layout/src/several.ts`, `src/state/edits.ts`).

**Boards → Snap to other blocks** makes a block that is moved line up with those around it (`packages/surface/src/snap.ts`). It is off by default.

A board and a project each have a theme (`packages/format/src/theme.ts`): the colour, look, border and starting fields of each kind of block, whether its cards show the kind, and the colour, thickness and line of links by their label. Blocks and links are drawn by it and keep nothing of it, so a change shows everywhere at once. A board goes before its project, and what a single block or link says goes before both. Exports take the theme along when asked, and a theme can be saved and used elsewhere on its own.

### Lists, entrances and finding

A block with a rule (`Block.list`, `packages/format/src/livelist.ts`) shows the blocks that rule finds on its board, inside a block or in its project. Only the rule is stored. Exports add what it finds now as plain lines, which are left out when the text is read back:

```
- [b5] Open quests
  =list kind "quest" where "status" is not "done" and "place" is "Oslo" show "owner" sort name
  = [b7] Find the ring: Sam
```

All conditions must hold; two that ask the same field for a value are met by either. With `group "status"` the entries stand in columns by what that field says. A block added from the list's own panel (`src/core/addtolist.ts`) starts with the kind and the values the list asks for.

In a subgraph, blocks can be marked as entrances (`Block.entrance`, `[entrance]` in Markdown). Walking into the subgraph then shows only those; without any, all that is directly inside.

**Find** (`src/panels/Find.tsx`, `packages/format/src/replace.ts`) looks on the open board or in its project, and can replace what it finds in names, field values, notes, link labels and ideas. Names of kinds, fields and labels are renamed instead, from where they are used.

On boards with more than 150 blocks the map draws only what is in sight and half a screen around it (`src/map/sight.ts`).

Pictures are shrunk and kept apart from boards, in the browser's own database (IndexedDB, `src/core/shelf.ts`), so they do not use up the room boards have in local storage. Both stay on the device; there is no server. In a browser without IndexedDB, pictures go to local storage; backups carry them, text exports do not.

Blocks with dates can be seen as a list or drawn on a timeline (`src/core/bars.ts`), for one board or a whole project. A start and an end field, or a stretch such as 1914–1918 in one field, make a bar; a single date makes a dot.

A block can have a drawn shape in place of a card (`packages/format/src/shape.ts` for the geometry, `src/state/shape.ts` for drawing it). It stays an ordinary block. Its line is kept in thousandths of the block's size, runs through dots, and is drawn larger when its contents need room, without changing the board. Moving a block about in it keeps the block inside and the shape as it is; it leaves once its middle is over the edge. In Markdown with the layout it is a line starting with `~`.

A project can be kept as a template (`src/core/starters.ts`): a set of boards that every project started from it gets a copy of.

As one text (`packages/format/src/projecttext.ts`) a project is `Project: name` followed by its boards, each starting with `# name` and `Board: id`.

### Addresses

`src/state/route.ts` keeps the address in step with what is open, and puts it back on Back, Forward and reload:

`#/<board>[/in/<subgraph>][/block/<id>[/edit] | /link/<id>[/edit] | /walk/<id> | /show/<id> | /outline | /table | /dates | /timeline]`

`#/project/<project>[/blocks | /timeline]`

Addresses work only in the browser that holds the board. Opening something adds a step to the history; selecting does not.

### Adding a theme

Copy one of the objects in `src/themes/themes.ts`, change its values and add it to `THEMES`. It then shows up under **Boards → Appearance**. TypeScript tells you if a value is missing, and `npm test` if a text would be hard to read in light or dark mode.

Styles use only the theme's variables (`var(--accent)`, `var(--radius-card)`), never a colour of their own. A new variable goes into `Theme` in `src/themes/theme.ts`, and then every theme has to give it a value.

### Templates

The built-in starters are Markdown in `src/core/templates.ts`. People make their own on two levels:

- **Boards.** Any board can be saved as a template, whole or only its structure (`src/core/own.ts`).
- **Kinds.** A kind can carry a pattern, the fields and colour its new blocks start with (`packages/format/src/kinds.ts`). Patterns are part of the board (`kinds`), so copies, templates and exports carry them. They fill only blocks without fields.

### Storage

A board can be kept in a file on the device as well (`src/state/boardfile.ts`, `src/core/boardfiles.ts`, `packages/format/src/file.ts`), in browsers that let a page do so: Chrome and Edge. While the board is open, a change to one goes to the other. Storage stays what the app works with, so it runs the same without the file. What was the same last is remembered with the file, so when both changed they are merged (`packages/format/src/both.ts`), and a person chooses only where both changed the same thing. A file is read once more right before it is written, so that a change in between is not lost. The browser's handles for the files are in a database of their own, `mindmapper-files`; they mean nothing on another device, so backups leave them out.

A project can be kept in a folder (`src/state/folder.ts`, `packages/format/src/folder.ts`): a file for every board, and `mindmapper.json` for what belongs to the project as a whole, its name, theme and map, and which file is which board. All of its boards are looked after while the project is on screen, open or not. A new file with a board in it becomes a board, and opening the folder on another device gives the same project. The pictures of its blocks are image files in `pictures`, named by the blocks that show them (`src/state/folderpictures.ts`). No board is deleted because its file has gone. What two sides changed in `mindmapper.json` is merged piece by piece, and where both changed the same piece the file's is used, so that all devices end up the same.

A file the app named is renamed when its board is renamed in the app: the new one is written, `mindmapper.json` says so, and only then is the old one removed, unless it was changed in the meantime. Other devices follow what `mindmapper.json` says. A file someone named or renamed themselves keeps its name.

A picture never changes under its id. When another program changes its file, or a board's file names an image by hand (`![](kay.png)`), what the file holds gives it a new id, the same on every device. A text that shows no sign of knowing pictures, as from an earlier version of the app, removes none. A second version of a board's file, as programs that sync folders leave them, is recognised by its name and blocks and can be merged into its board. Apart from a renamed file's old one, files are deleted only when a person asks for it: such a copy once it is merged, and pictures nothing names any more.

`src/state/filed.ts` has what a single file and a folder share. A file that says everything about its board, as the app writes it, is taken as it is, so what is missing in it goes (`become()`); one that says less is compared and merged like an import.

Each board is saved under `blockplan.board.<id>`, and each template under `blockplan.template.<id>` in the same shape, so nothing that lists boards sees templates. Backups hold both. All storage keys start with `blockplan.`, the app's first name. Changing them, or the shape of a saved board, would lose people's boards.

## Branches and releases

`master` is the default branch and holds what is released, so a fresh clone starts there. New work starts from `main`.

1. Work on a topic branch made from `main` (`git switch -c feat/… origin/main`; also `fix/…`, `docs/…`). Run `npm run check` before merging: nothing on GitHub does it for you.
2. Merge it into `main`.
3. When `main` is ready to release, push it to `master`:

   ```bash
   git push origin main:master
   ```

The **Release** workflow then builds it and puts that on the `gh-pages` branch, which GitHub Pages serves. It is the only workflow, and runs no tests. Never commit to `master` or `gh-pages` by hand.
