// Tumbleworks renderer: workshop grid, wooden floor, bodies, ropes, the
// glowing goal ring, the gold star, and the HUD meters. Canvas 2D only.
import { bodyCorners } from './engine.js';
import { drawParticles } from './particles.js';

const WOOD = ['#c98f4e', '#b57a3a', '#d9a55f', '#a06a30', '#e0b070'];

export function drawScene(ctx, state) {
  const { world, W, H, floorY, ring, shake, flash, particles, aim, hoverTool } = state;
  ctx.save();
  if (shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  drawBackground(ctx, W, H, floorY);
  drawRing(ctx, ring, world.time);
  drawConstraints(ctx, world);
  drawBodies(ctx, world);
  drawParticles(ctx, particles);
  if (aim) drawAim(ctx, aim, hoverTool);
  drawFloor(ctx, W, H, floorY);
  ctx.restore();
  if (flash > 0.01) {
    ctx.fillStyle = `rgba(255, 240, 200, ${Math.min(0.55, flash)})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawBackground(ctx, W, H, floorY) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2b2620');
  g.addColorStop(0.75, '#3a3128');
  g.addColorStop(1, '#241f19');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Workshop grid.
  ctx.strokeStyle = 'rgba(255, 235, 200, 0.055)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 40) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, floorY); }
  for (let y = 0; y <= floorY; y += 40) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
  ctx.stroke();
  // Pegboard dots along the top strip.
  ctx.fillStyle = 'rgba(255, 235, 200, 0.10)';
  for (let x = 24; x < W; x += 48) {
    for (let y = 16; y < 64; y += 24) {
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Faint chalk title on the wall.
  ctx.fillStyle = 'rgba(255, 235, 200, 0.16)';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TUMBLEWORKS  ·  physics workshop', 24, 96);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 235, 200, 0.10)';
  ctx.fillText('build it · break it · ring the star', 24, 118);
}

function drawFloor(ctx, W, H, floorY) {
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, floorY, W, H - floorY);
  ctx.fillStyle = '#8f6238';
  ctx.fillRect(0, floorY, W, 10);
  // Plank seams.
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 30; x < W; x += 110) { ctx.moveTo(x, floorY + 10); ctx.lineTo(x, H); }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, floorY, W, 2);
}

function drawRing(ctx, ring, time) {
  const pulse = 1 + Math.sin(time * 3) * 0.06;
  const r = ring.r * pulse;
  const glow = ctx.createRadialGradient(ring.x, ring.y, r * 0.4, ring.x, ring.y, r * 1.9);
  glow.addColorStop(0, 'rgba(255, 211, 77, 0.28)');
  glow.addColorStop(1, 'rgba(255, 211, 77, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(ring.x, ring.y, r * 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#ffd34d';
  ctx.beginPath();
  ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.arc(ring.x, ring.y, r - 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffe98a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOAL RING', ring.x, ring.y - r - 12);
}

function drawConstraints(ctx, world) {
  ctx.strokeStyle = '#d8c49a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (const c of world.constraints) {
    ctx.moveTo(c.a.x, c.a.y);
    ctx.lineTo(c.b.x, c.b.y);
  }
  ctx.stroke();
}

function drawBodies(ctx, world) {
  for (const b of world.bodies) {
    if (b.kind === 'floor' || b.kind === 'wall') continue;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    if (b.sleeping) ctx.globalAlpha = 0.82;
    if (b.shape === 'circle') drawBall(ctx, b);
    else drawBox(ctx, b);
    ctx.restore();
  }
}

function drawBall(ctx, b) {
  if (b.kind === 'star') { drawStar(ctx, b); return; }
  const g = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, b.r * 0.15, 0, 0, b.r);
  g.addColorStop(0, lighten(b.color));
  g.addColorStop(1, b.color);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, b.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Spoke so spin is visible.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(b.r * 0.8, 0);
  ctx.stroke();
}

function drawBox(ctx, b) {
  const w = b.hx * 2;
  const h = b.hy * 2;
  ctx.fillStyle = b.color;
  ctx.fillRect(-b.hx, -b.hy, w, h);
  // Wood grain.
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-b.hx + 4, -b.hy + h * 0.33);
  ctx.lineTo(b.hx - 4, -b.hy + h * 0.33);
  ctx.moveTo(-b.hx + 4, -b.hy + h * 0.66);
  ctx.lineTo(b.hx - 4, -b.hy + h * 0.66);
  ctx.stroke();
  // Nails.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (const [nx, ny] of [[-b.hx + 7, -b.hy + 7], [b.hx - 7, -b.hy + 7], [-b.hx + 7, b.hy - 7], [b.hx - 7, b.hy - 7]]) {
    ctx.beginPath();
    ctx.arc(nx, ny, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-b.hx, -b.hy, w, h);
}

function drawStar(ctx, b) {
  const R = b.r;
  const r = R * 0.45;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? R : r;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(0, -R * 0.3, R * 0.1, 0, 0, R);
  g.addColorStop(0, '#fff3b0');
  g.addColorStop(1, '#f5b301');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#a86e00';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawAim(ctx, aim, tool) {
  if (tool === 'rope' && aim.x2 !== undefined) {
    ctx.strokeStyle = 'rgba(216, 196, 154, 0.9)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(aim.x1, aim.y1);
    ctx.lineTo(aim.x2, aim.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#d8c49a';
    ctx.beginPath();
    ctx.arc(aim.x1, aim.y1, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (tool === 'bomb') {
    ctx.strokeStyle = 'rgba(255, 93, 60, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(aim.x2, aim.y2, 90, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 93, 60, 0.15)';
    ctx.fill();
  }
  if (tool === 'grab' && aim.x2 !== undefined) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(aim.x1, aim.y1);
    ctx.lineTo(aim.x2, aim.y2);
    ctx.stroke();
  }
}

export function drawHud(ctx, state) {
  const { W, score, towerHeight, frozen, gravityFlipped } = state;
  ctx.fillStyle = 'rgba(20, 16, 12, 0.72)';
  roundRect(ctx, 12, 12, 250, 64, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`★ ${score}`, 26, 40);
  ctx.fillStyle = '#f3e6c8';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Tower height: ${Math.round(towerHeight)} px`, 26, 62);
  if (frozen) {
    ctx.fillStyle = '#9fd8ff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('❄ FROZEN — place pieces, then unfreeze', W / 2 - 150, 34);
  }
  if (gravityFlipped) {
    ctx.fillStyle = '#ffb3a0';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('⇅ GRAVITY FLIPPED', W / 2 - 80, 58);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 70);
  const g = Math.min(255, ((n >> 8) & 255) + 70);
  const b = Math.min(255, (n & 255) + 70);
  return `rgb(${r},${g},${b})`;
}

export { WOOD, bodyCorners };
