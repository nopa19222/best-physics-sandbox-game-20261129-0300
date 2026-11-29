// Tumbleworks particles: explosion debris, sparks, smoke puffs, dust and
// floating score text. Pure canvas drawing, no assets.
export function makeParticles() {
  return [];
}

export function spawnExplosion(particles, x, y) {
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 120 + Math.random() * 420;
    particles.push({
      kind: 'spark',
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 120,
      life: 0.4 + Math.random() * 0.5,
      max: 0.9,
      size: 2 + Math.random() * 3,
      color: ['#ffd34d', '#ff9a3c', '#ff5d3c', '#fff3b0'][i % 4],
    });
  }
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 160;
    particles.push({
      kind: 'smoke',
      x: x + Math.cos(a) * 10,
      y: y + Math.sin(a) * 10,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 40,
      life: 0.8 + Math.random() * 0.7,
      max: 1.5,
      size: 8 + Math.random() * 14,
      color: '#8a8378',
    });
  }
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 200 + Math.random() * 380;
    particles.push({
      kind: 'debris',
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 160,
      life: 0.5 + Math.random() * 0.4,
      max: 0.9,
      size: 3 + Math.random() * 4,
      color: '#6b4a2a',
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 12,
    });
  }
}

export function spawnThudDust(particles, x, y, strength) {
  const n = Math.min(8, 2 + Math.floor(strength / 60));
  for (let i = 0; i < n; i++) {
    particles.push({
      kind: 'dust',
      x: x + (Math.random() - 0.5) * 24,
      y,
      vx: (Math.random() - 0.5) * 90,
      vy: -20 - Math.random() * 50,
      life: 0.3 + Math.random() * 0.3,
      max: 0.6,
      size: 3 + Math.random() * 5,
      color: '#b8a888',
    });
  }
}

export function spawnScoreText(particles, x, y, text) {
  particles.push({
    kind: 'text',
    x, y,
    vx: 0,
    vy: -46,
    life: 1.4,
    max: 1.4,
    size: 26,
    color: '#ffd34d',
    text,
  });
}

export function spawnRingSparkle(particles, x, y) {
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    particles.push({
      kind: 'spark',
      x: x + Math.cos(a) * 34,
      y: y + Math.sin(a) * 34,
      vx: Math.cos(a) * 70,
      vy: Math.sin(a) * 70,
      life: 0.5 + Math.random() * 0.3,
      max: 0.8,
      size: 2 + Math.random() * 2,
      color: '#ffe98a',
    });
  }
}

export function updateParticles(particles, dt, gravityY) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    if (p.kind === 'spark' || p.kind === 'debris' || p.kind === 'dust') {
      p.vy += gravityY * 0.35 * dt;
      p.vx *= 0.985;
    }
    if (p.kind === 'smoke') { p.vy -= 30 * dt; p.vx *= 0.98; p.size += 14 * dt; }
    if (p.kind === 'debris') p.rot += p.vr * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const t = Math.max(0, p.life / p.max);
    if (p.kind === 'text') {
      ctx.globalAlpha = Math.min(1, t * 1.6);
      ctx.fillStyle = p.color;
      ctx.font = `bold ${p.size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(60,30,0,0.8)';
      ctx.lineWidth = 4;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillText(p.text, p.x, p.y);
      ctx.globalAlpha = 1;
      continue;
    }
    if (p.kind === 'smoke' || p.kind === 'dust') {
      ctx.globalAlpha = t * 0.45;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }
    if (p.kind === 'debris') {
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      ctx.restore();
      ctx.globalAlpha = 1;
      continue;
    }
    ctx.globalAlpha = Math.min(1, t * 1.5);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + t * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
