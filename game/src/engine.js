// Tumbleworks physics engine: circles + oriented boxes, SAT collision,
// sequential impulses with friction and restitution, sleeping bodies,
// distance constraints (ropes / chains). No external library.
let nextBodyId = 1;

export function makeBody(opts) {
  const b = {
    id: nextBodyId++,
    shape: opts.shape || 'circle', // 'circle' | 'box'
    x: opts.x || 0,
    y: opts.y || 0,
    vx: 0,
    vy: 0,
    angle: opts.angle || 0,
    av: 0, // angular velocity
    r: opts.r || 0, // circle radius
    hx: opts.hx || 0, // box half width
    hy: opts.hy || 0, // box half height
    mass: opts.mass || 1,
    restitution: opts.restitution ?? 0.25,
    friction: opts.friction ?? 0.45,
    static: !!opts.static,
    kind: opts.kind || 'block', // block | ball | plank | star | segment | floor | wall
    color: opts.color || '#c98f4e',
    sleeping: false,
    sleepTimer: 0,
    grab: false,
  };
  if (b.shape === 'circle') {
    b.inertia = 0.5 * b.mass * b.r * b.r;
  } else {
    b.inertia = (b.mass * (4 * b.hx * b.hx + 4 * b.hy * b.hy)) / 12;
  }
  b.invMass = b.static ? 0 : 1 / b.mass;
  b.invInertia = b.static ? 0 : 1 / b.inertia;
  return b;
}

export function bodyCorners(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const pts = [];
  for (const [lx, ly] of [[-b.hx, -b.hy], [b.hx, -b.hy], [b.hx, b.hy], [-b.hx, b.hy]]) {
    pts.push({ x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c });
  }
  return pts;
}

export function bodyAxes(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}

function projectBox(corners, ax) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const d = p.x * ax.x + p.y * ax.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function closestPointOnBox(b, px, py) {
  const c = Math.cos(-b.angle);
  const s = Math.sin(-b.angle);
  const dx = px - b.x;
  const dy = py - b.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const cx = Math.max(-b.hx, Math.min(b.hx, lx));
  const cy = Math.max(-b.hy, Math.min(b.hy, ly));
  const wc = Math.cos(b.angle);
  const ws = Math.sin(b.angle);
  return { x: b.x + cx * wc - cy * ws, y: b.y + cx * ws + cy * wc, lx, ly };
}

// Returns a contact {nx, ny, pen, px, py} or null. Normal points from A to B.
export function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') {
    const m = collideCircleBox(a, b);
    if (m) { m.nx = -m.nx; m.ny = -m.ny; }
    return m;
  }
  if (a.shape === 'box' && b.shape === 'circle') return collideCircleBox(b, a);
  return collideBoxBox(a, b);
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const pen = a.r + b.r - dist;
  if (pen <= 0) return null;
  if (dist < 1e-6) return { nx: 1, ny: 0, pen, px: a.x + a.r, py: a.y };
  return { nx: dx / dist, ny: dy / dist, pen, px: a.x + (dx / dist) * a.r, py: a.y + (dy / dist) * a.r };
}

function collideCircleBox(circle, box) {
  const cp = closestPointOnBox(box, circle.x, circle.y);
  const dx = circle.x - cp.x;
  const dy = circle.y - cp.y;
  const dist = Math.hypot(dx, dy);
  if (dist > circle.r) return null;
  if (dist > 1e-6) {
    return { nx: dx / dist, ny: dy / dist, pen: circle.r - dist, px: cp.x, py: cp.y };
  }
  // Circle centre inside the box: push out along the shallowest axis.
  const px = Math.min(box.hx - Math.abs(cp.lx), box.hy - Math.abs(cp.ly));
  const axes = bodyAxes(box);
  const axis = (box.hx - Math.abs(cp.lx)) < (box.hy - Math.abs(cp.ly)) ? axes[0] : axes[1];
  const sign = (axis === axes[0] ? cp.lx : cp.ly) >= 0 ? 1 : -1;
  return { nx: axis.x * sign, ny: axis.y * sign, pen: circle.r + px, px: circle.x, py: circle.y };
}

function collideBoxBox(a, b) {
  const ca = bodyCorners(a);
  const cb = bodyCorners(b);
  const axes = [...bodyAxes(a), ...bodyAxes(b)];
  let bestOverlap = Infinity;
  let bestAxis = null;
  for (const ax of axes) {
    const pa = projectBox(ca, ax);
    const pb = projectBox(cb, ax);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < bestOverlap) { bestOverlap = overlap; bestAxis = ax; }
  }
  // Orient the axis from A to B.
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (bestAxis.x * dx + bestAxis.y * dy < 0) bestAxis = { x: -bestAxis.x, y: -bestAxis.y };
  const pa = projectBox(ca, bestAxis);
  const pb = projectBox(cb, bestAxis);
  // Up to two contact points: the deepest penetrating corners on each side.
  // Two points per pair is what keeps flat stacks from rocking over.
  const contacts = [];
  for (const p of cb) {
    if (pointInBox(p, a)) {
      contacts.push({ px: p.x, py: p.y, pen: pa.max - (p.x * bestAxis.x + p.y * bestAxis.y) });
    }
  }
  for (const p of ca) {
    if (pointInBox(p, b)) {
      contacts.push({ px: p.x, py: p.y, pen: (p.x * bestAxis.x + p.y * bestAxis.y) - pb.min });
    }
  }
  contacts.sort((c1, c2) => c2.pen - c1.pen);
  const kept = contacts.filter((c) => c.pen > 0).slice(0, 2);
  if (kept.length === 0) {
    kept.push({ px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, pen: bestOverlap });
  }
  const m = { nx: bestAxis.x, ny: bestAxis.y, pen: bestOverlap, px: kept[0].px, py: kept[0].py, contacts: kept };
  return m;
}

function pointInBox(p, b) {
  const c = Math.cos(-b.angle);
  const s = Math.sin(-b.angle);
  const dx = p.x - b.x;
  const dy = p.y - b.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= b.hx + 0.5 && Math.abs(ly) <= b.hy + 0.5;
}

function applyImpulse(body, jx, jy, px, py) {
  if (body.invMass === 0) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.av += body.invInertia * (rx * jy - ry * jx);
}

function velocityAt(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.av * ry, y: body.vy + body.av * rx };
}

function resolveContact(a, b, m) {
  const va = velocityAt(a, m.px, m.py);
  const vb = velocityAt(b, m.px, m.py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const vn = rvx * m.nx + rvy * m.ny;
  const rax = m.px - a.x;
  const ray = m.py - a.y;
  const rbx = m.px - b.x;
  const rby = m.py - b.y;
  const raCross = rax * m.ny - ray * m.nx;
  const rbCross = rbx * m.ny - rby * m.nx;
  const massSum = a.invMass + b.invMass + raCross * raCross * a.invInertia + rbCross * rbCross * b.invInertia;
  if (massSum === 0) return;
  const restitution = Math.min(a.restitution, b.restitution);
  // Positional correction (Baumgarte-lite, split by inverse mass).
  const percent = 0.4;
  const slop = 0.5;
  const corr = (Math.max(m.pen - slop, 0) / (a.invMass + b.invMass || 1)) * percent;
  a.x -= m.nx * corr * a.invMass;
  a.y -= m.ny * corr * a.invMass;
  b.x += m.nx * corr * b.invMass;
  b.y += m.ny * corr * b.invMass;
  if (vn >= 0) return;
  const j = (-(1 + restitution) * vn) / massSum;
  const jx = j * m.nx;
  const jy = j * m.ny;
  applyImpulse(a, -jx, -jy, m.px, m.py);
  applyImpulse(b, jx, jy, m.px, m.py);
  // Friction (Coulomb, tangent impulse clamped by mu * |j|).
  const tx = -m.ny;
  const ty = m.nx;
  const va2 = velocityAt(a, m.px, m.py);
  const vb2 = velocityAt(b, m.px, m.py);
  const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
  const mu = Math.sqrt(a.friction * b.friction);
  const jt = Math.max(-mu * Math.abs(j), Math.min(mu * Math.abs(j), -vt / massSum));
  applyImpulse(a, -jt * tx, -jt * ty, m.px, m.py);
  applyImpulse(b, jt * tx, jt * ty, m.px, m.py);
}

export function makeWorld(width, height) {
  return {
    width,
    height,
    gravity: { x: 0, y: 980 },
    wind: 0,
    bodies: [],
    constraints: [], // {a, b, rest, stiffness}
    time: 0,
  };
}

export function addConstraint(world, a, b, rest, stiffness) {
  const c = { a, b, rest: rest ?? Math.hypot(b.x - a.x, b.y - a.y), stiffness: stiffness ?? 1 };
  world.constraints.push(c);
  return c;
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.constraints = world.constraints.filter((c) => c.a !== body && c.b !== body);
}

export function wakeBody(b) {
  b.sleeping = false;
  b.sleepTimer = 0;
}

export function stepWorld(world, dt, onImpact) {
  const bodies = world.bodies;
  for (const b of bodies) {
    if (b.static || b.sleeping || b.grab) continue;
    b.vy += world.gravity.y * dt;
    b.vx += (world.gravity.x + world.wind) * dt;
    // Mild air drag so chaos settles.
    b.vx *= 0.999;
    b.vy *= 0.9995;
    b.av *= 0.995;
  }
  for (const b of bodies) {
    if (b.static || b.sleeping || b.grab) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.av * dt;
  }
  // Distance constraints, a few relaxation passes.
  for (let iter = 0; iter < 3; iter++) {
    for (const c of world.constraints) {
      const a = c.a;
      const b = c.b;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1e-6;
      const diff = (dist - c.rest) / dist;
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const k = c.stiffness * 0.5;
      a.x += dx * diff * k * (a.invMass / wSum);
      a.y += dy * diff * k * (a.invMass / wSum);
      b.x -= dx * diff * k * (b.invMass / wSum);
      b.y -= dy * diff * k * (b.invMass / wSum);
    }
  }
  // Collisions, three impulse passes for stability.
  const impacts = [];
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        if (a.invMass === 0 && b.invMass === 0) continue;
        if (a.sleeping && b.sleeping) continue;
        const m = collide(a, b);
        if (!m) continue;
        if (a.sleeping) wakeBody(a);
        if (b.sleeping) wakeBody(b);
        const points = m.contacts || [m];
        for (const c of points) {
          resolveContact(a, b, { nx: m.nx, ny: m.ny, pen: c.pen, px: c.px, py: c.py });
        }
        if (pass === 0 && onImpact) {
          const va = velocityAt(a, m.px, m.py);
          const vb = velocityAt(b, m.px, m.py);
          const speed = Math.hypot(vb.x - va.x, vb.y - va.y);
          if (speed > 90) impacts.push({ speed, x: m.px, y: m.py });
        }
      }
    }
  }
  if (onImpact) for (const imp of impacts) onImpact(imp);
  // Sleeping: slow bodies rest; a sleeping body skips integration next step.
  for (const b of bodies) {
    if (b.static || b.grab) continue;
    const speed = Math.hypot(b.vx, b.vy) + Math.abs(b.av) * 20;
    if (speed < 12) {
      b.sleepTimer += dt;
      if (b.sleepTimer > 0.6) { b.sleeping = true; b.vx = 0; b.vy = 0; b.av = 0; }
    } else {
      b.sleepTimer = 0;
      b.sleeping = false;
    }
  }
  world.time += dt;
}

export function pointHitsBody(b, px, py) {
  if (b.shape === 'circle') return Math.hypot(px - b.x, py - b.y) <= b.r + 2;
  return pointInBox({ x: px, y: py }, b);
}

export function topBodyAt(world, px, py) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.static || b.kind === 'floor' || b.kind === 'wall') continue;
    if (pointHitsBody(b, px, py)) return b;
  }
  return null;
}
