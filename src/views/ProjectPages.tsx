import type { Project } from '@mindmapper/format';
import type { ProjectPage } from '../state/ui';
import { Segmented } from '../ui/controls';
import { openList } from './list';

const PAGES: [ProjectPage, string][] = [
  ['blocks', 'List'],
  ['dates', 'Timeline'],
];
/** Between the list of a project's blocks and their timeline. */
export const ProjectPages = ({ p, page }: { p: Project; page: ProjectPage }) => (
  <Segmented label="Show blocks as" options={PAGES} value={page} onPick={(k) => openList(p.id, k)} />
);
