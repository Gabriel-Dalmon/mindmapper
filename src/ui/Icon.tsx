const PATHS = {
  menu: 'M4 7h16M4 12h16M4 17h10',
  undo: 'M9 6 4 11l5 5M4 11h10a5 5 0 0 1 0 10h-3',
  redo: 'm15 6 5 5-5 5M20 11H10a5 5 0 0 0 0 10h3',
  next: 'M4 4h10v6H4zM9 10v7h5M14 14h6v6h-6z',
  walk: 'M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7',
  idea: 'M4 13v6h16v-6M4 13l3-8h10l3 8M4 13h5l1 3h4l1-3h5',
  swap: 'M8 4v16M4 16l4 4 4-4M16 20V4M12 8l4-4 4 4',
  into: 'M9 5H5v14h14v-4M13 5h6v6M19 5l-8 8',
  fold: 'm5 9 7 7 7-7',
  move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  add: 'M12 5v14M5 12h14',
  views: 'M4 6h16M8 12h12M8 18h12',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  edit: 'm4 20 1-5L16 4l4 4L9 19z',
  link: 'M6 18 18 6M10 6h8v8',
  share: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7',
  tiles: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  curve: 'M4 19C6 5 18 5 20 19',
  corner: 'M4 19 12 5l8 14',
  minus: 'M5 12h14',
  reset: 'M4 4v5h5M4.5 9a8 8 0 1 1-.4 5',
  theme: 'M12 3a9 9 0 1 0 0 18c3 0 1-3 2.5-4.5S21 16 21 12a9 9 0 0 0-9-9M7.5 12h.01M10 7.5h.01M15 7.5h.01',
  bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  done: 'm5 13 4 4L19 7',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
  select: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 4h.01M12 20h.01M4 12h.01M20 12h.01',
  close: 'M6 6l12 12M18 6 6 18',
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name }: { name: IconName }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
