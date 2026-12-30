# Mindmapper

Read docs/OVERVIEW.md first for the purpose, the decisions and the current state, then README.md for the commands, the file map and the release steps. Keep the overview true when one of them changes.

- `master` is the default branch but holds releases only: start topic branches from `main`, not from a fresh clone's checkout. Merge them into `main` with `--no-ff`. Release only when asked, with `git push origin main:master`. Never commit to `master` or `gh-pages`.
- Run `npm run check` before merging. GitHub only builds and publishes a release; keep it to that one job.
- Frontend only, usable with one thumb on a phone. The only runtime dependencies are React and Zustand; add another only if it clearly earns its size. The toolbar stays at five buttons.
- A feature belongs here if it makes data quicker to enter, easier to read or clearer to export.
- Boards and backups from every earlier version must still open: keep the `blockplan.*` storage keys and let `clean()` handle anything unknown.
- Templates people save live under `blockplan.template.*`. They are never listed, searched or counted as boards.
- Project templates live under `blockplan.starter.*`, each with its boards inside. Whatever is kept for people has to be in the backup too (`src/core/backup.ts`).
- A field value of `=sum` is a rule, not text: show it with `shownFields()` or `textOf()` (`packages/format/src/totals.ts`, `packages/format/src/cells.ts`).
- A live list keeps only its rule (`Block.list`): ask `listed()` (`packages/format/src/livelist.ts`) for what is on it, never store that. A rule names kinds and fields, so whatever renames those renames them there too.
- `layout()` and `edges()` take over from an earlier result what did not change (`was`), as the same objects. So never change a block, link or rectangle of the shown board in place, and whatever else a card or a link comes to depend on must be part of what is compared there. `tests/unit/again.test.ts` compares with a fresh result.
- Whatever a board can hold must come back from `toMarkdown` and `toJSON` with layout and theme, and `compare()` must then find no difference (pictures come with `pictures`): files of boards are read back all the time, and in a folder also by other devices. Anything new on a block also needs a line in `PARTS` in `packages/format/src/both.ts`, or merging two versions takes it from one side only; add it to the edits in `tests/unit/both.test.ts`. What belongs to a project goes through `folderOf()` and `mergeFolder()` (`packages/format/src/folder.ts`) in the same way. `tests/unit/boardfiles.test.ts` checks it; add new things to its board.
- Big boards draw only the blocks and links in sight (`src/map/sight.ts`), so find a block through `scene()`, not on the page.
- A block with a `shape` (`packages/format/src/shape.ts`) is drawn as large as its contents need, but its own `w` and `h` do not follow, except when something is moved in it (`keepSize()` in `packages/layout/src/spacing.ts`), so that it stays as it is seen: a `Rect` says where it is drawn (`sx`, `sy`) and where its contents are measured from (`ox`, `oy`). Shapes push nothing aside and are never pushed.
- An end of a link may be tied to nothing (`from` or `to` is `''`, `packages/format/src/links.ts`). Use `joining()` where only links between blocks count, `goesWith()` to remove links with blocks, and `copied()` to copy them.
- How a block or link looks is said by itself, else by the board's theme, else by the project's (`packages/format/src/theme.ts`), by kind for blocks and by label for links. There is one kind of block: a look only changes how it is drawn.
- Nothing from a theme is copied into blocks or links. Read colours for drawing from `themed()` or `useThemed()`, never from `b.color` of the board itself, and set `ownColor` when a person picks a colour for one block. A colour of a kind without `linked` is from before themes: only new blocks get it.
- Pictures are kept apart from boards, in IndexedDB (`src/core/pictures.ts`, `src/core/shelf.ts`), and a block only names one. Reading them stays synchronous, from memory. Versions before had them under `blockplan.picture.*`, which still has to work as the way in and as the fallback. Whatever stores boards somewhere new has to count as using them in `sweep()`.
- An @name in a note leads where the ref of that name does, and the ref goes when the name does (`packages/format/src/tags.ts`).
- Projects live under `blockplan.project.*`, and boards do not mention them. New boards are made with `startBoard()`, so they join the project on screen.
- Anything that gives a block its kind calls `giveKind()` (`src/core/projects.ts`), so the block gets the fields that kind starts with.
- Every edit goes through `change()`, so it saves and undoes. Use `must()` for ids known to be on the board, `find()` otherwise.
- Whatever copies blocks or boards calls `repoint()` from `packages/format/src/refs.ts`, so that refs to the original follow the copy.
- Boards never change in place: read them with `useBoard()` in components and `S.board` elsewhere. What is on screen lives in `src/state/ui.ts`, and what a person can do in the other files of `src/state`, one per subject.
- Boards, templates and projects read from storage are shared too and frozen while developing: edit with `edit(id, fn)`, or clone first. Read and write keys only through `src/core/storage.ts`; it announces every change, so nothing else has to. A new kind of stored data gets a group there.
- What goes on on the map is one `task` (`src/state/ui.ts`): add a kind of task, not a flag beside it, and say in `still()` (`src/state/following.ts`) when it ends.
- What can be done with one block and with several is one function that takes `ids`, none of them inside another (`topsOf()`).
- Modules do not need each other in circles, `src/core` uses only itself and the packages, and a package uses only what its `package.json` lists. `tests/unit/modules.test.ts` checks this.
- What another program could use without this app belongs in a package (`packages/*`): no storage, no `S`, no React there. Import packages by name, and files inside one as `./name.ts`. Do not publish them unless asked. `packages/cli` only turns what is typed into calls of the others; files and the screen are handed to it as a `World`, so tests need neither.
- Open panels with `openPanel()`. It draws before it returns, because a phone opens its keyboard only for a focus given during the tap itself.
- A new place to be (a view, a mode) needs an address in `src/state/route.ts`, so Back and reload work there. Keep old addresses working.
- The drawn timeline (`src/views/Timeline.tsx`) places its bars itself on every frame; what is a bar and where the marks go is in `src/core/bars.ts`. Loops over dates need an end that holds for dates a browser cannot represent.
- Text in the app is plain and short: a button names what it does in one to three words, a line of help says only what the control does not show, and an error says what to do next. One thing has one name everywhere: a link joins two blocks on the map, a shortcut (`Ref` in the code) leads to another board or block.
- Keep pan, zoom and other work done on every frame out of React (`src/map/camera.ts`). Do not turn on the React Compiler: it would cache reads of `S` and storage.
- Colours, corners and fonts come from the theme's variables, never written into a stylesheet or component.
- Touch handling in `src/map/gestures.ts` works around real browser faults. Read its comments, and run the touch tests after changing it.
- The earlier version, a Claude artifact, is kept only as a backup and reference. Do not update it.
