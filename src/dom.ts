// Building elements: h('button', { type: 'button', onclick }, 'Text', child, …). Null and false children are skipped.
type Tags = HTMLElementTagNameMap;
export type Kid = Node | string | null | undefined | false | Kid[];
/** Events reach the handler with `target` typed as the element itself; none of these elements has children that fire them. */
type Handlers<E> = {
  [K in keyof HTMLElementEventMap as `on${K}`]?: (
    e: HTMLElementEventMap[K] & { target: E; currentTarget: E },
  ) => unknown;
};
type Settable<E> = { [K in keyof E as K extends `on${string}` | 'style' | 'children' ? never : K]?: E[K] };
export type Props<T extends keyof Tags> = Handlers<Tags[T]> &
  Settable<Tags[T]> & { style?: string } & { [k: `aria-${string}` | `data-${string}`]: string };

const flat = (kids: Kid[]): (Node | string)[] =>
  kids.flatMap((k) => (Array.isArray(k) ? flat(k) : k == null || k === false ? [] : [k]));
export function h<T extends keyof Tags>(tag: T, props: Props<T> = {}, ...kids: Kid[]): Tags[T] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (k in e && k !== 'style') Object.assign(e, { [k]: v });
    else e.setAttribute(k, String(v));
  }
  e.append(...flat(kids));
  return e;
}
export const btn = (text: string, onclick: () => unknown, className = '') =>
  h('button', { type: 'button', onclick: () => void onclick(), className }, text);
export const field = (label: string, el: HTMLElement) => h('label', {}, label, el);
export const row = (title: string, sub: string, onclick: () => unknown, ...more: Kid[]) =>
  h(
    'li',
    {},
    h('button', { className: 'go', type: 'button', onclick: () => void onclick() }, title, sub && h('small', {}, sub)),
    more,
  );
/** An element of index.html. */
export const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
/** Keeps the focus, and so a phone's keyboard, where it is while a button is pressed. */
export const hold = (e: Event) => e.preventDefault();
