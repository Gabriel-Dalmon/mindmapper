import * as guard from './core/guard'; // first, so it sees whatever goes wrong below
import './styles/app.css';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startBackup } from './core/backup';
import { parse } from './core/formats';
import { startPictures, sweep } from './core/pictures';
import * as store from './core/store';
import { S } from './core/store';
import { TEMPLATES } from './core/templates';
import { $ } from './dom';
import {
  boardsChanged,
  endWalk,
  openPanel,
  remeasure,
  startFollowing,
  startLook,
  startWalk,
  toast,
} from './state/actions';
import { closeAtlas } from './state/projects';
import { startKeys } from './state/keys';
import { apply, isHere, parse as parseAddress, startRoutes } from './state/route';
import { closeViews, openViews } from './views/state';

const asked = guard.unsafe ? null : parseAddress(location.hash),
  last = asked && isHere(asked.board) ? asked.board : store.get('blockplan.open');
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
guard.onBlank((id) => (id === 'walk' ? endWalk() : id === 'atlas' ? closeAtlas() : closeViews()));
if (asked) apply(asked, !history.state);
else if (store.get('blockplan.walking') === S.board.id) startWalk();
else if (store.get('blockplan.viewing') === S.board.id) openViews();
startRoutes();

document.fonts
  ?.load('700 16px Figtree')
  .then(() => document.fonts.ready)
  .then(remeasure)
  .catch(() => {});
startBackup();
void startPictures(remeasure);
setTimeout(boardsChanged, 400);
if (!guard.unsafe) setTimeout(sweep, 4000);
setTimeout(guard.started, 100);
addEventListener('pagehide', guard.started); // reloading at once is not a failed start
const report = () => openPanel({ name: 'problem' });
if (guard.unsafe)
  toast('Your last board would not open, so this is an empty one. Yours is still in Boards.', 'Report', report, 20000);
else if (guard.stopped) toast('The app stopped responding last time.', 'Report', report, 20000);
