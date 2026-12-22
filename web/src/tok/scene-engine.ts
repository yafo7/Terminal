// Fullscreen Interactive 2D Click-Scene Stage (v0.65).
// Rules per author v0.65:
// - True fullscreen (100vw x 100vh), NO desktop window chrome, CANNOT exit mid-story.
// - Story dialogue is NON-STREAMING: each single sentence appears immediately in full.
// - Press SPACE (or click dialogue box) to advance to the next sentence.
import { store, type ArcId } from './state.ts';
import { STORY_ARCS, type ArcDef, type DialogLine, type HotspotDef, type SceneDef } from './story-data.ts';
import { portraitUrl, type PortraitId } from './avatars.ts';
import { escHtml } from './vfs.ts';
import { Sfx, wakeAudio } from './audio.ts';

export interface SceneEngineCallbacks {
  onWhiteoutReplayEyEball: (arc: ArcDef) => void;
  onToggleNotE: () => void;
}

export class SceneEngine {
  readonly root: HTMLDivElement;
  private bgImg: HTMLImageElement;
  private snowCanvas: HTMLCanvasElement;
  private snowCtx: CanvasRenderingContext2D;
  private hotspotsLayer: HTMLDivElement;
  private dialogBox: HTMLDivElement;
  private speakerEl: HTMLDivElement;
  private textEl: HTMLDivElement;
  private choicesEl: HTMLDivElement;
  private portraitEl: HTMLDivElement;
  private nextHintEl: HTMLDivElement;
  private whiteoutEl: HTMLDivElement;

  private activeArc: ArcDef | null = null;
  private currentScene: SceneDef | null = null;
  private sceneFlags = new Set<string>();
  private inspectedIds = new Set<string>();
  private queue: DialogLine[] = [];
  private activeLine: DialogLine | null = null;
  private snowRaf = 0;
  private erosionLevel = 0;
  private fastMode = new URLSearchParams(location.search).has('fast');
  private pendingAfterQueue: (() => void) | null = null;

  constructor(parent: HTMLElement, private cb: SceneEngineCallbacks) {
    // True fullscreen overlay — no window frame, no exit button!
    this.root = document.createElement('div');
    this.root.className = 'tok-scene-fullscreen';
    this.root.style.display = 'none';
    parent.appendChild(this.root);

    this.bgImg = document.createElement('img');
    this.bgImg.className = 'tok-scene-bg';
    this.bgImg.alt = '';
    this.bgImg.draggable = false;
    this.root.appendChild(this.bgImg);

    this.snowCanvas = document.createElement('canvas');
    this.snowCanvas.className = 'tok-scene-snow';
    this.snowCanvas.width = 480;
    this.snowCanvas.height = 270;
    this.snowCtx = this.snowCanvas.getContext('2d')!;
    this.root.appendChild(this.snowCanvas);

    // Minimal floating NotE access button in top-right (needed for Sakura Act 3 NotE check); NO exit button!
    const noteToggle = document.createElement('button');
    noteToggle.type = 'button';
    noteToggle.className = 'tok-fs-note-btn';
    noteToggle.textContent = 'NotE';
    noteToggle.addEventListener('click', () => {
      Sfx.select();
      this.cb.onToggleNotE();
    });
    this.root.appendChild(noteToggle);

    this.hotspotsLayer = document.createElement('div');
    this.hotspotsLayer.className = 'tok-hotspots-layer';
    this.root.appendChild(this.hotspotsLayer);

    // OneShot-style Bottom Dialogue Box with RIGHT-side character portrait (instant line, Space to advance)
    this.dialogBox = document.createElement('div');
    this.dialogBox.className = 'tok-os-dialog';
    this.dialogBox.innerHTML = `
      <div class="tok-os-dlg-left">
        <div class="tok-os-speaker"></div>
        <div class="tok-os-text"></div>
        <div class="tok-os-choices"></div>
        <div class="tok-os-next">SPACE ▾</div>
      </div>
      <div class="tok-os-portrait"></div>
    `;
    this.root.appendChild(this.dialogBox);

    this.speakerEl = this.dialogBox.querySelector('.tok-os-speaker')!;
    this.textEl = this.dialogBox.querySelector('.tok-os-text')!;
    this.choicesEl = this.dialogBox.querySelector('.tok-os-choices')!;
    this.portraitEl = this.dialogBox.querySelector('.tok-os-portrait')!;
    this.nextHintEl = this.dialogBox.querySelector('.tok-os-next')!;

    this.dialogBox.addEventListener('click', e => {
      if ((e.target as HTMLElement).closest('.tok-os-choice-btn')) return;
      wakeAudio();
      this.advanceDialogue();
    });

    this.whiteoutEl = document.createElement('div');
    this.whiteoutEl.className = 'tok-scene-whiteout';
    this.root.appendChild(this.whiteoutEl);
  }

  get active(): boolean {
    return this.root.style.display !== 'none';
  }

  handleKeyDown(e: KeyboardEvent): boolean {
    if (!this.active) return false;
    // Story dialogue advances strictly on Space (no Escape exit allowed!)
    if (e.code === 'Space' || e.key === ' ') {
      if (this.activeLine && !this.activeLine.choices?.length) {
        e.preventDefault();
        this.advanceDialogue();
        return true;
      }
    }
    return true;
  }

  startArc(arcId: ArcId) {
    const arc = STORY_ARCS[arcId];
    if (!arc) return;
    this.activeArc = arc;
    this.sceneFlags.clear();
    this.inspectedIds.clear();
    this.root.style.display = 'block';
    this.whiteoutEl.classList.remove('active');
    this.startSnowLoop();
    this.enterScene(arc.startSceneId);
  }

  private enterScene(sceneId: string) {
    if (!this.activeArc) return;
    const sc = this.activeArc.scenes[sceneId];
    if (!sc) return;
    this.currentScene = sc;
    this.erosionLevel = sc.erosionLevel ?? 0;

    this.bgImg.src = sc.bg.startsWith('..') ? `/tok/art/${sc.bg.slice(3)}` : `/tok/art/scenes/${sc.bg}`;

    this.hotspotsLayer.innerHTML = '';
    this.dialogBox.style.display = 'none';

    const afterIntro = () => {
      if (sc.endOutcome === 'whiteout') {
        void this.playWhiteoutAndFinish();
        return;
      }
      if (sc.autoNextSceneId) {
        this.enterScene(sc.autoNextSceneId);
        return;
      }
      this.renderHotspots(sc);
    };

    if (sc.introLines && sc.introLines.length > 0) {
      this.playLines(sc.introLines, afterIntro);
    } else {
      afterIntro();
    }
  }

  private renderHotspots(sc: SceneDef) {
    this.hotspotsLayer.innerHTML = '';
    const list = sc.hotspots ?? [];
    for (const hs of list) {
      if (hs.requireFlag && !this.sceneFlags.has(hs.requireFlag)) continue;
      if (hs.hideIfFlag && this.sceneFlags.has(hs.hideIfFlag)) continue;

      const btn = document.createElement('button');
      btn.type = 'button';
      const done = this.inspectedIds.has(`${sc.id}:${hs.id}`);
      btn.className = `tok-hs-pin ${hs.kind ?? 'inspect'}${done ? ' visited' : ''}`;
      btn.style.left = `${hs.x}%`;
      btn.style.top = `${hs.y}%`;
      btn.innerHTML = `<span class="tok-hs-dot"></span><span class="tok-hs-tag">${escHtml(hs.label)}</span>`;
      btn.addEventListener('click', () => {
        wakeAudio();
        Sfx.select();
        this.inspectedIds.add(`${sc.id}:${hs.id}`);
        this.handleHotspotClick(sc, hs);
      });
      this.hotspotsLayer.appendChild(btn);
    }
  }

  private handleHotspotClick(sc: SceneDef, hs: HotspotDef) {
    const condHit = hs.linesWhenFlag && this.sceneFlags.has(hs.linesWhenFlag.flag);
    const lines = condHit ? hs.linesWhenFlag!.lines : hs.lines;
    const nextSc = condHit && hs.linesWhenFlag!.nextSceneId ? hs.linesWhenFlag!.nextSceneId : hs.nextSceneId;

    const finish = () => {
      const outcome = hs.endOutcome ?? (hs.kind === 'key' && !nextSc ? sc.endOutcome : undefined);
      if (outcome === 'whiteout') {
        void this.playWhiteoutAndFinish();
        return;
      }
      if (nextSc) {
        this.enterScene(nextSc);
      } else {
        this.renderHotspots(sc);
      }
    };

    if (lines.length === 0) {
      finish();
      return;
    }

    this.hotspotsLayer.innerHTML = '';
    this.playLines(lines, finish);
  }

  private playLines(lines: DialogLine[], onDone: () => void) {
    this.queue = [...lines];
    this.pendingAfterQueue = onDone;
    this.dialogBox.style.display = 'flex';
    this.showNextLine();
  }

  /** Instant non-streaming single sentence presentation. Press Space for next sentence. */
  private showNextLine() {
    if (this.queue.length === 0) {
      this.activeLine = null;
      this.dialogBox.style.display = 'none';
      const cb = this.pendingAfterQueue;
      this.pendingAfterQueue = null;
      cb?.();
      return;
    }

    const line = this.queue.shift()!;
    this.activeLine = line;
    this.applyLineSideEffects(line);

    this.speakerEl.textContent = line.speaker;
    this.speakerEl.style.display = line.speaker ? 'block' : 'none';
    this.textEl.textContent = line.text;
    this.choicesEl.innerHTML = '';
    this.nextHintEl.style.display = line.choices?.length ? 'none' : 'block';

    if (line.portrait) {
      this.portraitEl.style.display = 'flex';
      this.portraitEl.innerHTML = `<img src="${portraitUrl(line.portrait as PortraitId)}" alt="${escHtml(line.speaker)}" draggable="false" />`;
    } else {
      this.portraitEl.style.display = 'none';
      this.portraitEl.innerHTML = '';
    }

    if (line.choices && line.choices.length > 0) {
      this.choicesEl.innerHTML = line.choices
        .map(
          (c, i) =>
            `<button type="button" class="tok-os-choice-btn" data-ci="${i}">▸ ${escHtml(c.label)}</button>`
        )
        .join('');
      for (const btn of this.choicesEl.querySelectorAll<HTMLElement>('[data-ci]')) {
        btn.addEventListener('click', () => {
          Sfx.confirm();
          const chosen = line.choices![parseInt(btn.dataset.ci!, 10)];
          if (chosen.setFlag) this.sceneFlags.add(chosen.setFlag);
          this.queue = [...chosen.reply, ...this.queue];
          this.showNextLine();
        });
      }
    }
  }

  private applyLineSideEffects(line: DialogLine) {
    if (line.setFlag) this.sceneFlags.add(line.setFlag);
    if (line.grantItem) store.ensureItem(line.grantItem);
    if (line.grantCard) store.ensureCard(line.grantCard);
    if (line.sfx === 'thud') Sfx.thud();
    else if (line.sfx === 'phone') Sfx.phonePing();
    else if (line.sfx === 'navi') Sfx.navi();
    else if (line.sfx === 'fyy') Sfx.fyy();
    else if (line.sfx === 'sys') Sfx.sys();
  }

  private advanceDialogue() {
    if (!this.activeLine) return;
    if (this.activeLine.choices && this.activeLine.choices.length > 0) return;
    Sfx.select();
    this.showNextLine();
  }

  private async playWhiteoutAndFinish() {
    if (!this.activeArc) return;
    const finishedArc = this.activeArc;
    if (finishedArc.onCompleteNode) store.unlockNode(finishedArc.onCompleteNode);
    store.markArcComplete(finishedArc.id);
    Sfx.whiteout();
    this.whiteoutEl.classList.add('active');
    await new Promise(r => setTimeout(r, this.fastMode ? 120 : 1200));
    cancelAnimationFrame(this.snowRaf);
    this.root.style.display = 'none';
    this.whiteoutEl.classList.remove('active');
    this.activeArc = null;
    this.currentScene = null;
    this.cb.onWhiteoutReplayEyEball(finishedArc);
  }

  private startSnowLoop() {
    cancelAnimationFrame(this.snowRaf);
    const draw = () => {
      this.snowRaf = requestAnimationFrame(draw);
      const ctx = this.snowCtx;
      const w = this.snowCanvas.width;
      const h = this.snowCanvas.height;
      ctx.clearRect(0, 0, w, h);
      if (this.erosionLevel <= 0) return;

      const bands = this.erosionLevel * 6;
      for (let i = 0; i < bands; i++) {
        const y = Math.floor(Math.random() * h);
        const bw = 20 + Math.random() * (60 * this.erosionLevel);
        const bx = Math.random() * (w - bw);
        const bh = 1 + Math.floor(Math.random() * (this.erosionLevel + 1));
        ctx.fillStyle = `rgba(242, 250, 255, ${0.14 + this.erosionLevel * 0.14})`;
        ctx.fillRect(bx, y, bw, bh);
      }
      if (this.erosionLevel >= 4) {
        ctx.fillStyle = 'rgba(248, 252, 255, 0.25)';
        ctx.fillRect(0, 0, w, h);
      }
    };
    draw();
  }
}
