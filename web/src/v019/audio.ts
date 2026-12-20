// Procedural sounds, ported from the Unity AudioClip generators (24 kHz mono).
let ctx: AudioContext | null = null;
const cache = new Map<string, AudioBuffer>();

export function audio(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function clip(name: string, seconds: number, fn: (t: number, i: number) => number): AudioBuffer {
  const hit = cache.get(name);
  if (hit) return hit;
  const a = audio();
  const n = Math.floor(24000 * seconds);
  const buf = a.createBuffer(1, n, 24000);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = fn(i / 24000, i);
  cache.set(name, buf);
  return buf;
}

export function play(buf: AudioBuffer, volume = 1) {
  const a = audio();
  const src = a.createBufferSource();
  src.buffer = buf;
  const g = a.createGain(); g.gain.value = volume;
  src.connect(g).connect(a.destination);
  src.start();
}

const TAU = Math.PI * 2;
function seeded(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export const Sfx = {
  // IslandTerminal.Pulse
  okb: () => clip('okb', 1320 / 24000, (t, i) => .075 * Math.sin(TAU * 670 * t) * Math.min(1, i / 75) * Math.exp(-t * 66)),
  cat: () => clip('cat', 1320 / 24000, (t, i) => .06 * Math.sin(TAU * 410 * t) * Math.min(1, i / 75) * Math.exp(-t * 66)),
  // DesktopShell.Tone
  pop: () => desk('pop', 660, 990, .18),
  ding: () => desk('ding', 1046, 1318, .3),
  chime: () => desk('chime', 587, 880, .22),
  // WorldHost.MakeTone
  ring: () => call('ring', 440, 520, .38, .10),
  connect: () => call('connect', 523, 784, .22, .14),
  hangup: () => call('hangup', 360, 220, .18, .12),
  // HarnessApp.Tone
  click: () => clip('click', .06, t => .18 * Math.sin(TAU * 880 * t) * Math.exp(-t * 30)),
  deny: () => clip('hdeny', .12, t => .15 * Math.sin(TAU * 180 * t) * Math.exp(-t * 30)),
  // DesktopTrash
  crumple: () => noise('crumple', .16, 22, .16, 7),
  whoosh: () => noise('whoosh', .28, 9, .14, 11),
  trashDeny: () => clip('tdeny', .14, t => .14 * Math.sin(TAU * (240 + (180 - 240) * (t / .14)) * t) * Math.exp(-t * 12)),
  // DrawerCabinet
  key: () => clip('key', 1200 / 24000, t => .22 * Math.sin(TAU * 1400 * t) * Math.exp(-t * 140)),
  ocean: () => { const r = seeded(42); let lp = 0; return clip('ocean', 2, t => { lp = lp * .93 + (r() * 2 - 1) * .07; return lp * Math.sin(Math.PI * t / 2) * .45; }); },
  chime42: () => clip('42', 9600 / 24000, t => .16 * Math.sin(TAU * 880 * t) * Math.exp(-t * 10)),
};
function desk(name: string, a: number, b: number, s: number) {
  return clip(name, s, t => .14 * Math.sin(TAU * (t < s * .4 ? a : b) * t) * Math.exp(-t * 9));
}
function call(name: string, a: number, b: number, s: number, gain: number) {
  return clip(name, s, (t, i) => gain * Math.sin(TAU * (t < s * .45 ? a : b) * t) * Math.min(1, i / 120) * Math.exp(-t * 6));
}
function noise(name: string, s: number, decay: number, gain: number, seed: number) {
  const r = seeded(seed); let lp = 0;
  return clip(name, s, t => { lp = lp * .65 + (r() * 2 - 1) * .35; return lp * gain * Math.exp(-t * decay); });
}

// Recorded voice lines for the island children.
const voices = new Map<number, HTMLAudioElement>();
let current: HTMLAudioElement | null = null;
export function voice(line: number) {
  stopVoice();
  let el = voices.get(line);
  if (!el) { el = new Audio(`/v019/voice/Line${line}.wav`); voices.set(line, el); }
  el.currentTime = 0; void el.play().catch(() => {});
  current = el;
}
export function stopVoice() { if (current) { current.pause(); current = null; } }
