// Tumbleworks scenes: the default workshop layout and the four staged
// screenshot scenes. All layouts are fixed numbers, so a screenshot run is
// reproducible from the same ?shot= value.
import { makeBody, addConstraint } from './engine.js';
import { spawnBall, spawnBox, spawnPlank, spawnStar, spawnRope } from './tools.js';

export function addBounds(world, W, H, floorY) {
  const floor = makeBody({ shape: 'box', x: W / 2, y: floorY + 40, hx: W / 2 + 200, hy: 40, static: true, kind: 'floor', color: '#7a5230' });
  const left = makeBody({ shape: 'box', x: -40, y: H / 2, hx: 40, hy: H, static: true, kind: 'wall' });
  const right = makeBody({ shape: 'box', x: W + 40, y: H / 2, hx: 40, hy: H, static: true, kind: 'wall' });
  const ceiling = makeBody({ shape: 'box', x: W / 2, y: -120, hx: W / 2 + 200, hy: 40, static: true, kind: 'wall' });
  world.bodies.push(floor, left, right, ceiling);
  return floor;
}

function woodBox(world, x, y, w, angle) {
  const b = makeBody({
    shape: 'box', x, y, hx: w / 2, hy: w / 2, angle: angle || 0,
    mass: 1.4, restitution: 0.15, friction: 0.6, color: '#c98f4e', kind: 'block',
  });
  world.bodies.push(b);
  return b;
}

function woodPlank(world, x, y, angle) {
  const b = makeBody({
    shape: 'box', x, y, hx: 70, hy: 9, angle: angle || 0,
    mass: 2, restitution: 0.1, friction: 0.7, color: '#a06a30', kind: 'plank',
  });
  world.bodies.push(b);
  return b;
}

function ball(world, x, y, r, color) {
  const b = makeBody({
    shape: 'circle', x, y, r, mass: 1, restitution: 0.45, friction: 0.4,
    color: color || '#e2574c', kind: 'ball',
  });
  world.bodies.push(b);
  return b;
}

export function buildDefaultScene(world, W, H, floorY) {
  // A starter tower on the left, a plank ramp in the middle, a ball pit right.
  woodBox(world, 180, floorY - 18, 36);
  woodBox(world, 180, floorY - 54, 36);
  woodBox(world, 180, floorY - 90, 36);
  woodPlank(world, 180, floorY - 116, 0.06);
  woodBox(world, 150, floorY - 150, 30, 0.12);
  woodBox(world, 212, floorY - 150, 30, -0.1);
  woodPlank(world, 430, floorY - 60, -0.28);
  woodBox(world, 340, floorY - 18, 36);
  ball(world, 620, floorY - 20, 22, '#e2574c');
  ball(world, 660, floorY - 20, 18, '#4c8de2');
  ball(world, 640, floorY - 56, 20, '#58b368');
  ball(world, 700, floorY - 18, 16, '#e2a63d');
  spawnStar(world, 950, 180);
  // A rope swing hanging from the top, clear of the goal ring.
  spawnRope(world, 1190, 90, 1190, 240);
}

export function buildShotScene(world, W, H, floorY, shot) {
  if (shot === 'tower') {
    // A tall stack, already leaning and mid-collapse: tilted boxes, a ball
    // smashing in from the side, planks sliding off.
    const cx = 560;
    for (let row = 0; row < 7; row++) {
      const y = floorY - 18 - row * 37;
      woodBox(world, cx - 4 + row * 2, y, 36, row >= 5 ? 0.22 : 0.02 * row);
      if (row % 2 === 0) woodBox(world, cx + 44, y, 30, 0.35);
    }
    woodPlank(world, cx, floorY - 18 - 7 * 37, 0.3);
    woodBox(world, cx + 30, floorY - 18 - 8 * 37, 30, 0.5);
    ball(world, 330, floorY - 220, 24, '#e2574c').vx = 420;
    ball(world, 300, floorY - 120, 20, '#4c8de2').vx = 380;
    woodBox(world, 760, floorY - 18, 36, 0.4);
    woodBox(world, 800, floorY - 50, 30, 0.7);
    return;
  }
  if (shot === 'bridge') {
    // Three pillars of equal height (120 px boxes stacked 120 apart, no
    // overlap); two flat planks span pillar to pillar, each end supported,
    // balls resting on top.
    woodBox(world, 330, floorY - 60, 120, 0);
    woodBox(world, 330, floorY - 180, 120, 0);
    woodBox(world, 610, floorY - 60, 120, 0);
    woodBox(world, 610, floorY - 180, 120, 0);
    woodBox(world, 890, floorY - 60, 120, 0);
    woodBox(world, 890, floorY - 180, 120, 0);
    const longPlank = (x, y) => {
      const p = makeBody({
        shape: 'box', x, y, hx: 140, hy: 9, angle: 0,
        mass: 2, restitution: 0.1, friction: 0.7, color: '#a06a30', kind: 'plank',
      });
      world.bodies.push(p);
      return p;
    };
    longPlank(470, floorY - 249);
    longPlank(750, floorY - 249);
    ball(world, 470, floorY - 280, 22, '#e2574c');
    ball(world, 610, floorY - 280, 20, '#4c8de2');
    ball(world, 750, floorY - 280, 22, '#58b368');
    ball(world, 610, floorY - 325, 16, '#e2a63d');
    ball(world, 240, floorY - 20, 20, '#9b6dd6');
    return;
  }
  if (shot === 'explosion') {
    // Aftermath: a crater of scattered planks and boxes, smoke still rising
    // is drawn by the particles the main loop spawns for this shot.
    woodBox(world, 560, floorY - 18, 36, 0.5);
    woodBox(world, 640, floorY - 16, 30, -0.8);
    woodPlank(world, 470, floorY - 12, 0.9);
    woodPlank(world, 700, floorY - 10, -0.6);
    woodBox(world, 420, floorY - 40, 30, 1.1);
    ball(world, 380, floorY - 20, 20, '#e2574c');
    ball(world, 760, floorY - 22, 22, '#4c8de2');
    ball(world, 820, floorY - 18, 16, '#58b368');
    woodBox(world, 250, floorY - 18, 36, 0.3);
    woodBox(world, 950, floorY - 18, 36, -0.4);
    spawnStar(world, 1020, floorY - 100);
    return;
  }
  if (shot === 'goal') {
    // A staircase of box stacks with planks laid across them, the gold star
    // rolling down toward the ring. Each plank rests on two stack tops, so
    // the ramp holds while the star rolls.
    // A staircase of wide box stacks with planks laid across them, the gold
    // star rolling down toward the ring. Wide, heavy steps keep the ramp
    // standing while the star rolls over it.
    const stepBox = (x, y) => {
      const b = makeBody({
        shape: 'box', x, y, hx: 32, hy: 18,
        mass: 2, restitution: 0.1, friction: 0.85, color: '#c98f4e', kind: 'block',
      });
      world.bodies.push(b);
      return b;
    };
    // Two boxes side by side per layer: a 128 px wide step that cannot tip.
    const stack = (x, n) => {
      for (let i = 0; i < n; i++) {
        stepBox(x - 32, floorY - 18 - i * 36);
        stepBox(x + 32, floorY - 18 - i * 36);
      }
    };
    stack(280, 4);
    stack(430, 3);
    stack(580, 2);
    stack(730, 1);
    const rampPlank = (x, y) => {
      const p = makeBody({
        shape: 'box', x, y, hx: 80, hy: 9, angle: 0.235,
        mass: 1.2, restitution: 0.1, friction: 0.8, color: '#a06a30', kind: 'plank',
      });
      world.bodies.push(p);
      return p;
    };
    rampPlank(355, 514);
    rampPlank(505, 550);
    rampPlank(655, 586);
    const star = spawnStar(world, 310, 460);
    star.vx = 70;
    star.vy = -10;
    ball(world, 180, floorY - 20, 20, '#e2574c');
    ball(world, 980, floorY - 20, 18, '#4c8de2');
    return;
  }
  buildDefaultScene(world, W, H, floorY);
}

export { spawnBall, spawnBox, spawnPlank, spawnStar, spawnRope };
