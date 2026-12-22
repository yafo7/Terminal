import './style.css';
import './seven.css';
import { store } from './state.ts';
import { STORY_ARCS } from './story-data.ts';
import { TerminalController } from './terminal.ts';
import { EyEballStage } from './eyeball.ts';
import { DesktopShell } from './desktop.ts';

const appRoot = document.getElementById('app')!;
appRoot.innerHTML = '';

const params = new URLSearchParams(location.search);
const preview = params.get('preview');
if (preview !== null) store.transient = true;
if (params.has('reset') && !store.transient) {
  store.wipeAll();
  params.delete('reset');
  history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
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
    if (e.repeat && e.code === 'Space') { e.preventDefault(); return; }
    eyeball.handleKeyDown(e);
    return;
  }
  if (desktop.active) {
    if (desktop.sceneEngine.active) {
      desktop.sceneEngine.handleKeyDown(e);
      return;
    }
    if (desktop.interNetApp.viewing) {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (!e.repeat) desktop.interNetApp.advanceImage();
      }
      return;
    }
    if (desktop.hasNaviCue && e.code === 'Space' && desktop.focusedApp !== 'terminal') {
      e.preventDefault();
      if (!e.repeat) desktop.advanceNaviCue();
      return;
    }
    if (desktop.focusedApp === 'terminal') terminal.handleKeyDown(e);
    return;
  }
  terminal.handleKeyDown(e);
});

// Boot routing
const locationPreview = preview === 'room' || preview === 'cafe' || preview === 'bar' ? preview : undefined;
if (preview === 'all' || preview === 'fyy' || preview === 'sakura' || locationPreview) {
  store.seedPreviewAll();
  // Review links never touch the player's save or expose unwritten scenes.
  if (preview === 'sakura') {
    const fyy = STORY_ARCS.loop1_fyy;
    for (const scene of Object.values(fyy.scenes)) {
      for (const c of [...scene.introLines ?? [], ...scene.hotspots?.flatMap(h => h.lines) ?? []]) {
        if (c.grantItem) store.ensureItem(c.grantItem);
        if (c.grantCard) store.ensureCard(c.grantCard);
      }
    }
    if (fyy.onCompleteNode) store.unlockNode(fyy.onCompleteNode);
    store.markArcComplete(fyy.id);
  }
  desktop.show();
  desktop.openWindow('intertime');
  void terminal.startStory();
  if (preview === 'all') desktop.notePhone.open('items');
  else desktop.sceneEngine.startArc(preview === 'sakura' ? 'loop1_sakura' : 'loop1_fyy', locationPreview);
} else if (!store.transient && store.load() && store.loop.desktopUnlocked) {
  desktop.show();
  void terminal.startStory();
} else {
  store.wipeAll();
  void terminal.startStory();
}
