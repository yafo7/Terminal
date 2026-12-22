// Terminal OK (v0.65) — Dual-layer state: LoopState (resettable) + NoteState (persistent stable sector).
// Strictly scoped to author-written content only (Teaching + Loop 1 fyy + Loop 1 Sakura).
// GFish篇及后续章节待作者本人撰写后再接入。

export type ModuleId = 'InterNet' | 'EyEball' | 'InterTime' | 'NotE';

export interface ContactCard {
  id: 'navi' | 'fyy' | 'sakura' | 'gfish';
  name: string;
  role: string;
  code: string; // 5-digit InterTime dial code ('' for Navi)
  avatar: 'navi' | 'fyy' | 'sakura' | 'gfish';
  unlocked: boolean;
}

export interface TimeItem {
  id: 'drawer01' | 'sakura_card' | 'mako_jade' | 'gfish_badge';
  name: string;
  desc: string;
  dayLabel: string;
  modelUrl: string;
  thumbUrl: string;
  fallbackIcon: 'painting' | 'card' | 'jade' | 'badge';
}

export interface ChatMsg {
  id: string;
  contact: string;
  sender: 'player' | 'contact' | 'navi' | 'sys';
  text: string;
  imageUrl?: string;
  imageLabel?: string;
}

export interface TimelineNodeDef {
  id: string;
  loop: 0 | 1;
  title: string;
  charTag: string;
  summary: string;
}

/** Preset timeline nodes strictly reflecting author's currently written chapters. */
export const PRESET_TIMELINE: TimelineNodeDef[] = [
  {
    id: 'tl_start',
    loop: 0,
    title: '教学部分 - Start',
    charTag: 'Terminal',
    summary: 'Navi · InterNet · fyy · drawer01.png',
  },
  {
    id: 'tl_eyeball',
    loop: 0,
    title: '视觉系统 - EyEball',
    charTag: '桌面',
    summary: '收录 drawer01.png · 安装 InterTime',
  },
  {
    id: 'tl_l1_fyy',
    loop: 1,
    title: 'LOOP 1 · fyy 篇',
    charTag: 'fyy',
    summary: 'Day 1 出租屋 / 卖画 / 联谊(Sakura 11098) / 巷道 / 派出所(Gfish 83314) / Day 2-5 在家作画 / Day 6-7 疗养院(玉坠)',
  },
  {
    id: 'tl_l1_sakura',
    loop: 1,
    title: 'LOOP 1 · Sakura 篇',
    charTag: 'Sakura',
    summary: 'Day 1 联谊 / Day 2 问询 / Day 3 家中与门前(夺警徽) / Day 4-7 看守所',
  },
  {
    id: 'tl_l1_gfish_pending',
    loop: 1,
    title: 'LOOP 1 · GFish 篇（待作者编写）',
    charTag: 'GFish',
    summary: '后续剧情待作者撰写。',
  },
];

export const ITEM_CATALOG: Record<TimeItem['id'], TimeItem> = {
  drawer01: {
    id: 'drawer01',
    name: 'drawer01.png',
    desc: 'fyy 的画作。',
    dayLabel: 'Day 1',
    modelUrl: '/tok/models/painting_drawer01.glb',
    thumbUrl: '/tok/art/props/painting_drawer01.png',
    fallbackIcon: 'painting',
  },
  sakura_card: {
    id: 'sakura_card',
    name: 'Sakura 的名片',
    desc: '联系方式：11098',
    dayLabel: 'Day 1',
    modelUrl: '/tok/models/sakura_card.glb',
    thumbUrl: '/tok/art/props/sakura_card.png',
    fallbackIcon: 'card',
  },
  mako_jade: {
    id: 'mako_jade',
    name: 'Mako 的玉坠',
    desc: 'Mako 挂在 fyy 脖子上的玉坠。',
    dayLabel: 'Day 6-7',
    modelUrl: '/tok/models/mako_jade.glb',
    thumbUrl: '/tok/art/props/mako_jade.png',
    fallbackIcon: 'jade',
  },
  gfish_badge: {
    id: 'gfish_badge',
    name: 'Gfish 的警徽',
    desc: 'Sakura 从 Gfish 胸前扯下的警徽。',
    dayLabel: 'Day 3',
    modelUrl: '/tok/models/gfish_badge.glb',
    thumbUrl: '/tok/art/props/gfish_badge.png',
    fallbackIcon: 'badge',
  },
};

export interface NoteState {
  cards: ContactCard[];
  items: TimeItem['id'][];
  unlockedNodes: string[];
  hasUnread: boolean;
}

export type StoryStage =
  | 'boot'
  | 'ch1_intro'
  | 'ch1_ls'
  | 'ch1_cd'
  | 'ch1_cat'
  | 'ch1_mv'
  | 'ch1_install_internet'
  | 'ch1_run_internet'
  | 'ch1_inet_choose_navi'
  | 'ch1_inet_navi_chat'
  | 'ch1_inet_exit_navi'
  | 'ch1_inet_choose_blank'
  | 'ch2_fyy_prayer'
  | 'ch2_fyy_ctrlc'
  | 'ch2_install_eyeball'
  | 'ch2_run_eyeball'
  | 'ch2_desktop_ready';

export type ArcId = 'loop1_fyy' | 'loop1_sakura';

export interface DiveRequirement {
  arcId: ArcId;
  code: string;
  itemId: TimeItem['id'];
  label: string;
}

/** Only author-written arcs are enterable. GFish篇 and beyond remain locked until authored. */
export const SINGLE_LINE_ARCS: DiveRequirement[] = [
  {
    arcId: 'loop1_fyy',
    code: '00000',
    itemId: 'drawer01',
    label: 'LOOP 1 · fyy 篇',
  },
  {
    arcId: 'loop1_sakura',
    code: '11098',
    itemId: 'sakura_card',
    label: 'LOOP 1 · Sakura 篇',
  },
];

export interface LoopState {
  stage: StoryStage;
  loopNumber: number;
  cwd: string;
  installed: ModuleId[];
  eyeballEntered: boolean;
  desktopUnlocked: boolean;
  fyyReceivedGift: boolean;
  noteUnlocked: boolean;
  completedArcs: ArcId[];
  chats: Record<string, ChatMsg[]>;
  flags: string[];
}

const LOOP_KEY = 'terminal-ok.v065.loop';
const NOTE_KEY = 'terminal-ok.v065.note';

export const MODULE_INFO: Record<ModuleId, { sizeMB: number; desc: string; requires?: ModuleId[] }> = {
  InterNet: { sizeMB: 2, desc: '跨时间联络工具' },
  EyEball: { sizeMB: 6, desc: '视觉系统', requires: ['InterNet'] },
  InterTime: { sizeMB: 4, desc: '穿梭时间的机器', requires: ['InterNet', 'EyEball'] },
  NotE: { sizeMB: 2, desc: '稳定区手机', requires: ['EyEball'] },
};

export const DISK_TOTAL_MB = 32;
export const DISK_BASE_MB = 14;

export function createDefaultNote(): NoteState {
  return {
    cards: [{ id: 'navi', name: 'Navi', role: '指引', code: '', avatar: 'navi', unlocked: true }],
    items: [],
    unlockedNodes: ['tl_start'],
    hasUnread: false,
  };
}

export function createDefaultLoop(): LoopState {
  return {
    stage: 'boot',
    loopNumber: 1,
    cwd: 'c:\\User\\Home',
    installed: [],
    eyeballEntered: false,
    desktopUnlocked: false,
    fyyReceivedGift: false,
    noteUnlocked: false,
    completedArcs: [],
    chats: { navi: [], fyy: [] },
    flags: [],
  };
}

export class Store {
  loop: LoopState = createDefaultLoop();
  note: NoteState = createDefaultNote();
  private listeners = new Set<() => void>();

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn();
    this.save();
  }

  hasModule(id: ModuleId): boolean {
    return this.loop.installed.includes(id);
  }

  installModule(id: ModuleId) {
    if (!this.loop.installed.includes(id)) {
      this.loop.installed.push(id);
      this.emit();
    }
  }

  diskUsedMB(): number {
    return (
      DISK_BASE_MB +
      this.loop.installed.reduce((sum, id) => sum + (MODULE_INFO[id]?.sizeMB ?? 0), 0)
    );
  }

  addChat(contact: string, msg: Omit<ChatMsg, 'id'>) {
    if (!this.loop.chats[contact]) this.loop.chats[contact] = [];
    this.loop.chats[contact].push({ ...msg, id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}` });
    this.emit();
  }

  ensureCard(card: ContactCard) {
    const existing = this.note.cards.find(c => c.id === card.id);
    if (existing) {
      existing.unlocked = true;
      if (card.code) existing.code = card.code;
      if (card.name) existing.name = card.name;
      if (card.role) existing.role = card.role;
    } else {
      this.note.cards.push({ ...card, unlocked: true });
    }
    this.note.hasUnread = true;
    this.emit();
  }

  ensureItem(id: TimeItem['id']) {
    if (!this.note.items.includes(id)) {
      this.note.items.push(id);
      this.note.hasUnread = true;
      this.emit();
    }
  }

  unlockNode(nodeId: string) {
    if (!this.note.unlockedNodes.includes(nodeId)) {
      this.note.unlockedNodes.push(nodeId);
      this.note.hasUnread = true;
      this.emit();
    }
  }

  markArcComplete(arcId: ArcId) {
    if (!this.loop.completedArcs.includes(arcId)) {
      this.loop.completedArcs.push(arcId);
    }
    this.emit();
  }

  getNextDive(): DiveRequirement | null {
    for (const req of SINGLE_LINE_ARCS) {
      if (!this.loop.completedArcs.includes(req.arcId)) return req;
    }
    return null;
  }

  resolveDive(code: string, itemId: TimeItem['id'] | null): { ok: boolean; arcId?: ArcId; reason: string } {
    if (!itemId) return { ok: false, reason: '请打开插槽并从 NotE 拖入道具' };
    // Explicitly block unwritten GFish chapter instead of entering invented text
    if (code === '83314' && itemId === 'gfish_badge') {
      return { ok: false, reason: 'GFish 篇及后续内容待作者写入，暂不进入' };
    }
    const next = this.getNextDive();
    if (next && next.code === code && next.itemId === itemId) {
      return { ok: true, arcId: next.arcId, reason: `${next.label}` };
    }
    const replay = SINGLE_LINE_ARCS.find(
      r => this.loop.completedArcs.includes(r.arcId) && r.code === code && r.itemId === itemId
    );
    if (replay) {
      return { ok: true, arcId: replay.arcId, reason: `${replay.label}` };
    }
    const contact = this.note.cards.find(c => c.unlocked && c.code === code);
    if (!contact) return { ok: false, reason: `未匹配的号码 ${code}` };
    return { ok: false, reason: '号码与道具不匹配' };
  }

  /** Preview desktop state (?preview=all) strictly using author's written Loop 1 items. */
  seedPreviewAll() {
    this.loop = createDefaultLoop();
    this.note = createDefaultNote();
    this.loop.stage = 'ch2_desktop_ready';
    this.loop.cwd = 'c:\\User\\Home\\WorkSpace';
    this.loop.installed = ['InterNet', 'EyEball', 'InterTime', 'NotE'];
    this.loop.eyeballEntered = true;
    this.loop.desktopUnlocked = true;
    this.loop.fyyReceivedGift = true;
    this.loop.noteUnlocked = true;

    this.ensureCard({ id: 'fyy', name: 'fyy', role: '祈祷者', code: '00000', avatar: 'fyy', unlocked: true });
    this.ensureItem('drawer01');
    this.unlockNode('tl_eyeball');

    this.loop.chats = {
      navi: [
        { id: 'p1', contact: 'navi', sender: 'contact', text: 'Hey！能看见了我吗？\nInterNet真是不错！' },
        { id: 'p2', contact: 'navi', sender: 'player', text: '在这里聊天和Terminal有什么区别？' },
        { id: 'p3', contact: 'navi', sender: 'contact', text: '我是你的指引\n在你需要提示的时候，尽管来这里找我吧' },
      ],
      fyy: [
        {
          id: 'f1',
          contact: 'fyy',
          sender: 'contact',
          text: '从根本上来说，我并非主动选择面对恐惧，而是对已知世界不得已的逃离\n世界似乎每天都在接受灭顶之灾，可除我之外的一切正随规律继续下去\n如果神真的存在，如果能听到这些\n请指引我吧',
        },
        { id: 'f2', contact: 'fyy', sender: 'player', text: '告诉我，发生了什么？' },
        { id: 'f3', contact: 'fyy', sender: 'contact', text: '可能什么都不会发生，事实什么也没有发生\n心底里的声音，你的答案是什么呢？' },
        {
          id: 'f4',
          contact: 'fyy',
          sender: 'contact',
          text: 'drawer01.png',
          imageUrl: '/tok/art/scenes/drawer01.png',
          imageLabel: 'drawer01.png',
        },
      ],
    };

    this.note.hasUnread = false;
    this.emit();
  }

  save() {
    try {
      localStorage.setItem(LOOP_KEY, JSON.stringify(this.loop));
      localStorage.setItem(NOTE_KEY, JSON.stringify(this.note));
    } catch {
      /* ignore */
    }
  }

  load(): boolean {
    try {
      const n = localStorage.getItem(NOTE_KEY);
      if (n) this.note = JSON.parse(n) as NoteState;
      const l = localStorage.getItem(LOOP_KEY);
      if (l) {
        this.loop = JSON.parse(l) as LoopState;
        return this.loop.stage !== 'boot';
      }
    } catch {
      /* ignore */
    }
    return false;
  }

  wipeAll() {
    localStorage.removeItem(LOOP_KEY);
    localStorage.removeItem(NOTE_KEY);
    this.loop = createDefaultLoop();
    this.note = createDefaultNote();
    this.emit();
  }
}

export const store = new Store();
