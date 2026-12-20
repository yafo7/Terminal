// Shared references between the replica's parts (mirrors the Unity singletons).
import type { Terminal } from './terminal.ts';
import type { Desktop } from './desktop.ts';
import type { Messenger } from './messenger.ts';
import type { WorldHost } from './world.ts';

export const hub = {
  terminal: null as Terminal | null,
  desktop: null as Desktop | null,
  messenger: null as Messenger | null,
  world: null as WorldHost | null,
  userName: '你',
};

export const now = () => performance.now() / 1000;
export const sleep = (seconds: number) => new Promise<void>(r => setTimeout(r, Math.max(0, seconds * 1000)));
export const frame = () => new Promise<number>(r => requestAnimationFrame(r));

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}
export function img(src: string, cls = '', parent?: HTMLElement): HTMLImageElement {
  const i = el('img', cls, parent);
  i.src = src; i.draggable = false; i.alt = '';
  return i;
}
export const art = {
  story: (n: string) => `/v019/story/${n}.png`,
  bench: (n: string) => `/v019/bench/${n}.png`,
  tide: (n: string) => `/v019/tide/${n}.png`,
};
// Absolute placement in the 1600x900 reference stage (top-left origin, y down, like the Unity builder's Rect()).
export function box<T extends HTMLElement>(e: T, x: number, y: number, w: number, h: number, color?: string): T {
  e.style.position = 'absolute';
  e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.width = w + 'px'; e.style.height = h + 'px';
  if (color) e.style.background = color;
  return e;
}
// Ease-out-back used by UIPop / Grow.
export const backOut = (k: number) => 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2);
export function pop(e: HTMLElement, from = .82, duration = .26, fade = true) {
  const start = now();
  const base = e.dataset.scale ? parseFloat(e.dataset.scale) : 1;
  const step = () => {
    const t = Math.min(1, (now() - start) / duration);
    const s = from + (1 - from) * backOut(t);
    e.style.scale = String(base * s);
    if (fade) e.style.opacity = String(Math.min(1, t * 2.2));
    if (t < 1) requestAnimationFrame(step); else e.style.scale = '';
  };
  step();
}
