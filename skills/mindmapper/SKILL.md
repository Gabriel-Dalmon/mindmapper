---
name: mindmapper
description: Turns an idea, a plan, or an existing app's flows and states into a readable Mindmapper board (a Markdown file that opens as a mindmap), and reads, checks or changes boards that exist. Use it whenever someone wants a mindmap, mind map, app flow, user flow, screen map, state chart, state machine or a visual overview of how a codebase or feature behaves, whenever they want to brain-dump an idea and see it laid out, and whenever they mention Mindmapper, a board, blocks, or a .md file with "## Blocks" and "## Links", even if they never name the tool or the format.
---

# Mindmapper boards

A board is a Markdown file of blocks and links. The Mindmapper app (<https://gabriel-dalmon.github.io/mindmapper/>) places the blocks itself, so your job is mostly what is on the board and how it is structured. The person usually reads it on a phone, which decides most of the advice below: few blocks in sight, short names, details one tap away.

## Work in this order

1. **Decide the question the board answers**, in one sentence: "How does someone get from opening the app to a paid order?" Leave out whatever does not help answer it. For a second question, such as the sync states behind one of the screens, use a subgraph of that screen when it has one, and a board of its own when it stands alone.
2. **Collect the material.** For an app that exists, read [From an app that exists](#from-an-app-that-exists) first.
3. **Write the file** in one go, `name.md`.
4. **Check it** with the [`mindmapper` command](#the-mindmapper-command):

   ```bash
   mindmapper check name.md     # can it be read, and does every link lead to a block
   mindmapper review name.md    # lays it out as the app does and says what is hard to read
   mindmapper convert name.md name.svg --all    # pictures: the board, and name-ID.svg for each subgraph
   ```

5. **Look at every picture**, if you can turn it into one you can see. Any Chromium browser does, with the size that `convert` printed and full paths for both files: `google-chrome --headless --hide-scrollbars --screenshot=/full/name.png --window-size=WIDTH,HEIGHT file:///full/name.svg`. Add `--no-sandbox` only in a container. On Windows, Edge is there: `& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"` with the same options. `review` only measures. Looking tells whether the main path stands out, and whether you would rather have placed it [by hand](#place-a-hub-by-hand).
6. **Fix the structure and repeat** until `review` has nothing left that a reader would mind. A line or two may stay: a crossing that is really there is better than a missing link.
7. **Hand over the `.md` file** and say how to open it: in the app, **Boards → Import… → Or open a file → Open as new board**, or paste the text there. Say what you left out or guessed.

## The `mindmapper` command

It is a tool installed on the device, by the person or by an agent before you. See whether it is there:

```bash
mindmapper --version
```

It should answer `Mindmapper command line 1.1.0`, or a later version. If it is missing, older or answers something else, this installs or updates it, on Windows, macOS and Linux, with Node 22 or newer:

```bash
npm install -g https://gabriel-dalmon.github.io/mindmapper/mindmapper-cli.tgz
```

- On the person's own computer, ask before you install, unless they told you to. In a sandbox of your own, go ahead.
- The package called `mindmapper` on npm is an unrelated one, so do not use `npm install mindmapper`, nor `npx mindmapper` to get it.
- If PowerShell says that running scripts is disabled, type `mindmapper.cmd` instead of `mindmapper`.
- If that address is blocked, the same file is at `https://raw.githubusercontent.com/gabriel-dalmon/mindmapper/gh-pages/mindmapper-cli.tgz`.
- If it cannot be installed, write the file by the rules below and say that it was not checked.

## The format

```markdown
# Bean shop
Structure: flow
Detail: full
Fields of start: {all green}
Fields of screen: {all blue}
Fields of decision: {all yellow}
Fields of error: {all coral}

## Blocks

- [open] Open app (start)
- [known] Signed in? (decision)
- [auth] Sign in [subgraph]
  - [mail] Enter email (screen) [entrance]
  - [code] Enter code (screen)
    file: src/auth/Code.tsx
    > Valid for 10 minutes
    >> A hidden note, shown only when the card is opened.
- [home] Home (screen)
- [pay] Payment
  - [card] Card details (screen)
  - [declined] Declined (error)

## Links

- open -> known
- known -> home: yes
- known -> auth: no
- mail -> code: send code
- code -> home: code right
- home -> card: check out
- card -> declined: bank refuses
- declined -> card

## Inbox

- An idea or open question without a place yet
```

- **Block:** `- [id] Name (kind)`. Ids are letters, digits, `-` and `_`, each used once. Pick ids that say something, since links and later edits use them. Avoid a name that itself ends in brackets.
- **Inside another:** indent by 2 spaces. The outer block becomes a box around the inner ones.
- **`[subgraph]`** at the end of the line gives what is inside a canvas of its own: the block shows a small preview and opens on a tap. `[entrance]` marks where to start in it. Links may cross from one canvas to another; on the outer one they are drawn to the block that holds the other end.
- **Under a block**, indented 2 more than it, in this order: `name: value` fields, `>` note, `>>` hidden note.
- **Links:** `a -> b: label`, `a -- b` without an arrow, `a <-> b` both ways. The label is optional. All links go under `## Links`.
- **How kinds look** goes under the title, before `## Blocks`: `Fields of KIND: field, field {all COLOUR} [kind shown]`, each part optional. Colours are plain, yellow, coral, blue, green, lilac, or `{#2f6f4e}`. `[kind shown]` writes the kind on the cards. Colour kinds here, not block by block, so that a colour always means the same.
- **How links with a label look:** `Links called fails: coral dashed`.
- **Structure**, under the title, decides the arrangement. See the next part.
- **`Detail: full`**, under the title, shows whole notes on the cards. Without it, a card shows one line, cut to about 18 characters.
- **Positions** (`@x,y`) are for [hubs](#place-a-hub-by-hand). Otherwise leave them out, and leave them alone where a file has them.

`mindmapper guide` prints the rarer parts: totals and lists that fill themselves.

## Choose the shape

| It is about                                 | `Structure:` | Blocks are                     | Links say                       |
| ------------------------------------------- | ------------ | ------------------------------ | ------------------------------- |
| An idea, a topic, notes                     | leave it out | thoughts, nested inside themes | only real relations across them |
| Steps, screens, a user flow                 | `flow`       | screens, steps, decisions      | what the person does            |
| States of one thing                         | `states`     | states                         | the event that changes it       |
| Descent, reporting lines, a small breakdown | `tree`       | people, parts                  | nothing, usually                |

**For an idea, nest; do not link a centre to everything.** The usual star around a middle block becomes one very wide row with lines that say nothing. Themes as boxes with their thoughts inside make a compact board, and the few links left then mean something. The title of the board is the middle. Themes with links come first and the others below them, whatever their order in the file.

`Structure` holds for the whole file, subgraphs too. In a board that mixes themes with a flow, leave it out. A flow with a hub in it is fine as `flow`.

Use a kind called `start` for where a flow or chart begins: it is placed at the top.

## Make it readable

- **7 to 15 blocks in sight, 30 at most.** Beyond that, give a part its own `[subgraph]`: a whole sign-in, one feature, the inner states of a screen. Look for groups with many links inside and few to the outside.
- **Box or subgraph?** Use a plain box when the reader should see the inside together with the rest, and a subgraph when the name is enough at first. Avoid boxes in boxes in boxes.
- **Names of one to four words.** A card fits about 14 characters on a line. The why, the numbers and the exceptions go in the note.
- **Notes of up to 15 words, with `Detail: full`.** A name alone rarely explains a block, and a reader should not have to open ten cards. If notes must be longer, leave `Detail` out and put the telling words first. A card with fields shows those; use a field when the same one matters on several blocks.
- **Few hidden notes.** Each card that has one says "hidden note", which is noise when all do. Put what a whole group shares, such as its source files, in one `>>` on the box or subgraph around it.
- **Labels of one to three words**, and none where the arrow says it already. Every way out of a decision needs one.
- **3 to 5 kinds with a colour each**, the same colour for the same role: usually green for starts, coral for errors. If the colours do not explain themselves, add `[kind shown]`.
- **Each block is one thing.** "Validate and save, or show an error" is a decision and two results.
- **Common ways to somewhere** ("the menu, from every screen"): one link from the box around the screens, or a note, rather than a link from each.

### Place a hub by hand

The automatic arrangement makes rows that follow the arrows. That suits a path with branches. It does not suit a **hub**: a home screen with many ways out, or a state that everything returns to. Its spokes end up in wide rows with lines behind cards. If a block has more than about four links, or `review` keeps finding lines behind cards, place that canvas yourself:

- Write `@x,y` after the kind, before `[subgraph]`: `- [home] Home (screen) @300,330 [subgraph]`. It is the top left corner, in pixels, from the corner of the canvas or box around it. Give it to all blocks of one canvas or to none; other canvases can stay automatic.
- Cards are 168 wide. Use columns 300 apart, three at most for a phone, and rows about 230 apart, or 330 with long notes or previews. Between columns, a label has room for about 12 characters before it hides the arrow; give longer ones more space.
- Put the hub in the middle and its spokes around it: up to eight fit, and for more, stack them in the outer columns and leave the cells above and below the hub empty. Keep those that belong together on the same side. Let a chain of screens run down one column. Keep neighbours in the grid linked and links short, so that no line has to pass a card.
- When a link goes there and another comes back, bend both the same way, and they part into two curves with room for both labels. The line goes under each link:

  ```markdown
  - home -> pay: check out
    ~ 500,95
  - pay -> home: cancel
    ~ 500,95
  ```

  500 is the middle of the line, 95 how far to the side, both in thousandths of its length. For a link that runs down, a positive number bends it to the left. For two short words, one `<->` link with "open / close" does it too.

### What `review` says

What it says, and what usually helps:

| It says             | Try                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------- |
| a link runs behind | write the blocks of a row in another order, move a block in or out of a box, or link the box            |
| links cross N times | too much on one canvas: make the busiest group a subgraph, or drop links that go without saying         |
| labels overlap or cover | shorter labels, no label on the way back, or place it by hand with more room |
| blocks are in sight | a subgraph for each part                                                                                |
| nothing leads to    | you missed a way in, it is dead code, or it is a start                                                  |
| is not linked       | the same, or it belongs in a note or the inbox                                                          |

## From an idea

Take what they said apart into single thoughts, then group them into 3 to 6 themes in their own words. Keep what they said apart from what you add: put your additions in only if asked to develop the idea, with a kind such as `suggestion`, and loose questions in `## Inbox`. A question they stressed is the heart of the idea: it stays on the board, with a kind such as `open question` and a colour of its own. When the idea has an order of events in it (what a visitor does first, next), that part is a flow: link the steps, in a plain box, or a subgraph when there are more than about six. Turn "because", "blocks" and "needs" between themes into links. Keep a question in the same box as the options that answer it.

## From an app that exists

Read the code; do not guess from file names. The board is trusted as a description of the app, so a wrong arrow costs more than a missing one.

1. **Find the places.** Routes or the router, navigation calls, screens, dialogs and sheets. That is the list of blocks for a flow.
2. **Find the ways between them.** For each place, what can be tapped or submitted, and where each outcome goes: search for navigation and open/close calls and follow the handlers. Guards and redirects are decisions.
3. **Find the states.** Enums and union types, reducers, state machines, `status` and `isLoading` flags, and every place that sets them. Each setter is a link, its event the label, its condition part of the label or note. Combinations of flags that mean one thing to a person are one state.
4. **Include what goes wrong**: failures, retries, timeouts, empty states, leaving halfway. That is where flows hold surprises, and what people forget.
5. **Say where it comes from** in one hidden note per box or subgraph, `>> src/auth/Code.tsx, src/auth/session.ts`, so a reader can check it without the map filling up.
6. **Compare back.** Go through the links and check each against the code, then through the list from step 1 for what is missing. Put what looks unreachable or unclear in the inbox, and tell the person.

Name things as the app's users see them, not by component: "Cart", not `CartScreenContainer`. For a large app, start with one overview of areas, each a subgraph with its own flow inside.

## Change a board that exists

`mindmapper help` lists the commands and `help COMMAND` their options. Blocks can be named by id or by a unique name.

- Look first: `show FILE`, `find TEXT FILE`, `list FILE --kind screen`.
- A few changes: `add`, `set`, `move`, `link`, `unlink`, `remove`. They keep the places of blocks and everything you do not know.
- Many changes: write the whole changed board to a second file, with the same ids for the same blocks, then `merge FILE CHANGED --dry-run`, and without `--dry-run` when it says what you meant. Add `--delete` for what you left out on purpose.

Do not rewrite a file with positions (`@x,y`) by hand: someone arranged it.
