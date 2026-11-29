// Tumbleworks main: canvas loop, toolbar + sliders wiring, scoring against
// the goal ring, freeze / gravity flip / reset, and the ?shot= scenes used
// for screenshots (deterministic staged layouts).
import { makeWorld, stepWorld, makeBody, wakeBody } from './engine.js';
import { makePointer, TOOLS, spawnStar } from './tools.js';
import { drawScene, drawHud } from './render.js';
import { buildDefaultScene, buildShotScene, addBounds } from './scenes.js';
import { makeParticles, updateParticles, spawnExplosion, spawnScoreText, spawnRingSparkle, spawnThudDust } from './particles.js';
import { ensureAudio, playThud, playChime, playClick, setMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seedParam = Number(params.get('seed') || '1');

// Deterministic-ish seed for shot scenes so screenshots are reproducible.
let seedState = (seedParam * 2654435761) >>> 0;
function seededRandom() {
  seedState = (seedState * 1664525 + 1013904223) >>> 0;
  return seedState / 4294967296;
}
if (shot) Math.random = seededRandom;

const W = 1280;
const H = 720;
const FLOOR_Y = 640;
canvas.width = W;
canvas.height = H;

const world = makeWorld(W, H);
const particles = makeParticles();
const ring = { x: 1050, y: 300, r: 46 };
let score = 0;
let frozen = false;
let gravityFlipped = false;
let shake = 0;
let flash = 0;
let muted = false;
let starRespawnTimer = 0;

addBounds(world, W, H, FLOOR_Y);
if (shot) buildShotScene(world, W, H, FLOOR_Y, shot);
else buildDefaultScene(world, W, H, FLOOR_Y);

// Explosion shot: pre-blast the scene so the screenshot shows the aftermath.
if (shot === 'explosion') {
  for (const b of world.bodies) {
    if (b.static) continue;
    const dx = b.x - 560;
    const dy = b.y - (FLOOR_Y - 60);
    const d = Math.hypot(dx, dy) || 1;
    const f = Math.max(0, 1 - d / 420);
    b.vx += (dx / d) * 380 * f;
    b.vy += (dy / d) * 380 * f - 120 * f;
    b.av += (seededRandom() - 0.5) * 8;
  }
  spawnExplosion(particles, 560, FLOOR_Y - 60);
  shake = 10;
  flash = 0.35;
}

const pointer = makePointer(world, particles, { shake: (v) => { shake = Math.max(shake, v); } });
const statusEl = document.getElementById('status');
const scoreEl = document.getElementById('score');
const towerEl = document.getElementById('tower');
const hintEl = document.getElementById('hint');

// ---- toolbar ----
const toolbar = document.getElementById('toolbar');
for (const tool of TOOLS) {
  const btn = document.createElement('button');
  btn.textContent = tool.label;
  btn.dataset.tool = tool.id;
  btn.title = `${tool.hint} (key ${tool.key})`;
  btn.className = 'tool-btn' + (tool.id === 'grab' ? ' active' : '');
  btn.addEventListener('click', () => selectTool(tool.id));
  toolbar.appendChild(btn);
}

function selectTool(id) {
  pointer.state.tool = id;
  document.querySelectorAll('.tool-btn').forEach((b) => b.classList.toggle('active', b.dataset.tool === id));
  const tool = TOOLS.find((t) => t.id === id);
  hintEl.textContent = tool ? tool.hint : '';
  playClick();
}

// ---- sliders & buttons ----
const gravitySlider = document.getElementById('gravity');
const windSlider = document.getElementById('wind');
const gravityVal = document.getElementById('gravity-val');
const windVal = document.getElementById('wind-val');

function applySliders() {
  const g = Number(gravitySlider.value);
  world.gravity.y = (gravityFlipped ? -1 : 1) * g * 980;
  gravityVal.textContent = `${g.toFixed(1)}×`;
  world.wind = Number(windSlider.value) * 30;
  windVal.textContent = `${windSlider.value} m/s`;
}
gravitySlider.addEventListener('input', applySliders);
windSlider.addEventListener('input', applySliders);

document.getElementById('flip').addEventListener('click', () => {
  gravityFlipped = !gravityFlipped;
  applySliders();
  playClick();
});
document.getElementById('freeze').addEventListener('click', () => {
  frozen = !frozen;
  document.getElementById('freeze').textContent = frozen ? '▶ Unfreeze' : '❄ Freeze';
  playClick();
});
document.getElementById('reset').addEventListener('click', () => {
  resetWorld();
  playClick();
});
document.getElementById('mute').addEventListener('click', () => {
  muted = !muted;
  setMuted(muted);
  document.getElementById('mute').textContent = muted ? '🔇 Muted' : '🔊 Sound';
});
document.getElementById('clear').addEventListener('click', () => {
  for (const b of [...world.bodies]) {
    if (!b.static) world.bodies.splice(world.bodies.indexOf(b), 1);
  }
  world.constraints.length = 0;
  playClick();
});

function resetWorld() {
  world.bodies.length = 0;
  world.constraints.length = 0;
  particles.length = 0;
  score = 0;
  frozen = false;
  gravityFlipped = false;
  shake = 0;
  flash = 0;
  document.getElementById('freeze').textContent = '❄ Freeze';
  addBounds(world, W, H, FLOOR_Y);
  buildDefaultScene(world, W, H, FLOOR_Y);
  applySliders();
}

window.addEventListener('keydown', (e) => {
  if (e.key === ' ') { e.preventDefault(); frozen = !frozen; document.getElementById('freeze').textContent = frozen ? '▶ Unfreeze' : '❄ Freeze'; }
  if (e.key === 'g' || e.key === 'G') document.getElementById('flip').click();
  if (e.key === 'r' || e.key === 'R') resetWorld();
  const tool = TOOLS.find((t) => t.key === e.key);
  if (tool) selectTool(tool.id);
});

// ---- pointer input on the canvas ----
function toWorld(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (W / rect.width),
    y: (e.clientY - rect.top) * (H / rect.height),
  };
}
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  canvas.setPointerCapture(e.pointerId);
  const p = toWorld(e);
  pointer.onDown(p.x, p.y);
});
canvas.addEventListener('pointermove', (e) => {
  const p = toWorld(e);
  pointer.onMove(p.x, p.y);
});
canvas.addEventListener('pointerup', (e) => {
  const p = toWorld(e);
  pointer.onUp(p.x, p.y);
});
canvas.addEventListener('pointercancel', (e) => {
  const p = toWorld(e);
  pointer.onUp(p.x, p.y);
});

applySliders();

// ---- scoring: star inside the ring ----
function checkGoal() {
  for (const b of [...world.bodies]) {
    if (b.kind !== 'star') continue;
    const d = Math.hypot(b.x - ring.x, b.y - ring.y);
    if (d < ring.r) {
      score++;
      playChime();
      spawnScoreText(particles, ring.x, ring.y - 70, `+1  ★ ${score}`);
      spawnRingSparkle(particles, ring.x, ring.y);
      flash = Math.max(flash, 0.25);
      world.bodies.splice(world.bodies.indexOf(b), 1);
      world.constraints = world.constraints.filter((c) => c.a !== b && c.b !== b);
      starRespawnTimer = 1.2;
    }
  }
  if (starRespawnTimer > 0) {
    starRespawnTimer -= 1 / 60;
    if (starRespawnTimer <= 0 && !world.bodies.some((b) => b.kind === 'star')) {
      const s = spawnStar(world, 120 + seededRandom() * 200, 120);
      s.vy = 40;
    }
  }
}

function towerHeight() {
  // Tallest built stack: rope segments and the star do not count.
  let top = FLOOR_Y;
  for (const b of world.bodies) {
    if (b.static || b.kind === 'segment' || b.kind === 'star') continue;
    const y = b.shape === 'circle' ? b.y - b.r : b.y - Math.max(b.hx, b.hy);
    if (y < top) top = y;
  }
  return Math.max(0, FLOOR_Y - top);
}

// ---- main loop ----
let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
let lastThudAt = 0;

function onImpact(imp) {
  const now = performance.now();
  if (now - lastThudAt < 70) return;
  lastThudAt = now;
  playThud(imp.speed / 500);
  spawnThudDust(particles, imp.x, imp.y, imp.speed);
  if (imp.speed > 420) shake = Math.max(shake, 4);
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!frozen) {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 4) {
      pointer.updateGrab(STEP);
      stepWorld(world, STEP, onImpact);
      acc -= STEP;
      n++;
    }
    if (n === 4) acc = 0;
    checkGoal();
  }
  updateParticles(particles, dt, world.gravity.y);
  shake = Math.max(0, shake - dt * 26);
  flash = Math.max(0, flash - dt * 1.4);
  const th = towerHeight();
  drawScene(ctx, { world, W, H, floorY: FLOOR_Y, ring, shake, flash, particles, aim: pointer.state.aim, hoverTool: pointer.state.tool });
  drawHud(ctx, { W, score, towerHeight: th, frozen, gravityFlipped });
  scoreEl.textContent = `★ ${score}`;
  towerEl.textContent = `Tower: ${Math.round(th)} px`;
  statusEl.textContent = `Score ${score}. Tower height ${Math.round(th)} pixels. ${frozen ? 'Simulation frozen.' : 'Simulation running.'}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Expose a tiny hook for headless playtests.
window.__tumbleworks = {
  world,
  get score() { return score; },
  get bodies() { return world.bodies.length; },
  get frozen() { return frozen; },
  reset: resetWorld,
};
