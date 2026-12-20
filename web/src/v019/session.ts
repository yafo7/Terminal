// v0.19 replica: IslandSession + WorkbenchSession + ChatLog, saved to localStorage.

export type Cartridge = 'Prism' | 'Rain' | 'Sun' | 'Cold' | 'Time' | 'WindEast' | 'WindWest' | 'Moon';
const CardBits: Cartridge[] = ['Prism', 'Rain', 'Sun', 'Cold', 'Time', 'WindEast', 'WindWest', 'Moon'];

export const Disk = {
  Size: 32, System: 4, Okb: 12, Wishes: 14, Packed: 2, Internet: 2, Desktop: 6, Seeing: 4, Harness: 2,
};

export interface ChatMessage { contact: string; mine: boolean; system: boolean; text: string; image: string | null }

const KEY = 'terminal-ok.v019';

export const S = {
  internet: false, keepContacts: false, seeing: false, heardWish: false, crossed: false, thanked: false,
  walk: 0, outside: -1, dayCold: false, catMet: false, packed: false, desktop: false,
  goal: '', body: 'cat', cards: 0, okbPlace: 0, lastSeen: 0,
  flags: new Set<string>(), counters: new Map<string, number>(),
  log: [] as string[], contacts: [] as string[],
  loaded: false,
};

export const has = (f: string) => S.flags.has(f);
export const mark = (f: string) => { S.flags.add(f); };
export const unmark = (f: string) => { S.flags.delete(f); };
export const count = (k: string) => S.counters.get(k) ?? 0;
export const setCount = (k: string, v: number) => { S.counters.set(k, v); };
export const owns = (c: Cartridge) => (S.cards & (1 << CardBits.indexOf(c))) !== 0;
export const give = (...cs: Cartridge[]) => { for (const c of cs) S.cards |= 1 << CardBits.indexOf(c); };
export const addContact = (id: string) => { if (!S.contacts.includes(id)) S.contacts.push(id); };

export const diskUsed = () => Disk.System + (S.okbPlace === 0 ? Disk.Okb : 0) +
  (has('wishes.sent') ? 0 : S.packed ? Disk.Packed : Disk.Wishes) +
  (S.internet ? Disk.Internet : 0) + (S.desktop ? Disk.Desktop : 0) + (S.seeing ? Disk.Seeing : 0) + (has('harness') ? Disk.Harness : 0);
export const diskFree = () => Math.max(0, Disk.Size - diskUsed());

// ---------- World rules (WorkbenchSession) ----------
export const W = {
  color: true, weather: null as Cartridge | null, air: null as Cartridge | null, dial: null as Cartridge | null,
  hour: 10, catX: 0, catLeft: false, visited: false,
};
export const bay = (c: Cartridge) => c === 'Prism' ? 0 : (c === 'Rain' || c === 'Sun') ? 1 : (c === 'Cold' || c === 'WindEast' || c === 'WindWest') ? 2 : 3;
export function wHas(c: Cartridge) {
  switch (bay(c)) { case 0: return W.color; case 1: return W.weather === c; case 2: return W.air === c; default: return W.dial === c; }
}
export function wSet(c: Cartridge, on: boolean) {
  switch (bay(c)) {
    case 0: W.color = on; break;
    case 1: if (on) W.weather = c; else if (W.weather === c) W.weather = null; break;
    case 2: if (on) W.air = c; else if (W.air === c) W.air = null; break;
    default: if (on) W.dial = c; else if (W.dial === c) W.dial = null; break;
  }
}
export const wClear = () => { W.color = false; W.weather = W.air = W.dial = null; };
export const setHour = (h: number) => { W.hour = ((h % 24) + 24) % 24; };
export const clock = () => W.dial === 'Time';
export const wet = () => W.weather === 'Rain';
export const cold = () => W.air === 'Cold';
export const anyInserted = () => W.color || W.weather !== null || W.air !== null || W.dial !== null;
export const isDay = () => W.hour >= 6 && W.hour < 18;
export const passageOpen = () => S.heardWish && isDay() && wHas('Sun');

export function openEyes() {
  if (S.seeing) return;
  S.seeing = true;
  wSet('Rain', true);
  setHour(21);
}

// ---------- Chat log ----------
const threads = new Map<string, ChatMessage[]>();
const arrivedHandlers: ((m: ChatMessage) => void)[] = [];
let typingContact = '', typingUntil = 0;
export const Chat = {
  onArrived(fn: (m: ChatMessage) => void) { arrivedHandlers.push(fn); },
  thread(id: string) { let t = threads.get(id); if (!t) { t = []; threads.set(id, t); } return t; },
  last(id: string) { const t = Chat.thread(id); return t.length ? t[t.length - 1] : null; },
  unread: (id: string) => count('unread.' + id),
  read: (id: string) => setCount('unread.' + id, 0),
  typing(id: string, seconds: number) { typingContact = seconds > 0 ? id : ''; typingUntil = performance.now() / 1000 + seconds; },
  isTyping: (id: string) => typingContact === id && performance.now() / 1000 < typingUntil,
  get typingContact() { return typingContact; },
  add(contact: string, mine: boolean, text: string, image: string | null = null, system = false) {
    const m: ChatMessage = { contact, mine, system, text: text ?? '', image };
    Chat.thread(contact).push(m);
    addContact(contact);
    if (!mine) setCount('unread.' + contact, Chat.unread(contact) + 1);
    for (const fn of arrivedHandlers) fn(m);
    return m;
  },
};

// ---------- Save ----------
export function save() {
  const data = {
    s: { ...S, flags: [...S.flags], counters: [...S.counters], loaded: undefined, lastSeen: Date.now() },
    w: W,
    chat: [...threads.values()].flat(),
  };
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ }
}
export function load(): boolean {
  S.loaded = true;
  const raw = localStorage.getItem(KEY);
  if (!raw) return false;
  try {
    const d = JSON.parse(raw);
    Object.assign(S, d.s, { flags: new Set(d.s.flags), counters: new Map(d.s.counters), loaded: true });
    Object.assign(W, d.w);
    threads.clear();
    for (const m of d.chat as ChatMessage[]) Chat.thread(m.contact).push(m);
    return S.goal !== '';
  } catch { return false; }
}
export function wipe() { localStorage.removeItem(KEY); }
