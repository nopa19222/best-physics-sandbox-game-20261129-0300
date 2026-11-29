// main.js — Tumbleworks entry point: the game loop, toolbar wiring,
// pointer and keyboard tools, and the ?shot= scene presets.

import {
  createGame, applyGravity, spawnBall, spawnBox, spawnPlank, spawnRope,
  spawnStar, spawnExplosion, eraseAt, grabAt, moveGrabbed, releaseGrabbed,
  resetGame, loadPreset, updateGame, W, H,
} from './world.js';
import { draw } from './render.js';
import { bindPointer, bindKeys } from './input.js';
import {
  ensureAudio, setMuted, isMuted, playThud, playPop, playBoom, playChime, playClick,
} from './audio.js';
import { bodyAt } from './physics.js';

const STEP = 1 / 120;
const TOOL_NAMES = {
  grab: 'Grab', ball: 'Ball', box: 'Box', plank: 'Plank',
  rope: 'Rope', bomb: 'Bomb', star: 'Star', eraser: 'Eraser',
};
const TOOL_KEYS = {
  g: 'grab', b: 'ball', x: 'box', k: 'plank',
  r: 'rope', e: 'bomb', s: 'star', d: 'eraser',
};

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const game = createGame();
applyGravity(game);

const $ = (id) => document.getElementById(id);
const scoreEl = $('score');
const objectsEl = $('objects');
const heightEl = $('height');
const toolNameEl = $('toolName');
const tipEl = $('tip');
const titleEl = $('title');
const pausedEl = $('paused');
const freezeBtn = $('freezeBtn');
const soundBtn = $('soundBtn');

function setTool(tool) {
  game.tool = tool;
  game.ropeStart = null;
  releaseGrabbed(game);
  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  });
  toolNameEl.textContent = `Tool: ${TOOL_NAMES[tool]}`;
}

function setFrozen(frozen) {
  game.frozen = frozen;
  freezeBtn.textContent = frozen ? 'Unfreeze' : 'Freeze';
  pausedEl.classList.toggle('hidden', !frozen);
}

function setMutedUi(m) {
  setMuted(m);
  soundBtn.textContent = m ? 'Sound: off' : 'Sound: on';
}

function startPlaying() {
  ensureAudio();
  titleEl.classList.add('hidden');
}

document.querySelectorAll('[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    ensureAudio();
    playClick();
    setTool(btn.dataset.tool);
  });
});

$('gravity').addEventListener('input', (e) => {
  game.gravityScale = Number(e.target.value) / 100;
  $('gravityVal').textContent = `${e.target.value}%`;
  applyGravity(game);
});
$('wind').addEventListener('input', (e) => {
  game.wind = Number(e.target.value) * 3;
  $('windVal').textContent = e.target.value;
  applyGravity(game);
});
$('flipBtn').addEventListener('click', () => {
  ensureAudio();
  game.gravityDir *= -1;
  applyGravity(game);
  for (const b of game.world.bodies) {
    if (b.invMass > 0) { b.asleep = false; b.sleep = 0; }
  }
  playClick();
  tipEl.textContent = game.gravityDir < 0 ? 'Tip: gravity is upside down now.' : 'Tip: drag the star into the ring.';
});
freezeBtn.addEventListener('click', () => {
  ensureAudio();
  setFrozen(!game.frozen);
  playClick();
});
$('resetBtn').addEventListener('click', () => {
  ensureAudio();
  resetGame(game);
  playClick();
  tipEl.textContent = 'Tip: drag the star into the ring.';
});
soundBtn.addEventListener('click', () => {
  ensureAudio();
  setMutedUi(!isMuted());
});
$('playBtn').addEventListener('click', startPlaying);
titleEl.addEventListener('click', (e) => {
  if (e.target === titleEl) startPlaying();
});

bindKeys((key) => {
  ensureAudio();
  if (TOOL_KEYS[key]) { setTool(TOOL_KEYS[key]); playClick(); return; }
  if (key === ' ') { setFrozen(!game.frozen); playClick(); return; }
  if (key === 'p') { setFrozen(!game.frozen); playClick(); return; }
  if (key === 'f') { $('flipBtn').click(); return; }
  if (key === 'c') { $('resetBtn').click(); return; }
  if (key === 'm') { setMutedUi(!isMuted()); return; }
});

bindPointer(canvas, {
  down(p) {
    ensureAudio();
    startPlaying();
    game.pointer = { ...p, down: true };
    if (game.tool === 'grab') {
      grabAt(game, p.x, p.y);
    } else if (game.tool === 'ball') {
      spawnBall(game, p.x, p.y);
    } else if (game.tool === 'box') {
      spawnBox(game, p.x, p.y);
    } else if (game.tool === 'plank') {
      spawnPlank(game, p.x, p.y);
    } else if (game.tool === 'rope') {
      game.ropeStart = { x: p.x, y: p.y };
    } else if (game.tool === 'bomb') {
      spawnExplosion(game, p.x, p.y);
    } else if (game.tool === 'star') {
      spawnStar(game, p.x, p.y);
      playPop();
    } else if (game.tool === 'eraser') {
      eraseAt(game, p.x, p.y);
    }
  },
  move(p) {
    game.pointer = { ...p, down: game.pointer.down };
    if (game.grabbed) moveGrabbed(game, p.x, p.y);
  },
  up(p) {
    game.pointer = { ...p, down: false };
    if (game.tool === 'rope' && game.ropeStart) {
      const dx = p.x - game.ropeStart.x, dy = p.y - game.ropeStart.y;
      if (Math.hypot(dx, dy) > 40) {
        spawnRope(game, game.ropeStart.x, game.ropeStart.y, p.x, p.y);
      }
      game.ropeStart = null;
    }
    releaseGrabbed(game);
  },
});

// Scene presets for screenshots (?shot=tower|bridge|boom|goal).
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) {
  loadPreset(game, shot);
  titleEl.classList.add('hidden');
}

// ------------------------------------------------------------------ loop

let last = performance.now();
let acc = 0;
let lastThudAt = 0;

function drainEvents(now) {
  for (const ev of game.events) {
    if (ev.type === 'thud') {
      if (now - lastThudAt > 60) {
        playThud(ev.strength);
        lastThudAt = now;
      }
    } else if (ev.type === 'pop') playPop();
    else if (ev.type === 'boom') playBoom();
    else if (ev.type === 'score') playChime();
  }
  game.events.length = 0;
}

function updateHud() {
  scoreEl.textContent = String(game.score);
  const dynamic = game.world.bodies.filter((b) => b.invMass > 0).length;
  objectsEl.textContent = String(dynamic);
  heightEl.textContent = `${(game.bestHeight / 40).toFixed(1)} m`;
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 12) {
    updateGame(game, STEP);
    acc -= STEP;
    steps++;
  }
  if (steps === 12) acc = 0;
  drainEvents(now);
  draw(ctx, game);
  updateHud();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Test handle: the playtest driver reads state through this.
window.__tumble = {
  game,
  bodyAt: (x, y) => bodyAt(game.world, x, y),
  spawnBall: (x, y) => spawnBall(game, x, y),
  spawnBox: (x, y) => spawnBox(game, x, y),
  spawnRope: (x1, y1, x2, y2) => spawnRope(game, x1, y1, x2, y2),
  spawnExplosion: (x, y) => spawnExplosion(game, x, y),
  setTool,
  setFrozen,
  loadPreset: (name) => loadPreset(game, name),
  W, H,
};
