// Procedural WebAudio soundscape for Terminal OK (v0.60).
let ctx: AudioContext | null = null;
let muted = false;

export function isMuted() {
  return muted;
}
export function toggleMute() {
  muted = !muted;
  return muted;
}

export function wakeAudio(): AudioContext | null {
  if (muted) return null;
  if (!window.AudioContext) return null;
  if (!ctx) ctx = new AudioContext();
  // A blocked context has a frozen clock. Don't queue the whole intro at t=0.
  if (ctx.state === 'suspended' && navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, gainPeak: number, type: OscillatorType = 'sine', endFreq?: number) {
  const a = wakeAudio();
  if (!a) return;
  const now = a.currentTime;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gainPeak, now + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g).connect(a.destination);
  osc.start(now);
  osc.stop(now + dur + 0.01);
}

export const Sfx = {
  knock() {
    for (const delay of [0, 150, 340]) setTimeout(() => {
      tone(165, .11, .13, 'triangle', 62);
      tone(320, .045, .04, 'sine', 106);
    }, delay);
  },
  water() {
    const a = wakeAudio();
    if (!a) return;
    const buffer = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const p = i / samples.length;
      samples[i] = (Math.random() - .5) * Math.sin(Math.PI * p) * (.06 + .03 * Math.sin(39*p));
    }
    const src = a.createBufferSource();
    src.buffer = buffer;
    const band = a.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1900;
    src.connect(band).connect(a.destination);
    src.start();
    for (const delay of [180, 422, 720]) setTimeout(() => tone(820, .047, .02, 'sine', 1400), delay);
  },
  ring() {
    for (const delay of [0, 130, 400, 530]) setTimeout(() => {
      tone(880, .15, .042);
      tone(1108, .16, .026);
    }, delay);
  },
  /** Opening dots: crisp terminal pip per dot */
  dot() {
    tone(920, 0.055, 0.075, 'square', 880);
  },
  /** Navi speech blip: light fairy-crystal ping */
  navi() {
    tone(760 + Math.random() * 55, 0.05, 0.055, 'triangle', 910);
  },
  /** fyy speech blip: low hollow melancholic tone */
  fyy() {
    tone(310 + Math.random() * 20, 0.065, 0.055, 'sine', 270);
  },
  /** System output tick */
  sys() {
    tone(520, 0.03, 0.03, 'square');
  },
  /** Choice navigation click */
  select() {
    tone(620, 0.035, 0.045, 'triangle');
  },
  /** Choice confirm / Enter */
  confirm() {
    tone(540, 0.06, 0.06, 'triangle', 820);
  },
  /** Permission denied / error buzz */
  deny() {
    tone(210, 0.14, 0.07, 'sawtooth', 145);
  },
  /** InterNet connect chime */
  inetBoot() {
    tone(523, 0.09, 0.06, 'triangle', 659);
    setTimeout(() => tone(784, 0.14, 0.06, 'triangle', 1046), 85);
  },
  /** Eerie prayer signal for fyy appearing after 3s silence */
  fyySignal() {
    tone(220, 0.45, 0.07, 'sine', 196);
    setTimeout(() => tone(330, 0.35, 0.04, 'sine', 311), 120);
  },
  /** EyEball bandpass noise ramp */
  eyeballNoise(seconds: number) {
    const a = wakeAudio();
    if (!a) return;
    const n = Math.floor(a.sampleRate * seconds);
    const buf = a.createBuffer(1, n, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource();
    src.buffer = buf;
    const filter = a.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, a.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2400, a.currentTime + seconds);
    filter.Q.value = 3.5;
    const g = a.createGain();
    g.gain.setValueAtTime(0.01, a.currentTime);
    g.gain.linearRampToValueAtTime(0.16, a.currentTime + seconds * 0.85);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + seconds);
    src.connect(filter).connect(g).connect(a.destination);
    src.start();
  },
  /** White flash / eye open */
  eyeOpen() {
    tone(1400, 0.24, 0.08, 'sine', 420);
  },
  /** Window open / desktop click */
  winOpen() {
    tone(640, 0.065, 0.055, 'triangle', 880);
  },
  winClose() {
    tone(520, 0.055, 0.045, 'triangle', 340);
  },
  /** Paper sticky note slap */
  paper() {
    const a = wakeAudio();
    if (!a) return;
    const n = Math.floor(a.sampleRate * 0.09);
    const buf = a.createBuffer(1, n, a.sampleRate);
    const d = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      lp = lp * 0.72 + (Math.random() * 2 - 1) * 0.28;
      d[i] = lp * Math.exp((-i / a.sampleRate) * 28) * 0.24;
    }
    const src = a.createBufferSource();
    src.buffer = buf;
    src.connect(a.destination);
    src.start();
  },
  /** InterTime frequency lock & dive */
  timeLock() {
    tone(440, 0.12, 0.06, 'sine', 660);
    setTimeout(() => tone(660, 0.18, 0.07, 'sine', 880), 95);
    setTimeout(() => tone(880, 0.26, 0.06, 'triangle', 1320), 190);
  },
  /** Paper airplane swoop splash for InterNet */
  planeSwoop() {
    tone(380, 0.26, 0.055, 'sine', 920);
    setTimeout(() => tone(920, 0.22, 0.045, 'triangle', 520), 220);
  },
  /** Dial wheel mechanical tick */
  wheelTick() {
    tone(1120, 0.022, 0.035, 'square', 900);
  },
  /** Phone slide / item collected chime */
  phonePing() {
    tone(660, 0.08, 0.055, 'triangle', 880);
    setTimeout(() => tone(990, 0.12, 0.05, 'sine', 1320), 75);
  },
  /** Heavy impact thud (worker fall / breaker lock) */
  thud() {
    tone(130, 0.24, 0.12, 'triangle', 42);
  },
  /** Whiteout erasure swell */
  whiteout() {
    tone(260, 0.6, 0.07, 'sine', 1480);
  },
};
