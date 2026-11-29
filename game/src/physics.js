// physics.js — a small 2D rigid-body engine, written for Tumbleworks.
// Circles and oriented boxes, SAT collision, sequential impulses with
// friction and restitution, sleeping bodies, and distance constraints
// (ropes). No dependencies, no network, deterministic per step.

let nextId = 1;

const MAX_SPEED = 1500;
const SLEEP_SPEED = 2.5;
const SLEEP_TIME = 0.7;

function finishBody(b) {
  if (b.static || b.invMass === 0) {
    b.invMass = 0;
    b.invInertia = 0;
    b.mass = Infinity;
  } else {
    b.invMass = 1 / b.mass;
    b.invInertia = b.inertia > 0 ? 1 / b.inertia : 0;
  }
  return b;
}

export function makeCircle(x, y, r, opts = {}) {
  const density = opts.density ?? 0.0012;
  const mass = Math.PI * r * r * density;
  return finishBody({
    id: nextId++, kind: 'circle', x, y, vx: 0, vy: 0, angle: 0, av: 0,
    r, w: 0, h: 0, mass,
    inertia: 0.5 * mass * r * r,
    rest: opts.rest ?? 0.35, fric: opts.fric ?? 0.5,
    color: opts.color ?? '#e05252', mat: opts.mat ?? 'rubber',
    asleep: false, sleep: 0, static: !!opts.static, label: opts.label ?? '',
    rope: !!opts.rope,
  });
}

export function makeBox(x, y, w, h, opts = {}) {
  const density = opts.density ?? 0.0012;
  const mass = w * h * density;
  return finishBody({
    id: nextId++, kind: 'box', x, y, vx: 0, vy: 0, angle: opts.angle ?? 0, av: 0,
    r: 0, w, h, mass,
    inertia: (mass * (w * w + h * h)) / 12,
    rest: opts.rest ?? 0.2, fric: opts.fric ?? 0.6,
    color: opts.color ?? '#c98f4e', mat: opts.mat ?? 'wood',
    asleep: false, sleep: 0, static: !!opts.static, label: opts.label ?? '',
    rope: false,
  });
}

export function createWorld(width, height) {
  const world = {
    width, height,
    bodies: [], constraints: [],
    gravity: { x: 0, y: 1400 },
    wind: 0,
    contacts: [],
    impacts: [],
  };
  const ground = makeBox(width / 2, height - 20, width + 400, 40, {
    static: true, color: '#7a5a34', mat: 'ground', label: 'boundary',
  });
  const leftWall = makeBox(-20, height / 2, 40, height * 2, {
    static: true, color: '#3a4a5e', mat: 'wall', label: 'boundary',
  });
  const rightWall = makeBox(width + 20, height / 2, 40, height * 2, {
    static: true, color: '#3a4a5e', mat: 'wall', label: 'boundary',
  });
  world.bodies.push(ground, leftWall, rightWall);
  return world;
}

export function wakeBody(b) {
  if (b.asleep) { b.asleep = false; b.sleep = 0; }
}

export function addBody(world, body) {
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  const i = world.bodies.indexOf(body);
  if (i >= 0) world.bodies.splice(i, 1);
  world.constraints = world.constraints.filter((c) => c.a !== body && c.b !== body);
}

export function clearDynamic(world) {
  world.bodies = world.bodies.filter((b) => b.static);
  world.constraints = [];
  world.contacts = [];
  world.impacts = [];
}

// A rope: a chain of small beads joined by distance constraints, the first
// bead pinned in place. With pinEnd, the last bead is pinned too (a
// bridge between two ledges). With slack, the rope is longer than the
// span, so it hangs in a gentle catenary instead of a straight line.
// Beads start pre-sagged on a parabola so the rope settles at once.
export function makeRope(world, x1, y1, x2, y2, opts = {}) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  // Few, fat beads: Gauss-Seidel converges slowly on long chains (the
  // sag mode is long-wavelength), so 24 thin beads stretched ~20% and
  // fell with any load. 12 fat beads converge far faster and the ball
  // cannot wedge between them.
  const segments = Math.max(4, Math.min(12, Math.round(dist / 44)));
  const slack = opts.slack || 0;
  const rest = (dist / segments) * (1 + slack);
  // Catenary sag for a rope of length dist*(1+slack) over a span of dist.
  const sag = Math.sqrt(Math.max(0, (3 / 8) * dist * dist * slack));
  const beads = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const bead = makeCircle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + 4 * sag * t * (1 - t), 12, {
      color: '#d8b25c', mat: 'rope', rest: 0.05, fric: 0.4,
      // About a ball's mass, so a ball landing on the rope bounces
      // off the bead instead of shoving it down and falling through.
      density: 0.0033, rope: true,
    });
    if (i === 0 || (opts.pinEnd && i === segments)) {
      bead.invMass = 0;
      bead.invInertia = 0;
      bead.static = true;
    }
    world.bodies.push(bead);
    beads.push(bead);
  }
  for (let i = 0; i < segments; i++) {
    world.constraints.push({ a: beads[i], b: beads[i + 1], rest });
  }
  return beads;
}

// A radial blast: every dynamic body in range gets an outward impulse.
export function explode(world, x, y, radius, power) {
  let hit = 0;
  for (const b of world.bodies) {
    if (b.invMass === 0) continue;
    const dx = b.x - x, dy = b.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius + 60) continue;
    const fall = Math.max(0, 1 - d / (radius + 60));
    const nx = d > 0.01 ? dx / d : 0;
    const ny = d > 0.01 ? dy / d : -1;
    wakeBody(b);
    const impulse = power * fall;
    b.vx += nx * impulse * b.invMass;
    b.vy += ny * impulse * b.invMass;
    b.av += (Math.random() - 0.5) * 6;
    hit++;
  }
  return hit;
}

export function pointInBody(b, x, y) {
  if (b.kind === 'circle') {
    const dx = x - b.x, dy = y - b.y;
    return dx * dx + dy * dy <= b.r * b.r;
  }
  const dx = x - b.x, dy = y - b.y;
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2;
}

// Topmost (last drawn) non-boundary body containing the point.
export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.label === 'boundary') continue;
    if (pointInBody(b, x, y)) return b;
  }
  return null;
}

// ------------------------------------------------------------------ contacts

function boxVerts(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return corners.map(([lx, ly]) => ({ x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c }));
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const rsum = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rsum * rsum) return null;
  const d = Math.sqrt(d2) || 0.0001;
  const nx = dx / d, ny = dy / d;
  return {
    a, b, nx, ny, pen: rsum - d,
    px: a.x + nx * a.r, py: a.y + ny * a.r,
    vn0: 0, rest: 0, jn: 0, jt: 0, first: true,
  };
}

function collideCircleBox(circle, box) {
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const hw = box.w / 2, hh = box.h / 2;
  const qx = Math.max(-hw, Math.min(hw, lx));
  const qy = Math.max(-hh, Math.min(hh, ly));
  const wc = Math.cos(box.angle), ws = Math.sin(box.angle);
  let nx, ny, pen, px, py;
  if (qx === lx && qy === ly) {
    // Circle centre inside the box: push out along the smallest axis.
    const pxPen = hw - Math.abs(lx), pyPen = hh - Math.abs(ly);
    if (pxPen < pyPen) { nx = lx >= 0 ? 1 : -1; ny = 0; pen = pxPen + circle.r; }
    else { nx = 0; ny = ly >= 0 ? 1 : -1; pen = pyPen + circle.r; }
    // Normal must point from the circle (a) to the box (b): flip the
    // box-to-circle direction into world space.
    const wnx = nx * wc - ny * ws, wny = nx * ws + ny * wc;
    nx = -wnx; ny = -wny;
    px = circle.x; py = circle.y;
  } else {
    const ddx = lx - qx, ddy = ly - qy;
    const d = Math.hypot(ddx, ddy);
    if (d >= circle.r) return null;
    // (ddx, ddy) points from the box to the circle: flip for a-to-b.
    const lnx = -ddx / d, lny = -ddy / d;
    nx = lnx * wc - lny * ws;
    ny = lnx * ws + lny * wc;
    pen = circle.r - d;
    px = box.x + (qx * wc - qy * ws);
    py = box.y + (qx * ws + qy * wc);
  }
  return {
    a: circle, b: box, nx, ny, pen, px, py,
    vn0: 0, rest: 0, jn: 0, jt: 0, first: true,
  };
}

function projectVerts(verts, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const v of verts) {
    const p = v.x * ax + v.y * ay;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

function pointInBoxLocal(px, py, box) {
  const dx = px - box.x, dy = py - box.y;
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= box.w / 2 + 0.5 && Math.abs(ly) <= box.h / 2 + 0.5;
}

function segIntersect(p1, p2, p3, p4) {
  const d1x = p2.x - p1.x, d1y = p2.y - p1.y;
  const d2x = p4.x - p3.x, d2y = p4.y - p3.y;
  const denom = d1x * d2y - d1y * d2x;
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((p3.x - p1.x) * d2y - (p3.y - p1.y) * d2x) / denom;
  const u = ((p3.x - p1.x) * d1y - (p3.y - p1.y) * d1x) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: p1.x + t * d1x, y: p1.y + t * d1y };
}

// Box-box collision: SAT for the normal and penetration, then real
// contact points — the vertices of each box inside the other, or the
// edge crossings when the boxes cross like an X. One contact per point:
// a flat box on the ground gets two, which is what keeps stacks stable.
// (A midpoint of the two deepest vertices is wrong here: against a much
// larger box it lands far from the overlap and the lever arm spins the
// small box out of control.)
function collideBoxBox(a, b) {
  const va = boxVerts(a), vb = boxVerts(b);
  const axes = [
    [Math.cos(a.angle), Math.sin(a.angle)],
    [-Math.sin(a.angle), Math.cos(a.angle)],
    [Math.cos(b.angle), Math.sin(b.angle)],
    [-Math.sin(b.angle), Math.cos(b.angle)],
  ];
  let bestPen = Infinity, bestNx = 0, bestNy = 0;
  for (const [ax, ay] of axes) {
    const pa = projectVerts(va, ax, ay);
    const pb = projectVerts(vb, ax, ay);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return [];
    if (overlap < bestPen) {
      bestPen = overlap;
      const sign = (b.x - a.x) * ax + (b.y - a.y) * ay >= 0 ? 1 : -1;
      bestNx = ax * sign; bestNy = ay * sign;
    }
  }
  const pts = [];
  const addPt = (p) => {
    for (const q of pts) if (Math.hypot(q.x - p.x, q.y - p.y) < 2) return;
    pts.push({ x: p.x, y: p.y });
  };
  for (const v of va) if (pointInBoxLocal(v.x, v.y, b)) addPt(v);
  for (const v of vb) if (pointInBoxLocal(v.x, v.y, a)) addPt(v);
  if (pts.length === 0) {
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const p = segIntersect(va[i], va[(i + 1) % 4], vb[j], vb[(j + 1) % 4]);
        if (p) addPt(p);
      }
    }
  }
  if (pts.length === 0) {
    pts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  // Keep at most two points: the farthest apart along the tangent.
  let chosen = pts;
  if (pts.length > 2) {
    const tx = -bestNy, ty = bestNx;
    let minP = pts[0], maxP = pts[0], minD = Infinity, maxD = -Infinity;
    for (const p of pts) {
      const d = p.x * tx + p.y * ty;
      if (d < minD) { minD = d; minP = p; }
      if (d > maxD) { maxD = d; maxP = p; }
    }
    chosen = minP === maxP ? [minP] : [minP, maxP];
  }
  return chosen.map((p) => ({
    a, b, nx: bestNx, ny: bestNy, pen: bestPen, px: p.x, py: p.y,
    vn0: 0, rest: 0, jn: 0, jt: 0, first: true,
  }));
}

function collide(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') {
    const m = collideCircleCircle(a, b);
    return m ? [m] : [];
  }
  if (a.kind === 'circle' && b.kind === 'box') {
    const m = collideCircleBox(a, b);
    return m ? [m] : [];
  }
  if (a.kind === 'box' && b.kind === 'circle') {
    const m = collideCircleBox(b, a);
    if (!m) return [];
    // Swap so a stays the box: the normal must point from a to b.
    return [{
      a, b, nx: -m.nx, ny: -m.ny, pen: m.pen, px: m.px, py: m.py,
      vn0: 0, rest: 0, jn: 0, jt: 0, first: true,
    }];
  }
  return collideBoxBox(a, b);
}

// ------------------------------------------------------------------ solver

function rotVel(b, px, py) {
  const rx = px - b.x, ry = py - b.y;
  return { x: b.vx - b.av * ry, y: b.vy + b.av * rx };
}

function applyImpulse(b, jx, jy, px, py) {
  if (b.invMass === 0) return;
  b.vx += jx * b.invMass;
  b.vy += jy * b.invMass;
  const rx = px - b.x, ry = py - b.y;
  b.av += b.invInertia * (rx * jy - ry * jx);
}

function effMass(a, b, px, py, nx, ny) {
  const rax = px - a.x, ray = py - a.y;
  const rbx = px - b.x, rby = py - b.y;
  const ca = rax * ny - ray * nx;
  const cb = rbx * ny - rby * nx;
  return a.invMass + b.invMass + a.invInertia * ca * ca + b.invInertia * cb * cb;
}

function solveContact(c) {
  const { a, b } = c;
  const va = rotVel(a, c.px, c.py);
  const vb = rotVel(b, c.px, c.py);
  const rvx = vb.x - va.x, rvy = vb.y - va.y;
  const vn = rvx * c.nx + rvy * c.ny;
  const em = effMass(a, b, c.px, c.py, c.nx, c.ny);
  if (em === 0) return;
  let bias = 0;
  // Restitution targets the impact speed (vn0) on EVERY iteration: the
  // accumulated normal impulse is clamped at zero, so a bias applied
  // only on the first pass would be undone by the later passes.
  const e = Math.max(a.rest, b.rest);
  if (c.vn0 < -40) bias = -e * c.vn0;
  let jn = -(vn - bias) / em;
  const jnOld = c.jn;
  c.jn = Math.max(0, jnOld + jn);
  jn = c.jn - jnOld;
  applyImpulse(a, -jn * c.nx, -jn * c.ny, c.px, c.py);
  applyImpulse(b, jn * c.nx, jn * c.ny, c.px, c.py);
  // Friction, clamped by the accumulated normal impulse.
  const tx = -c.ny, ty = c.nx;
  const va2 = rotVel(a, c.px, c.py);
  const vb2 = rotVel(b, c.px, c.py);
  const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
  const mu = Math.sqrt(a.fric * b.fric);
  let jt = -vt / em;
  const jtOld = c.jt;
  const maxF = mu * c.jn;
  c.jt = Math.max(-maxF, Math.min(maxF, jtOld + jt));
  jt = c.jt - jtOld;
  applyImpulse(a, -jt * tx, -jt * ty, c.px, c.py);
  applyImpulse(b, jt * tx, jt * ty, c.px, c.py);
  c.first = false;
}

function correctPosition(c) {
  const slop = 0.5, percent = 0.8;
  const corr = Math.max(c.pen - slop, 0) * percent;
  const totalInv = c.a.invMass + c.b.invMass;
  if (totalInv === 0 || corr <= 0) return;
  const pushA = corr * (c.a.invMass / totalInv);
  const pushB = corr * (c.b.invMass / totalInv);
  c.a.x -= c.nx * pushA;
  c.a.y -= c.ny * pushA;
  c.b.x += c.nx * pushB;
  c.b.y += c.ny * pushB;
}

function solveConstraints(world) {
  // Gauss-Seidel: tension crosses one segment per pass, and the sag mode
  // is a long-wavelength error that converges slowly, so a rope needs
  // many passes or it stretches ~20% under its own weight.
  for (let it = 0; it < 40; it++) {
    for (const con of world.constraints) {
      const a = con.a, b = con.b;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      const diff = (d - con.rest) / d;
      const w = a.invMass + b.invMass;
      if (w === 0) continue;
      const fa = a.invMass / w, fb = b.invMass / w;
      a.x += dx * diff * fa;
      a.y += dy * diff * fa;
      b.x -= dx * diff * fb;
      b.y -= dy * diff * fb;
    }
  }
  // Velocity pass: kill the relative velocity along each constraint. A
  // position-only pass lets a loaded rope sag forever — gravity keeps
  // adding downward speed that the position fix never removes — so the
  // rope holds its shape under load instead.
  for (const con of world.constraints) {
    const a = con.a, b = con.b;
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 0.0001;
    const nx = dx / d, ny = dy / d;
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    const w = a.invMass + b.invMass;
    if (w === 0) continue;
    const j = -vn / w;
    a.vx -= j * nx * a.invMass;
    a.vy -= j * ny * a.invMass;
    b.vx += j * nx * b.invMass;
    b.vy += j * ny * b.invMass;
  }
}

function detectContacts(world) {
  const contacts = [];
  const bodies = world.bodies;
  // Pairs joined by a constraint never collide (rope beads).
  const linked = new Set();
  for (const con of world.constraints) {
    linked.add(`${con.a.id}:${con.b.id}`);
    linked.add(`${con.b.id}:${con.a.id}`);
  }
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      if (a.invMass === 0 && b.invMass === 0) continue;
      if (a.asleep && b.asleep) continue;
      if (linked.has(`${a.id}:${b.id}`)) continue;
      const ms = collide(a, b);
      for (const m of ms) {
        // A hard hit wakes a sleeping body.
        const va = rotVel(a, m.px, m.py);
        const vb = rotVel(b, m.px, m.py);
        m.vn0 = (vb.x - va.x) * m.nx + (vb.y - va.y) * m.ny;
        m.rest = Math.max(a.rest, b.rest);
        if (m.vn0 < -30) {
          if (a.asleep) wakeBody(a);
          if (b.asleep) wakeBody(b);
        }
        if (m.vn0 < -90 && !a.rope && !b.rope) {
          world.impacts.push({ x: m.px, y: m.py, strength: Math.min(1, -m.vn0 / 600) });
        }
        contacts.push(m);
      }
    }
  }
  return contacts;
}

function updateSleep(world, dt) {
  for (const b of world.bodies) {
    if (b.invMass === 0 || b.asleep) continue;
    const sp2 = b.vx * b.vx + b.vy * b.vy;
    if (sp2 < SLEEP_SPEED * SLEEP_SPEED && Math.abs(b.av) < 0.04) {
      b.sleep += dt;
      if (b.sleep > SLEEP_TIME) {
        b.asleep = true;
        b.vx = 0; b.vy = 0; b.av = 0;
      }
    } else {
      b.sleep = 0;
    }
  }
}

// One fixed physics step.
export function stepWorld(world, dt) {
  const g = world.gravity;
  for (const b of world.bodies) {
    if (b.invMass === 0 || b.asleep) continue;
    b.vx += (g.x + world.wind) * dt;
    b.vy += g.y * dt;
    const sp2 = b.vx * b.vx + b.vy * b.vy;
    if (sp2 > MAX_SPEED * MAX_SPEED) {
      const s = MAX_SPEED / Math.sqrt(sp2);
      b.vx *= s; b.vy *= s;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.av * dt;
    b.vx *= 0.9995;
    b.vy *= 0.9995;
    b.av *= 0.995;
  }
  solveConstraints(world);
  const contacts = detectContacts(world);
  world.contacts = contacts;
  for (let it = 0; it < 8; it++) {
    for (const c of contacts) solveContact(c);
  }
  for (const c of contacts) correctPosition(c);
  // A second constraint pass keeps ropes taut after the contacts moved
  // their beads.
  solveConstraints(world);
  updateSleep(world, dt);
  // Drop anything that escaped the arena.
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.y > world.height + 400 || b.x < -600 || b.x > world.width + 600) {
      removeBody(world, b);
    }
  }
}

// Topmost point of a body (for the tower-height meter).
export function bodyTopY(b) {
  if (b.kind === 'circle') return b.y - b.r;
  let top = Infinity;
  for (const v of boxVerts(b)) if (v.y < top) top = v.y;
  return top;
}
