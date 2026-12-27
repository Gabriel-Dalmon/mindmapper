# Mindmapper

Read README.md first: it has the commands, the file map and the release steps.

- `master` is the default branch but holds releases only: start topic branches from `main`, not from a fresh clone's checkout. Merge them into `main` with `--no-ff`. Release only when asked, with `git push origin main:master`. Never commit to `master` or `gh-pages`.
- Run `npm run check` before merging.
- Frontend only, no runtime dependencies, usable with one thumb on a phone. The toolbar stays at five buttons.
- A feature belongs here if it makes data quicker to enter, easier to read or clearer to export.
- Boards and backups from every earlier version must still open: keep the `blockplan.*` storage keys and let `clean()` handle anything unknown.
- Every edit goes through `change()`, so it saves and undoes. Use `must()` for ids known to be on the board, `find()` otherwise.
- Touch handling in `src/canvas.ts` works around real browser faults. Read its comments, and run the touch tests after changing it.
- The earlier version, a Claude artifact, is kept only as a backup and reference. Do not update it.
