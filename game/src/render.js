// render.js — draws the sandbox on canvas: sky and grid, ground, goal
// ring, bodies with material shading, ropes, particles and overlays.

import { GROUND_Y } from './world.js';

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  return `rgb(${r},${g},${b})`;
}

function drawStar(ctx, x, y, r, color) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#a67c00';
  ctx.stroke();
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  if (b.kind === 'circle') {
    if (b.label === 'star') {
      drawStar(ctx, 0, 0, b.r + 4, b.color);
    } else {
      const grad = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.4, b.r * 0.1, 0, 0, b.r);
      grad.addColorStop(0, shade(b.color, 55));
      grad.addColorStop(1, shade(b.color, -35));
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = shade(b.color, -70);
      ctx.stroke();
      if (b.rope) {
        ctx.beginPath();
        ctx.arc(0, 0, 2, 0, Math.PI * 2);
        ctx.fillStyle = shade(b.color, -70);
        ctx.fill();
      } else {
        // A little shine dot so balls read as round.
        ctx.beginPath();
        ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fill();
      }
    }
  } else {
    ctx.rotate(b.angle);
    const hw = b.w / 2, hh = b.h / 2;
    ctx.fillStyle = b.color;
    ctx.fillRect(-hw, -hh, b.w, b.h);
    ctx.lineWidth = 2;
    ctx.strokeStyle = shade(b.color, -70);
    ctx.strokeRect(-hw, -hh, b.w, b.h);
    if (b.mat === 'wood' || b.mat === 'ground') {
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-hw + 4, 0);
      ctx.lineTo(hw - 4, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-hw + 4, -hh / 2);
      ctx.lineTo(hw - 4, -hh / 2);
      ctx.stroke();
    }
    if (b.mat === 'metal') {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(-hw + 3, -hh + 3, b.w - 6, 5);
      ctx.fillStyle = shade(b.color, -70);
      ctx.beginPath();
      ctx.arc(-hw + 8, -hh + 8, 2.5, 0, Math.PI * 2);
      ctx.arc(hw - 8, hh - 8, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.mat === 'platform') {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(-hw + 3, -hh + 3, b.w - 6, 4);
    }
  }
  ctx.restore();
}

function drawBackground(ctx, w, h) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#22344d');
  sky.addColorStop(1, '#101a2c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Faint workshop grid.
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 40; x < w; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = 40; y < h; y += 40) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  // Ground: a wooden floor.
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(0, GROUND_Y, w, h - GROUND_Y);
  ctx.fillStyle = '#8d6a3e';
  ctx.fillRect(0, GROUND_Y, w, 6);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 60; x < w; x += 120) { ctx.moveTo(x, GROUND_Y + 6); ctx.lineTo(x, h); }
  ctx.stroke();
}

function drawGoal(ctx, game) {
  const g = game.goal;
  const pulse = 1 + 0.06 * Math.sin(game.time * 3);
  ctx.save();
  ctx.shadowColor = '#ffd94a';
  ctx.shadowBlur = 22;
  ctx.strokeStyle = '#ffd94a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(g.x, g.y, g.r * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,217,74,0.14)';
  ctx.beginPath();
  ctx.arc(g.x, g.y, g.r * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOAL', g.x, g.y + g.r + 18);
  ctx.restore();
}

export function draw(ctx, game) {
  const w = 1280, h = 720;
  ctx.save();
  if (game.shake > 0) {
    const s = game.shake;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawBackground(ctx, w, h);
  drawGoal(ctx, game);
  // Ropes first, under the beads.
  ctx.strokeStyle = '#d8b25c';
  ctx.lineWidth = 2;
  for (const con of game.world.constraints) {
    ctx.beginPath();
    ctx.moveTo(con.a.x, con.a.y);
    ctx.lineTo(con.b.x, con.b.y);
    ctx.stroke();
  }
  for (const b of game.world.bodies) {
    if (b.label === 'boundary' && b.mat === 'wall') continue;
    if (b.label === 'boundary') continue;
    drawBody(ctx, b);
  }
  // Particles.
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floating score text.
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  for (const f of game.floats) {
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.fillStyle = '#ffd94a';
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  // Grab line and rope preview.
  if (game.grabbed) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(game.pointer.x, game.pointer.y);
    ctx.lineTo(game.grabbed.x, game.grabbed.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (game.ropeStart) {
    ctx.strokeStyle = 'rgba(216,178,92,0.9)';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(game.ropeStart.x, game.ropeStart.y);
    ctx.lineTo(game.pointer.x, game.pointer.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Wind streaks.
  if (Math.abs(game.wind) > 5) {
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    const dir = game.wind > 0 ? 1 : -1;
    for (let i = 0; i < 6; i++) {
      const y = 90 + i * 100 + ((game.time * 60 * dir) % 100);
      const x = (i * 211 + game.time * 120 * dir) % 1280;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 46 * dir, y);
      ctx.stroke();
    }
  }
  // Frozen tint.
  if (game.frozen) {
    ctx.fillStyle = 'rgba(120,180,255,0.07)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(190,220,255,0.9)';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FROZEN — place parts precisely, Space to resume', w / 2, 46);
  }
  // Explosion flash.
  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255,240,200,${game.flash * 0.55})`;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}
