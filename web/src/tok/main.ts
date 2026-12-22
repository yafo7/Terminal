import './style.css';
import { store } from './state.ts';
import { TerminalController } from './terminal.ts';
import { EyEballStage } from './eyeball.ts';
import { DesktopShell } from './desktop.ts';

const appRoot = document.getElementById('app')!;
appRoot.innerHTML = '';

const params = new URLSearchParams(location.search);
if (params.has('reset')) {
  store.wipeAll();
  history.replaceState(null, '', location.pathname);
}

const fullTermHost = document.createElement('div');
fullTermHost.style.cssText = 'position:fixed;inset:0;z-index:10;';
appRoot.appendChild(fullTermHost);

let desktop!: DesktopShell;
let eyeball!: EyEballStage;

const terminal = new TerminalController(fullTermHost, {
  onLaunchEyEball: () => {
    desktop.hide();
    if (!store.loop.flags.includes('eyeball_intro_done')) {
      store.loop.flags.push('eyeball_intro_done');
      store.save();
      void eyeball.playIntroSequence();
    } else {
      eyeball.showNaviRoom();
    }
  },
  onOpenDesktopApp: app => {
    if (desktop.active) desktop.openWindow(app);
  },
  onModuleInstalled: mod => {
    if (mod === 'InterTime' && desktop.active) {
      desktop.openWindow('intertime');
    }
  },
  onExitToDesktop: () => {
    if (desktop.active) desktop.minimizeWindow('terminal');
  },
});

eyeball = new EyEballStage(appRoot, () => {
  desktop.show();
  if (!store.loop.noteUnlocked) {
    desktop.showNaviLines(['打开InterNet']);
  }
});

desktop = new DesktopShell(appRoot, terminal, {
  onBackToNaviRoom: () => eyeball.showNaviRoom(),
  onNaviEasterEgg: () => {
    void eyeball.showNaviEasterEgg(() => {
      desktop.show();
      desktop.openWindow('internet');
    });
  },
  onWhiteoutReplay: arc => {
    void eyeball.playDestructionReplay(arc.postWhiteoutNaviLines, () => {
      desktop.show();
      desktop.notePhone.open('items');
    });
  },
});

// Unified keyboard router
addEventListener('keydown', e => {
  if (eyeball.active) {
    eyeball.handleKeyDown(e);
    return;
  }
  if (desktop.active) {
    if (desktop.sceneEngine.active) {
      desktop.sceneEngine.handleKeyDown(e);
      return;
    }
    if (desktop.focusedApp === 'terminal') {
      terminal.handleKeyDown(e);
      return;
    }
    if ((e.code === 'Space' || e.key === ' ') && desktop.hasNaviCue) {
      e.preventDefault();
      desktop.advanceNaviCue();
    }
    return;
  }
  terminal.handleKeyDown(e);
});

// Boot routing
if (params.get('preview') === 'all') {
  store.seedPreviewAll();
  desktop.show();
  desktop.openWindow('internet');
  desktop.openWindow('intertime');
  desktop.notePhone.open('items');
  void terminal.startStory();
} else if (store.load() && store.loop.desktopUnlocked) {
  desktop.show();
  void terminal.startStory();
} else {
  store.wipeAll();
  void terminal.startStory();
}
