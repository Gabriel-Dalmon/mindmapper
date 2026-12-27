// What each board structure suggests, and the control that picks one. The structure only guides layout and suggestions; the data never changes.
import type { App, Content, Structure } from './types';
import { STRUCTURES } from './formats';
import { arrange } from './layout';
export const STRUCTURE_HINTS: Record<Structure, { label: string; about: string; kinds: string[]; links: string[] }> = {
  free: {
    label: 'Free map',
    about: 'Places and ideas, arranged as you like.',
    kinds: ['place', 'idea', 'thing', 'person'],
    links: ['leads to', 'part of', 'related to'],
  },
  tree: {
    label: 'Tree',
    about: 'Generations from the top down, couples side by side.',
    kinds: ['person', 'family', 'group', 'topic'],
    links: ['parent of', 'married', 'partner', 'reports to'],
  },
  flow: {
    label: 'Flow',
    about: 'Steps from top to bottom, choices branching out.',
    kinds: ['step', 'decision', 'task', 'screen', 'result'],
    links: ['then', 'yes', 'no', 'needs', 'if it fails'],
  },
  states: {
    label: 'States',
    about: 'States and what moves between them, loops included.',
    kinds: ['state', 'start', 'end', 'error'],
    links: ['on click', 'on success', 'on error', 'timeout', 'back'],
  },
};
export const kindHints = (board: Content) => (STRUCTURE_HINTS[board.structure] || STRUCTURE_HINTS.free).kinds;
export const linkHints = (board: Content) => (STRUCTURE_HINTS[board.structure] || STRUCTURE_HINTS.free).links;

export function structurePicker(app: App, redraw?: () => void) {
  const { h, S, change, fit, undoToast } = app,
    now = S.board.structure || 'free';
  const pick = (key: Structure) => {
    // choosing arranges the board once, as one undo; later edits are never rearranged
    if (key === now) return;
    change((b) => {
      b.structure = key;
      arrange(b);
    });
    redraw?.();
    fit();
    undoToast(`Arranged as ${STRUCTURE_HINTS[key].label.toLowerCase()}`);
  };
  return h(
    'div',
    { className: 'structure' },
    h('div', { className: 'cap', id: 'structure-cap' }, 'Structure'),
    h(
      'div',
      { className: 'seg', role: 'group', 'aria-labelledby': 'structure-cap' },
      STRUCTURES.map((key) =>
        h(
          'button',
          { type: 'button', 'aria-pressed': String(key === now), onclick: () => pick(key) },
          STRUCTURE_HINTS[key].label,
        ),
      ),
    ),
    h('p', {}, STRUCTURE_HINTS[now].about),
  );
}
