// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 arena is scaled to fit the window and centred. Everything is canvas
// shapes — a prism ship, six enemy silhouettes with their own colours, the
// DREADNOUGHT, gems, bolts and orbs — drawn bold and high-contrast so the
// nearest threat reads at a glance, even shrunk to a thumbnail.
import {
  BOSS, COMBO, ENEMIES, FIELD, FONT, FONT_DISPLAY, PALETTE, PLAYER, POWERUPS, WEAPONS,
} from './config.js';
import { createRandom } from './rng.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // Fixed starfield and nebula blobs: the same sky every visit, drifting slowly.
  const skyRandom = createRandom(20261202);
  const stars = [];
  for (let i = 0; i < 170; i++) {
    stars.push({ x: skyRandom() * FIELD.width, y: skyRandom() * FIELD.height, r: 0.7 + skyRandom() * 1.8, tw: skyRandom() * TAU, depth: 0.3 + skyRandom() * 0.7 });
  }
  const nebulas = [];
  const nebulaColors = ['rgba(88,40,180,', 'rgba(20,90,160,', 'rgba(160,30,110,', 'rgba(30,140,120,', 'rgba(120,60,200,'];
  for (let i = 0; i < 6; i++) {
    nebulas.push({ x: skyRandom() * FIELD.width, y: skyRandom() * FIELD.height, r: 180 + skyRandom() * 240, color: nebulaColors[i % nebulaColors.length], phase: skyRandom() * TAU });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * (canvas.width / rect.width);
    const py = (clientY - rect.top) * (canvas.height / rect.height);
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function text(value, x, y, size, color, align, display, alpha) {
    ctx.font = (display ? '900 ' : '700 ') + size + 'px ' + (display ? FONT_DISPLAY : FONT);
    ctx.textAlign = align || 'left';
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = 'rgba(5,2,20,0.65)';
    ctx.fillText(value, x + 2, y + 2);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
    ctx.globalAlpha = 1;
  }

  function padScore(n) {
    return String(Math.floor(n)).padStart(6, '0');
  }

  function drawBackdrop(state) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.voidTop);
    grad.addColorStop(1, PALETTE.voidBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const neb of nebulas) {
      const pulse = 0.1 + 0.05 * Math.sin(state.time * 0.4 + neb.phase);
      const g = ctx.createRadialGradient(neb.x, neb.y, 0, neb.x, neb.y, neb.r);
      g.addColorStop(0, neb.color + pulse + ')');
      g.addColorStop(1, neb.color + '0)');
      ctx.fillStyle = g;
      ctx.fillRect(neb.x - neb.r, neb.y - neb.r, neb.r * 2, neb.r * 2);
    }
    // Arena floor grid.
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = FIELD.wall; x <= FIELD.width - FIELD.wall; x += 64) {
      ctx.moveTo(x, FIELD.wall);
      ctx.lineTo(x, FIELD.height - FIELD.wall);
    }
    for (let y = FIELD.wall; y <= FIELD.height - FIELD.wall; y += 64) {
      ctx.moveTo(FIELD.wall, y);
      ctx.lineTo(FIELD.width - FIELD.wall, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(139,107,255,0.13)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(FIELD.width / 2, FIELD.height / 2, 150, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(FIELD.width / 2, FIELD.height / 2, 86, 0, TAU);
    ctx.stroke();
    for (const star of stars) {
      const drift = (state.time * 7 * star.depth) % FIELD.width;
      const x = (star.x + drift) % FIELD.width;
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(state.time * 1.4 + star.tw));
      ctx.globalAlpha = 0.25 + 0.6 * tw;
      ctx.fillStyle = '#d8ccff';
      ctx.beginPath();
      ctx.arc(x, star.y, star.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Arena wall: a glowing frame nothing leaves.
    ctx.strokeStyle = PALETTE.wall;
    ctx.lineWidth = FIELD.wall;
    ctx.strokeRect(FIELD.wall / 2, FIELD.wall / 2, FIELD.width - FIELD.wall, FIELD.height - FIELD.wall);
    ctx.strokeStyle = PALETTE.wallGlow;
    ctx.lineWidth = 3;
    ctx.strokeRect(FIELD.wall, FIELD.wall, FIELD.width - FIELD.wall * 2, FIELD.height - FIELD.wall * 2);
    ctx.fillStyle = PALETTE.wallGlow;
    const corners = [[FIELD.wall, FIELD.wall], [FIELD.width - FIELD.wall, FIELD.wall], [FIELD.wall, FIELD.height - FIELD.wall], [FIELD.width - FIELD.wall, FIELD.height - FIELD.wall]];
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, TAU);
      ctx.fill();
    }
  }

  function drawPortals(state) {
    if (!state.director) return;
    for (const portal of state.director.portals) {
      const t = 1 - portal.t / portal.maxT;
      const r = 12 + t * 22;
      ctx.strokeStyle = portal.elite ? PALETTE.gold : PALETTE.danger;
      ctx.globalAlpha = 0.35 + 0.6 * t;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(portal.x, portal.y, r, state.time * 3, state.time * 3 + TAU * 0.75);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(portal.x, portal.y, r * 0.55, -state.time * 4, -state.time * 4 + TAU * 0.6);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function poly(x, y, radius, sides, angle) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = angle + (i / sides) * TAU;
      const px = x + Math.cos(a) * radius;
      const py = y + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawShipShape(x, y, angle, scale, flame, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    if (flame > 0) {
      const flicker = 0.75 + 0.35 * Math.sin(time * 34 + x);
      ctx.fillStyle = PALETTE.flame;
      ctx.beginPath();
      ctx.moveTo(-13, -5);
      ctx.lineTo(-13 - 15 * flame * flicker, 0);
      ctx.lineTo(-13, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.moveTo(-13, -2.5);
      ctx.lineTo(-13 - 8 * flame * flicker, 0);
      ctx.lineTo(-13, 2.5);
      ctx.closePath();
      ctx.fill();
    }
    // Wings.
    ctx.fillStyle = PALETTE.shipWing;
    ctx.beginPath();
    ctx.moveTo(2, -4);
    ctx.lineTo(-14, -16);
    ctx.lineTo(-9, -2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(2, 4);
    ctx.lineTo(-14, 16);
    ctx.lineTo(-9, 2);
    ctx.closePath();
    ctx.fill();
    // Hull.
    ctx.fillStyle = PALETTE.ship;
    ctx.beginPath();
    ctx.moveTo(19, 0);
    ctx.lineTo(-6, -8);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.shipCore;
    ctx.beginPath();
    ctx.arc(3, 0, 4.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(4.5, 0, 2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawPlayer(state) {
    const p = state.player;
    if (p.dead) return;
    const blink = p.invulnerable > 0 && Math.floor(state.time * 14) % 2 === 0;
    ctx.globalAlpha = blink ? 0.35 : 1;
    const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    // Glow halo so the ship is the brightest thing on the field.
    const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 52);
    halo.addColorStop(0, 'rgba(87,247,255,0.34)');
    halo.addColorStop(1, 'rgba(87,247,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 52, 0, TAU);
    ctx.fill();
    const stretch = p.dashT > 0 ? 1.25 : 1;
    drawShipShape(p.x, p.y, p.aim, stretch, Math.min(1.3, speed / 320 + 0.25), state.time);
    ctx.globalAlpha = 1;
    if (p.shield) {
      ctx.strokeStyle = PALETTE.orbiter;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.65 + 0.3 * Math.sin(state.time * 5);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 27, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (p.dashCd > 0 && p.dashT <= 0) {
      // Dash recharge arc under the ship.
      const frac = 1 - p.dashCd / PLAYER.dashCooldown;
      ctx.strokeStyle = 'rgba(87,247,255,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 23, Math.PI * 0.6, Math.PI * 0.6 + frac * Math.PI * 0.8);
      ctx.stroke();
    }
  }

  function enemyColor(e) {
    if (e.flash > 0) return '#ffffff';
    return { shard: PALETTE.shard, serpent: PALETTE.serpent, orbiter: PALETTE.orbiter, cluster: PALETTE.cluster, mini: PALETTE.mini, lancer: PALETTE.lancer, aegis: PALETTE.aegis }[e.kind];
  }

  function drawEnemy(e, state) {
    const color = enemyColor(e);
    const emergeScale = e.emerge > 0 ? 1 - e.emerge / 0.3 * 0.5 : 1;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(emergeScale, emergeScale);
    if (e.emerge > 0) ctx.globalAlpha = 0.55;

    if (e.kind === 'shard') {
      ctx.rotate(e.angle);
      ctx.fillStyle = color;
      poly(0, 0, e.radius + 3, 3, 0);
      ctx.fill();
      ctx.fillStyle = '#2a0616';
      poly(0, 0, e.radius * 0.55, 3, 0);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(2, 0, 3, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'serpent') {
      ctx.rotate(e.angle);
      for (let i = 3; i >= 1; i--) {
        const off = Math.sin(e.wobble * 1.9 - i * 0.9) * 7;
        ctx.fillStyle = color;
        ctx.globalAlpha = (e.emerge > 0 ? 0.55 : 1) * (1 - i * 0.2);
        ctx.beginPath();
        ctx.arc(-i * 11, off, e.radius * (1 - i * 0.16), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = e.emerge > 0 ? 0.55 : 1;
      ctx.fillStyle = color;
      poly(4, 0, e.radius + 2, 4, 0);
      ctx.fill();
      ctx.fillStyle = '#06281a';
      ctx.beginPath();
      ctx.arc(7, -3.4, 2.4, 0, TAU);
      ctx.arc(7, 3.4, 2.4, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'orbiter') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, TAU);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const a = state.time * 2.6 + (i / 3) * TAU + e.seed;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * e.radius, Math.sin(a) * e.radius, 4, 0, TAU);
        ctx.fill();
      }
      const charge = e.fireT < 0.35 ? 1 - e.fireT / 0.35 : 0;
      ctx.fillStyle = charge > 0 ? PALETTE.orb : '#0a2e3d';
      ctx.beginPath();
      ctx.arc(0, 0, 6.5 + charge * 3.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.6, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'cluster') {
      const pulse = 1 + Math.sin(state.time * 4 + e.seed) * 0.07;
      ctx.scale(pulse, pulse);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffe0b8';
      for (let i = 0; i < 3; i++) {
        const a = e.angle + (i / 3) * TAU;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 8, Math.sin(a) * 8, 6.4, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#5c2d05';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'mini') {
      ctx.rotate(state.time * 9 + e.seed);
      ctx.fillStyle = color;
      poly(0, 0, e.radius + 2, 3, 0);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'lancer') {
      ctx.rotate(e.angle);
      const telegraphing = e.mode === 'telegraph';
      ctx.fillStyle = telegraphing && Math.floor(state.time * 12) % 2 === 0 ? '#ffffff' : color;
      ctx.beginPath();
      ctx.moveTo(21, 0);
      ctx.lineTo(-13, -7.5);
      ctx.lineTo(-7, 0);
      ctx.lineTo(-13, 7.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#330a04';
      ctx.beginPath();
      ctx.arc(3, 0, 3.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffd93d';
      ctx.beginPath();
      ctx.arc(4, 0, 1.8, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'aegis') {
      ctx.rotate(e.angle);
      ctx.fillStyle = color;
      poly(0, 0, e.radius, 6, 0);
      ctx.fill();
      ctx.fillStyle = '#241239';
      poly(0, 0, e.radius * 0.72, 6, 0);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      poly(0, 0, e.radius * 0.5, 6, Math.PI / 6);
      ctx.stroke();
      ctx.fillStyle = '#ff3860';
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    if (e.elite) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + 6 + Math.sin(state.time * 5) * 1.5, 0, TAU);
      ctx.stroke();
    }
    if ((e.kind === 'aegis' || e.elite) && e.hp < e.maxHp) {
      const w = Math.max(36, e.radius * 1.7);
      const frac = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(10,4,30,0.8)';
      ctx.fillRect(e.x - w / 2, e.y - e.radius - 15, w, 6);
      ctx.fillStyle = frac > 0.4 ? PALETTE.good : PALETTE.danger;
      ctx.fillRect(e.x - w / 2 + 1, e.y - e.radius - 14, (w - 2) * frac, 4);
    }
    // Lancer telegraph: the dashed line it will lunge along.
    if (e.kind === 'lancer' && e.mode === 'telegraph') {
      ctx.strokeStyle = 'rgba(255,93,61,0.75)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.aimX, e.aimY);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawBoss(boss, state) {
    // Charge telegraph line first, under the hull.
    if (boss.mode === 'chargeTelegraph') {
      ctx.strokeStyle = 'rgba(255,56,96,0.8)';
      ctx.lineWidth = 4;
      ctx.setLineDash([14, 9]);
      ctx.beginPath();
      ctx.moveTo(boss.x, boss.y);
      ctx.lineTo(boss.chargeX, boss.chargeY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = PALETTE.danger;
      ctx.beginPath();
      ctx.arc(boss.chargeX, boss.chargeY, 20 + Math.sin(state.time * 10) * 3, 0, TAU);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(boss.x, boss.y);
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, boss.radius * 1.9);
    halo.addColorStop(0, 'rgba(255,56,96,0.30)');
    halo.addColorStop(1, 'rgba(255,56,96,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, boss.radius * 1.9, 0, TAU);
    ctx.fill();
    // Outer rotating plates.
    ctx.rotate(boss.angle);
    ctx.fillStyle = boss.flash > 0 ? '#ffffff' : PALETTE.boss;
    poly(0, 0, boss.radius, 8, 0);
    ctx.fill();
    ctx.fillStyle = '#2a0616';
    poly(0, 0, boss.radius * 0.8, 8, Math.PI / 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.boss;
    ctx.lineWidth = 4;
    poly(0, 0, boss.radius * 0.62, 8, 0);
    ctx.stroke();
    // Gun barrels at the plate corners.
    ctx.fillStyle = '#ffb3c8';
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * boss.radius * 0.8, Math.sin(a) * boss.radius * 0.8, 6, 0, TAU);
      ctx.fill();
    }
    ctx.rotate(-boss.angle * 2);
    // The core: bright and exposed between attacks, dim while armoured.
    const open = boss.coreOpen > 0;
    const corePulse = 0.85 + 0.2 * Math.sin(state.time * (open ? 9 : 3));
    ctx.fillStyle = open ? PALETTE.bossCore : '#8a6d1f';
    ctx.beginPath();
    ctx.arc(0, 0, 19 * corePulse, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 8 * corePulse, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawProjectiles(state) {
    ctx.globalCompositeOperation = 'lighter';
    for (const b of state.arsenal.bolts) {
      if (!b.active) continue;
      const a = Math.atan2(b.vy, b.vx);
      ctx.strokeStyle = PALETTE.bolt;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(b.x - Math.cos(a) * 13, b.y - Math.sin(a) * 13);
      ctx.lineTo(b.x + Math.cos(a) * 5, b.y + Math.sin(a) * 5);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.boltCore;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x - Math.cos(a) * 8, b.y - Math.sin(a) * 8);
      ctx.lineTo(b.x + Math.cos(a) * 5, b.y + Math.sin(a) * 5);
      ctx.stroke();
    }
    for (const o of state.arsenal.orbs) {
      if (!o.active) continue;
      const glow = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, 23);
      glow.addColorStop(0, 'rgba(255,77,141,0.6)');
      glow.addColorStop(1, 'rgba(255,77,141,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(o.x, o.y, 23, 0, TAU);
      ctx.fill();
      ctx.fillStyle = PALETTE.orb;
      ctx.beginPath();
      ctx.arc(o.x, o.y, 8.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = PALETTE.orbCore;
      ctx.beginPath();
      ctx.arc(o.x, o.y, 3.6, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawPickups(state) {
    for (const g of state.arsenal.gems) {
      if (!g.active) continue;
      if (g.age > 7.5 && Math.floor(state.time * 6) % 2 === 0) continue;
      const bob = Math.sin(state.time * 4 + g.phase) * 2;
      ctx.fillStyle = PALETTE.gem;
      poly(g.x, g.y + bob, 6.5, 4, Math.PI / 4 + state.time * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.gemCore;
      poly(g.x, g.y + bob, 3, 4, Math.PI / 4 + state.time * 2);
      ctx.fill();
    }
    for (const d of state.arsenal.drops) {
      if (!d.active) continue;
      if (d.age > 11.5 && Math.floor(state.time * 6) % 2 === 0) continue;
      const spec = POWERUPS[d.kind];
      const bob = Math.sin(state.time * 3.4 + d.phase) * 3;
      const y = d.y + bob;
      const glow = ctx.createRadialGradient(d.x, y, 0, d.x, y, 30);
      glow.addColorStop(0, 'rgba(255,217,61,0.4)');
      glow.addColorStop(1, 'rgba(255,217,61,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(d.x, y, 30, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(10,4,30,0.9)';
      ctx.strokeStyle = spec.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, y, 15, 0, TAU);
      ctx.fill();
      ctx.stroke();
      text(spec.letter, d.x, y + 7, 19, spec.color, 'center', true);
    }
  }

  function drawFx(state) {
    ctx.globalCompositeOperation = 'lighter';
    for (const p of state.fx.particles) {
      if (!p.active) continue;
      const frac = p.life / p.maxLife;
      ctx.globalAlpha = Math.min(1, frac * 1.6) * (p.shape === 2 ? 0.45 : 1);
      ctx.fillStyle = p.color;
      if (p.shape === 1) {
        poly(p.x, p.y, p.size, 3, p.rot);
        ctx.fill();
      } else if (p.shape === 2) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - frac * 0.6), 0, TAU);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * frac + 0.6, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const r of state.fx.rings) {
      if (!r.active) continue;
      const frac = r.life / r.maxLife;
      ctx.globalAlpha = frac * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * frac + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    for (const p of state.fx.popups) {
      if (!p.active) continue;
      const frac = 1 - p.age / p.life;
      const scale = p.age < 0.12 ? 0.7 + (p.age / 0.12) * 0.3 : 1;
      text(p.text, p.x, p.y, Math.round(p.size * scale), p.color, 'center', true, Math.min(1, frac * 2));
    }
  }

  function drawHud(state, best, muted) {
    // Score block, top-left.
    text('SCORE', 42, 52, 15, PALETTE.muted, 'left', true);
    text(padScore(state.score), 42, 90, 40, PALETTE.text, 'left', true);
    const comboColor = state.mult >= 8 ? PALETTE.gold : state.mult >= 4 ? '#ffb020' : PALETTE.text;
    text('COMBO x' + state.mult, 42, 118, 21, comboColor, 'left', true);
    const chainFrac = state.chainTimer / COMBO.window;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(42, 126, 150, 7);
    ctx.fillStyle = comboColor;
    ctx.fillRect(42, 126, 150 * Math.max(0, chainFrac), 7);
    text('LV' + state.weapon + ' ' + WEAPONS[state.weapon - 1].name, 42, 156, 15, PALETTE.gem, 'left', true);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < state.weapon ? PALETTE.gem : 'rgba(255,255,255,0.18)';
      ctx.fillRect(42 + i * 17, 164, 13, 6);
    }
    let timerY = 192;
    if (state.rapidT > 0) {
      text('RAPID ' + state.rapidT.toFixed(0) + 's', 42, timerY, 14, PALETTE.good, 'left', true);
      timerY += 20;
    }
    if (state.magnetT > 0) {
      text('MAGNET ' + state.magnetT.toFixed(0) + 's', 42, timerY, 14, '#e056fd', 'left', true);
    }

    // Wave block, top-centre.
    text('WAVE ' + state.wave, FIELD.width / 2, 56, 36, PALETTE.text, 'center', true);
    const progress = state.director ? state.director.progress(state.enemies.length) : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(FIELD.width / 2 - 140, 66, 280, 9);
    ctx.fillStyle = PALETTE.good;
    ctx.fillRect(FIELD.width / 2 - 140, 66, 280 * progress, 9);
    if (state.boss) {
      const boss = state.boss;
      text(BOSS.name + ' — PHASE ' + boss.phase, FIELD.width / 2, 102, 17, PALETTE.danger, 'center', true);
      const w = 380;
      const frac = Math.max(0, boss.hp / boss.maxHp);
      ctx.fillStyle = 'rgba(10,4,30,0.85)';
      ctx.fillRect(FIELD.width / 2 - w / 2, 110, w, 14);
      ctx.fillStyle = frac > 0.33 ? PALETTE.danger : PALETTE.gold;
      ctx.fillRect(FIELD.width / 2 - w / 2 + 2, 112, (w - 4) * frac, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(FIELD.width / 2 - w / 2 + w / 3, 110, 2, 14);
      ctx.fillRect(FIELD.width / 2 - w / 2 + (2 * w) / 3, 110, 2, 14);
    } else {
      const hostiles = state.enemies.length + (state.director ? state.director.portals.length : 0);
      text('HOSTILES ' + hostiles + ' · KILLS ' + state.waveKills, FIELD.width / 2, 98, 15, PALETTE.muted, 'center', true);
    }

    // Lives and novas, top-right.
    text('LIVES', FIELD.width - 42, 52, 15, PALETTE.muted, 'right', true);
    for (let i = 0; i < PLAYER.maxLives; i++) {
      const x = FIELD.width - 56 - i * 34;
      ctx.globalAlpha = i < state.lives ? 1 : 0.18;
      drawShipShape(x, 74, -Math.PI / 2, 0.85, 0, state.time);
    }
    ctx.globalAlpha = 1;
    text('NOVA', FIELD.width - 42, 118, 15, PALETTE.muted, 'right', true);
    for (let i = 0; i < PLAYER.maxNovas; i++) {
      const x = FIELD.width - 56 - i * 30;
      ctx.fillStyle = i < state.novas ? PALETTE.gold : 'rgba(255,255,255,0.18)';
      poly(x, 138, 9, 4, Math.PI / 4);
      ctx.fill();
    }
    if (muted) text('MUTED', FIELD.width - 42, 166, 13, PALETTE.muted, 'right', true);

    // Footer hints.
    text('WASD MOVE · MOUSE AIM · CLICK FIRE · SHIFT DASH · SPACE NOVA · P PAUSE', 42, FIELD.height - 40, 13, PALETTE.muted, 'left', false, 0.75);
    text('BEST ' + padScore(best), FIELD.width - 42, FIELD.height - 40, 15, PALETTE.muted, 'right', true, 0.9);
  }

  function drawBanner(state) {
    if (state.bannerT <= 0 || !state.bannerTitle) return;
    const total = state.bannerTitle === 'WARNING' ? 2.6 : 1.7;
    const t = state.bannerT / total;
    const alpha = Math.min(1, t * 3);
    const scale = 1 + (1 - Math.min(1, (1 - t) * 4)) * 0.25;
    const danger = state.bannerTitle === 'WARNING';
    ctx.save();
    ctx.translate(FIELD.width / 2, FIELD.height / 2 - 90);
    ctx.scale(scale, scale);
    text(state.bannerTitle, 0, 0, danger ? 58 : 46, danger ? PALETTE.danger : PALETTE.text, 'center', true, alpha);
    text(state.bannerSub, 0, 34, 20, danger ? '#ffb3c8' : PALETTE.gem, 'center', true, alpha);
    ctx.restore();
  }

  function drawCrosshair(aim) {
    if (!aim || !aim.seen) return;
    ctx.strokeStyle = PALETTE.gem;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, 11, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(aim.x - 17, aim.y); ctx.lineTo(aim.x - 5, aim.y);
    ctx.moveTo(aim.x + 5, aim.y); ctx.lineTo(aim.x + 17, aim.y);
    ctx.moveTo(aim.x, aim.y - 17); ctx.lineTo(aim.x, aim.y - 5);
    ctx.moveTo(aim.x, aim.y + 5); ctx.lineTo(aim.x, aim.y + 17);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gem;
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, 1.8, 0, TAU);
    ctx.fill();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(5,2,18,0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Logo.
    ctx.save();
    ctx.shadowColor = 'rgba(87,247,255,0.65)';
    ctx.shadowBlur = 26;
    const logoGrad = ctx.createLinearGradient(0, 70, 0, 160);
    logoGrad.addColorStop(0, '#a8fbff');
    logoGrad.addColorStop(0.55, '#57f7ff');
    logoGrad.addColorStop(1, '#2e9bff');
    ctx.font = '900 84px ' + FONT_DISPLAY;
    ctx.textAlign = 'center';
    ctx.fillStyle = logoGrad;
    ctx.fillText('LUMENFALL', FIELD.width / 2, 148);
    ctx.restore();
    text('HOLD THE ARENA · FEED THE COMBO · BLAST THE SWARM', FIELD.width / 2, 182, 17, PALETTE.muted, 'center', true);
    drawShipShape(FIELD.width / 2, 228, -Math.PI / 2, 1.7, 1.1, state.time);
    const blink = (state.time * 1.5) % 2 < 1.25;
    if (blink) text('CLICK OR PRESS ENTER TO LAUNCH', FIELD.width / 2, 292, 26, PALETTE.gold, 'center', true);
    if (best > 0) text('BEST ' + padScore(best), FIELD.width / 2, 324, 17, PALETTE.muted, 'center', true);

    // Controls panel.
    panel(120, 348, 470, 168);
    text('CONTROLS', 150, 382, 17, PALETTE.gem, 'left', true);
    const controls = [
      ['WASD / ARROWS', 'move'],
      ['MOUSE', 'aim'],
      ['CLICK / J', 'fire'],
      ['SHIFT / RIGHT-CLICK', 'dash (invincible)'],
      ['SPACE / E', 'nova bomb'],
      ['P · M', 'pause · mute'],
    ];
    controls.forEach(([key, what], i) => {
      text(key, 150, 408 + i * 18, 13.5, PALETTE.text, 'left', true);
      text(what, 360, 408 + i * 18, 13.5, PALETTE.muted, 'left', false);
    });

    // Enemy gallery.
    panel(630, 348, 530, 168);
    text('THE SWARM', 660, 382, 17, PALETTE.danger, 'left', true);
    const gallery = ['shard', 'serpent', 'orbiter', 'cluster', 'lancer', 'aegis'];
    gallery.forEach((kind, i) => {
      const x = 686 + i * 82;
      const fake = { kind, x, y: 424, radius: ENEMIES[kind].radius * 0.85, angle: -Math.PI / 2, wobble: state.time * 3, seed: i, flash: 0, emerge: 0, mode: 'stalk', fireT: 1, hp: 9, maxHp: 9, elite: false };
      drawEnemy(fake, state);
      text(ENEMIES[kind].name.toUpperCase(), x, 462, 11.5, PALETTE.text, 'center', true);
      text(ENEMIES[kind].points + ' PTS', x, 478, 11, PALETTE.muted, 'center', false);
    });
    text('GOLD = ELITE · DROPS A POWERUP', 660, 504, 12.5, PALETTE.gold, 'left', true);

    // Powerup legend.
    const kinds = Object.keys(POWERUPS);
    kinds.forEach((kind, i) => {
      const x = 190 + i * 152;
      const spec = POWERUPS[kind];
      ctx.fillStyle = 'rgba(10,4,30,0.9)';
      ctx.strokeStyle = spec.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, 552, 13, 0, TAU);
      ctx.fill();
      ctx.stroke();
      text(spec.letter, x, 558, 16, spec.color, 'center', true);
      text(spec.label, x, 584, 11.5, PALETTE.muted, 'center', true);
    });
    text('KILLS DROP GEMS — CHAIN THEM TO RAISE THE MULTIPLIER · POINT-BLANK KILLS PAY TRIPLE', FIELD.width / 2, 622, 13.5, PALETTE.gem, 'center', true);
    text('A DREADNOUGHT WAITS EVERY 5 WAVES', FIELD.width / 2, 648, 13.5, PALETTE.danger, 'center', true);
  }

  function drawPaused(state) {
    ctx.fillStyle = 'rgba(5,2,18,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(FIELD.width / 2 - 240, FIELD.height / 2 - 150, 480, 300);
    text('PAUSED', FIELD.width / 2, FIELD.height / 2 - 84, 44, PALETTE.text, 'center', true);
    text('WAVE ' + state.wave + ' · SCORE ' + padScore(state.score), FIELD.width / 2, FIELD.height / 2 - 46, 17, PALETTE.muted, 'center', true);
    const lines = ['WASD move · mouse aim · click fire', 'SHIFT dash · SPACE nova', 'Chain gems to raise the combo.', 'Point-blank kills pay triple.', 'Graze enemy orbs for bonus points.'];
    lines.forEach((line, i) => text(line, FIELD.width / 2, FIELD.height / 2 - 6 + i * 26, 15.5, PALETTE.muted, 'center', false));
    text('P OR ESC TO RESUME', FIELD.width / 2, FIELD.height / 2 + 128, 17, PALETTE.gold, 'center', true);
  }

  function drawOver(state, best, newBest) {
    ctx.fillStyle = 'rgba(5,2,18,0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('SHIP LOST', FIELD.width / 2, 168, 62, PALETTE.danger, 'center', true);
    text(state.deathCause, FIELD.width / 2, 202, 17, PALETTE.muted, 'center', false);
    text('FINAL SCORE', FIELD.width / 2, 258, 17, PALETTE.muted, 'center', true);
    text(padScore(state.score), FIELD.width / 2, 322, 72, PALETTE.text, 'center', true);
    if (newBest) {
      ctx.fillStyle = PALETTE.gold;
      poly(FIELD.width / 2 + 210, 282, 13, 5, -Math.PI / 2);
      ctx.fill();
      text('NEW BEST!', FIELD.width / 2 + 232, 290, 19, PALETTE.gold, 'left', true);
    } else {
      text('BEST ' + padScore(best), FIELD.width / 2, 356, 16, PALETTE.muted, 'center', true);
    }
    panel(FIELD.width / 2 - 270, 386, 540, 168);
    const minutes = Math.floor(state.time / 60);
    const seconds = Math.floor(state.time % 60);
    const rows = [
      ['WAVE REACHED', String(state.wave)],
      ['KILLS', String(state.stats.kills)],
      ['BEST COMBO', 'x' + Math.min(COMBO.maxMult, 1 + Math.floor(state.stats.bestChain / COMBO.perStep)) + ' (' + state.stats.bestChain + ' chain)'],
      ['POINT-BLANK KILLS', String(state.stats.pointBlanks)],
      ['ORB GRAZES', String(state.stats.grazes)],
      ['TIME SURVIVED', minutes + ':' + String(seconds).padStart(2, '0')],
    ];
    rows.forEach(([label, value], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = FIELD.width / 2 - 240 + col * 270;
      const y = 424 + row * 44;
      text(label, x, y, 13, PALETTE.muted, 'left', true);
      text(value, x, y + 24, 21, PALETTE.text, 'left', true);
    });
    const blink = (state.time * 1.5) % 2 < 1.25;
    if (blink) text('PRESS ENTER TO RETRY', FIELD.width / 2, 612, 24, PALETTE.gold, 'center', true);
  }

  function drawOverlays(state) {
    if (state.novaFlash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (state.novaFlash * 0.55).toFixed(3) + ')';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (state.hurtFlash > 0) {
      const g = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.32, FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.75);
      g.addColorStop(0, 'rgba(255,56,96,0)');
      g.addColorStop(1, 'rgba(255,56,96,' + (state.hurtFlash * 0.55).toFixed(3) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      // Direction arc: where the killing blow came from.
      const p = state.player;
      ctx.strokeStyle = PALETTE.danger;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 40, state.hurtAngle - 0.5, state.hurtAngle + 0.5);
      ctx.stroke();
    }
    if (state.lives === 1 && !state.player.dead) {
      const pulse = 0.1 + 0.07 * Math.sin(state.time * 5);
      const g = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.4, FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.78);
      g.addColorStop(0, 'rgba(255,56,96,0)');
      g.addColorStop(1, 'rgba(255,56,96,' + pulse.toFixed(3) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    // Vignette to seat the arena.
    const v = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.55, FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.95);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(2,0,10,0.4)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function draw(state, screen, best, aim, muted, newBest) {
    ctx.fillStyle = '#05020f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.scale, view.scale);
    // Screen shake: trauma squared, high-frequency noise from game time.
    const shake = state.trauma * state.trauma * 15;
    if (shake > 0.1) {
      ctx.translate(Math.sin(state.time * 91) * shake, Math.cos(state.time * 113) * shake);
    }
    drawBackdrop(state);
    if (screen !== SCREEN_TITLE) drawPortals(state);
    drawPickups(state);
    for (const e of state.enemies) drawEnemy(e, state);
    if (state.boss) drawBoss(state.boss, state);
    if (screen !== SCREEN_TITLE) drawPlayer(state);
    drawProjectiles(state);
    drawFx(state);
    ctx.restore();

    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.scale, view.scale);
    drawOverlays(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(state, best, muted);
      drawBanner(state);
      if (screen === SCREEN_PLAY) drawCrosshair(aim);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    if (screen === SCREEN_PAUSED) drawPaused(state);
    if (screen === SCREEN_OVER) {
      drawHud(state, best, muted);
      drawOver(state, best, newBest);
    }
    ctx.restore();
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}
