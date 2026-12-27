// Backing up and restoring every board, with a quiet reminder. Boards live in one browser, so this is the way back.
import type { App, Board, Content, Loose } from './types';
import { btn, field, h, $ } from './dom';
import { clean } from './formats';
const FORMAT = 'mindmapper-backup',
  STATE = 'blockplan.backup',
  WEEK = 7 * 864e5,
  SEVERAL = 3;
const many = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const when = (t: number) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const isTime = (t: unknown): t is number => typeof t === 'number' && Number.isFinite(t) && t > 0;

/** What is remembered about backups. */
interface Kept {
  /** Last backup. */
  at?: number;
  /** Oldest change not in it. */
  first?: number | null;
  /** No reminder until then. */
  quiet?: number;
  /** Storage permission was requested. */
  asked?: boolean;
}
interface Made {
  at: number;
  damaged: number;
  count: number;
  text: string;
}
const read = (app: App): Kept => {
  try {
    return JSON.parse(app.store.get(STATE) ?? '{}') || {};
  } catch {
    return {};
  }
};
const write = (app: App, patch: Kept) => app.store.put(STATE, JSON.stringify({ ...read(app), ...patch }));
let asked = false,
  known = false; // whether an unsaved-to-backup change is already on record, so edits stay cheap

function status(app: App) {
  const st = read(app),
    boards = app.store.list().filter((b) => b.blocks.length || b.inbox.length),
    now = Date.now();
  const changed = st.at ? boards.filter((b) => b.updated > st.at!).length : boards.length;
  const overdue = (changed > 0 && isTime(st.first) && now - st.first > WEEK) || (!st.at && boards.length >= SEVERAL);
  return { ...st, changed, due: overdue && !((st.quiet ?? 0) > now) };
}

// A copied or half-copied backup is still recognised, so it can be explained rather than read as an outline.
export const isBackup = (text: string) => /^\s*\{\s*"format"\s*:\s*"mindmapper-backup"/.test(text);

export function makeBackup(app: App): Made {
  const at = Date.now(),
    boards: Loose[] = [];
  let damaged = 0;
  for (const { id, raw } of app.store.dump()) {
    try {
      const b = id === app.S.board.id ? app.S.board : JSON.parse(raw ?? '');
      if (!b || !Array.isArray(b.blocks)) throw new Error('not a board');
      boards.push({ ...b, id });
    } catch {
      damaged++;
    }
  }
  return {
    at,
    damaged,
    count: boards.length,
    text: JSON.stringify({ format: FORMAT, version: 1, created: new Date(at).toISOString(), boards }),
  };
}
function fileName(t: number) {
  const d = new Date(t),
    two = (n: number) => String(n).padStart(2, '0');
  return `mindmapper-backup-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
function done(app: App, made: Made) {
  const later = app.store.list().some((b) => b.updated > made.at); // edited while the save prompt was open
  write(app, { at: made.at, first: later ? made.at : null, quiet: 0 });
  known = later;
  mark(app);
}
const damagedNote = (made: Made) =>
  made.damaged ? `. ${many(made.damaged, 'damaged board')} could not be included` : '';

export async function backUp(app: App) {
  const made = makeBackup(app);
  if (await app.download('json', made.text, fileName(made.at))) {
    done(app, made);
    redraw(app);
    return app.toast(`${many(made.count, 'board')} backed up${damagedNote(made)}`);
  }
  copySheet(app, made);
}
function copySheet(app: App, made: Made) {
  const box = h('textarea', {
    id: 'f-backup',
    className: 'code',
    readOnly: true,
    value: made.text,
    'aria-label': 'Backup text',
  });
  app.show('Back up by copying', [
    h(
      'p',
      {},
      'The file was not saved, so there is no backup yet. Try again from Boards, or copy the text and keep it in a note or message to yourself.',
    ),
    box,
    made.damaged ? h('p', {}, `${many(made.damaged, 'damaged board')} could not be included.`) : null,
    h(
      'div',
      { className: 'row' },
      btn('Copy', () => app.clip(made.text, box), 'fill'),
      btn('I have stored it', () => {
        done(app, made);
        app.boardsSheet();
        app.toast('Noted as your last backup');
      }),
    ),
  ]);
}

/* Restore */
interface Item {
  board: Content;
  id: string | null;
  updated: number;
  /** The board of the same id already here. */
  mine: Board | null;
  same: boolean;
  newer: boolean;
  /** How many blocks could not be read. */
  lost: number;
  on: boolean;
  how: 'both' | 'replace';
}
interface Found {
  items: Item[];
  bad: number;
  created: number;
}
function readBackup(app: App, text: string): Found | { error: string } {
  let data: Loose;
  try {
    data = JSON.parse(text);
  } catch {
    return {
      error: isBackup(text)
        ? 'This backup is cut short, so it cannot be read. Nothing was changed.'
        : 'This is not a backup. Nothing was changed.',
    };
  }
  if (data?.format !== FORMAT)
    return {
      error: Array.isArray(data?.blocks)
        ? 'This is a single board. Open it with Import instead.'
        : 'This is not a backup. Nothing was changed.',
    };
  if (!Array.isArray(data.boards)) return { error: 'This backup holds no boards. Nothing was changed.' };
  const here = new Map(app.store.list().map((b) => [b.id, b])),
    seen = new Set<string>(),
    items: Item[] = [];
  let bad = 0;
  const core = (b: Loose) => JSON.stringify(clean(b));
  for (const raw of data.boards) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.blocks)) {
      bad++;
      continue;
    }
    const board = clean(raw),
      id = /^[\w-]{1,64}$/.test(raw.id) && !seen.has(raw.id) ? raw.id : null;
    if (id) seen.add(id);
    const updated = isTime(raw.updated)
      ? Math.min(raw.updated, Date.now())
      : isTime(Date.parse(data.created))
        ? Math.min(Date.parse(data.created), Date.now())
        : 1;
    const mine = (id && here.get(id)) || null,
      same = !!mine && core(mine) === JSON.stringify(board),
      newer = !!mine && updated > mine.updated;
    items.push({
      board,
      id,
      updated,
      mine,
      same,
      newer,
      lost: raw.blocks.length - board.blocks.length,
      on: !same && (!mine || newer),
      how: newer ? 'replace' : 'both',
    });
  }
  if (!items.length)
    return {
      error: bad
        ? 'None of the boards in this backup can be read. Nothing was changed.'
        : 'This backup holds no boards. Nothing was changed.',
    };
  return { items, bad, created: Date.parse(data.created) };
}
export function restoreSheet(app: App, text = '') {
  const box = h('textarea', {
      id: 'f-restore',
      className: 'code',
      value: text,
      placeholder: 'Paste the backup text here',
    }),
    say = h('p', { role: 'alert', className: 'bad' });
  const next = () => {
    say.textContent = '';
    const got = readBackup(app, box.value);
    if ('error' in got) say.textContent = got.error;
    else pickSheet(app, got);
  };
  app.show('Restore a backup', [
    field(
      'Choose the backup file',
      h('input', {
        id: 'f-restore-file',
        type: 'file',
        accept: '.json,.txt',
        onchange: async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            box.value = await f.text();
            next();
          } catch {
            say.textContent = 'That file could not be opened.';
          }
        },
      }),
    ),
    field('Or paste its text', box),
    say,
    h('div', { className: 'row' }, btn('Look inside', next, 'fill')),
  ]);
  if (text) next();
}
function pickSheet(app: App, { items, bad, created }: Found) {
  const say = h('p', { role: 'alert', className: 'bad' }),
    run = btn(
      '',
      () =>
        apply(
          app,
          items.filter((i) => i.on),
          say,
        ),
      'fill',
    );
  const count = () => {
    const n = items.filter((i) => i.on).length;
    run.textContent = n ? `Restore ${many(n, 'board')}` : 'Nothing ticked';
    run.disabled = !n;
  };
  const line = (i: Item, n: number) => {
    const about = i.same
      ? 'Same as the board here'
      : i.mine
        ? i.newer
          ? 'Newer than the board here'
          : i.updated === i.mine.updated
            ? 'Differs from the board here'
            : 'The board here is newer'
        : 'Not on this device';
    const how =
      i.mine && !i.same
        ? h(
            'select',
            {
              id: 'f-how' + n,
              'aria-label': `How to restore ${i.board.name}`,
              onchange: (e) => {
                i.how = e.target.value as Item['how'];
                i.on = true;
                tick.checked = true;
                count();
              },
            },
            [
              ['both', 'Keep both'],
              ['replace', i.newer ? 'Replace the older one here' : 'Replace the one here'],
            ].map(([v, t]) => h('option', { value: v, selected: i.how === v }, t)),
          )
        : null;
    const tick = h('input', {
      type: 'checkbox',
      id: 'f-tick' + n,
      checked: i.on,
      onchange: (e) => {
        i.on = e.target.checked;
        count();
      },
    });
    return h(
      'li',
      {},
      h(
        'label',
        {},
        tick,
        h(
          'span',
          {},
          h('b', {}, i.board.name),
          h('small', {}, `${many(i.board.blocks.length, 'block')}, ${when(i.updated)}`),
          h('small', {}, about),
          i.lost > 0 && h('small', {}, `${many(i.lost, 'unreadable block')} left out`),
        ),
      ),
      how,
    );
  };
  count();
  app.show('Boards in this backup', [
    h(
      'p',
      {},
      [
        isTime(created) && `Made ${when(created)}.`,
        bad > 0 && `${many(bad, 'board')} could not be read and will be left out.`,
      ]
        .filter(Boolean)
        .join(' '),
    ),
    h('ul', { className: 'picks' }, items.map(line)),
    say,
    h('div', { className: 'row' }, run, btn('Cancel', app.boardsSheet)),
  ]);
}
function apply(app: App, chosen: Item[], say: HTMLElement) {
  const { store, S } = app,
    used = new Set(store.dump().map((d) => d.id));
  const fresh = () => {
    let id: string;
    do id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    while (used.has(id));
    used.add(id);
    return id;
  };
  const entries = chosen.map((i) => {
    const taken = i.id && used.has(i.id),
      replace = taken && i.mine && i.how === 'replace',
      id = i.id && (replace || !taken) ? i.id : fresh();
    used.add(id);
    return {
      id,
      raw: JSON.stringify({
        ...i.board,
        name: taken && !replace ? i.board.name + ' (restored)' : i.board.name,
        id,
        updated: i.updated,
      }),
    };
  });
  const back = store.writeAll(entries);
  if (!back) {
    say.textContent =
      'There is not enough storage in this browser, so nothing was restored and your boards are as they were. Tick fewer boards, or delete some first.';
    return;
  }
  const settle = () => {
    // the open board may have been replaced, or be gone after an undo
    const ids = new Set(store.dump().map((d) => d.id));
    if (!ids.has(S.board.id)) {
      const first = store.list()[0];
      if (first) store.open(first.id);
      else store.create({ name: 'New board' });
    } else if (entries.some((e) => e.id === S.board.id)) store.open(S.board.id);
    else return;
    app.opened();
  };
  settle();
  app.boardsSheet();
  mark(app);
  app.toast(`${many(entries.length, 'board')} restored`, 'Undo', () => {
    const ok = back();
    settle();
    if (!app.sheet.hidden) app.boardsSheet();
    mark(app);
    app.toast(ok ? 'Restore undone' : 'That could not be undone completely');
  });
}

/* The Boards panel and the reminder */
function mark(app: App) {
  const b = $('boards'),
    { due } = status(app);
  b.classList.toggle('due', due);
  b.setAttribute('aria-label', due ? 'Boards, backup suggested' : 'Boards');
}
const redraw = (app: App) => {
  const old = app.sheet.querySelector('#backup');
  if (old) {
    app.sheet.querySelector('#backup-due')?.remove();
    old.replaceWith(section(app));
  }
};
export function reminder(app: App) {
  // sits at the top of the panel, only when a backup is due
  const s = status(app);
  if (!s.due) return null;
  return h(
    'div',
    { id: 'backup-due', className: 'said' },
    h(
      'span',
      {},
      s.at ? `${many(s.changed, 'board')} changed since your last backup.` : 'Your boards have never been backed up.',
    ),
    btn('Back up', () => backUp(app), 'act'),
    btn(
      'Later',
      () => {
        write(app, { quiet: Date.now() + WEEK });
        mark(app);
        redraw(app);
      },
      'act',
    ),
  );
}
export function section(app: App) {
  const s = status(app),
    keep = h(
      'p',
      {},
      app.store.saved
        ? 'Boards are kept in this browser only.'
        : 'This browser is not saving your latest changes. Back up now, before you leave.',
    );
  if (app.store.saved)
    navigator.storage
      ?.persisted?.()
      .then((yes) => {
        keep.textContent = yes
          ? 'Boards are kept in this browser only. It has agreed not to clear them by itself.'
          : 'Boards are kept in this browser only, and it may clear them if space runs low.';
      })
      .catch(() => {});
  return h(
    'div',
    { id: 'backup' },
    h('h3', {}, 'Backup'),
    h(
      'p',
      {},
      s.at
        ? `Last backup: ${when(s.at)}. ${s.changed ? many(s.changed, 'board') + ' changed since.' : 'Nothing has changed since.'}`
        : 'Last backup: never.',
    ),
    keep,
    h(
      'div',
      { className: 'row' },
      btn('Back up all boards', () => backUp(app), 'fill'),
      btn('Restore…', () => restoreSheet(app)),
    ),
  );
}
export function startBackup(app: App) {
  const st = read(app);
  known = isTime(st.first);
  app.store.onChange(() => {
    if (!app.S.undo.length && !app.S.redo.length) return; // opening a board is not an edit
    if (!known) {
      known = true;
      write(app, { first: Date.now() });
    }
    if (!asked) {
      asked = true;
      if (!read(app).asked) {
        write(app, { asked: true });
        try {
          navigator.storage?.persist?.().catch(() => {});
        } catch {}
      }
    }
  });
  setTimeout(() => mark(app), 400);
}
