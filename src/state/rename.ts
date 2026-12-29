import { low } from '../core/words';
import { settle } from '../core/spacing';
import { project } from '../core/projects';
import { renameInTheme, renameOn, type Named } from '../core/rename';
import { edit } from '../core/store';
import { useView } from '../views/state';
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
  const was = boardsOf(id).map((b) => structuredClone(b)),
    home = project(id);
  for (const b of was)
    edit(b.id, (x) => {
      renameOn(x, what, from, to);
      settle(x); // names on cards may be longer now
    });
  if (home) {
    const next = structuredClone(home);
    renameInTheme(next, what, from, to);
    saveProject(next);
  }
  if (what === 'field') follow(from, to);
  toast(`“${from}” is now “${to}”`, 'Undo', () => {
    for (const b of was) edit(b.id, (x) => void Object.assign(x, b));
    if (home) saveProject({ ...(project(home.id) ?? home), kinds: home.kinds, linkStyles: home.linkStyles });
    if (what === 'field') follow(to, from);
  });
}
