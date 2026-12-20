import './style.css';
import { audio } from './audio.ts';
import { hub } from './hub.ts';
import { wipe } from './session.ts';
import { Terminal } from './terminal.ts';
import { Desktop, setStageScale } from './desktop.ts';

const params = new URLSearchParams(location.search);
if (params.has('reset')) { wipe(); history.replaceState(null, '', location.pathname); }
const user = params.get('user');
if (user && user.trim()) hub.userName = user.trim().slice(0, 24);

const stage = document.getElementById('stage')!;
function fit() {
  // Unity CanvasScaler: reference 1600x900, match width/height 0.5.
  const s = Math.sqrt((innerWidth / 1600) * (innerHeight / 900));
  setStageScale(s);
  stage.style.width = innerWidth / s + 'px';
  stage.style.height = innerHeight / s + 'px';
  stage.style.transform = `scale(${s})`;
}
addEventListener('resize', fit);
fit();

const terminal = new Terminal(stage);
const desktop = new Desktop(stage, terminal);

addEventListener('keydown', e => {
  audio();
  if (desktop.active) {
    if (e.key === 'Escape') {
      if (desktop.terminalOpen && terminal.canLeaveFullscreen) desktop.close('terminal');
      else if (desktop.focused === 'seeing') desktop.focus('');
      e.preventDefault();
      return;
    }
    if (desktop.terminalOpen) { terminal.key(e); return; }
    if (desktop.worldInput) { hub.world?.key(e); return; }
    return;
  }
  terminal.key(e);
});
addEventListener('pointerdown', () => audio(), { once: true });

terminal.begin();
