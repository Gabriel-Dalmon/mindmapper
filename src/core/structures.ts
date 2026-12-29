// What each board structure suggests. The structure only guides layout and suggestions; the data never changes.
import type { Content, Structure } from '@mindmapper/format';
export const STRUCTURE_HINTS: Record<Structure, { label: string; about: string; kinds: string[]; links: string[] }> = {
  free: {
    label: 'Free map',
    about: 'Arrange blocks freely.',
    kinds: ['place', 'idea', 'thing', 'person'],
    links: ['leads to', 'part of', 'related to'],
  },
  tree: {
    label: 'Tree',
    about: 'Top down, couples side by side.',
    kinds: ['person', 'family', 'group', 'topic'],
    links: ['parent of', 'married', 'partner', 'reports to'],
  },
  flow: {
    label: 'Flow',
    about: 'Top to bottom, with branches.',
    kinds: ['step', 'decision', 'task', 'screen', 'result'],
    links: ['then', 'yes', 'no', 'needs', 'if it fails'],
  },
  states: {
    label: 'States',
    about: 'States and the moves between them.',
    kinds: ['state', 'start', 'end', 'error'],
    links: ['on click', 'on success', 'on error', 'timeout', 'back'],
  },
};
export const kindHints = (board: Content) => (STRUCTURE_HINTS[board.structure] || STRUCTURE_HINTS.free).kinds;
export const linkHints = (board: Content) => (STRUCTURE_HINTS[board.structure] || STRUCTURE_HINTS.free).links;
