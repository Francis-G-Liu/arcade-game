// The rules of MOTHLIGHT, with no drawing and no browser in it: the moth, the motes it
// gathers, the shades that hunt it, waves, the chain multiplier, grazing, pulses and
// scoring. step() advances one fixed step and returns what happened as bit flags, so the
// caller can play sounds and announce screens without the world knowing about either.
// Particles and score popups live here too, so a screenshot scene replays them exactly.
import {
  CHAIN, CHARGE, FIELD, GRAZE, MOTE, PLAYER, PULSE, SHADE, WAVE,
  waveMix, waveQuota, waveShadeCount,
} from './config.js';
import { range } from './random.js';

export const EVENT_COLLECT = 1;
export const EVENT_GOLD = 2;
export const EVENT_GRAZE = 4;
export const EVENT_PULSE = 8;
export const EVENT_BANISH = 16;
export const EVENT_DASH = 32;
export const EVENT_HIT = 64;
export const EVENT_WAVE = 128;
export const EVENT_OVER = 256;

export const SHADE_DRIFTER = 0;
export const SHADE_DARTER = 1;
export const SHADE_BRUTE = 2;

const SHADE_KINDS = [SHADE.drifter, SHADE.darter, SHADE.brute];
const MAX_MOTES = 24;
const MAX_SHADES = 16;
const MAX_PARTICLES = 260;
const MAX_POPUPS = 24;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function clampToField(body) {
  const r = body.radius;
  body.x = Math.min(FIELD.width - FIELD.wall - r, Math.max(FIELD.wall + r, body.x));
  body.y = Math.min(FIELD.height - FIELD.wall - r, Math.max(FIELD.wall + r, body.y));
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0,
    radius: PLAYER.radius, face: -Math.PI / 2,
    invulnerable: 0, dashT: 0, dashCd: 0, dashX: 1, dashY: 0,
    flap: 0, dead: false,
  };
  const motes = [];
  for (let i = 0; i < MAX_MOTES; i++) {
    motes.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: MOTE.radius, gold: false, age: 0, phase: 0 });
  }
  const shades = [];
  for (let i = 0; i < MAX_SHADES; i++) {
    shades.push({
      active: false, kind: SHADE_DRIFTER, x: 0, y: 0, vx: 0, vy: 0, radius: 19,
      hp: 1, fade: 0, stun: 0, grazeCd: 0, wobble: 0, respawn: 0,
      mode: 'stalk', modeT: 0, aimX: 0, aimY: 0, seed: 0,
    });
  }
  const particles = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#ffffff', drag: 0 });
  }
  const popups = [];
  for (let i = 0; i < MAX_POPUPS; i++) {
    popups.push({ active: false, x: 0, y: 0, text: '', color: '#ffffff', size: 22, age: 0, life: 1 });
  }

  const state = {
    player, motes, shades, particles, popups,
    score: 0, lives: PLAYER.startLives, wave: 1, gathered: 0, quota: waveQuota(1),
    chain: 0, chainTimer: 0, mult: 1, charge: CHARGE.start,
    pulseT: 0, pulseCd: 0, pulseX: 0, pulseY: 0,
    phase: 'wave', bannerT: 0, time: 0, shake: 0, moteTimer: 0,
    deathCause: '', stats: { motes: 0, banished: 0, grazes: 0, bestChain: 0 },
  };

  function freeMote() {
    for (const m of motes) if (!m.active) return m;
    return null;
  }

  function spawnMote() {
    const m = freeMote();
    if (!m) return;
    const gold = random() < MOTE.goldChance;
    m.active = true;
    m.gold = gold;
    m.radius = gold ? MOTE.goldRadius : MOTE.radius;
    m.x = range(random, FIELD.wall + 40, FIELD.width - FIELD.wall - 40);
    m.y = range(random, FIELD.wall + 40, FIELD.height - FIELD.wall - 40);
    const a = random() * Math.PI * 2;
    m.vx = Math.cos(a) * MOTE.drift;
    m.vy = Math.sin(a) * MOTE.drift;
    m.age = 0;
    m.phase = random() * Math.PI * 2;
  }

  function pickShadeKind() {
    const mix = waveMix(state.wave);
    const total = mix[0] + mix[1] + mix[2];
    let roll = random() * total;
    for (let k = 0; k < 3; k++) {
      roll -= mix[k];
      if (roll < 0) return k;
    }
    return SHADE_DRIFTER;
  }

  function placeShade(s) {
    const spec = SHADE_KINDS[s.kind];
    s.radius = spec.radius;
    s.hp = spec.hp;
    s.fade = SHADE.spawnFade;
    s.stun = 0;
    s.grazeCd = 0;
    s.mode = 'stalk';
    s.modeT = range(random, 1.2, 2.6);
    s.seed = random() * Math.PI * 2;
    // Appear at an arena edge, never on top of the moth: every death stays readable.
    for (let tries = 0; tries < 12; tries++) {
      const edge = Math.floor(random() * 4);
      if (edge === 0) { s.x = range(random, 60, FIELD.width - 60); s.y = FIELD.wall + s.radius + 6; }
      else if (edge === 1) { s.x = range(random, 60, FIELD.width - 60); s.y = FIELD.height - FIELD.wall - s.radius - 6; }
      else if (edge === 2) { s.x = FIELD.wall + s.radius + 6; s.y = range(random, 60, FIELD.height - 60); }
      else { s.x = FIELD.width - FIELD.wall - s.radius - 6; s.y = range(random, 60, FIELD.height - 60); }
      if (dist2(s.x, s.y, player.x, player.y) > SHADE.minSpawnDist * SHADE.minSpawnDist) break;
    }
    s.vx = 0;
    s.vy = 0;
  }

  function spawnShades() {
    const want = waveShadeCount(state.wave);
    let placed = 0;
    for (const s of shades) {
      if (placed >= want) { s.active = false; continue; }
      s.active = true;
      s.kind = pickShadeKind();
      s.respawn = 0;
      placeShade(s);
      placed++;
    }
  }

  function burst(x, y, count, color, speed, size, life) {
    let made = 0;
    for (const p of particles) {
      if (p.active) continue;
      const a = random() * Math.PI * 2;
      const v = speed * (0.35 + random() * 0.85);
      p.active = true;
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * v;
      p.vy = Math.sin(a) * v;
      p.life = life * (0.5 + random() * 0.8);
      p.maxLife = p.life;
      p.size = size * (0.6 + random() * 0.8);
      p.color = color;
      p.drag = 2.6;
      made++;
      if (made >= count) break;
    }
  }

  function popup(x, y, text, color, size) {
    // Stack simultaneous popups upward so a multi-banish never prints over itself.
    let stacked = 0;
    for (const p of popups) if (p.active) stacked++;
    for (const p of popups) {
      if (p.active) continue;
      p.active = true;
      p.x = x + ((stacked % 3) - 1) * 14;
      p.y = y - (stacked % 4) * 27;
      p.text = text;
      p.color = color;
      p.size = size || 22;
      p.age = 0;
      p.life = 1.05;
      return;
    }
  }

  function lightRadius() {
    return CHARGE.lightBase + state.charge * CHARGE.lightPerCell;
  }

  function addScore(base, x, y, label, color) {
    const gained = base * state.mult;
    state.score += gained;
    if (label) popup(x, y, label, color || '#f5f0ff', 24);
    else popup(x, y, '+' + gained, color || '#f5f0ff', 20);
    return gained;
  }

  function startWave(wave) {
    state.wave = wave;
    state.gathered = 0;
    state.quota = waveQuota(wave);
    state.phase = 'wave';
    spawnShades();
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0;
    player.vy = 0;
    player.invulnerable = 1.2;
    player.dashT = 0;
    player.dashCd = 0;
    player.dead = false;
    for (const m of motes) m.active = false;
    for (const p of particles) p.active = false;
    for (const p of popups) p.active = false;
    state.score = 0;
    state.lives = PLAYER.startLives;
    state.chain = 0;
    state.chainTimer = 0;
    state.mult = 1;
    state.charge = CHARGE.start;
    state.pulseT = 0;
    state.pulseCd = 0;
    state.time = 0;
    state.shake = 0;
    state.moteTimer = 0.4;
    state.deathCause = '';
    state.stats = { motes: 0, banished: 0, grazes: 0, bestChain: 0 };
    for (let i = 0; i < 4; i++) spawnMote();
    startWave(1);
  }

  /** Screenshot staging: jump straight to a later wave with a lived-in score. */
  function stageWave(wave, score) {
    reset();
    state.score = score;
    state.charge = CHARGE.max;
    state.chain = 9;
    state.mult = 4;
    state.chainTimer = CHAIN.window;
    startWave(wave);
    state.gathered = Math.floor(state.quota / 2);
  }

  function firePulse() {
    state.charge -= CHARGE.pulseCost;
    state.pulseT = PULSE.growTime;
    state.pulseCd = PULSE.cooldown;
    state.pulseX = player.x;
    state.pulseY = player.y;
    let events = EVENT_PULSE;
    const light = lightRadius();
    for (const s of shades) {
      if (!s.active || s.fade > 0) continue;
      const d2 = dist2(s.x, s.y, player.x, player.y);
      if (d2 <= (light + s.radius) * (light + s.radius)) {
        s.hp -= 1;
        if (s.hp <= 0) {
          s.active = false;
          s.respawn = SHADE.respawnDelay;
          state.stats.banished++;
          burst(s.x, s.y, 22, '#b18cff', 320, 4, 0.7);
          burst(s.x, s.y, 10, '#ff3860', 200, 3, 0.5);
          addScore(SHADE_KINDS[s.kind].points, s.x, s.y - 24, 'BANISHED +' + SHADE_KINDS[s.kind].points * state.mult, '#d9c6ff');
          events |= EVENT_BANISH;
        } else {
          s.stun = PULSE.stunTime * 0.7;
          burst(s.x, s.y, 12, '#e056fd', 260, 4, 0.5);
          popup(s.x, s.y - 30, 'CRACKED!', '#f0b3ff', 22);
        }
      } else if (d2 <= (PULSE.radius + s.radius) * (PULSE.radius + s.radius)) {
        const d = Math.sqrt(d2) || 1;
        s.vx += ((s.x - player.x) / d) * PULSE.knockback;
        s.vy += ((s.y - player.y) / d) * PULSE.knockback;
        s.stun = Math.max(s.stun, PULSE.stunTime);
        if (s.kind === SHADE_DARTER) { s.mode = 'recover'; s.modeT = SHADE.darter.recover; }
      }
    }
    return events;
  }

  function hitPlayer(s) {
    state.lives -= 1;
    state.chain = 0;
    state.mult = 1;
    state.chainTimer = 0;
    state.shake = 0.55;
    burst(player.x, player.y, 30, '#ffd166', 380, 5, 0.8);
    burst(player.x, player.y, 16, '#ff9f43', 240, 4, 0.6);
    const names = ['a Drifter shade', 'a Darter shade', 'a Brute shade'];
    state.deathCause = 'Caught by ' + names[s.kind] + ' on wave ' + state.wave + '.';
    if (state.lives <= 0) {
      player.dead = true;
      for (const p of popups) p.active = false;
      return EVENT_HIT | EVENT_OVER;
    }
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0;
    player.vy = 0;
    player.invulnerable = PLAYER.invulnerable;
    state.charge = Math.max(state.charge, CHARGE.pulseCost);
    for (const sh of shades) if (sh.active) placeShade(sh);
    popup(player.x, player.y - 44, 'OUCH! ' + state.lives + (state.lives === 1 ? ' LIFE LEFT' : ' LIVES LEFT'), '#ff8098', 26);
    return EVENT_HIT;
  }

  function stepShade(s, dt) {
    if (s.fade > 0) {
      s.fade = Math.max(0, s.fade - dt);
      return;
    }
    const spec = SHADE_KINDS[s.kind];
    const speedScale = 1 + (state.wave - 1) * SHADE.speedPerWave;
    s.wobble += dt * 3.1;
    if (s.grazeCd > 0) s.grazeCd -= dt;
    if (s.stun > 0) {
      s.stun -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.max(0, 1 - 5 * dt);
      s.vy *= Math.max(0, 1 - 5 * dt);
      clampToField(s);
      return;
    }
    const dx = player.x - s.x;
    const dy = player.y - s.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    if (s.kind === SHADE_DARTER) {
      s.modeT -= dt;
      if (s.mode === 'stalk') {
        s.vx = (dx / d) * spec.speed * speedScale;
        s.vy = (dy / d) * spec.speed * speedScale;
        if (s.modeT <= 0 && d < 460) {
          s.mode = 'telegraph';
          s.modeT = spec.telegraph;
          s.aimX = player.x;
          s.aimY = player.y;
        }
      } else if (s.mode === 'telegraph') {
        s.vx = 0;
        s.vy = 0;
        s.aimX = player.x;
        s.aimY = player.y;
        if (s.modeT <= 0) {
          s.mode = 'dash';
          s.modeT = spec.dashTime;
          const adx = s.aimX - s.x;
          const ady = s.aimY - s.y;
          const ad = Math.sqrt(adx * adx + ady * ady) || 1;
          s.vx = (adx / ad) * spec.dashSpeed * speedScale;
          s.vy = (ady / ad) * spec.dashSpeed * speedScale;
        }
      } else if (s.mode === 'dash') {
        if (s.modeT <= 0) {
          s.mode = 'recover';
          s.modeT = spec.recover;
          s.vx *= 0.2;
          s.vy *= 0.2;
        }
      } else {
        s.vx *= Math.max(0, 1 - 4 * dt);
        s.vy *= Math.max(0, 1 - 4 * dt);
        if (s.modeT <= 0) {
          s.mode = 'stalk';
          s.modeT = range(random, 1.4, 2.8);
        }
      }
    } else {
      const wob = s.kind === SHADE_DRIFTER ? Math.sin(s.wobble + s.seed) * 46 : 0;
      const px = -dy / d;
      const py = dx / d;
      s.vx = (dx / d) * spec.speed * speedScale + px * wob;
      s.vy = (dy / d) * spec.speed * speedScale + py * wob;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    clampToField(s);
  }

  /**
   * One fixed step. `input` is {moveX, moveY, pulse, dash} with move in -1..1.
   * With `harmless` set (the title backdrop) shades drift but nothing can hurt or score.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.time += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.6);
    if (state.pulseCd > 0) state.pulseCd -= dt;
    if (state.pulseT > 0) state.pulseT = Math.max(0, state.pulseT - dt);
    if (player.dashCd > 0) player.dashCd -= dt;
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    // Chain decay.
    if (state.chainTimer > 0) {
      state.chainTimer -= dt;
      if (state.chainTimer <= 0) {
        state.chain = 0;
        state.mult = 1;
      }
    }

    // Wave banner: a breath between waves, shades held back.
    if (state.phase === 'banner') {
      state.bannerT -= dt;
      if (state.bannerT <= 0) {
        startWave(state.wave + 1);
        events |= EVENT_WAVE;
      }
    }

    // --- the moth ---
    player.flap += dt * (player.dashT > 0 ? 42 : 20);
    if (!player.dead) {
      let mx = input.moveX;
      let my = input.moveY;
      const ml = Math.sqrt(mx * mx + my * my);
      if (ml > 1) { mx /= ml; my /= ml; }
      if (input.dash && player.dashCd <= 0 && player.dashT <= 0 && !harmless) {
        player.dashT = PLAYER.dashTime;
        player.dashCd = PLAYER.dashCooldown;
        if (ml > 0.1) { player.dashX = mx; player.dashY = my; }
        else { player.dashX = Math.cos(player.face); player.dashY = Math.sin(player.face); }
        events |= EVENT_DASH;
        burst(player.x, player.y, 8, '#ffd166', 160, 3, 0.35);
      }
      if (player.dashT > 0) {
        player.dashT -= dt;
        player.vx = player.dashX * PLAYER.dashSpeed;
        player.vy = player.dashY * PLAYER.dashSpeed;
      } else {
        player.vx += mx * PLAYER.accel * dt;
        player.vy += my * PLAYER.accel * dt;
        const damp = Math.max(0, 1 - PLAYER.friction * dt);
        player.vx *= damp;
        player.vy *= damp;
        const sp = Math.sqrt(player.vx * player.vx + player.vy * player.vy);
        if (sp > PLAYER.maxSpeed) {
          player.vx = (player.vx / sp) * PLAYER.maxSpeed;
          player.vy = (player.vy / sp) * PLAYER.maxSpeed;
        }
      }
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      clampToField(player);
      if (ml > 0.1) player.face = Math.atan2(my, mx);
      if (input.pulse && state.pulseCd <= 0 && state.charge >= CHARGE.pulseCost && !harmless) {
        events |= firePulse();
      }
    }

    // --- motes ---
    state.moteTimer -= dt;
    let aliveMotes = 0;
    for (const m of motes) if (m.active) aliveMotes++;
    if (state.moteTimer <= 0) {
      if (aliveMotes < MOTE.maxAlive) spawnMote();
      state.moteTimer = MOTE.spawnEvery * (0.7 + random() * 0.6);
    }
    for (const m of motes) {
      if (!m.active) continue;
      m.age += dt;
      if (m.age > MOTE.lifetime) { m.active = false; continue; }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x < FIELD.wall + m.radius || m.x > FIELD.width - FIELD.wall - m.radius) m.vx *= -1;
      if (m.y < FIELD.wall + m.radius || m.y > FIELD.height - FIELD.wall - m.radius) m.vy *= -1;
      clampToField(m);
      if (harmless || player.dead) continue;
      const rr = m.radius + player.radius + 4;
      if (dist2(m.x, m.y, player.x, player.y) <= rr * rr) {
        m.active = false;
        state.stats.motes++;
        state.gathered++;
        state.chain++;
        state.chainTimer = CHAIN.window;
        state.mult = Math.min(CHAIN.maxMult, 1 + Math.floor(state.chain / CHAIN.perStep));
        if (state.chain > state.stats.bestChain) state.stats.bestChain = state.chain;
        state.charge = Math.min(CHARGE.max, state.charge + (m.gold ? MOTE.goldCharge : MOTE.charge));
        // Daring: gathered with a shade breathing down your neck pays triple.
        let daring = false;
        for (const s of shades) {
          if (s.active && s.fade <= 0 && dist2(s.x, s.y, player.x, player.y) < 110 * 110) { daring = true; break; }
        }
        const base = (m.gold ? MOTE.goldPoints : MOTE.points) * (daring ? 3 : 1);
        burst(m.x, m.y, m.gold ? 18 : 11, m.gold ? '#ffd93d' : '#57f7ff', 240, 3.4, 0.55);
        addScore(base, m.x, m.y - 18, daring ? 'DARING +' + base * state.mult : null, daring ? '#ffd93d' : (m.gold ? '#ffe98a' : '#a8fbff'));
        events |= m.gold ? EVENT_GOLD : EVENT_COLLECT;
        if (state.phase === 'wave' && state.gathered >= state.quota) {
          state.phase = 'banner';
          state.bannerT = WAVE.bannerTime;
          const bonus = WAVE.clearBonusPerWave * state.wave;
          state.score += bonus;
          popup(FIELD.width / 2, FIELD.height / 2 - 90, 'WAVE ' + state.wave + ' CLEAR! +' + bonus, '#3dffb0', 34);
          if ((state.wave + 1) % WAVE.lifeEveryWaves === 0 && state.lives < PLAYER.maxLives) {
            state.lives++;
            popup(FIELD.width / 2, FIELD.height / 2 - 44, 'EXTRA LIFE!', '#ffd166', 28);
          }
          for (const s of shades) {
            if (s.active) burst(s.x, s.y, 14, '#8b5cf6', 260, 4, 0.6);
            s.active = false;
            s.respawn = 0;
          }
          events |= EVENT_WAVE;
        }
      }
    }

    // --- shades ---
    for (const s of shades) {
      if (!s.active) {
        if (s.respawn > 0 && state.phase === 'wave') {
          s.respawn -= dt;
          if (s.respawn <= 0) {
            s.active = true;
            s.kind = pickShadeKind();
            placeShade(s);
          }
        }
        continue;
      }
      if (state.phase !== 'wave') continue;
      stepShade(s, dt);
      if (harmless || player.dead || s.fade > 0) continue;
      const touch = s.radius + player.radius - 3;
      const d2 = dist2(s.x, s.y, player.x, player.y);
      if (d2 <= touch * touch) {
        if (player.invulnerable <= 0 && player.dashT <= 0) {
          events |= hitPlayer(s);
          if (player.dead) break;
        }
      } else if (s.grazeCd <= 0 && player.invulnerable <= 0) {
        const grazeR = touch + GRAZE.band;
        if (d2 <= grazeR * grazeR) {
          s.grazeCd = GRAZE.cooldown;
          state.stats.grazes++;
          state.charge = Math.min(CHARGE.max, state.charge + 0.5);
          burst(player.x, player.y, 6, '#ffb3c8', 180, 2.6, 0.4);
          addScore(GRAZE.points, player.x, player.y - 30, 'GRAZE +' + GRAZE.points * state.mult, '#ffb3c8');
          events |= EVENT_GRAZE;
        }
      }
    }

    // --- particles & popups ---
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const drag = Math.max(0, 1 - p.drag * dt);
      p.vx *= drag;
      p.vy *= drag;
    }
    for (const p of popups) {
      if (!p.active) continue;
      p.age += dt;
      p.y -= 42 * dt;
      if (p.age >= p.life) p.active = false;
    }

    return events;
  }

  reset();
  return { state, reset, step, stageWave, lightRadius };
}
