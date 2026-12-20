// Port of Messenger: InterNet, a Telegram-like chat (Okb pinned + friends) with video call button.
import { S, has, Chat, type ChatMessage } from './session.ts';
import { hub, el, img, art, box, now, pop } from './hub.ts';
import type { Desktop } from './desktop.ts';

const Names: Record<string, string> = { okb: 'Okb', cat: 'cat', grandma: '岑奶奶', xiaoman: '小满', zhou: '老周', tree: '老树', aiyan: '阿岩', dot: '·' };
const Bodies: Record<string, string> = { cat: 'cat' };
const Replies: Record<string, string[]> = {
  okb: ['嗯！', '我在呢。', '嘿嘿。', '有什么事叫我呀。'],
  cat: ['嗯', '知道了', '……', '别肉麻'],
};
const Faces: Record<string, string> = { okb: art.story('FaceOkb'), cat: art.bench('MarkCat') };
const Photos: Record<string, string> = { gate_night: art.tide('Causeway') };
const Stickers = ['heart', 'check', 'question'];
const nameOf = (id: string) => Names[id] ?? id;

export class Messenger {
  current = '';
  private list: HTMLDivElement;
  private rows = new Map<string, { row: HTMLDivElement; face: HTMLImageElement; preview: HTMLDivElement; unread: HTMLImageElement }>();
  private headerFace: HTMLImageElement;
  private headerName: HTMLDivElement;
  private callBtn: HTMLDivElement;
  private viewport: HTMLDivElement;
  private content: HTMLDivElement;
  private typing: HTMLDivElement;
  private stickerBar: HTMLDivElement;
  private choiceBar: HTMLDivElement;
  private choiceButtons: HTMLDivElement[] = [];
  private choicesVisible = false;

  constructor(readonly desk: Desktop, body: HTMLDivElement) {
    hub.messenger = this;
    const left = 224, nw = 764, nh = 506;
    body.classList.add('net');
    box(el('div', '', body), 0, 0, left, nh, '#E9E3CF');
    this.list = box(el('div', 'contact-list', body), 0, 0, left, nh);
    const header = box(el('div', '', body), left + 4, 0, nw - left - 4, 54, '#F3EFE2');
    this.headerFace = box(img(art.story('FaceOkb'), 'px contain', header), 10, 7, 40, 40);
    this.headerName = box(el('div', 'net-name', header), 60, 13, 300, 30);
    this.callBtn = box(el('div', 'call-btn', header), nw - left - 68, 7, 52, 40, '#8CD4BE');
    box(img(art.story('Glyph_camera'), 'px contain', this.callBtn), 10, 5, 32, 30);
    this.callBtn.addEventListener('click', () => this.call());
    this.viewport = box(el('div', 'chat-viewport', body), left + 4, 58, nw - left - 4, nh - 58 - 54);
    this.content = el('div', 'chat-content', this.viewport);
    this.typing = el('div', 'bubble theirs typing', this.content);
    for (let i = 0; i < 3; i++) el('i', '', this.typing);
    this.stickerBar = box(el('div', '', body), left + 4, nh - 52, nw - left - 4, 52, '#E9E3CF');
    for (let i = 0; i < 3; i++) {
      const s = box(el('div', 'sticker', this.stickerBar), 12 + i * 56, 6, 46, 40, '#F3EFE2');
      box(img(art.story('Glyph_' + Stickers[i]), 'px contain', s), 7, 4, 32, 32);
      s.addEventListener('click', () => this.sticker(Stickers[i]));
    }
    this.choiceBar = box(el('div', '', body), left + 4, nh - 52, nw - left - 4, 52, '#E1E8D5');
    for (let i = 0; i < 3; i++) {
      const b = box(el('div', 'choice-btn', this.choiceBar), 12 + i * 172, 7, 162, 38, '#9EDCCB');
      b.addEventListener('click', () => { this.hideChoices(); hub.terminal?.pick(i); });
      this.choiceButtons.push(b);
    }
    this.choiceBar.style.display = 'none';
    Chat.onArrived(m => this.onArrived(m));
    this.refreshContacts();
    this.select(S.okbPlace === 0 ? 'okb' : (S.contacts[0] ?? 'cat'));
    requestAnimationFrame(this.update);
  }

  get isOpen() { return this.desk.isOpen('internet') && !this.desk.terminalOpen; }
  face(id: string) { return Faces[id] ?? null; }

  private ordered() {
    const ids: string[] = [];
    if (S.okbPlace === 0) ids.push('okb');
    for (const id of S.contacts) if (id !== 'okb' && !ids.includes(id)) ids.push(id);
    if (!ids.includes('cat') && S.catMet) ids.splice(ids[0] === 'okb' ? 1 : 0, 0, 'cat');
    return ids;
  }
  private refreshContacts() {
    const ids = this.ordered();
    for (const [id, r] of this.rows) r.row.style.display = ids.includes(id) ? '' : 'none';
    ids.forEach((id, i) => {
      let r = this.rows.get(id);
      if (!r) {
        const row = box(el('div', 'contact', this.list), 6, 8, 212, 58);
        const face = box(img('', 'px contain', row), 8, 9, 40, 40);
        box(el('div', 'net-row-name', row, nameOf(id)), 56, 6, 140, 24);
        const preview = box(el('div', 'net-row-preview', row), 56, 31, 140, 22);
        const unread = box(img(art.story('Dot'), 'px', row), 212 - 26, 8, 12, 12);
        row.addEventListener('click', () => this.select(id));
        r = { row, face, preview, unread };
        this.rows.set(id, r);
        pop(row);
      }
      r.row.style.display = '';
      const f = this.face(id); if (f && !r.face.src.endsWith(f)) r.face.src = f;
      r.row.style.top = (8 + i * 64) + 'px';
      const last = Chat.last(id);
      r.preview.textContent = !last ? '' : last.image !== null && last.text.length === 0 ? '▣' : last.text;
      r.unread.style.display = Chat.unread(id) > 0 && !(id === this.current && this.isOpen) ? '' : 'none';
      r.row.style.background = id === this.current ? 'rgb(219,232,214)' : '#F3EFE2';
    });
  }
  select(id: string) {
    this.current = id;
    for (const b of [...this.content.children]) if (b !== this.typing) b.remove();
    this.headerFace.src = this.face(id) ?? '';
    this.headerName.textContent = nameOf(id);
    for (const m of Chat.thread(id)) this.append(m, false);
    if (this.isOpen) Chat.read(id);
    this.refreshContacts();
    this.scroll(true);
  }
  refreshLayout() { if (this.current) this.select(this.current); }

  showChoices(options: string[]) {
    this.choicesVisible = true;
    this.stickerBar.style.display = 'none';
    this.choiceBar.style.display = '';
    this.choiceButtons.forEach((b, i) => {
      const on = i < options.length;
      b.style.display = on ? '' : 'none';
      if (on) b.textContent = options[i];
    });
    if (S.okbPlace === 0) this.select('okb');
    this.desk.open('internet');
  }
  hideChoices() {
    this.choicesVisible = false;
    this.choiceBar.style.display = 'none';
    this.stickerBar.style.display = '';
  }

  private onArrived(m: ChatMessage) {
    if (!this.current) this.current = m.contact;
    if (m.contact === this.current) {
      this.append(m, true);
      this.scroll(false);
      if (this.isOpen) Chat.read(m.contact);
    }
    if (!m.mine && !(this.isOpen && m.contact === this.current))
      this.desk.showToast(m.contact, m.image !== null && m.text.length === 0 ? '▣' : m.text, this.face(m.contact));
    this.refreshContacts();
  }
  private append(m: ChatMessage, animate: boolean) {
    const add = (e: HTMLElement) => { this.content.insertBefore(e, this.typing); if (animate) pop(e); };
    if (m.system) { add(el('div', 'chat-system', undefined, m.text)); return; }
    if (m.image !== null) {
      const photo = el('div', 'chat-photo' + (m.mine ? ' mine' : ''));
      const back = el('div', 'photo-back', photo);
      const src = Photos[m.image] ?? art.story('Glyph_' + m.image);
      img(src, Photos[m.image] ? 'contain' : 'px contain', back);
      add(photo);
      if (m.text.length > 0) add(el('div', 'bubble ' + (m.mine ? 'mine' : 'theirs'), undefined, m.text));
      return;
    }
    add(el('div', 'bubble ' + (m.mine ? 'mine' : 'theirs'), undefined, m.text));
  }
  private scroll(snap: boolean) {
    const v = this.viewport;
    requestAnimationFrame(() => v.scrollTo({ top: v.scrollHeight, behavior: snap ? 'auto' : 'smooth' }));
  }

  private invite(id: string) {
    if (!S.seeing || !(id in Bodies)) return false;
    if (id === 'cat') return !S.thanked || has('lastwalk');
    return false;
  }
  private lastTyping = false;
  private update = () => {
    requestAnimationFrame(this.update);
    const typingNow = Chat.isTyping(this.current);
    this.typing.style.display = typingNow ? '' : 'none';
    if (typingNow !== this.lastTyping) { this.lastTyping = typingNow; if (typingNow) this.scroll(false); }
    if (this.rows.size !== this.ordered().length) this.refreshContacts();
    if (this.isOpen && Chat.unread(this.current) > 0) { Chat.read(this.current); this.refreshContacts(); }
    const canCall = S.seeing && this.current in Bodies;
    this.callBtn.style.display = canCall ? '' : 'none';
    if (canCall) this.callBtn.style.scale = String(this.invite(this.current) ? 1 + .07 * Math.sin(now() * 5) : 1);
    if (this.choicesVisible && hub.terminal && !hub.terminal.awaitingChoice) this.hideChoices();
  };

  private sticker(glyph: string) {
    if (!this.current) return;
    Chat.add(this.current, true, '', glyph);
    void this.reply(this.current);
  }
  private async reply(id: string) {
    if (id === Chat.typingContact) return;
    await new Promise(r => setTimeout(r, 600));
    Chat.typing(id, 1.2);
    await new Promise(r => setTimeout(r, 1100));
    const list = Replies[id] ?? ['……'];
    Chat.add(id, false, list[Math.floor(Math.random() * list.length)]);
    Chat.typing(id, 0);
  }
  private call() {
    const body = Bodies[this.current];
    if (!body || !hub.terminal) return;
    if (!hub.terminal.videoCall(body)) this.desk.nudge('internet');
  }
}
