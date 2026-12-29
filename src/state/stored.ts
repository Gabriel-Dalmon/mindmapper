// What is stored, for components: drawn again when it changes, whoever changed it.
import { useSyncExternalStore } from 'react';
import { status } from '../core/backup';
import { project, projects } from '../core/projects';
import { BACKUP, BOARD, kept, onStored, PROJECT, STARTER, TEMPLATE } from '../core/storage';
import { list } from '../core/store';
import { ui } from './ui';

/** `read` must give the same result until something changes, as all that is made with `kept` does. */
export const useStored = <T>(read: () => T): T => useSyncExternalStore(onStored, read);
/** Every saved board. */
export const useBoards = () => useStored(list);
export const useProjects = () => useStored(projects);
export const useProjectOf = (id: string | null) => useStored(() => project(id));
/** How things stand with the backup. */
export const useStatus = () => useStored(backup);
const backup = kept([BOARD, TEMPLATE, PROJECT, STARTER, BACKUP], status);

/** Marks the menu when a backup is overdue. A little later, because it looks through everything. */
export function startReminding() {
  let soon: ReturnType<typeof setTimeout>;
  const remind = () => {
    clearTimeout(soon);
    soon = setTimeout(() => ui.setState({ due: backup().due }), 400);
  };
  onStored(remind);
  remind();
}
