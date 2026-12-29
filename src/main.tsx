import * as guard from './guard'; // first, so it sees whatever goes wrong below
import './styles/app.css';
import { get } from './core/storage';
import { App } from './App';
import { startBackup } from './core/backup';
import { parse } from '@mindmapper/format';
import { startPictures, sweep } from './core/pictures';
import { S } from './core/store';
import { TEMPLATES } from './core/templates';
import { $ } from './dom';
import { endWalk, startWalk } from './state/walking';
import { openPanel, toast } from './state/messages';
import { remeasure, startLook } from './state/look';
import { startFollowing } from './state/following';
import { closeAtlas } from './state/projects';
import { startReminding } from './state/stored';
import { startFiles } from './state/boardfile';
import { startKeys } from './state/keys';
import { apply, isHere, parse as parseAddress, startRoutes } from './state/route';
import { closeViews, openViews } from './views/state';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import * as store from './core/store';

const asked = guard.unsafe ? null : parseAddress(location.hash),
  last = asked && isHere(asked.board) ? asked.board : get('blockplan.open');
if (guard.unsafe) {
  store.create({ name: 'New board' }); // the last board is still in Boards
  guard.note('safe start');
} else if (!(last && store.open(last))) {
  const any = store.list()[0];
  if (any) store.open(any.id);
  else store.create(parse(TEMPLATES.Dungeon));
}
startLook();
flushSync(() => createRoot($('root')).render(<App />));
startFollowing();
startKeys();
startFiles();
guard.onBlank((id) => (id === 'walk' ? endWalk() : id === 'atlas' ? closeAtlas() : closeViews()));
if (asked) apply(asked, !history.state);
else if (get('blockplan.walking') === S.board.id) startWalk();
else if (get('blockplan.viewing') === S.board.id) openViews();
startRoutes();

document.fonts
  ?.load('700 16px Figtree')
  .then(() => document.fonts.ready)
  .then(remeasure)
  .catch(() => {});
startBackup();
void startPictures(remeasure);
startReminding();
if (!guard.unsafe) setTimeout(sweep, 4000);
setTimeout(guard.started, 100);
addEventListener('pagehide', guard.started); // reloading at once is not a failed start
const report = () => openPanel({ name: 'problem' });
if (guard.unsafe)
  toast('Your last board would not open, so this is an empty one. Yours is still in Boards.', 'Report', report, 20000);
else if (guard.stopped) toast('The app stopped responding last time.', 'Report', report, 20000);
