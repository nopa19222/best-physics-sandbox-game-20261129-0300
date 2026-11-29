// world.js — the sandbox itself: tools, spawning, the star goal, the
// tower-height meter, particles, and the preset scenes used for
// screenshots (?shot=tower|bridge|boom|goal).

import {
  createWorld, makeCircle, makeBox, makeRope, removeBody, clearDynamic,
  bodyAt, explode, stepWorld, bodyTopY, wakeBody,
} from './physics.js';

export const W = 1280;
export const H = 720;
export const GROUND_Y = H - 40;

const BALL_COLORS = ['#e05252', '#4f9be0', '#57b25e', '#e0a44f', '#9b6fd0'];
const WOOD_COLORS = ['#c98f4e', '#b57e42', '#d9a55f'];
const METAL_COLORS = ['#8fa3b8', '#7d94a8', '#a8b8c8'];

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function createGame() {
  const world = createWorld(W, H);
  const game = {
    world,
    tool: 'grab',
    gravityScale: 1,
    wind: 0,
    gravityDir: 1,
    frozen: false,
    muted: false,
    score: 0,
    bestHeight: 0,
    particles: [],
    floats: [],
    events: [],
    star: null,
    goal: { x: 1120, y: 468, r: 38 },
    grabbed: null,
    grabOff: { x: 0, y: 0 },
    pointer: { x: 0, y: 0, down: false },
    ropeStart: null,
    pendingBoom: 0,
    boomAt: null,
    time: 0,
    flash: 0,
    shake: 0,
  };
  // The goal platform: a static ledge under the ring.
  const ledge = makeBox(game.goal.x, game.goal.y + 64, 170, 18, {
    static: true, color: '#5a6b7d', mat: 'platform', label: 'platform',
  });
  world.bodies.push(ledge);
  spawnStar(game, 150, 300);
  return game;
}

export function applyGravity(game) {
  game.world.gravity.y = 1400 * game.gravityScale * game.gravityDir;
  game.world.wind = game.wind;
}

export function spawnBall(game, x, y) {
  const r = rand(15, 26);
  const b = makeCircle(x, y, r, {
    color: pick(BALL_COLORS), mat: 'rubber', rest: rand(0.55, 0.85), fric: 0.4,
  });
  game.world.bodies.push(b);
  game.events.push({ type: 'pop' });
  return b;
}

export function spawnBox(game, x, y) {
  const w = rand(36, 56), h = rand(36, 56);
  const b = makeBox(x, y, w, h, {
    color: pick(WOOD_COLORS), mat: 'wood', rest: 0.15, fric: 0.65,
  });
  game.world.bodies.push(b);
  game.events.push({ type: 'pop' });
  return b;
}

export function spawnPlank(game, x, y) {
  const b = makeBox(x, y, 116, 16, {
    color: pick(WOOD_COLORS), mat: 'wood', rest: 0.15, fric: 0.65,
  });
  game.world.bodies.push(b);
  game.events.push({ type: 'pop' });
  return b;
}

export function spawnRope(game, x1, y1, x2, y2) {
  const beads = makeRope(game.world, x1, y1, x2, y2);
  game.events.push({ type: 'pop' });
  return beads;
}

export function spawnStar(game, x, y) {
  if (game.star) removeBody(game.world, game.star);
  const star = makeCircle(x, y, 20, {
    color: '#ffd94a', mat: 'star', rest: 0.4, fric: 0.3, label: 'star',
  });
  game.star = star;
  game.world.bodies.push(star);
  return star;
}

export function spawnExplosion(game, x, y) {
  const hit = explode(game.world, x, y, 150, 650);
  game.flash = 0.7;
  game.shake = 10;
  game.events.push({ type: 'boom' });
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = rand(80, 420);
    game.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
      life: rand(0.4, 0.9), maxLife: 0.9,
      color: pick(['#ffd94a', '#ff9a3d', '#ff5a3d', '#fff3b0']),
      size: rand(3, 7),
    });
  }
  return hit;
}

export function eraseAt(game, x, y) {
  const b = bodyAt(game.world, x, y);
  if (!b) return false;
  if (b.label === 'star') game.star = null;
  removeBody(game.world, b);
  game.events.push({ type: 'pop' });
  return true;
}

export function grabAt(game, x, y) {
  const b = bodyAt(game.world, x, y);
  if (!b) return null;
  wakeBody(b);
  game.grabbed = b;
  game.grabOff = { x: b.x - x, y: b.y - y };
  return b;
}

export function moveGrabbed(game, x, y) {
  const b = game.grabbed;
  if (!b) return;
  if (game.frozen) {
    // Precise placement while frozen: the body follows the pointer.
    b.x = x + game.grabOff.x;
    b.y = y + game.grabOff.y;
    b.vx = 0; b.vy = 0; b.av = 0;
    return;
  }
  // Live dragging: blend the body's velocity toward the pointer so it
  // follows firmly, and release keeps the velocity for a fling.
  const gx = b.x + game.grabOff.x;
  const gy = b.y + game.grabOff.y;
  const tx = x - gx, ty = y - gy;
  const dvx = tx * 14 - b.vx;
  const dvy = ty * 14 - b.vy;
  b.vx += dvx * 0.4;
  b.vy += dvy * 0.4;
  b.av *= 0.85;
  wakeBody(b);
}

export function releaseGrabbed(game) {
  game.grabbed = null;
}

export function resetGame(game) {
  clearDynamic(game.world);
  game.particles = [];
  game.floats = [];
  game.score = 0;
  game.bestHeight = 0;
  game.grabbed = null;
  game.ropeStart = null;
  game.pendingBoom = 0;
  game.boomAt = null;
  spawnStar(game, 150, 300);
}

function updateParticles(game, dt) {
  for (let i = game.particles.length - 1; i >= 0; i--) {
    const p = game.particles[i];
    p.life -= dt;
    if (p.life <= 0) { game.particles.splice(i, 1); continue; }
    p.vy += 900 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  for (let i = game.floats.length - 1; i >= 0; i--) {
    const f = game.floats[i];
    f.life -= dt;
    f.y -= 40 * dt;
    if (f.life <= 0) game.floats.splice(i, 1);
  }
  if (game.flash > 0) game.flash = Math.max(0, game.flash - dt * 2.2);
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 26);
}

function checkGoal(game) {
  const star = game.star;
  if (!star) return;
  const dx = star.x - game.goal.x, dy = star.y - game.goal.y;
  if (dx * dx + dy * dy < game.goal.r * game.goal.r) {
    game.score += 1;
    game.events.push({ type: 'score' });
    game.floats.push({ x: game.goal.x, y: game.goal.y - 50, text: '+1', life: 1.2 });
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(60, 260);
      game.particles.push({
        x: game.goal.x, y: game.goal.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.4, 0.8), maxLife: 0.8,
        color: pick(['#ffd94a', '#fff3b0', '#ffffff']), size: rand(3, 6),
      });
    }
    spawnStar(game, 150, 300);
  }
}

function updateBestHeight(game) {
  for (const b of game.world.bodies) {
    if (b.invMass === 0 || b.label === 'boundary') continue;
    const heightPx = GROUND_Y - bodyTopY(b);
    if (heightPx > game.bestHeight) game.bestHeight = heightPx;
  }
}

// One game tick: physics (unless frozen), goal, particles, timers.
export function updateGame(game, dt) {
  game.time += dt;
  if (game.pendingBoom > 0) {
    game.pendingBoom -= dt;
    if (game.pendingBoom <= 0 && game.boomAt) {
      spawnExplosion(game, game.boomAt.x, game.boomAt.y);
      game.boomAt = null;
    }
  }
  if (!game.frozen) {
    stepWorld(game.world, dt);
    // Collision thuds become sound events, strongest first.
    for (const imp of game.world.impacts) {
      game.events.push({ type: 'thud', strength: imp.strength, x: imp.x, y: imp.y });
    }
    game.world.impacts.length = 0;
    checkGoal(game);
    updateBestHeight(game);
  }
  updateParticles(game, dt);
}

// ------------------------------------------------------------------ presets

function towerBlock(game, x, y, w, h, color) {
  const b = makeBox(x, y, w, h, { color, mat: 'wood', rest: 0.15, fric: 0.65 });
  game.world.bodies.push(b);
  return b;
}

function presetTower(game) {
  // A wooden tower, then three heavy balls dropped on it: mid-collapse.
  const cx = 640;
  for (let row = 0; row < 4; row++) {
    const y = GROUND_Y - 20 - row * 44;
    towerBlock(game, cx - 52, y, 48, 40, pick(WOOD_COLORS));
    towerBlock(game, cx + 52, y, 48, 40, pick(WOOD_COLORS));
    const plank = makeBox(cx, y - 28, 170, 14, { color: pick(WOOD_COLORS), mat: 'wood', rest: 0.15, fric: 0.65 });
    game.world.bodies.push(plank);
  }
  const cap = makeBox(cx, GROUND_Y - 20 - 4 * 44 - 28, 170, 14, { color: pick(WOOD_COLORS), mat: 'wood', rest: 0.15, fric: 0.65 });
  game.world.bodies.push(cap);
  for (let i = 0; i < 3; i++) {
    const ball = makeCircle(cx - 60 + i * 60, 120 + i * 30, 24, {
      color: pick(METAL_COLORS), mat: 'metal', rest: 0.3, fric: 0.4, density: 0.003,
    });
    game.world.bodies.push(ball);
  }
  spawnBall(game, 300, 200);
  spawnBall(game, 980, 150);
}

function presetBridge(game) {
  // A plank bridge over a gap: two ledges, planks laid across, balls
  // resting on top. (A rope bridge was tried first, but a ball dropped
  // on a beaded rope wedges the beads apart and falls through; planks
  // are a continuous surface and hold the load. The rope tool still
  // works for hanging chains.) One long beam: three planks at the same
  // height overlap and shove each other off the ledges, so the bridge
  // is a single beam resting on both ledges.
  const left = makeBox(280, 470, 190, 18, { static: true, color: '#5a6b7d', mat: 'platform', label: 'platform' });
  const right = makeBox(1000, 470, 190, 18, { static: true, color: '#5a6b7d', mat: 'platform', label: 'platform' });
  game.world.bodies.push(left, right);
  const beam = makeBox(640, 461, 560, 16, { color: '#c98f4e', mat: 'wood', label: 'plank' });
  game.world.bodies.push(beam);
  for (let i = 0; i < 3; i++) {
    const ball = makeCircle(520 + i * 130, 400, 20, {
      color: pick(BALL_COLORS), mat: 'rubber', rest: 0.6, fric: 0.4,
    });
    game.world.bodies.push(ball);
  }
  // Settle the box gently just above the beam's clear left end: dropped
  // from high up it lands on the middle ball and knocks a ball off the
  // bridge, and at x=640 it spawns overlapping that ball.
  spawnBox(game, 430, 420);
  spawnPlank(game, 420, 300);
}

function presetBoom(game) {
  // A pile of parts, then a bomb goes off in the middle.
  for (let i = 0; i < 6; i++) {
    spawnBox(game, 560 + (i % 3) * 60, 560 - Math.floor(i / 3) * 50);
  }
  for (let i = 0; i < 5; i++) {
    spawnBall(game, 500 + i * 70, 420 - (i % 2) * 40);
  }
  spawnPlank(game, 640, 480);
  spawnPlank(game, 640, 520);
  game.boomAt = { x: 640, y: 480 };
  game.pendingBoom = 0.5;
}

function presetGoal(game) {
  // A plank ramp leading up to the ring, the star rolling toward it.
  const ramp = makeBox(980, 560, 220, 16, {
    color: pick(WOOD_COLORS), mat: 'wood', rest: 0.15, fric: 0.65, angle: -0.35,
  });
  game.world.bodies.push(ramp);
  const post = makeBox(880, 620, 18, 90, { color: pick(WOOD_COLORS), mat: 'wood', rest: 0.15, fric: 0.65 });
  game.world.bodies.push(post);
  spawnStar(game, 820, 420);
  spawnBall(game, 700, 300);
  spawnBall(game, 1050, 240);
}

export function loadPreset(game, name) {
  resetGame(game);
  if (name === 'tower') presetTower(game);
  else if (name === 'bridge') presetBridge(game);
  else if (name === 'boom') presetBoom(game);
  else if (name === 'goal') presetGoal(game);
}
