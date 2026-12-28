// The line under the look of a block or a link: whether it goes its own way, and passing that on to all like it.
import { openPanel } from '../state/actions';
import { useProject } from '../state/projects';
import type { Project } from '../core/types';
import { Button } from '../ui/controls';

export function Styled(p: {
  /** What all like it are called: “road”. Empty when it has no name to go by. */
  name: string;
  /** It says something itself. */
  own: boolean;
  /** The theme says something about all like it. */
  theme: boolean;
  onSpread: (to: Project | null) => void;
  onFollow: () => void;
}) {
  const home = useProject(),
    said = `“${p.name}”`;
  if (!p.name) return null;
  return (
    <div className="said styled">
      <span>
        {p.own
          ? 'Only this one looks like this.'
          : p.theme
            ? `Looks like every ${said}.`
            : `Every ${said} can look alike.`}
      </span>
      {p.own && <Button onClick={() => p.onSpread(null)}>Every {said} here</Button>}
      {p.own && home && (
        <Button onClick={() => p.onSpread(home)}>
          Every {said} in {home.name}
        </Button>
      )}
      {p.own && p.theme && <Button onClick={p.onFollow}>Back to the theme</Button>}
      <Button onClick={() => openPanel({ name: 'theme', id: null })}>Theme…</Button>
    </div>
  );
}
