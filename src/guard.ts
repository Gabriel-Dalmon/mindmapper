// Notices when the app stops answering, repairs what it can, and keeps a short report that can be copied after a reload.
// The report holds which kind of control was used and technical details, never what is written on a board.
import type { Board } from '@mindmapper/format';
import { $ } from './dom';
const KEY = 'blockplan.log',
  BUSY = 'blockplan.busy',
  START = 'blockplan.starting';
const get = (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  put = (k: string, v: string | null) => {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {}
  };
const list = (k: string): string[] => {
  try {
    const l = JSON.parse(get(k) ?? '[]');
    return Array.isArray(l) ? l.map(String) : [];
  } catch {
    return [];
  }
};
const open = (id: string) => $(id) && !$(id).hidden;

const before = list(KEY),
  hung = get(BUSY),
  tries = Number(get(START)) || 0;
if (hung) before.push('STOPPED ANSWERING during: ' + hung);
if (tries) before.push(`DID NOT FINISH STARTING (${tries} in a row)`);
if (hung || tries || before.some((l) => l.includes('ERROR'))) put(KEY + '.prev', JSON.stringify(before.slice(-60)));
put(BUSY, null);
put(START, String(tries + 1));
export const stopped = !!hung; // the last visit ended with the page locked up
export const unsafe = tries >= 2; // two starts in a row never finished, so do not open the same thing again
export const started = () => put(START, null);

const log: string[] = [];
export function note(text: string) {
  log.push(new Date().toTimeString().slice(0, 8) + ' ' + text);
  if (log.length > 60) log.shift();
  put(KEY, JSON.stringify(log));
}
const state = () => {
  const v = window.visualViewport,
    a = document.activeElement;
  return `screen ${innerWidth}x${innerHeight}, visible ${v ? `${Math.round(v.width)}x${Math.round(v.height)} at ${Math.round(v.offsetTop)} zoom ${v.scale.toFixed(2)}` : '?'}, page moved ${Math.round(document.body.getBoundingClientRect().top)}, open: ${['sheet', 'walk', 'views', 'atlas'].filter(open).join('+') || 'map'}, off: ${document.querySelectorAll('[inert]').length}, focus: ${a?.id || a?.tagName}`;
};

// Only fixed controls are named. Anything that could hold the person's own words is named by its type.
const nameOf = (target: EventTarget | null) => {
  const t = target instanceof Element ? target : null,
    e = t?.closest('button,input,textarea,select,.b,.lab,#stage');
  if (!e) return t === document.body || t === document.documentElement ? 'nothing' : t?.tagName || '?';
  if (e.matches('.b')) return 'block';
  if (e.matches('.lab')) return 'link';
  if (e.id) return '#' + e.id;
  if (e.matches('nav button,.vtop button,.foot button')) return 'button ' + (e.textContent ?? '').trim().slice(0, 14);
  return (
    e.tagName.toLowerCase() +
    (e.className ? '.' + String(e.className).split(' ')[0] : '') +
    (e.closest('#sheet') ? ' in card' : '')
  );
};

let close: ((id: string) => void) | undefined;
/** How to close a full-screen view that came up empty. */
export const onBlank = (f: (id: string) => void) => (close = f);

function repair(why: string) {
  // puts back whatever could leave the page deaf
  const off = [...document.querySelectorAll<HTMLElement>('[inert]')],
    full = open('walk') || open('views') || open('atlas');
  let did = '';
  const blank = ['walk', 'views', 'atlas'].find((id) => open(id) && !$(id).querySelector('button'));
  if (blank) {
    close?.(blank);
    did += ' closed empty ' + blank;
  }
  if (off.length && (!full || blank)) {
    for (const e of off) e.inert = false;
    did += ' switched the map back on';
  }
  if (document.scrollingElement?.scrollTop || document.scrollingElement?.scrollLeft) {
    scrollTo(0, 0);
    did += ' moved the page back';
  }
  dispatchEvent(new Event('blur')); // forgets fingers the browser never said were lifted
  note(`${why}; ${state()}${did ? '; REPAIRED:' + did : ''}`);
}
const after = new MessageChannel();
let since = 0,
  doing = '';
after.port1.onmessage = () => {
  const ms = performance.now() - since;
  put(BUSY, null);
  if (ms > 1000) note(`SLOW ${Math.round(ms)} ms: ${doing}`);
  since = 0;
};
const mark = (what: string) => {
  if (!since) {
    since = performance.now();
    after.port2.postMessage(0);
  }
  doing = what;
  put(BUSY, what);
};
for (const type of ['pointerup', 'click', 'keydown', 'input'])
  addEventListener(type, (e) => mark(type + ' ' + nameOf(e.target)), true);

// A finger tap on a button must be followed by a click. When it is not, say so and repair.
let down: { b?: HTMLButtonElement | null; x: number; y: number; n: string } | null = null,
  wait: ReturnType<typeof setTimeout>;
addEventListener(
  'pointerdown',
  (e) => {
    const n = nameOf(e.target);
    note('tap ' + n);
    if (n === 'nothing') repair('TAP HIT NOTHING');
    const b = e.target instanceof Element ? e.target.closest('button') : null;
    down = e.pointerType === 'touch' ? { b, x: e.clientX, y: e.clientY, n } : null;
  },
  true,
);
addEventListener(
  'pointerup',
  (e) => {
    const d = down;
    down = null;
    if (!d?.b || d.b.disabled || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
    clearTimeout(wait);
    wait = setTimeout(() => repair('TAP IGNORED ' + d.n), 700);
  },
  true,
);
addEventListener('click', () => clearTimeout(wait), true);
addEventListener(
  'pointercancel',
  () => {
    down = null;
  },
  true,
);
addEventListener('error', (e) => {
  if (e.message) {
    note(
      `ERROR ${e.message} ${(e.error?.stack || '')
        .split('\n')
        .slice(0, 4)
        .join(' < ')
        .replace(/https?:\/\/[^\s)]*\/((?:assets|src)\/)/g, '$1')}`,
    );
    setTimeout(repair, 0, 'after error');
  }
});
addEventListener('unhandledrejection', (e) => note(`ERROR (later) ${e.reason?.message || e.reason}`));
document.addEventListener('visibilitychange', () => {
  note(document.hidden ? 'app left' : 'app back; ' + state());
  if (!document.hidden) setTimeout(repair, 300, 'check after coming back');
});
// Closing the phone's keyboard can leave the page pushed up, so taps land beside what is shown.
addEventListener('focusout', () =>
  setTimeout(() => {
    if (!document.activeElement?.matches('input,textarea') && document.scrollingElement?.scrollTop)
      repair('PAGE STUCK UP');
  }, 250),
);
note('start; ' + state());

export function report(board: Board) {
  let bytes = 0;
  try {
    for (const k of Object.keys(localStorage)) bytes += k.length + localStorage[k].length;
  } catch {}
  const prev = list(KEY + '.prev');
  return [
    'Mindmapper problem report',
    navigator.userAgent,
    state(),
    `board: ${board.blocks.length} blocks, ${board.links.length} links, longest text ${Math.max(0, ...board.blocks.map((b) => Math.max(b.title.length, b.note.length, b.detail.length)))}, ${board.structure}, ${board.detail}; storage ${Math.round(bytes / 1024)} KB`,
    '',
    prev.length ? 'LAST TIME SOMETHING WENT WRONG' : 'No earlier problem recorded',
    ...prev,
    ...(before.length && before.at(-1) !== prev.at(-1) ? ['', 'THE VISIT BEFORE THIS ONE', ...before] : []),
    '',
    'THIS VISIT',
    ...log,
  ].join('\n');
}
