export const WORLD = { width: 800, height: 270, floor: 220, playerWidth: 16, playerHeight: 24 };
// Engineering input-test defaults; not an authored game level or tuned gameplay.
export const MOTION = { speed: 200, jumpSpeed: 420, gravity: 1200 };
export interface Body { x: number; y: number; vy: number; grounded: boolean; facing: number }
export interface MovementInput { left: boolean; right: boolean; jump: boolean }
export function createBody(): Body { return { x: 80, y: WORLD.floor - WORLD.playerHeight, vy: 0, grounded: true, facing: 1 }; }
export function stepBody(body: Body, input: MovementInput, delta: number): Body {
  const dt = Math.max(0, Math.min(delta, 0.05)); if (!dt) return { ...body };
  const next = { ...body }, direction = Number(input.right) - Number(input.left);
  if (direction) next.facing = direction;
  next.x = Math.max(0, Math.min(WORLD.width - WORLD.playerWidth, next.x + direction * MOTION.speed * dt));
  if (input.jump && next.grounded) { next.vy = -MOTION.jumpSpeed; next.grounded = false; }
  next.vy += MOTION.gravity * dt; next.y += next.vy * dt;
  if (next.y >= WORLD.floor - WORLD.playerHeight) { next.y = WORLD.floor - WORLD.playerHeight; next.vy = 0; next.grounded = true; }
  return next;
}
