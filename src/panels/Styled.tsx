// Passing the look of one block or link on to all like it, or letting go of it. Nothing to see until it has a look of its own.
import { useProject } from '../state/projects';
import type { Project } from '@mindmapper/format';
import { Button } from '../ui/controls';
import { Icon } from '../ui/Icon';

export function Styled(p: {
  /** What all like it are called: “road”. Empty when it has no name to go by. */
  name: string;
  /** It says something itself. */
  own: boolean;
  onSpread: (to: Project | null) => void;
  onFollow: () => void;
}) {
  const home = useProject();
  if (!p.own) return null;
  return (
    <div className="styled">
      {p.name && (
        <>
          <span>Use for every “{p.name}” in</span>
          <Button onClick={() => p.onSpread(null)}>This board</Button>
          {home && <Button onClick={() => p.onSpread(home)}>{home.name}</Button>}
        </>
      )}
      <Button onClick={p.onFollow}>
        <Icon name="reset" />
        Reset
      </Button>
    </div>
  );
}
