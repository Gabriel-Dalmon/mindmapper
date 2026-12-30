# @mindmapper/cli

`mindmapper` reads, searches, changes, merges and converts Mindmapper boards in files, Markdown or JSON.

## Install

With Node 22 or newer, on Windows, macOS or Linux:

```bash
npm install -g https://gabriel-dalmon.github.io/mindmapper/mindmapper-cli.tgz
mindmapper --version
```

The same line updates it, and `npm uninstall -g @mindmapper/cli` removes it. The package called `mindmapper` on npm is something else.

## Use

```bash
mindmapper show plan.md
mindmapper list plan.md --kind quest --where status=open --group owner
mindmapper add plan.md "Old mill" --in Town --kind place "owner=Ada"
mindmapper set plan.md "Old mill" status=done
mindmapper link plan.md Town "Old mill" --label road
mindmapper merge plan.md reply.md --dry-run
mindmapper convert plan.md plan.csv
mindmapper convert plan.md plan.svg
mindmapper check *.md
mindmapper review plan.md
```

`mindmapper help` lists all commands, and `mindmapper help list` the options of one.

- A block is given by its id, or by its name when no other block has the same.
- `-` as a file reads what is piped in; a command that changes a board then prints the board.
- A board without positions stays without. In one that has them, new blocks are given a free place and the others stay where they are.
- A file that holds more than a board is not changed, as the rest would be lost.
- `review` lays the board out and says what makes it hard to read: links behind blocks, too much on one canvas, blocks nothing leads to. A picture (`.svg`) shows the board itself or, with `--in`, one subgraph. Text is measured by estimate, so both can differ a little from the app.
- It ends with 0 when all is well, 1 when nothing was found or something is wrong, and 2 when the command was not understood.
