// Port of HarnessApp: the world's rules, one lane each. Click a chip to switch it on; click again to switch it off.
import { S, has, owns, wHas, wSet, bay, clock, setHour, W, save, type Cartridge } from './session.ts';
import { Sfx, play } from './audio.ts';
import { hub, el, img, art, box, now, pop } from './hub.ts';

const LaneMarks = ['MarkPrism', 'MarkSun', 'MarkAir', 'MarkTime'];
const Lanes: Cartridge[][] = [['Prism'], ['Sun', 'Rain'], ['Cold', 'WindEast', 'WindWest'], ['Time', 'Moon']];

export class HarnessApp {
  private chips: { kind: Cartridge; root: HTMLDivElement; art: HTMLImageElement; shade: HTMLImageElement; lamp: HTMLDivElement; shake: number; lift: number }[] = [];
  private lights: HTMLDivElement[] = [];
  private sweep = [0, 0, 0, 0];
  private earlier!: HTMLDivElement; private later!: HTMLDivElement; private needle!: HTMLDivElement;

  constructor(body: HTMLDivElement) {
    for (let l = 0; l < 4; l++) {
      const lane = box(el('div', 'lane', body), 0, 4 + l * 68, 544, 62, '#D5D5BB');
      box(el('div', '', lane), 6, 6, 52, 52, '#496C60');
      box(img(art.bench(LaneMarks[l]), 'px contain', lane), 12, 12, 40, 40);
      this.lights.push(box(el('div', 'lane-light', lane), 66, 58, 470, 4, '#F2CA8E'));
      Lanes[l].forEach((kind, k) => {
        const root = box(el('div', 'chip', lane), 70 + k * 92, 2, 84, 60);
        const a = box(img(art.bench('Chip' + kind), 'px contain', root), 4, 2, 76, 56);
        const shade = box(img(art.bench('Chip' + kind), 'px contain chip-shade', root), 4, 2, 76, 56);
        const lamp = box(el('div', '', root), 78, 8, 5, 14, '#738D7B');
        root.addEventListener('click', () => this.toggle(kind));
        this.chips.push({ kind, root, art: a, shade, lamp, shake: 0, lift: 0 });
      });
      if (l === 3) {
        this.earlier = box(el('div', 'arrow-btn', lane), 272, 16, 32, 32, '#C7CEB4');
        box(img(art.story('Glyph_left'), 'px contain', this.earlier), 4, 4, 24, 24);
        box(el('div', '', lane), 312, 31, 170, 3, '#93A594');
        this.needle = box(el('div', '', lane), 312, 24, 4, 16, '#F2CA8E');
        this.later = box(el('div', 'arrow-btn', lane), 490, 16, 32, 32, '#C7CEB4');
        box(img(art.story('Glyph_right'), 'px contain', this.later), 4, 4, 24, 24);
      }
    }
    this.earlier.addEventListener('click', () => { if (!clock()) return; setHour(S.body === 'cat' ? 9 : W.hour - 6); hub.world?.pulse(); save(); });
    this.later.addEventListener('click', () => { if (!clock()) return; setHour(S.body === 'cat' ? 21 : W.hour + 6); hub.world?.pulse(); save(); });
    requestAnimationFrame(this.update);
  }

  private toggle(kind: Cartridge) {
    const c = this.chips.find(x => x.kind === kind)!;
    if (!owns(kind) || !has('harness')) { c.shake = 1; play(Sfx.deny()); return; }
    wSet(kind, !wHas(kind));
    this.sweep[bay(kind)] = 1;
    pop(c.root, .82, .26, false);
    play(Sfx.click());
    hub.world?.pulse();
    save();
  }

  private last = now();
  private update = () => {
    requestAnimationFrame(this.update);
    const t = now(), dt = Math.min(.1, t - this.last); this.last = t;
    for (const c of this.chips) {
      const owned = owns(c.kind), on = wHas(c.kind);
      c.art.style.filter = owned ? '' : 'brightness(.25) sepia(.3) opacity(.55)';
      c.shade.style.display = owned ? 'none' : '';
      c.lamp.style.background = on ? 'rgb(255,223,153)' : 'rgb(103,126,116)';
      c.shake = Math.max(0, c.shake - dt * 3);
      c.lift += ((on ? 8 : 0) - c.lift) * (1 - Math.exp(-18 * dt));
      c.root.style.translate = `${Math.sin(c.shake * 40) * 6 * c.shake}px ${-c.lift}px`;
    }
    for (let l = 0; l < 4; l++) {
      this.sweep[l] = Math.max(0, this.sweep[l] - dt * 1.8);
      this.lights[l].style.opacity = String(.15 + .7 * this.sweep[l]);
      this.lights[l].style.scale = `${1 + (.2 - 1) * this.sweep[l]} 1`;
    }
    const on = clock();
    for (const e of [this.earlier, this.later, this.needle]) e.style.display = on ? '' : 'none';
    if (on) this.needle.style.left = (312 + 170 * (W.hour / 24)) + 'px';
  };
}
