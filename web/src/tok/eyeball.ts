// ./EyEball visual system cinematic, loop-destruction Navi-peek replay,
// InterNet Navi camera-flip Easter egg, and front-facing CRT panoramic room.
// Story dialogue here uses instant per-sentence display (NO streaming), Space to advance.
import { portraitUrl, type PortraitId } from './avatars.ts';
import { escHtml } from './vfs.ts';
import { Sfx, wakeAudio } from './audio.ts';
import type { DialogLine } from './story-data.ts';

export class EyEballStage {
  readonly root: HTMLDivElement;
  private noiseCanvas: HTMLCanvasElement;
  private noiseCtx: CanvasRenderingContext2D;
  private cgPeek: HTMLImageElement;
  private cgWave: HTMLImageElement;
  private cgDesk: HTMLImageElement;
  private irisMask: HTMLDivElement;
  private lidTop: HTMLDivElement;
  private lidBot: HTMLDivElement;
  private flashEl: HTMLDivElement;
  private dlgBox: HTMLDivElement;
  private dlgSpeaker: HTMLDivElement;
  private dlgText: HTMLDivElement;
  private dlgChoices: HTMLDivElement;
  private dlgPortrait: HTMLDivElement;
  private dlgNext: HTMLDivElement;
  private bannerEl: HTMLDivElement;
  private monitorHotspot: HTMLButtonElement;

  private fastMode = new URLSearchParams(location.search).has('fast');
  private advanceResolve: (() => void) | null = null;
  private playing = false;
  private interactiveRoom = false;
  private inEasterEgg = false;
  private onEnterDesktop: () => void;

  constructor(parent: HTMLElement, onEnterDesktop: () => void) {
    this.onEnterDesktop = onEnterDesktop;

    this.root = document.createElement('div');
    this.root.className = 'tok-eyeball';
    this.root.style.display = 'none';
    parent.appendChild(this.root);

    this.cgPeek = this.makeImg('/tok/art/navi-peek.png', 'tok-cg peek');
    this.cgWave = this.makeImg('/tok/art/navi-wave.png', 'tok-cg wave');
    this.cgDesk = this.makeImg('/tok/art/navi-desk.png', 'tok-cg desk');

    this.monitorHotspot = document.createElement('button');
    this.monitorHotspot.type = 'button';
    this.monitorHotspot.className = 'tok-room-monitor-hit';
    this.monitorHotspot.title = '进入电脑桌面';
    this.monitorHotspot.style.display = 'none';
    this.monitorHotspot.addEventListener('click', () => {
      if (!this.interactiveRoom) return;
      void this.zoomIntoDesktop();
    });
    this.root.appendChild(this.monitorHotspot);

    this.irisMask = document.createElement('div');
    this.irisMask.className = 'tok-iris-mask';
    this.root.appendChild(this.irisMask);

    this.lidTop = document.createElement('div');
    this.lidTop.className = 'tok-eyelid top';
    this.root.appendChild(this.lidTop);

    this.lidBot = document.createElement('div');
    this.lidBot.className = 'tok-eyelid bot';
    this.root.appendChild(this.lidBot);

    this.noiseCanvas = document.createElement('canvas');
    this.noiseCanvas.className = 'tok-noise-canvas';
    this.noiseCanvas.width = 400;
    this.noiseCanvas.height = 225;
    this.noiseCtx = this.noiseCanvas.getContext('2d')!;
    this.root.appendChild(this.noiseCanvas);

    this.flashEl = document.createElement('div');
    this.flashEl.className = 'tok-flash';
    this.root.appendChild(this.flashEl);

    this.bannerEl = document.createElement('div');
    this.bannerEl.className = 'tok-eyeball-banner';
    this.root.appendChild(this.bannerEl);

    // Unified OneShot pale sky-blue bottom dialogue box with RIGHT-side portrait (instant line, Space to advance)
    this.dlgBox = document.createElement('div');
    this.dlgBox.className = 'tok-os-dialog eyeball-dlg';
    this.dlgBox.style.display = 'none';
    this.dlgBox.innerHTML = `
      <div class="tok-os-dlg-left">
        <div class="tok-os-speaker"></div>
        <div class="tok-os-text"></div>
        <div class="tok-os-choices"></div>
        <div class="tok-os-next">SPACE ▾</div>
      </div>
      <div class="tok-os-portrait"></div>
    `;
    this.dlgSpeaker = this.dlgBox.querySelector('.tok-os-speaker')!;
    this.dlgText = this.dlgBox.querySelector('.tok-os-text')!;
    this.dlgChoices = this.dlgBox.querySelector('.tok-os-choices')!;
    this.dlgPortrait = this.dlgBox.querySelector('.tok-os-portrait')!;
    this.dlgNext = this.dlgBox.querySelector('.tok-os-next')!;
    this.root.appendChild(this.dlgBox);

    this.root.addEventListener('click', e => {
      if ((e.target as HTMLElement).closest('.tok-os-choice-btn')) return;
      wakeAudio();
      if (this.advanceResolve) {
        const r = this.advanceResolve;
        this.advanceResolve = null;
        r();
      }
    });
  }

  private makeImg(src: string, cls: string): HTMLImageElement {
    const im = document.createElement('img');
    im.src = src;
    im.className = cls;
    im.alt = '';
    im.draggable = false;
    this.root.appendChild(im);
    return im;
  }

  get active(): boolean {
    return this.root.style.display !== 'none';
  }

  handleKeyDown(e: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (e.code === 'Space' || e.key === ' ') {
      if (this.advanceResolve) {
        e.preventDefault();
        const r = this.advanceResolve;
        this.advanceResolve = null;
        r();
        return true;
      }
      if (this.interactiveRoom) {
        e.preventDefault();
        void this.zoomIntoDesktop();
        return true;
      }
    }
    if (e.key === 'Escape' && (this.interactiveRoom || this.inEasterEgg)) {
      e.preventDefault();
      this.inEasterEgg = false;
      this.dlgBox.style.display = 'none';
      void this.zoomIntoDesktop();
      return true;
    }
    return this.playing;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(r => setTimeout(r, this.fastMode ? Math.min(ms, 35) : ms));
  }

  private waitAdvance(): Promise<void> {
    if (this.fastMode) return this.sleep(35);
    return new Promise(resolve => {
      this.advanceResolve = resolve;
    });
  }

  /** Instant non-streaming single sentence, Space to advance. */
  private async showLine(speaker: string, text: string, portrait?: PortraitId) {
    this.dlgBox.style.display = 'flex';
    this.dlgSpeaker.textContent = speaker;
    this.dlgChoices.innerHTML = '';
    this.dlgNext.style.display = 'block';
    if (portrait) {
      this.dlgPortrait.style.display = 'flex';
      this.dlgPortrait.innerHTML = `<img src="${portraitUrl(portrait)}" alt="${escHtml(speaker)}" draggable="false" />`;
    } else {
      this.dlgPortrait.style.display = 'none';
    }
    this.dlgText.textContent = text;
    Sfx.navi();
    await this.waitAdvance();
  }

  private async playDialogSequence(lines: DialogLine[]) {
    const queue = [...lines];
    while (queue.length > 0) {
      const l = queue.shift()!;
      if (l.choices && l.choices.length > 0) {
        this.dlgBox.style.display = 'flex';
        this.dlgSpeaker.textContent = l.speaker;
        this.dlgText.textContent = l.text;
        this.dlgNext.style.display = 'none';
        if (l.portrait) {
          this.dlgPortrait.style.display = 'flex';
          this.dlgPortrait.innerHTML = `<img src="${portraitUrl(l.portrait)}" alt="${escHtml(l.speaker)}" draggable="false" />`;
        }
        const picked = await new Promise<number>(resolve => {
          this.dlgChoices.innerHTML = l.choices!
            .map((c, idx) => `<button type="button" class="tok-os-choice-btn" data-ei="${idx}">▸ ${escHtml(c.label)}</button>`)
            .join('');
          for (const b of this.dlgChoices.querySelectorAll<HTMLElement>('[data-ei]')) {
            b.addEventListener('click', () => {
              Sfx.confirm();
              resolve(parseInt(b.dataset.ei!, 10));
            });
          }
        });
        queue.unshift(...l.choices[picked].reply);
      } else {
        await this.showLine(l.speaker, l.text, l.portrait);
      }
    }
    this.dlgBox.style.display = 'none';
  }

  private async runBandpassNoise(ms: number) {
    const dur = this.fastMode ? 90 : ms;
    this.noiseCanvas.style.display = 'block';
    Sfx.eyeballNoise(dur / 1000);
    const start = performance.now();
    const w = this.noiseCanvas.width;
    const h = this.noiseCanvas.height;
    const imgData = this.noiseCtx.createImageData(w, h);
    const d = imgData.data;

    await new Promise<void>(resolve => {
      const frame = () => {
        const p = Math.min(1, (performance.now() - start) / dur);
        const intensity = 0.25 + p * 0.75;
        for (let y = 0; y < h; y++) {
          const band = Math.sin(y * 0.35 + performance.now() * 0.04) * 0.5 + 0.5;
          const rowBurst = Math.random() < 0.08 + p * 0.22 ? 1.5 : 0.7;
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const n = Math.random() * 255 * intensity * (0.45 + 0.55 * band) * rowBurst;
            d[idx] = Math.min(255, n * 0.75);
            d[idx + 1] = Math.min(255, n * 0.98);
            d[idx + 2] = Math.min(255, n);
            d[idx + 3] = Math.min(255, Math.floor(255 * (0.35 + p * 0.65)));
          }
        }
        this.noiseCtx.putImageData(imgData, 0, 0);
        if (p < 1) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
  }

  private resetVisuals() {
    this.monitorHotspot.style.display = 'none';
    this.dlgBox.style.display = 'none';
    this.bannerEl.textContent = '';
    this.bannerEl.classList.remove('show');
    for (const im of [this.cgPeek, this.cgWave, this.cgDesk]) {
      im.className = im.className.replace(/\b(visible|zoom-in|breathe)\b/g, '').trim();
    }
  }

  /** First-time ./EyEball sequence verbatim from author script. */
  async playIntroSequence() {
    this.playing = true;
    this.interactiveRoom = false;
    this.inEasterEgg = false;
    this.root.style.display = 'block';
    this.resetVisuals();
    this.irisMask.className = 'tok-iris-mask circle';
    this.lidTop.className = 'tok-eyelid top closed';
    this.lidBot.className = 'tok-eyelid bot closed';
    this.flashEl.className = 'tok-flash';

    await this.runBandpassNoise(1400);

    Sfx.eyeOpen();
    this.flashEl.className = 'tok-flash white';
    await this.sleep(220);
    this.noiseCanvas.style.display = 'none';
    this.flashEl.className = 'tok-flash black';
    await this.sleep(320);

    this.cgPeek.classList.add('visible', 'breathe');
    this.flashEl.className = 'tok-flash';
    await this.sleep(90);
    this.lidTop.className = 'tok-eyelid top half';
    this.lidBot.className = 'tok-eyelid bot half';
    await this.sleep(240);
    this.lidTop.className = 'tok-eyelid top closed';
    this.lidBot.className = 'tok-eyelid bot closed';
    await this.sleep(140);
    this.lidTop.className = 'tok-eyelid top open';
    this.lidBot.className = 'tok-eyelid bot open';
    await this.sleep(950);

    this.cgPeek.classList.remove('visible');
    this.cgWave.classList.add('visible');
    await this.sleep(200);
    await this.showLine('Navi', 'Hello！', 'navi_happy');

    this.irisMask.className = 'tok-iris-mask full';
    await this.sleep(800);

    await this.showLine('Navi', 'Ohmygod', 'navi_normal');
    await this.showLine('Navi', '快！我们得快些看看那个人的情况！', 'navi_normal');
    this.dlgBox.style.display = 'none';

    this.cgWave.classList.remove('visible');
    this.cgDesk.classList.add('visible');
    await this.sleep(420);
    await this.zoomIntoDesktop();
    this.playing = false;
  }

  /** Replayed after every Day 7 whiteout destruction. */
  async playDestructionReplay(postLines?: DialogLine[], onDone?: () => void) {
    this.playing = true;
    this.interactiveRoom = false;
    this.inEasterEgg = false;
    this.root.style.display = 'block';
    this.resetVisuals();
    this.noiseCanvas.style.display = 'none';
    this.irisMask.className = 'tok-iris-mask circle';
    this.lidTop.className = 'tok-eyelid top closed';
    this.lidBot.className = 'tok-eyelid bot closed';
    this.flashEl.className = 'tok-flash white';
    await this.sleep(260);
    this.flashEl.className = 'tok-flash black';
    await this.sleep(360);

    Sfx.eyeOpen();
    this.cgPeek.classList.add('visible', 'breathe');
    this.flashEl.className = 'tok-flash';
    this.lidTop.className = 'tok-eyelid top open';
    this.lidBot.className = 'tok-eyelid bot open';
    await this.sleep(850);

    this.cgPeek.classList.remove('visible');
    this.cgWave.classList.add('visible');
    this.irisMask.className = 'tok-iris-mask full';
    await this.sleep(450);

    if (postLines && postLines.length > 0) {
      await this.playDialogSequence(postLines);
    }

    this.cgWave.classList.remove('visible');
    this.cgDesk.classList.add('visible');
    await this.sleep(300);
    this.root.style.display = 'none';
    this.playing = false;
    if (onDone) onDone();
    else this.onEnterDesktop();
  }

  /** v0.63 Easter Egg: Clicking Navi in InterNet flips camera directly to Navi (author options, replies await author text). */
  async showNaviEasterEgg(onReturnToDesktop: () => void) {
    this.playing = false;
    this.interactiveRoom = false;
    this.inEasterEgg = true;
    this.root.style.display = 'block';
    this.resetVisuals();
    this.noiseCanvas.style.display = 'none';
    this.flashEl.className = 'tok-flash';
    this.irisMask.className = 'tok-iris-mask full';
    this.lidTop.className = 'tok-eyelid top open';
    this.lidBot.className = 'tok-eyelid bot open';
    this.cgWave.classList.add('visible');

    let stay = true;
    while (stay && this.inEasterEgg) {
      this.dlgBox.style.display = 'flex';
      this.dlgSpeaker.textContent = 'Navi';
      this.dlgText.textContent = 'Hey！有事为什么不当面和我说呢！';
      this.dlgNext.style.display = 'none';
      this.dlgPortrait.style.display = 'flex';
      this.dlgPortrait.innerHTML = `<img src="${portraitUrl('navi_happy')}" alt="Navi" draggable="false" />`;

      const opts = ['1.你是谁', '2.你平时都在做什么', '3.你有喜欢吃的东西吗', '返回电脑桌面'];
      const idx = await new Promise<number>(resolve => {
        this.dlgChoices.innerHTML = opts
          .map((o, i) => `<button type="button" class="tok-os-choice-btn" data-eg="${i}">▸ ${escHtml(o)}</button>`)
          .join('');
        for (const b of this.dlgChoices.querySelectorAll<HTMLElement>('[data-eg]')) {
          b.addEventListener('click', () => {
            Sfx.confirm();
            resolve(parseInt(b.dataset.eg!, 10));
          });
        }
      });

      if (idx < 3) {
        await this.showLine('Navi', '（该选项回复待作者填写）', 'navi_normal');
      } else {
        stay = false;
      }
    }

    this.inEasterEgg = false;
    this.dlgBox.style.display = 'none';
    this.root.style.display = 'none';
    onReturnToDesktop();
  }

  /** Interactive revisit to Navi's dark room with front-facing panoramic computer monitor. */
  showNaviRoom() {
    this.playing = false;
    this.interactiveRoom = true;
    this.inEasterEgg = false;
    this.root.style.display = 'block';
    this.resetVisuals();
    this.noiseCanvas.style.display = 'none';
    this.flashEl.className = 'tok-flash';
    this.irisMask.className = 'tok-iris-mask full';
    this.lidTop.className = 'tok-eyelid top open';
    this.lidBot.className = 'tok-eyelid bot open';
    this.cgDesk.classList.add('visible');
    this.monitorHotspot.style.display = 'block';
  }

  private async zoomIntoDesktop() {
    this.interactiveRoom = false;
    this.monitorHotspot.style.display = 'none';
    Sfx.winOpen();
    this.cgDesk.classList.add('zoom-in');
    await this.sleep(460);
    this.bannerEl.textContent = '进入了电脑桌面';
    this.bannerEl.classList.add('show');
    await this.sleep(540);
    this.bannerEl.classList.remove('show');
    this.root.style.display = 'none';
    this.cgDesk.classList.remove('zoom-in');
    this.onEnterDesktop();
  }
}
