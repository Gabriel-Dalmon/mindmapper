# Overview, for whoever picks this up

What Mindmapper is for, what was decided and why, and where it stands. Written on 30 December 2026, at release `c72d07c`.

- [README](../README.md): how to run it, where things are, and how each part works.
- [CLAUDE.md](../CLAUDE.md): the rules to keep when changing it. They hold for people too.

## What it is for

It turns what someone knows, or is just thinking of, into data with a clear structure: quickly, on a phone, with one thumb. People can read the result as a map, and apps and AIs can work with it as text.

It started as a planner for tabletop dungeons and grew from there. It now serves plans, app flows, state charts, family trees and world maps alike, so nothing in it may assume one of them.

What each decision is measured against:

1. **Quick to enter, easy to read, clean to export.** A feature belongs here if it makes one of these better.
2. **The phone comes first.** Everything can be done by touch. The toolbar has five buttons, and stays at five.
3. **Little on screen.** Details show when asked for. Texts are short and plain.
4. **It is a tool.** No points, badges or other playful extras.
5. **It belongs to the person using it.** No account and no server. Boards leave the device only when someone exports them, or keeps them in a folder that syncs.

## What it is made of

| Part        | Choice                                                      | Why                                                                          |
| ----------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Language    | TypeScript, strict                                          | Boards take many shapes and formats, and the types keep these in step        |
| Interface   | React 19, function components                               | A screen follows from the data. One component per panel or part              |
| State       | Zustand for the screen, a small store of its own for boards | Boards need undo, saving and comparing by identity. The screen needs none    |
| Build       | Vite                                                        | Static files that run at any address                                         |
| Styles      | Plain CSS in cascade layers, with variables from the theme  | A theme changes everything at once, and needs no library                     |
| Checks      | Vitest, Playwright by touch, ESLint with types, Prettier    | Most faults so far were in touch and layout, which only a real browser shows |
| Own modules | npm workspaces in `packages/`                               | Format, layout, touch surface and command line can be used without the app   |
| Hosting     | GitHub Pages, from the `gh-pages` branch                    | Free, and static files are all there is                                      |

React and Zustand are the only libraries the app ships with. There is no router, no UI kit and no drawing library: the address is handled in `src/state/route.ts`, and blocks are HTML with links in SVG.

## Decisions to know before changing anything

- **Boards never change in place.** Every edit goes through `change()` and makes a new board that keeps each untouched block as the same object. Undo, saving, and drawing only what changed all rest on this.
- **Panning and zooming bypass React.** They move the map directly on each frame.
- **The React Compiler stays off.** It would remember reads of the board and of storage that have to be made anew.
- **The text formats are a promise.** Whatever a board can hold comes back unchanged from Markdown and JSON. Files, folders, merging and work with AIs depend on it.
- **Boards of every earlier version still open.** That is why storage keys start with `blockplan.`, the app's first name.
- **There is one kind of block.** Kinds, themes and shapes change how a block looks and what it starts with, not what it is.
- **Rules are stored, results are not.** Live lists, totals and themed colours are worked out when shown.
- **Files are an addition.** The browser's storage is what the app works with, so everything runs without files. When both sides changed they are merged, and a person decides only where both changed the same thing.
- **GitHub does one job.** It builds and publishes a release. All checks run locally before a push.

## Where it stands

Released and in real use. `main` and `master` hold the same app, and nothing is half done. On the day of writing all checks passed: 395 unit tests and 144 browser tests.

- **Editing:** nested blocks, fields, notes, pictures, drawn shapes, links with their own style, several blocks at a time, undo.
- **Views:** map, walk mode, outline, table, dates, timeline, presenting, and a list of all blocks of a project.
- **Several boards:** shortcuts between boards, projects with a map of their own, templates, themes.
- **Finding:** search, find and replace, live lists, and the path between two blocks.
- **In and out:** Markdown, JSON, tables, Mermaid, pictures, pasting almost any list, backups.
- **On the device:** a board as a file, or a project as a folder that a sync service can carry between devices. Only in Chrome and Edge.

What is not certain, or limited:

- A project folder was tested with two browsers sharing it, but not yet with two real devices and a real sync service.
- Only Chromium is tested. Safari and Firefox were left out on purpose.
- Without a file or folder, clearing the browser's data deletes the boards. Backups are the only other copy.
- Boards share the roughly 5 MB of the browser's local storage. Pictures are kept apart and do not count towards it.
- There is no offline mode. The app can be installed, but opening it needs a connection.
- The script is about 600 KB (200 KB compressed), as one file. That has been fine so far. Splitting off panels that are rarely opened is the first thing to try if starting becomes slow.

## Ideas already turned down

These were considered and left out. Bring one back only if the reason for the app changes.

- **Sharing and offline:** working offline, sharing boards to and from other apps, a separate read-only page, home screen shortcuts.
- **Maps:** a picture under the map, roads and rivers as their own thing, map filters, showing only the surroundings of a selection.
- **Data:** field types, a panel that checks boards, the same block on several boards, board history, pieces to reuse, pasting tables into a selection, filling in blocks one after another.
- **Other:** ready-made requests for AIs, a review mode, exporting a board as a web page, a companion app for running sessions.

The command line works. It grows only by what agents need: `skills/mindmapper` teaches them to write boards, and uses it to check a board, to say what is hard to read, and to draw it. A skill was chosen over an MCP server because a board is a text file that an agent can write itself; what it lacked was knowing what reads well, not a way in. The skill uses the command installed on the device; each release puts it beside the app as a file that `npm install -g` takes.

## Starting work

1. `git switch -c feat/… origin/main`. A fresh clone starts on `master`, which holds releases only.
2. `npm ci`, `npx playwright install chromium`, then `npm run dev`.
3. Read `packages/format/src/types.ts` for what a board is, `src/core/store.ts` for how one changes, and `src/state/ui.ts` for what is on screen. The rest follows from these three.
4. `npm run check` before merging into `main`. It takes a few minutes.
5. Release only when asked: `git push origin main:master`.

When a decision here changes, change this page with it.
