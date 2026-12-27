// Typing a chain: every Enter adds a block related to the last one, and the keyboard stays open.
import type { App, Block, Content } from './types';
import { hold } from './dom';
import { newId } from './store';
import { linkHints } from './structures';
import { find, must, kidsOf, layout, randomColor, reflow, rootOf, GAP, WIDTH } from './layout';

// Link names on this board, most used first.
export function linkNames(board: Content) {
  const n = new Map<string, number>();
  for (const l of board.links) if (l.label) n.set(l.label, (n.get(l.label) || 0) + 1);
  return [...n]
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name)
    .slice(0, 12);
}
export const nameChips = (app: App, current: string, pick: (name: string) => void) => {
  const used = linkNames(app.S.board),
    names = [...used, ...linkHints(app.S.board).filter((n) => !used.includes(n))];
  if (!names.length) return null;
  return app.h(
    'div',
    { className: 'row chips', role: 'group', 'aria-label': 'Link names' },
    names.map((n) =>
      app.h(
        'button',
        {
          type: 'button',
          'aria-pressed': String(n === current),
          onpointerdown: hold,
          onmousedown: hold,
          onclick: () => pick(n),
        },
        n,
      ),
    ),
  );
};

// First clear place from (x, y): try to the sides of the flow, nearest first, then one step further along it.
function clearSpot(board: Content, parent: string | null, w: number, h: number, x: number, y: number, right: boolean) {
  // right: search along the row (for Beside) instead of downwards
  const map = layout(board),
    boxed = parent && !must(board, parent).graph;
  const rs = kidsOf(board, parent).map((b) => ({ x: b.x, y: b.y, w: map.get(b.id)!.w, h: map.get(b.id)!.h }));
  const ok = (px: number, py: number) =>
    !(boxed && (px < 0 || py < 0)) &&
    !rs.some((r) => px < r.x + r.w + GAP && r.x < px + w + GAP && py < r.y + r.h + GAP && r.y < py + h + GAP);
  for (let along = 0; along < 60; along++)
    for (let i = 0; i < 13; i++) {
      const side = Math.ceil(i / 2) * (i % 2 ? 1 : -1),
        px = right ? x + along * 40 : x + side * (w + 28),
        py = right ? y + side * (h + 28) : y + along * 40;
      if (ok(px, py)) return { x: Math.round(px), y: Math.round(py) };
    }
  return { x: Math.round(x), y: Math.round(y) };
}
const sourceOf = (board: Content, id: string) => board.links.find((l) => l.to === id);

type Relation = 'next' | 'beside' | 'inside';
const RELATIONS: [Relation, string][] = [
  ['next', '→ Next'],
  ['beside', '+ Beside'],
  ['inside', '/ Inside'],
];
export function nextSheet(app: App, start: string) {
  const { S, V, h, change, nameOf } = app;
  let at = start,
    last = start,
    rel: Relation = 'next',
    label = '',
    draft = '';
  const made: { id: string; at: string; last: string; sign: string }[] = []; // { id, at, last, sign }: what to return to when a step is undone

  function add(title: string) {
    const id = newId(S.board);
    change((b) => {
      const cur = must(b, at),
        inside = rel === 'inside',
        parent = inside ? at : cur.parent,
        kids = inside ? kidsOf(b, at) : [],
        src = rel === 'beside' ? sourceOf(b, at) : null;
      const nb: Block = {
        id,
        title,
        kind: inside ? kids.at(-1)?.kind || '' : cur.kind,
        note: '',
        detail: '',
        fields: [],
        color: randomColor(b.blocks),
        parent,
        x: 0,
        y: 0,
        open: true,
      };
      const map = layout(b),
        r = map.get(at)!,
        size = layout({ blocks: [{ ...nb, parent: null }], links: [] }).get(id)!,
        far = 64;
      let x = cur.x,
        y = cur.y;
      if (inside) {
        cur.open = true;
        const low = kids.length ? Math.max(...kids.map((k) => k.y + map.get(k.id)!.h)) + GAP : 0;
        x = kids[0]?.x ?? 0;
        y = low;
      } else if (rel === 'next') y += r.h + far;
      else x += r.w + 28;
      Object.assign(nb, clearSpot(b, parent, size.w || WIDTH, size.h, x, y, rel === 'beside'));
      b.blocks.push(nb);
      const from = rel === 'next' ? at : src?.from;
      if (from) {
        const lid = app.addLink(b, from, id),
          l = b.links.find((k) => k.id === lid)!;
        l.label = label.trim();
        if (src) l.dir = src.dir;
      }
      reflow(b, id);
    });
    const again = rel === 'inside' && find(S.board, last)?.parent === at && made.at(-1)?.id === last; // a second child sits beside the first, not in it
    made.push({ id, at, last, sign: again ? '+' : { next: '→', beside: '+', inside: '/' }[rel] });
    if (rel !== 'inside') at = id;
    last = id;
    V.root = rootOf(S.board, id);
    V.sel = id;
    V.link = null;
    app.refresh();
    app.centre(id);
  }

  function draw() {
    // An undo may have removed the newest blocks: step back with it.
    while (made.length && !find(S.board, last)) ({ at, last } = made.pop()!);
    if (!find(S.board, at)) return app.close();
    if (V.sel !== last) {
      V.root = rootOf(S.board, last);
      V.sel = last;
      app.refresh();
    }
    const focused = document.activeElement?.id ?? '',
      typing = ['f-next', 'f-via'].includes(focused) ? focused : 'f-next';
    const path = h('div', { className: 'chain', 'aria-live': 'polite' });
    const drawPath = () => {
      path.replaceChildren(
        h('span', {}, nameOf(start)),
        ...made.flatMap((m) => [h('i', {}, m.sign), h(m.id === last ? 'b' : 'span', {}, nameOf(m.id))]),
      );
      path.scrollLeft = 1e5;
    };
    const input = h('input', {
      id: 'f-next',
      value: draft,
      placeholder: rel === 'inside' ? `Goes inside ${nameOf(at)}` : 'Name, then Enter',
      autocomplete: 'off',
      enterKeyHint: 'next',
      'aria-label': 'Name of the new block',
      oninput: (e) => {
        draft = e.target.value;
      },
      onkeydown: (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          enter();
        }
      },
    });
    const enter = () => {
      const t = input.value.trim();
      if (!t) return app.close();
      add(t);
      draft = input.value = '';
      drawPath();
      refreshRel();
      input.focus();
    };
    const via = h('input', {
      id: 'f-via',
      value: label,
      placeholder: 'Link name (optional)',
      autocomplete: 'off',
      enterKeyHint: 'next',
      'aria-label': 'Link name',
      oninput: (e) => {
        label = e.target.value;
      },
      onkeydown: (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          input.focus();
        }
      },
    });
    const rels = h(
      'div',
      { className: 'seg', role: 'group', 'aria-label': 'How it relates' },
      RELATIONS.map(([k, t]) =>
        h(
          'button',
          {
            type: 'button',
            'aria-pressed': String(rel === k),
            onpointerdown: hold,
            onmousedown: hold,
            onclick: () => {
              if (rel === 'inside' && k !== 'inside') at = last;
              if (rel !== 'inside' && k === 'inside') at = last;
              rel = k;
              draw();
            },
          },
          t,
        ),
      ),
    );
    const links = h('div', {}),
      refreshRel = () => {
        const has = rel === 'next' || (rel === 'beside' && sourceOf(S.board, at));
        links.replaceChildren(
          ...(has
            ? [
                via,
                nameChips(app, label, (n) => {
                  label = via.value = label === n ? '' : n;
                  refreshRel();
                }),
              ].filter((x) => x !== null)
            : []),
        );
      };
    drawPath();
    refreshRel();
    app.show(
      'Add in a row',
      [
        path,
        h(
          'div',
          { className: 'line' },
          input,
          h(
            'button',
            {
              type: 'button',
              className: 'fill',
              onpointerdown: hold,
              onmousedown: hold,
              onclick: () => (input.value.trim() ? enter() : input.focus()),
            },
            'Add',
          ),
        ),
        rels,
        links,
      ],
      draw,
      'next ' + start,
    );
    path.scrollLeft = 1e5;
    sheet(typing)?.focus();
  }
  const sheet = (id: string) =>
    app.sheet.querySelector<HTMLElement>('#' + id) || app.sheet.querySelector<HTMLElement>('#f-next');
  draw();
  app.centre(last);
}
