// What the app says in passing, and the panel that is open.
import * as store from '../core/store';
import { flushSync } from 'react-dom';
import { ui, type Panel } from './ui';

const set = ui.setState;
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const untitled = (b: { title: string }) => b.title || 'Untitled';

/* Messages */
let toastT: ReturnType<typeof setTimeout>;
export function toast(text: string, label?: string, run?: () => unknown, ms = 5000) {
  clearTimeout(toastT);
  set({ toast: { text, label, run } });
  toastT = setTimeout(hideToast, ms);
}
export const hideToast = () => set({ toast: null });
export const undoToast = (text: string) => toast(text, 'Undo', store.undo);

/* Panels. Drawn before the call returns, because a phone opens its keyboard only for a focus given during the tap itself. */
export const openPanel = (panel: Panel) => flushSync(() => set({ panel }));
export const closePanel = () => set({ panel: null });
