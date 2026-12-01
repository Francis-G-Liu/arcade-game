// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// arena is scaled to fit the window and centred. Everything is canvas shapes — a glowing
// moth with flapping wings, jagged shades with burning eyes, motes of light — drawn bold
// and high-contrast so the nearest threat reads at a glance, even shrunk to a thumbnail.
import { CHAIN, CHARGE, FIELD, FONT, FONT_DISPLAY, PALETTE, PLAYER, PULSE, SHADE } from './config.js';
import { createRandom } from './random.js';
import { SHADE_BRUTE, SHADE_DARTER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // A fixed starfield: same stars every visit, drifting slowly with game time.
  const starRandom = createRandom(20261201);
  const stars = [];
  for (let i = 0; i < 150; i++) {
    stars.push({
      x: starRandom() * FIELD.width,
      y: starRandom() * FIELD.height,
      r: 0.8 + starRandom() * 1.9,
      tw: starRandom() * TAU,
      depth: 0.3 + starRandom() * 0.7,
    });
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

  function text(value, x, y, size, color, align, display) {
    context.font = (display ? '900 ' : '700 ') + size + 'px ' + (display ? FONT_DISPLAY : FONT);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function drawBackdrop(state) {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.voidTop);
    grad.addColorStop(1, PALETTE.voidBottom);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const star of stars) {
      const drift = (state.time * 6 * star.depth) % FIELD.width;
      const x = (star.x + drift) % FIELD.width;
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(state.time * 1.3 + star.tw));
      context.globalAlpha = 0.25 + 0.55 * tw;
      context.fillStyle = '#cfc4ff';
      context.beginPath();
      context.arc(x, star.y, star.r, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
    // Arena wall: a glowing frame the moth can never leave.
    context.strokeStyle = PALETTE.wall;
    context.lineWidth = FIELD.wall;
    context.strokeRect(FIELD.wall / 2, FIELD.wall / 2, FIELD.width - FIELD.wall, FIELD.height - FIELD.wall);
    context.strokeStyle = PALETTE.wallGlow;
    context.lineWidth = 3;
    context.strokeRect(FIELD.wall, FIELD.wall, FIELD.width - FIELD.wall * 2, FIELD.height - FIELD.wall * 2);
  }

  function drawMote(m, time) {
    const bob = Math.sin(time * 3 + m.phase) * 3;
    const y = m.y + bob;
    const fading = m.age > 11;
    if (fading && Math.floor(time * 6) % 2 === 0) context.globalAlpha = 0.35;
    const halo = context.createRadialGradient(m.x, y, 0, m.x, y, m.radius * 3.1);
    halo.addColorStop(0, m.gold ? 'rgba(255,217,61,0.5)' : 'rgba(87,247,255,0.45)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = halo;
    context.beginPath();
    context.arc(m.x, y, m.radius * 3.1, 0, TAU);
    context.fill();
    context.fillStyle = m.gold ? PALETTE.gold : PALETTE.mote;
    context.beginPath();
    context.arc(m.x, y, m.radius, 0, TAU);
    context.fill();
    context.fillStyle = m.gold ? PALETTE.goldCore : PALETTE.moteCore;
    context.beginPath();
    context.arc(m.x, y, m.radius * 0.45, 0, TAU);
    context.fill();
    // Four-point sparkle so motes read as light, not bullets.
    const s = m.radius * (1.5 + 0.25 * Math.sin(time * 5 + m.phase));
    context.strokeStyle = m.gold ? PALETTE.gold : PALETTE.mote;
    context.lineWidth = 2.4;
    context.beginPath();
    context.moveTo(m.x - s, y); context.lineTo(m.x + s, y);
    context.moveTo(m.x, y - s); context.lineTo(m.x, y + s);
    context.stroke();
    context.globalAlpha = 1;
  }

  function shadePath(s, time) {
    const spikes = s.kind === SHADE_BRUTE ? 9 : 7;
    context.beginPath();
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * TAU + s.seed;
      const wob = 1 + 0.16 * Math.sin(time * 4 + s.seed * 3 + i * 1.7);
      const r = s.radius * wob;
      const x = s.x + Math.cos(a) * r;
      const y = s.y + Math.sin(a) * r;
      if (i === 0) context.moveTo(x, y);
      else {
        const pa = ((i - 0.5) / spikes) * TAU + s.seed;
        context.lineTo(s.x + Math.cos(pa) * s.radius * 0.62, s.y + Math.sin(pa) * s.radius * 0.62);
        context.lineTo(x, y);
      }
    }
    context.closePath();
  }

  function drawShade(s, state) {
    const time = state.time;
    if (s.fade > 0) context.globalAlpha = 1 - s.fade / SHADE.spawnFade;
    const telegraphing = s.kind === SHADE_DARTER && s.mode === 'telegraph';
    if (telegraphing) {
      // The dash line: a fair warning, drawn before it can hurt you.
      context.save();
      context.strokeStyle = 'rgba(255,56,96,0.55)';
      context.lineWidth = 3;
      context.setLineDash([10, 8]);
      context.beginPath();
      context.moveTo(s.x, s.y);
      context.lineTo(s.aimX, s.aimY);
      context.stroke();
      context.restore();
    }
    shadePath(s, time);
    context.fillStyle = PALETTE.shade;
    context.fill();
    context.strokeStyle = s.kind === SHADE_BRUTE ? PALETTE.bruteRim : PALETTE.shadeRim;
    context.lineWidth = s.kind === SHADE_BRUTE ? 4 : 3;
    if (telegraphing && Math.floor(time * 14) % 2 === 0) context.strokeStyle = PALETTE.danger;
    context.stroke();
    if (s.kind === SHADE_BRUTE && s.hp === 1) {
      // Cracked shell: one more pulse inside the light banishes it.
      context.strokeStyle = '#f0b3ff';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(s.x - 12, s.y - 16);
      context.lineTo(s.x - 2, s.y - 2);
      context.lineTo(s.x - 10, s.y + 12);
      context.moveTo(s.x - 2, s.y - 2);
      context.lineTo(s.x + 12, s.y + 4);
      context.stroke();
    }
    // Eyes look toward the moth; stunned shades swirl instead.
    const dx = state.player.x - s.x;
    const dy = state.player.y - s.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const ex = (dx / d) * 4;
    const ey = (dy / d) * 4;
    const eyeColor = s.kind === SHADE_DARTER ? PALETTE.darterEye : PALETTE.shadeEye;
    context.fillStyle = s.stun > 0 ? '#a99fd6' : eyeColor;
    const eyes = s.kind === SHADE_BRUTE ? [-11, 0, 11] : [-7, 7];
    for (const off of eyes) {
      context.beginPath();
      context.arc(s.x + off + ex, s.y - 3 + ey, s.kind === SHADE_BRUTE ? 4.4 : 3.6, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawMoth(state) {
    const p = state.player;
    if (p.dead) return;
    const blink = p.invulnerable > 0 && Math.floor(state.time * 12) % 2 === 0;
    // Lantern glow: the safe circle a pulse banishes inside.
    const light = CHARGE.lightBase + state.charge * CHARGE.lightPerCell;
    const glow = context.createRadialGradient(p.x, p.y, 0, p.x, p.y, light);
    glow.addColorStop(0, 'rgba(255,209,102,0.30)');
    glow.addColorStop(0.7, 'rgba(255,159,67,0.12)');
    glow.addColorStop(1, 'rgba(255,159,67,0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(p.x, p.y, light, 0, TAU);
    context.fill();
    context.strokeStyle = 'rgba(255,209,102,0.35)';
    context.lineWidth = 2;
    context.setLineDash([6, 7]);
    context.beginPath();
    context.arc(p.x, p.y, light, 0, TAU);
    context.stroke();
    context.setLineDash([]);
    if (blink) context.globalAlpha = 0.35;
    context.save();
    context.translate(p.x, p.y);
    context.rotate(p.face + Math.PI / 2);
    const flap = Math.sin(p.flap) * 0.55;
    // Wings.
    context.fillStyle = PALETTE.mothWing;
    for (const side of [-1, 1]) {
      context.save();
      context.rotate(side * (0.5 + flap * 0.5));
      context.beginPath();
      context.ellipse(side * 15, -2, 16, 8.5, side * 0.5, 0, TAU);
      context.fill();
      context.restore();
    }
    // Body and head.
    context.fillStyle = PALETTE.mothBody;
    context.beginPath();
    context.ellipse(0, 2, 8, 13, 0, 0, TAU);
    context.fill();
    context.fillStyle = PALETTE.mothDark;
    context.fillRect(-8, 4, 16, 3);
    context.fillStyle = PALETTE.mothBody;
    context.beginPath();
    context.arc(0, -11, 6.5, 0, TAU);
    context.fill();
    context.strokeStyle = PALETTE.mothDark;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-3, -16); context.quadraticCurveTo(-9, -24, -13, -23);
    context.moveTo(3, -16); context.quadraticCurveTo(9, -24, 13, -23);
    context.stroke();
    context.fillStyle = '#2b1602';
    context.beginPath();
    context.arc(-2.6, -12, 1.7, 0, TAU);
    context.arc(2.6, -12, 1.7, 0, TAU);
    context.fill();
    context.restore();
    context.globalAlpha = 1;
  }

  function drawPulse(state) {
    if (state.pulseT <= 0) return;
    const t = 1 - state.pulseT / PULSE.growTime;
    const r = PULSE.radius * (0.25 + 0.75 * t);
    const flash = context.createRadialGradient(state.pulseX, state.pulseY, 0, state.pulseX, state.pulseY, r);
    flash.addColorStop(0, 'rgba(255,236,180,' + (0.22 * (1 - t)) + ')');
    flash.addColorStop(1, 'rgba(255,236,180,0)');
    context.fillStyle = flash;
    context.beginPath();
    context.arc(state.pulseX, state.pulseY, r, 0, TAU);
    context.fill();
    context.strokeStyle = 'rgba(255,244,200,' + (0.95 * (1 - t)) + ')';
    context.lineWidth = 6 - 3 * t;
    context.beginPath();
    context.arc(state.pulseX, state.pulseY, r, 0, TAU);
    context.stroke();
    context.strokeStyle = 'rgba(255,190,90,' + (0.5 * (1 - t)) + ')';
    context.lineWidth = 9 - 5 * t;
    context.beginPath();
    context.arc(state.pulseX, state.pulseY, r * 0.84, 0, TAU);
    context.stroke();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawPopups(state) {
    context.textBaseline = 'middle';
    for (const p of state.popups) {
      if (!p.active) continue;
      const t = p.age / p.life;
      context.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      context.font = '900 ' + p.size + 'px ' + FONT_DISPLAY;
      context.textAlign = 'center';
      context.lineWidth = 5;
      context.strokeStyle = 'rgba(10,6,24,0.85)';
      context.strokeText(p.text, p.x, p.y);
      context.fillStyle = p.color;
      context.fillText(p.text, p.x, p.y);
    }
    context.globalAlpha = 1;
  }

  function drawReticle(aim) {
    if (!aim || !aim.seen) return;
    context.strokeStyle = 'rgba(245,240,255,0.75)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(aim.x, aim.y, 11, 0, TAU);
    context.stroke();
    context.beginPath();
    context.moveTo(aim.x - 17, aim.y); context.lineTo(aim.x - 5, aim.y);
    context.moveTo(aim.x + 5, aim.y); context.lineTo(aim.x + 17, aim.y);
    context.moveTo(aim.x, aim.y - 17); context.lineTo(aim.x, aim.y - 5);
    context.moveTo(aim.x, aim.y + 5); context.lineTo(aim.x, aim.y + 17);
    context.stroke();
  }

  function drawHud(state, muted) {
    // A soft dark band behind the HUD so shades drifting through the top of the arena
    // never fight the score, wave and lives for readability.
    const band = context.createLinearGradient(0, 0, 0, 200);
    band.addColorStop(0, 'rgba(8,4,20,0.88)');
    band.addColorStop(0.72, 'rgba(8,4,20,0.72)');
    band.addColorStop(1, 'rgba(8,4,20,0)');
    context.fillStyle = band;
    context.fillRect(FIELD.wall, FIELD.wall, FIELD.width - FIELD.wall * 2, 200);
    context.textBaseline = 'top';
    // Score, top-left, big enough to read in a thumbnail.
    text('SCORE', 44, 38, 17, PALETTE.muted, 'left', true);
    text(String(state.score).padStart(6, '0'), 44, 58, 40, PALETTE.text, 'left', true);
    // Chain multiplier under the score, with its draining timer bar.
    if (state.mult > 1) {
      text('CHAIN x' + state.mult, 44, 104, 26, PALETTE.gold, 'left', true);
      context.fillStyle = 'rgba(255,217,61,0.25)';
      context.fillRect(44, 136, 150, 7);
      context.fillStyle = PALETTE.gold;
      context.fillRect(44, 136, 150 * Math.max(0, state.chainTimer / CHAIN.window), 7);
    }
    // Charge cells: pulse fuel.
    text('PULSE', 44, 152, 15, PALETTE.muted, 'left', true);
    for (let i = 0; i < CHARGE.max; i++) {
      const filled = state.charge >= i + 1;
      const half = !filled && state.charge > i;
      context.fillStyle = filled ? PALETTE.mothBody : (half ? 'rgba(255,209,102,0.45)' : 'rgba(169,159,214,0.25)');
      context.fillRect(44 + i * 26, 172, 20, 13);
    }
    if (state.charge < CHARGE.pulseCost) {
      text('gather motes to charge', 44, 190, 15, PALETTE.muted, 'left', false);
    }
    // Wave, top-centre, with the mote quota as pips — or a bar once a wave asks for
    // more motes than pips can legibly show.
    text('WAVE ' + state.wave, FIELD.width / 2, 40, 38, PALETTE.text, 'center', true);
    if (state.quota <= 14) {
      const pipW = 16;
      const totalW = state.quota * pipW;
      const startX = FIELD.width / 2 - totalW / 2;
      for (let i = 0; i < state.quota; i++) {
        context.fillStyle = i < state.gathered ? PALETTE.mote : 'rgba(87,247,255,0.22)';
        context.beginPath();
        context.arc(startX + i * pipW + pipW / 2, 96, 5.5, 0, TAU);
        context.fill();
      }
    } else {
      const barW = 280;
      context.fillStyle = 'rgba(87,247,255,0.2)';
      context.fillRect(FIELD.width / 2 - barW / 2, 90, barW, 11);
      context.fillStyle = PALETTE.mote;
      context.fillRect(FIELD.width / 2 - barW / 2, 90, barW * (state.gathered / state.quota), 11);
    }
    text(state.gathered + ' / ' + state.quota + ' motes', FIELD.width / 2, 108, 17, PALETTE.muted, 'center', false);
    // Lives, top-right corner: moth icons and the count.
    text('LIVES', FIELD.width - 44, 38, 17, PALETTE.muted, 'right', true);
    for (let i = 0; i < PLAYER.maxLives; i++) {
      const x = FIELD.width - 58 - i * 34;
      context.globalAlpha = i < state.lives ? 1 : 0.18;
      context.fillStyle = PALETTE.mothWing;
      context.beginPath();
      context.ellipse(x - 7, 72, 8, 4.6, -0.5, 0, TAU);
      context.ellipse(x + 7, 72, 8, 4.6, 0.5, 0, TAU);
      context.fill();
      context.fillStyle = PALETTE.mothBody;
      context.beginPath();
      context.ellipse(x, 74, 4.4, 7.5, 0, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
    text('x ' + state.lives, FIELD.width - 44 - PLAYER.maxLives * 34 - 16, 60, 30, PALETTE.text, 'right', true);
    if (muted) text('MUTED (M)', FIELD.width - 44, 104, 16, PALETTE.muted, 'right', false);
  }

  function panel(width, height) {
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.beginPath();
    context.roundRect(x, y, width, height, 18);
    context.fill();
    context.stroke();
    return { x, y, width, height };
  }

  function drawTitle(state, best) {
    const p = panel(760, 520);
    context.textBaseline = 'alphabetic';
    text('MOTHLIGHT', FIELD.width / 2, p.y + 104, 84, PALETTE.mothBody, 'center', true);
    text('Gather the light. Outrun the gloam.', FIELD.width / 2, p.y + 142, 25, PALETTE.muted, 'center', false);
    const lines = [
      ['STEER', 'WASD / arrow keys'],
      ['PULSE', 'click or Space — banish shades in your glow (costs 2 charge)'],
      ['DASH', 'Shift or right-click — burst of speed, shades cannot touch you'],
      ['GOAL', "gather each wave's mote quota; chain pickups for multipliers"],
      ['RISK PAYS', 'graze a shade, or grab a mote beside one, for bonus points'],
    ];
    let y = p.y + 192;
    for (const [key, value] of lines) {
      text(key, p.x + 56, y, 21, PALETTE.mote, 'left', true);
      text(value, p.x + 196, y, 20, PALETTE.text, 'left', false);
      y += 35;
    }
    // Sprite legend: moth, mote, gold mote, shade.
    const ly = y + 20;
    context.fillStyle = PALETTE.mothWing;
    context.beginPath();
    context.ellipse(p.x + 110, ly, 13, 7, -0.5, 0, TAU);
    context.ellipse(p.x + 134, ly, 13, 7, 0.5, 0, TAU);
    context.fill();
    context.fillStyle = PALETTE.mothBody;
    context.beginPath();
    context.ellipse(p.x + 122, ly + 2, 6, 10, 0, 0, TAU);
    context.fill();
    text('you', p.x + 122, ly + 40, 16, PALETTE.muted, 'center', false);
    context.fillStyle = PALETTE.mote;
    context.beginPath();
    context.arc(p.x + 262, ly, 11, 0, TAU);
    context.fill();
    text('mote +10', p.x + 262, ly + 40, 16, PALETTE.muted, 'center', false);
    context.fillStyle = PALETTE.gold;
    context.beginPath();
    context.arc(p.x + 402, ly, 13, 0, TAU);
    context.fill();
    text('gold +50', p.x + 402, ly + 40, 16, PALETTE.muted, 'center', false);
    const demo = { x: p.x + 542, y: ly, radius: 19, kind: 0, seed: 1.3, fade: 0, stun: 0, hp: 1, mode: 'stalk', aimX: 0, aimY: 0 };
    drawShade(demo, state);
    text('shade — deadly', p.x + 542, ly + 40, 16, PALETTE.muted, 'center', false);
    text('BEST ' + best, FIELD.width / 2, p.y + p.height - 64, 22, PALETTE.muted, 'center', true);
    const blink = (state.time * 1.6) % 2 < 1.3;
    if (blink) text('CLICK OR PRESS SPACE TO FLY', FIELD.width / 2, p.y + p.height - 26, 27, PALETTE.good, 'center', true);
  }

  function drawPaused() {
    panel(460, 230);
    context.textBaseline = 'alphabetic';
    text('PAUSED', FIELD.width / 2, FIELD.height / 2 - 18, 52, PALETTE.text, 'center', true);
    text('The gloam waits for no moth… except now.', FIELD.width / 2, FIELD.height / 2 + 22, 20, PALETTE.muted, 'center', false);
    text('Press P to resume', FIELD.width / 2, FIELD.height / 2 + 66, 23, PALETTE.good, 'center', true);
  }

  function drawGameOver(state, best) {
    context.fillStyle = 'rgba(6,3,16,0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const p = panel(680, 520);
    context.textBaseline = 'alphabetic';
    text('THE LIGHT WENT OUT', FIELD.width / 2, p.y + 84, 50, PALETTE.danger, 'center', true);
    text('FINAL SCORE', FIELD.width / 2, p.y + 128, 20, PALETTE.muted, 'center', true);
    text(String(state.score), FIELD.width / 2, p.y + 200, 84, PALETTE.text, 'center', true);
    text(state.score >= best && state.score > 0 ? 'NEW BEST!' : 'BEST ' + best, FIELD.width / 2, p.y + 238, 24, PALETTE.gold, 'center', true);
    const rows = [
      ['Wave reached', String(state.wave)],
      ['Motes gathered', String(state.stats.motes)],
      ['Shades banished', String(state.stats.banished)],
      ['Close grazes', String(state.stats.grazes)],
      ['Best chain', 'x' + Math.min(8, 1 + Math.floor(state.stats.bestChain / 3)) + ' (' + state.stats.bestChain + ' motes)'],
    ];
    let y = p.y + 282;
    for (const [key, value] of rows) {
      text(key, p.x + 90, y, 21, PALETTE.muted, 'left', false);
      text(value, p.x + p.width - 90, y, 21, PALETTE.text, 'right', true);
      y += 31;
    }
    text(state.deathCause || 'The gloam closed in.', FIELD.width / 2, y + 16, 20, PALETTE.muted, 'center', false);
    const blink = (state.time * 1.6) % 2 < 1.3;
    if (blink) text('CLICK OR PRESS SPACE TO FLY AGAIN', FIELD.width / 2, p.y + p.height - 26, 25, PALETTE.good, 'center', true);
  }

  function drawBanner(state) {
    context.textBaseline = 'middle';
    text('WAVE ' + (state.wave + 1), FIELD.width / 2, FIELD.height / 2 - 30, 76, PALETTE.text, 'center', true);
    text('INCOMING…', FIELD.width / 2, FIELD.height / 2 + 30, 30, PALETTE.mote, 'center', true);
  }

  /** Paint one frame: the arena, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, aim, muted) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0a0618';
    context.fillRect(0, 0, canvas.width, canvas.height);
    let shakeX = 0;
    let shakeY = 0;
    if (state.shake > 0) {
      shakeX = (Math.random() - 0.5) * 22 * state.shake;
      shakeY = (Math.random() - 0.5) * 22 * state.shake;
    }
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawBackdrop(state);
    for (const m of state.motes) if (m.active) drawMote(m, state.time);
    drawPulse(state);
    for (const s of state.shades) if (s.active) drawShade(s, state);
    drawMoth(state);
    drawParticles(state);
    drawPopups(state);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawHud(state, muted);
    if (screen === SCREEN_PLAY) {
      drawReticle(aim);
      if (state.phase === 'banner') drawBanner(state);
    } else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawGameOver(state, best);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}
