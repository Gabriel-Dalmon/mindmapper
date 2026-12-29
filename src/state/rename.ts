import { low } from '../core/words';
import { project } from '../core/projects';
import { renameInTheme, renameOn, type Named } from '../core/rename';
import { useView } from '../views/state';
import { editAll } from './changing';
import { setTint } from './moving';
import { toast } from './messages';
import { saveProject } from './projects';
import { boardsOf } from './theme';
import { ui } from './ui';

/** What the screen remembers by the name of a field. */
function follow(from: string, to: string) {
  const col = (c: string) => (low(c) === low('f:' + from) ? 'f:' + to : c),
    { tint } = ui.getState(),
    { sort, extra } = useView.getState();
  if (tint && col(tint) !== tint) setTint(col(tint));
  useView.setState({
    sort: sort && { ...sort, col: col(sort.col) },
    extra: extra.map((n) => (low(n) === low(from) ? to : n)),
  });
}
/** Renames on the open board, or on every board of the project `id`. */
export function rename(id: string | null, what: Named, from: string, to: string) {
  const back = editAll(boardsOf(id), (b) => renameOn(b, what, from, to)),
    home = project(id);
  if (home) {
    const next = structuredClone(home);
    renameInTheme(next, what, from, to);
    saveProject(next);
  }
  if (what === 'field') follow(from, to);
  toast(`“${from}” is now “${to}”`, 'Undo', () => {
    back();
    if (home) saveProject({ ...(project(home.id) ?? home), kinds: home.kinds, linkStyles: home.linkStyles });
    if (what === 'field') follow(to, from);
  });
}
