# @mindmapper/cli

`mindmapper` reads, searches, changes, merges and converts Mindmapper boards in files, Markdown or JSON.

```bash
mindmapper show plan.md
mindmapper list plan.md --kind quest --where status=open --group owner
mindmapper add plan.md "Old mill" --in Town --kind place "owner=Ada"
mindmapper set plan.md "Old mill" status=done
mindmapper link plan.md Town "Old mill" --label road
mindmapper merge plan.md reply.md --dry-run
mindmapper convert plan.md plan.csv
mindmapper check *.md
```

`mindmapper help` lists all commands, and `mindmapper help list` the options of one.

- A block is given by its id, or by its name when no other block has the same.
- `-` as a file reads what is piped in; a command that changes a board then prints the board.
- A board without positions stays without. In one that has them, new blocks are given a free place and the others stay where they are.
- A file that holds more than a board is not changed, as the rest would be lost.
- It ends with 0 when all is well, 1 when nothing was found or something is wrong, and 2 when the command was not understood.
