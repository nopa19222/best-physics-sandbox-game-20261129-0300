// Tumbleworks tools: what each toolbar tool spawns or does, and the pointer
// state machine (grab / drag / rope-stringing / bomb / eraser).
import { makeBody, addConstraint, removeBody, topBodyAt, wakeBody } from './engine.js';
import { spawnExplosion } from './particles.js';
import { playPop, playBoom, playErase } from './audio.js';

export const TOOLS = [
  { id: 'grab', label: '✋ Grab', key: '1', hint: 'drag bodies, fling them' },
  { id: 'ball', label: '● Ball', key: '2', hint: 'click to drop a ball' },
  { id: 'box', label: '▣ Box', key: '3', hint: 'click to drop a box' },
  { id: 'plank', label: '▬ Plank', key: '4', hint: 'click to drop a long plank' },
  { id: 'rope', label: '〰 Rope', key: '5', hint: 'drag to string a chain' },
  { id: 'bomb', label: '💣 Bomb', key: '6', hint: 'click to blast' },
  { id: 'star', label: '★ Star', key: '7', hint: 'click to drop the gold star' },
  { id: 'eraser', label: '⌫ Eraser', key: '8', hint: 'click a body to remove it' },
];

const BALL_COLORS = ['#e2574c', '#4c8de2', '#58b368', '#e2a63d', '#9b6dd6'];
let colorCycle = 0;

function nextColor() {
  return BALL_COLORS[colorCycle++ % BALL_COLORS.length];
}

export function spawnBall(world, x, y) {
  const b = makeBody({
    shape: 'circle', x, y, r: 16 + Math.random() * 8,
    mass: 1, restitution: 0.45, friction: 0.4, color: nextColor(), kind: 'ball',
  });
  world.bodies.push(b);
  return b;
}

export function spawnBox(world, x, y) {
  const s = 30 + Math.random() * 14;
  const b = makeBody({
    shape: 'box', x, y, hx: s / 2, hy: s / 2,
    mass: 1.4, restitution: 0.15, friction: 0.6, color: '#c98f4e', kind: 'block',
  });
  world.bodies.push(b);
  return b;
}

export function spawnPlank(world, x, y) {
  const b = makeBody({
    shape: 'box', x, y, hx: 70, hy: 9,
    mass: 2, restitution: 0.1, friction: 0.7, color: '#a06a30', kind: 'plank',
  });
  world.bodies.push(b);
  return b;
}

export function spawnStar(world, x, y) {
  const b = makeBody({
    shape: 'circle', x, y, r: 20,
    mass: 0.8, restitution: 0.35, friction: 0.35, color: '#ffd34d', kind: 'star',
  });
  world.bodies.push(b);
  return b;
}

export function spawnRope(world, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const segs = Math.max(2, Math.min(14, Math.round(len / 26)));
  let prev = null;
  let first = null;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const seg = makeBody({
      shape: 'circle', x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, r: 6,
      mass: 0.25, restitution: 0.1, friction: 0.3, color: '#d8c49a', kind: 'segment',
    });
    world.bodies.push(seg);
    if (prev) addConstraint(world, prev, seg, 26, 0.9);
    if (!first) first = seg;
    prev = seg;
  }
  return first;
}

export function detonate(world, particles, x, y, onShake) {
  const R = 190;
  const POWER = 620;
  for (const b of world.bodies) {
    if (b.static) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const d = Math.hypot(dx, dy);
    if (d > R + 40 || d < 1) continue;
    const f = 1 - d / (R + 40);
    wakeBody(b);
    b.vx += (dx / d) * POWER * f;
    b.vy += (dy / d) * POWER * f - 160 * f;
    b.av += (Math.random() - 0.5) * 6 * f;
  }
  spawnExplosion(particles, x, y);
  playBoom();
  if (onShake) onShake(16);
  return true;
}

// Pointer state machine. Returns an object with handlers; the caller keeps
// `aim` for the renderer and reads `dragging` for the grab spring.
export function makePointer(world, particles, hooks) {
  const state = {
    tool: 'grab',
    down: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    grabbed: null,
    grabOffsetX: 0,
    grabOffsetY: 0,
    ropeStart: null,
    aim: null,
  };

  function onDown(x, y) {
    state.down = true;
    state.startX = x;
    state.startY = y;
    state.lastX = x;
    state.lastY = y;
    const t = state.tool;
    if (t === 'grab') {
      const b = topBodyAt(world, x, y);
      if (b) {
        state.grabbed = b;
        b.grab = true;
        wakeBody(b);
        state.grabOffsetX = b.x - x;
        state.grabOffsetY = b.y - y;
        state.aim = { x1: b.x, y1: b.y, x2: x, y2: y };
      }
    } else if (t === 'rope') {
      state.ropeStart = { x, y };
      state.aim = { x1: x, y1: y, x2: x, y2: y };
    } else if (t === 'bomb') {
      detonate(world, particles, x, y, hooks.shake);
      state.aim = { x1: x, y1: y, x2: x, y2: y };
      setTimeout(() => { if (!state.down) state.aim = null; }, 350);
    }
  }

  function onMove(x, y) {
    state.lastX = x;
    state.lastY = y;
    if (state.grabbed) {
      state.aim = { x1: state.grabbed.x, y1: state.grabbed.y, x2: x, y2: y };
    } else if (state.ropeStart) {
      state.aim = { x1: state.ropeStart.x, y1: state.ropeStart.y, x2: x, y2: y };
    } else if (state.tool === 'bomb' && state.down) {
      state.aim = { x1: x, y1: y, x2: x, y2: y };
    }
  }

  function onUp(x, y) {
    const t = state.tool;
    if (state.grabbed) {
      const b = state.grabbed;
      b.grab = false;
      // Fling: keep the drag velocity.
      b.vx = (x - state.lastX) * 0 + b.vx;
      state.grabbed = null;
      state.aim = null;
    } else if (t === 'ball' && state.down) {
      spawnBall(world, x, y);
      playPop();
    } else if (t === 'box' && state.down) {
      spawnBox(world, x, y);
      playPop();
    } else if (t === 'plank' && state.down) {
      spawnPlank(world, x, y);
      playPop();
    } else if (t === 'star' && state.down) {
      spawnStar(world, x, y);
      playPop();
    } else if (t === 'eraser' && state.down) {
      const b = topBodyAt(world, x, y);
      if (b) { removeBody(world, b); playErase(); }
    } else if (t === 'rope' && state.ropeStart) {
      const len = Math.hypot(x - state.ropeStart.x, y - state.ropeStart.y);
      if (len > 30) spawnRope(world, state.ropeStart.x, state.ropeStart.y, x, y);
      state.ropeStart = null;
      state.aim = null;
    }
    state.down = false;
  }

  // Called every frame while a body is grabbed: spring it toward the pointer.
  function updateGrab(dt) {
    const b = state.grabbed;
    if (!b) return;
    const tx = state.lastX + state.grabOffsetX;
    const ty = state.lastY + state.grabOffsetY;
    const k = 18;
    b.vx = (tx - b.x) * k * dt * 10;
    b.vy = (ty - b.y) * k * dt * 10;
    // Clamp so a fling stays controllable.
    const sp = Math.hypot(b.vx, b.vy);
    const max = 1400;
    if (sp > max) { b.vx *= max / sp; b.vy *= max / sp; }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }

  return { state, onDown, onMove, onUp, updateGrab };
}
