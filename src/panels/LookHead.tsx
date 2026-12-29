import { openPanel } from '../state/messages';
import { Button } from '../ui/controls';
import { Icon } from '../ui/Icon';

/** Over the look of one block or link, with the way to that of all of them. */
export const LookHead = () => (
  <div className="grp">
    <h3>Look</h3>
    <Button className="ico" onClick={() => openPanel({ name: 'theme', id: null })}>
      <Icon name="theme" />
      Theme
    </Button>
  </div>
);
