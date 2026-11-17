import { createBody, stepBody, WORLD } from './physics.ts';

export function mountMovement(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext('2d')!;
  let body = createBody(), previous = performance.now(), frame = 0, jump = false, phase = 0;
  let width = 0, height = 0, ratio = 1;
  const keys = new Set<string>();
  const resize = () => {
    width = canvas.clientWidth; height = canvas.clientHeight; ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
  };
  const observer = new ResizeObserver(resize); observer.observe(canvas); resize();
  const clear = () => { keys.clear(); jump = false; };
  const down = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase(); if (!['a', 'd', ' '].includes(key)) return;
    event.preventDefault(); if (key === ' ' && !event.repeat) jump = true; keys.add(key);
  };
  const up = (event: KeyboardEvent) => { keys.delete(event.key.toLowerCase()); };
  const visibility = () => { if (document.hidden) clear(); };
  const focus = () => canvas.focus();
  canvas.addEventListener('keydown', down); canvas.addEventListener('keyup', up); canvas.addEventListener('blur', clear);
  canvas.addEventListener('pointerdown', focus); document.addEventListener('visibilitychange', visibility);
  const draw = (now: number) => {
    const dt = Math.max(0, Math.min((now - previous) / 1000, .05)); previous = now;
    const active = document.activeElement === canvas && !document.hidden;
    const moving = active && keys.has('a') !== keys.has('d');
    if (active) body = stepBody(body, { left: keys.has('a'), right: keys.has('d'), jump }, dt);
    jump = false; if (moving) phase += dt * 12; else phase = 0;
    const scale = Math.min(width / WORLD.width, height / WORLD.height, 2);
    const left = (width - WORLD.width * scale) / 2, floor = Math.round(height * .76);
    const top = floor - WORLD.floor * scale;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = '#080808'; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#303030'; ctx.fillRect(0, floor, width, 1);
    ctx.save(); ctx.translate(left, top); ctx.scale(scale, scale);
    const x = Math.round(body.x), y = Math.round(body.y);
    ctx.fillStyle = '#151515'; ctx.fillRect(x - 3, WORLD.floor - 1, 23, 2);
    ctx.translate(x + (body.facing < 0 ? WORLD.playerWidth : 0), y); ctx.scale(body.facing, 1);
    // Side-on cat in whole pixels: ears, head, back, tail and paws.
    ctx.fillStyle = '#ece8dd';
    ctx.fillRect(5, 3, 11, 9); ctx.fillRect(5, 0, 3, 4); ctx.fillRect(13, 0, 3, 4);
    ctx.fillRect(4, 11, 11, 9); ctx.fillRect(1, 13, 5, 4);
    ctx.fillRect(0, 8, 2, 7); ctx.fillRect(1, 6, 2, 3);
    const stride = body.grounded && moving ? Math.round(Math.sin(phase) * 2) : 0;
    ctx.fillRect(4 + stride, 19, 3, 5); ctx.fillRect(11 - stride, 19, 3, 5);
    ctx.fillStyle = '#b2aca0'; ctx.fillRect(4, 17, 9, 2); ctx.fillRect(5 - stride, 21, 2, 3);
    ctx.fillStyle = '#c08f89'; ctx.fillRect(6, 1, 1, 2); ctx.fillRect(14, 1, 1, 2); ctx.fillRect(15, 8, 1, 1);
    ctx.fillStyle = '#252525'; ctx.fillRect(12, 5, 2, 2); ctx.restore();
    canvas.setAttribute('aria-label', `小猫，A D 移动，空格跳跃，Esc 返回终端；x ${Math.round(body.x)}，${body.grounded ? '地面' : '跳跃中'}`);
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame); observer.disconnect(); clear();
    canvas.removeEventListener('keydown', down); canvas.removeEventListener('keyup', up); canvas.removeEventListener('blur', clear);
    canvas.removeEventListener('pointerdown', focus); document.removeEventListener('visibilitychange', visibility);
  };
}
