import type { Frame } from './story-data.ts';

// Positions are relative to the 16:9 plate. A seated sprite ends at the table edge.
export const PEOPLE = {
  mako: 'Mako', deal: 'Mako', tears: 'Mako', grief: 'Mako', tian: '田女士',
  sakura: 'Sakura', surprise: 'Sakura', card: 'Sakura', gfish: 'Gfish', arrest: 'Gfish',
  fyy: 'fyy', phone: 'fyy', awake: 'fyy', washed: 'fyy', dressed: 'fyy', tired: 'fyy',
} as const;
export type Actor = keyof typeof PEOPLE;
type Position = { id: Actor; x: number; foot: number; height: number; mirror?: boolean };
const seat = (id: Actor, x: number, height: number, foot = 82): Position => ({ id, x, height, foot });
const front = (id: Actor, x = 50, height = 86): Position => seat(id, x, height, 100);
export const STAGING = {
  empty: [],
  morning: [front('awake', 36, 81)],
  call: [front('phone', 36, 81)],
  ready: [front('dressed', 62, 85)],
  reflection: [{ ...seat('tired', 44.7, 28, 46.2), mirror: true }],
  washing: [{ ...seat('washed', 44.7, 29, 46.2), mirror: true }],
  cafe: [seat('mako', 29, 62), seat('tian', 71, 65)],
  invite: [seat('mako', 29, 62)],
  deal: [seat('deal', 29, 62)],
  four: [seat('sakura', 71, 65)],
  give: [seat('card', 71, 65)],
  reverse: [seat('fyy', 29, 61)],
  interview: [seat('gfish', 65, 56, 83)],
  bedside: [front('tears', 55, 77)],
  window: [front('grief', 33, 74)],
  startled: [front('surprise', 52)],
  talk: [front('sakura', 52)],
  detained: [front('arrest', 53, 91)],
} satisfies Record<string, Position[]>;
export type CastId = keyof typeof STAGING;

const plates = new Set<Frame>(['cafe','bar','ward','window','bath','office','paint','flat','gate','witness']);
export const frameUrl = (id: Frame) => '/tok/art/' + (plates.has(id) ? 'v067/' : 'seven/') + id + '.png';
export const actorUrl = (id: Actor) => '/tok/art/v067/' + id + '.png';

export class CastLayer {
  private active = '';
  private faces = new Map<Actor, HTMLElement>();
  private readonly root: HTMLElement;
  constructor(root: HTMLElement) { this.root = root; }

  show(group: CastId) {
    if (this.active === group) return;
    this.active = group;
    const people: Position[] = STAGING[group];
    for (const [id, el] of this.faces) {
      if (!people.some(p => p.id === id)) { el.remove(); this.faces.delete(id); }
    }
    for (const p of people) {
      if (this.faces.has(p.id)) continue;
      const el = document.createElement('div');
      el.dataset.actor = p.id;
      el.className = 'stage-actor' + (p.mirror ? ' in-mirror' : '');
      el.style.left = p.x + '%';
      el.style.bottom = 100 - p.foot + '%';
      el.style.height = p.height + '%';
      const img = new Image();
      img.alt = '';
      img.draggable = false;
      img.src = actorUrl(p.id);
      el.append(img);
      this.root.append(el);
      this.faces.set(p.id, el);
    }
  }

  speaker(name = '') {
    const speaking = Array.from(this.faces.keys()).some(id => PEOPLE[id] === name);
    for (const [id, el] of this.faces) {
      el.classList.toggle('listening', speaking && PEOPLE[id] !== name);
    }
  }

  // Follows the sprite, including after a resize or a change in aspect ratio.
  target(id: Actor, button: HTMLButtonElement) {
    const actor = this.faces.get(id);
    if (!actor) throw new Error('Missing actor in ' + this.active + ': ' + id);
    button.classList.add('person');
    actor.append(button);
  }

  clearTargets() {
    for (const el of this.faces.values()) el.querySelector('button')?.remove();
  }
}
