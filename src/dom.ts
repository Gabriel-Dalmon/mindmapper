/** An element that is always on the page. */
export const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
/** Spread on a button that is used while typing: it leaves the focus, and so a phone's keyboard, where it is. */
const stay = (e: { preventDefault(): void }) => e.preventDefault();
export const keepFocus = { onPointerDown: stay, onMouseDown: stay };
/** Whether Enter was meant for the app, not for the keyboard's own suggestions. */
export const isEnter = (e: React.KeyboardEvent) => e.key === 'Enter' && !e.nativeEvent.isComposing;
