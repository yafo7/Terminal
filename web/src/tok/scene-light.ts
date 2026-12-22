import type { Frame } from './story-data.ts';

// Normalized anchors follow the artwork, including letterboxed views.
type Point = [number, number];
const breaches: Partial<Record<Frame, Point[]>> = {
  witness: [[.67,.8]], campus: [[.64,.36]],
  traffic: [[.54,.56],[.68,.55],[.43,.66]],
  collapse: [[.23,.32],[.15,.54],[.81,.4],[.43,.61],[.69,.42]],
  cell: [[.83,.2],[.96,.22]], window: [[.94,.47]],
};
const beams: Partial<Record<Frame, Point>> = {
  room:[.33,.55], paint:[.33,.55], alone:[.76,.29], street:[.6,.35],
  cafe:[.36,.24], fallen:[.72,.12], bar:[.58,.29], together:[.77,.25],
  gate:[.5,.17], ward:[.61,.24], window:[.57,.36], bath:[.447,.13],
};

export class SceneLight {
  private raf = 0;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(canvas: HTMLCanvasElement) { this.ctx = canvas.getContext('2d')!; }

  stop() {
    cancelAnimationFrame(this.raf);
    this.ctx.clearRect(0,0,640,360);
  }

  show(id: Frame, wash = false) {
    this.stop();
    const ctx = this.ctx;
    const beam = beams[id], scars = breaches[id];
    if ((!beam && !scars && id !== 'white' && !wash) || this.still) return;
    const start = performance.now();
    let previous = 0;
    const draw = (time: number) => {
      this.raf = requestAnimationFrame(draw);
      if (time - previous < 42) return;
      previous = time;
      const t = (time - start) / 1000;
      ctx.clearRect(0,0,640,360);
      if (beam) {
        const x = beam[0]*640, y = beam[1]*360;
        const glow = ctx.createRadialGradient(x,y,1,x,y,102);
        const cool = ['bath','ward','window'].includes(id);
        glow.addColorStop(0, cool ? '#d2faff' : '#ffc475');
        glow.addColorStop(1,'transparent');
        ctx.globalAlpha = .07 + Math.sin(t * 1.5)*.028;
        ctx.fillStyle = glow;
        ctx.fillRect(x-102,y-102,204,204);
        ctx.fillStyle = cool ? '#ecfbff' : '#ffedb0';
        for (let i=0;i<22;i++) {
          ctx.globalAlpha = .32 * Math.max(0, Math.sin(t*.86 + i*2.67));
          ctx.fillRect(Math.floor(x + Math.sin(i*12.2)*87 + 7*Math.sin(t+i)),
            Math.floor(y+84-((i*31+t*(4+i%4))%140)),1,1);
        }
      }
      ctx.fillStyle = '#f8ffff';
      if (wash) {
        for (let i=0;i<34;i++) {
          const p = (i*.381+t*1.7)%1;
          ctx.globalAlpha = 1-p;
          ctx.fillRect(Math.floor(286+Math.sin(i)*p*24),Math.floor(173+p*p*56),1,2);
        }
      }
      if (scars) for (const [x,y] of scars) {
        for (let i=0;i<45;i++) {
          const u = (i*.382 + t*(.16+.02*(i%4)))%1;
          const dx = u*62 + 13*Math.cos(i*17);
          ctx.globalAlpha = (1-u)*(.32+Math.random()*.66);
          ctx.fillRect(Math.floor(x*640+dx),Math.floor(y*360-u*17+Math.sin(i*41)*u*38),
            Math.random()<.06 ? 14 : 1+i%3, 1+i%2);
        }
      }
      if (id === 'white') {
        ctx.globalAlpha = Math.min(1, .04+t*.32);
        ctx.fillRect(0,0,640,360);
        for (let i=0;i<1300;i++) {
          ctx.globalAlpha = Math.random()*.82;
          ctx.fillRect(Math.floor(Math.random()*640),Math.floor(Math.random()*360),i%18,2);
        }
      }
      ctx.globalAlpha = 1;
    };
    this.raf = requestAnimationFrame(draw);
  }
}
