// The rules of LUMENFALL with no drawing and no browser in it: the ship, its
// weapons, the swarm, the boss, waves, combo scoring and every collision.
// step() advances one fixed step and returns what happened as bit flags, so the
// caller can play sounds and announce screens without the world knowing about
// either. Effects live in particles.js; the world asks for them by name.
import {
  BOSS, BOLT, COMBO, ENEMIES, FIELD, GEM, NOVA, ORB, PALETTE, PLAYER, RISK, WAVE,
} from './config.js';
import { range } from './rng.js';
import { createFx } from './particles.js';
import { createArsenal, powerupLabel } from './weapons.js';
import { spawnEnemy, spawnMites, stepEnemy, enemyDisplayName, KIND_CLUSTER, KIND_AEGIS, KIND_LANCER } from './enemies.js';
import { createBoss, stepBoss } from './boss.js';
import { createDirector, isBossWave } from './waves.js';

export const EVENT_SHOOT = 1;
export const EVENT_KILL = 2;
export const EVENT_GEM = 4;
export const EVENT_POWERUP = 8;
export const EVENT_PLAYER_HIT = 16;
export const EVENT_SHIELD_POP = 32;
export const EVENT_NOVA = 64;
export const EVENT_DASH = 128;
export const EVENT_WAVE_CLEAR = 256;
export const EVENT_WAVE_START = 512;
export const EVENT_BOSS_WARN = 1024;
export const EVENT_BOSS_DOWN = 2048;
export const EVENT_GRAZE = 4096;
export const EVENT_POINTBLANK = 8192;
export const EVENT_OVER = 16384;
export const EVENT_BOSS_BURST = 32768;

const KIND_COLORS = {
  shard: PALETTE.shard, serpent: PALETTE.serpent, orbiter: PALETTE.orbiter,
  cluster: PALETTE.cluster, mini: PALETTE.mini, lancer: PALETTE.lancer, aegis: PALETTE.aegis,
};

const WAVE_SUBTITLES = {
  1: 'SHARDS INBOUND',
  2: 'SERPENTS WEAVE IN',
  3: 'CLUSTERS DETECTED',
  4: 'ORBITERS OPEN FIRE',
  6: 'LANCERS APPROACH',
  8: 'AEGIS SIGNATURE',
  11: 'THE SWARM THICKENS',
  14: 'NO MERCY',
};

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const fx = createFx(random);
  const arsenal = createArsenal(random);
  let nextId = 1;

  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0,
    radius: PLAYER.radius, aim: -Math.PI / 2,
    invulnerable: 0, dashT: 0, dashCd: 0, dashX: 1, dashY: 0,
    fireCd: 0, dead: false, shield: false, trailT: 0,
  };

  const state = {
    player, enemies: [], boss: null, director: null, fx, arsenal,
    score: 0, lives: PLAYER.startLives, wave: 1,
    chain: 0, chainTimer: 0, mult: 1,
    weapon: 1, novas: PLAYER.startNovas, rapidT: 0, magnetT: 0,
    phase: 'wave', bannerT: 0, bannerTitle: '', bannerSub: '',
    time: 0, trauma: 0, novaFlash: 0, hurtFlash: 0, hurtAngle: 0,
    deathCause: '', waveKills: 0,
    stats: { kills: 0, gems: 0, grazes: 0, pointBlanks: 0, bestChain: 0, novasUsed: 0, bossKills: 0 },
  };

  function addTrauma(amount) {
    state.trauma = Math.min(1, state.trauma + amount);
  }

  function addScore(base, x, y, label, color, size) {
    const gained = base * state.mult;
    state.score += gained;
    fx.popup(x, y, label || ('+' + gained), color || PALETTE.text, size || 20);
    return gained;
  }

  function bumpChain() {
    state.chain++;
    state.chainTimer = COMBO.window;
    state.mult = Math.min(COMBO.maxMult, 1 + Math.floor(state.chain / COMBO.perStep));
    if (state.chain > state.stats.bestChain) state.stats.bestChain = state.chain;
  }

  function startWave(wave) {
    state.wave = wave;
    state.phase = 'wave';
    state.waveKills = 0;
    state.director = createDirector(wave, random);
    state.bannerTitle = isBossWave(wave) ? 'WARNING' : 'WAVE ' + wave;
    state.bannerSub = isBossWave(wave) ? BOSS.name + ' APPROACHES' : (WAVE_SUBTITLES[wave] || 'HOLD THE LINE');
    state.bannerT = isBossWave(wave) ? 2.6 : 1.7;
    return isBossWave(wave) ? EVENT_BOSS_WARN : EVENT_WAVE_START;
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0; player.vy = 0;
    player.invulnerable = 1;
    player.dashT = 0; player.dashCd = 0; player.fireCd = 0;
    player.dead = false;
    player.shield = false;
    state.enemies = [];
    state.boss = null;
    arsenal.clear();
    fx.clear();
    state.score = 0;
    state.lives = PLAYER.startLives;
    state.chain = 0; state.chainTimer = 0; state.mult = 1;
    state.weapon = 1;
    state.novas = PLAYER.startNovas;
    state.rapidT = 0; state.magnetT = 0;
    state.time = 0; state.trauma = 0; state.novaFlash = 0; state.hurtFlash = 0;
    state.deathCause = '';
    state.stats = { kills: 0, gems: 0, grazes: 0, pointBlanks: 0, bestChain: 0, novasUsed: 0, bossKills: 0 };
    startWave(1);
  }

  /** Screenshot staging: jump to a later wave with a lived-in run behind it. */
  function stageWave(wave, opts) {
    reset();
    const o = opts || {};
    state.score = o.score || 0;
    state.lives = o.lives || PLAYER.startLives;
    state.weapon = o.weapon || 1;
    state.novas = o.novas !== undefined ? o.novas : PLAYER.startNovas;
    state.chain = o.chain || 0;
    state.mult = Math.min(COMBO.maxMult, 1 + Math.floor(state.chain / COMBO.perStep));
    state.chainTimer = COMBO.window;
    state.stats.kills = o.kills || 0;
    state.stats.bestChain = state.chain;
    startWave(wave);
    state.bannerT = 0;
  }

  /** Screenshot staging helper: place one enemy directly (real rules take over). */
  function debugSpawn(kind, x, y, elite) {
    const e = spawnEnemy(kind, x, y, state.wave, elite, random);
    e.id = nextId++;
    e.emerge = 0;
    state.enemies.push(e);
    return e;
  }

  function spawnFromOrder(order) {
    if (order.kind === 'boss') {
      state.boss = createBoss(state.wave, random);
      return;
    }
    const e = spawnEnemy(order.kind, order.x, order.y, state.wave, order.elite, random);
    e.id = nextId++;
    state.enemies.push(e);
    fx.ring(order.x, order.y, e.radius * 1.7, KIND_COLORS[order.kind], 3, 0.3);
    fx.burst(order.x, order.y, 7, KIND_COLORS[order.kind], 170, 2.6, 0.35);
  }

  function killEnemy(e, byNova) {
    e.dead = true;
    state.stats.kills++;
    state.waveKills++;
    const color = e.elite ? PALETTE.elite : KIND_COLORS[e.kind];
    fx.explode(e.x, e.y, color, e.kind === KIND_AEGIS ? 1.9 : 1);
    arsenal.dropGems(e.x, e.y, e.gems);
    const d2 = dist2(e.x, e.y, player.x, player.y);
    const pointBlank = !byNova && d2 < RISK.pointBlankRange * RISK.pointBlankRange && !player.dead;
    bumpChain();
    if (pointBlank) {
      state.stats.pointBlanks++;
      addScore(e.points * RISK.pointBlankBonus, e.x, e.y - 20, 'POINT BLANK +' + e.points * RISK.pointBlankBonus * state.mult, PALETTE.gold, 24);
    } else {
      addScore(e.points, e.x, e.y - 16, null, e.elite ? PALETTE.gold : PALETTE.text, e.elite ? 26 : 19);
    }
    if (e.kind === KIND_CLUSTER) {
      for (const m of spawnMites(e, state.wave, random)) {
        m.id = nextId++;
        state.enemies.push(m);
      }
    }
    if (e.elite || e.kind === KIND_AEGIS) {
      arsenal.dropPowerup(e.x, e.y, arsenal.rollPowerup(state.weapon, state.lives));
    } else if (random() < 0.035) {
      arsenal.dropPowerup(e.x, e.y, arsenal.rollPowerup(state.weapon, state.lives));
    }
    addTrauma(e.kind === KIND_AEGIS ? 0.22 : 0.07);
    return pointBlank ? EVENT_KILL | EVENT_POINTBLANK : EVENT_KILL;
  }

  function damageEnemy(e, amount, fromX, fromY) {
    e.hp -= amount;
    e.flash = 0.09;
    const dx = e.x - fromX;
    const dy = e.y - fromY;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    e.kx += (dx / d) * 150;
    e.ky += (dy / d) * 150;
    fx.burst(e.x, e.y, 3, '#ffffff', 200, 2.2, 0.22);
    if (e.hp <= 0 && !e.dead) return killEnemy(e, false);
    return 0;
  }

  function killBoss() {
    const boss = state.boss;
    state.boss = null;
    state.stats.bossKills++;
    state.stats.kills++;
    bumpChain();
    fx.explode(boss.x, boss.y, PALETTE.boss, 3.2);
    fx.explode(boss.x, boss.y, PALETTE.bossCore, 2.2);
    fx.ring(boss.x, boss.y, 260, PALETTE.bossCore, 7, 0.6);
    arsenal.dropGems(boss.x, boss.y, 14);
    arsenal.dropPowerup(boss.x - 40, boss.y, 'weapon');
    arsenal.dropPowerup(boss.x + 40, boss.y, state.lives < PLAYER.maxLives ? 'life' : 'nova');
    addScore(BOSS.points, boss.x, boss.y - 40, BOSS.name + ' DOWN +' + BOSS.points * state.mult, PALETTE.gold, 34);
    addTrauma(0.85);
    arsenal.clearOrbs();
    return EVENT_BOSS_DOWN | EVENT_KILL;
  }

  function hitPlayer(sourceLabel, fromX, fromY) {
    if (player.shield) {
      player.shield = false;
      player.invulnerable = 1.4;
      fx.ring(player.x, player.y, 60, PALETTE.orbiter, 5, 0.4);
      fx.burst(player.x, player.y, 16, PALETTE.orbiter, 280, 3, 0.45);
      fx.popup(player.x, player.y - 34, 'SHIELD DOWN!', PALETTE.orbiter, 24);
      addTrauma(0.3);
      return EVENT_SHIELD_POP;
    }
    state.lives--;
    state.chain = 0;
    state.mult = 1;
    state.chainTimer = 0;
    state.hurtFlash = 0.5;
    state.hurtAngle = Math.atan2(fromY - player.y, fromX - player.x);
    fx.explode(player.x, player.y, PALETTE.shipCore, 1.8);
    fx.shards(player.x, player.y, 10, PALETTE.shipWing, player.aim + Math.PI, 2.4, 320);
    addTrauma(0.7);
    state.deathCause = sourceLabel + ' on wave ' + state.wave + '.';
    if (state.lives <= 0) {
      player.dead = true;
      for (const p of fx.popups) p.active = false; // the game-over screen speaks alone
      return EVENT_PLAYER_HIT | EVENT_OVER;
    }
    state.weapon = Math.max(1, state.weapon - 1);
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0; player.vy = 0;
    player.invulnerable = PLAYER.invulnerable;
    arsenal.clearOrbs();
    fx.ring(player.x, player.y, 90, PALETTE.shipCore, 4, 0.45);
    fx.popup(player.x, player.y - 40, 'SHIP LOST — ' + state.lives + (state.lives === 1 ? ' LEFT' : ' LEFT'), '#ff8098', 26);
    return EVENT_PLAYER_HIT;
  }

  function applyPowerup(kind, x, y) {
    let label = powerupLabel(kind);
    if (kind === 'weapon') {
      if (state.weapon < 5) state.weapon++;
      else { state.score += 500 * state.mult; label = 'WEAPON MAX +500'; }
    } else if (kind === 'shield') {
      player.shield = true;
    } else if (kind === 'nova') {
      state.novas = Math.min(PLAYER.maxNovas, state.novas + 1);
    } else if (kind === 'rapid') {
      state.rapidT = 8;
    } else if (kind === 'magnet') {
      state.magnetT = 10;
    } else if (kind === 'life') {
      state.lives = Math.min(PLAYER.maxLives, state.lives + 1);
    }
    fx.popup(x, y - 18, label + '!', PALETTE.gold, 25);
    fx.ring(x, y, 44, PALETTE.gold, 3.5, 0.35);
    fx.burst(x, y, 12, PALETTE.gold, 240, 3, 0.4);
    return EVENT_POWERUP;
  }

  function fireNova() {
    state.novas--;
    state.stats.novasUsed++;
    state.novaFlash = NOVA.flashTime;
    addTrauma(0.55);
    fx.ring(player.x, player.y, 720, '#ffffff', 9, 0.55);
    fx.ring(player.x, player.y, 480, PALETTE.shipCore, 6, 0.45);
    fx.burst(player.x, player.y, 40, PALETTE.shipCore, 520, 3.4, 0.6);
    arsenal.clearOrbs();
    let events = EVENT_NOVA;
    for (const e of state.enemies) {
      if (e.dead || e.emerge > 0) continue;
      e.hp -= NOVA.damage;
      e.flash = 0.12;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      e.kx += (dx / d) * 420;
      e.ky += (dy / d) * 420;
      if (e.hp <= 0) events |= killEnemy(e, true);
    }
    if (state.boss) {
      state.boss.hp -= 34;
      state.boss.flash = 0.15;
      if (state.boss.hp <= 0) events |= killBoss();
    }
    fx.popup(player.x, player.y - 46, 'NOVA!', '#ffffff', 30);
    return events;
  }

  function stepPlayer(dt, input, harmless) {
    let events = 0;
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.dashCd > 0) player.dashCd -= dt;
    if (player.fireCd > 0) player.fireCd -= dt;
    if (player.dead) return events;

    const adx = input.aimX - player.x;
    const ady = input.aimY - player.y;
    if (adx * adx + ady * ady > 25) player.aim = Math.atan2(ady, adx);

    let mx = input.moveX;
    let my = input.moveY;
    const ml = Math.sqrt(mx * mx + my * my);
    if (ml > 1) { mx /= ml; my /= ml; }

    if (input.dash && player.dashCd <= 0 && player.dashT <= 0 && !harmless) {
      player.dashT = PLAYER.dashTime;
      player.dashCd = PLAYER.dashCooldown;
      if (ml > 0.1) { player.dashX = mx; player.dashY = my; }
      else { player.dashX = Math.cos(player.aim); player.dashY = Math.sin(player.aim); }
      player.invulnerable = Math.max(player.invulnerable, PLAYER.dashTime + 0.05);
      events |= EVENT_DASH;
      fx.burst(player.x, player.y, 8, PALETTE.shipCore, 170, 2.6, 0.3);
    }

    if (player.dashT > 0) {
      player.dashT -= dt;
      player.vx = player.dashX * PLAYER.dashSpeed;
      player.vy = player.dashY * PLAYER.dashSpeed;
      fx.puff(player.x, player.y, -player.vx * 0.08, -player.vy * 0.08, 9, PALETTE.shipCore, 0.22);
    } else {
      player.vx += mx * PLAYER.accel * dt;
      player.vy += my * PLAYER.accel * dt;
      const damp = Math.max(0, 1 - PLAYER.friction * dt);
      player.vx *= damp;
      player.vy *= damp;
      const sp = Math.sqrt(player.vx * player.vx + player.vy * player.vy);
      if (sp > PLAYER.maxSpeed) {
        player.vx = player.vx / sp * PLAYER.maxSpeed;
        player.vy = player.vy / sp * PLAYER.maxSpeed;
      }
    }
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.x = Math.min(FIELD.width - FIELD.wall - player.radius, Math.max(FIELD.wall + player.radius, player.x));
    player.y = Math.min(FIELD.height - FIELD.wall - player.radius, Math.max(FIELD.wall + player.radius, player.y));

    // Engine trail: a steady ribbon of glow behind the ship.
    player.trailT -= dt;
    const speed = Math.sqrt(player.vx * player.vx + player.vy * player.vy);
    if (player.trailT <= 0 && speed > 60) {
      player.trailT = 0.03;
      fx.puff(player.x - Math.cos(player.aim) * 12, player.y - Math.sin(player.aim) * 12,
        -player.vx * 0.22 + range(random, -14, 14), -player.vy * 0.22 + range(random, -14, 14),
        4.5 + speed * 0.006, PALETTE.flame, 0.2);
    }

    if (input.firing && player.fireCd <= 0 && !harmless) {
      if (arsenal.fireVolley(player, state.weapon, player.aim, state.rapidT > 0)) {
        player.fireCd = arsenal.fireCooldown(state.weapon, state.rapidT > 0);
        events |= EVENT_SHOOT;
        fx.puff(player.x + Math.cos(player.aim) * 20, player.y + Math.sin(player.aim) * 20,
          Math.cos(player.aim) * 60, Math.sin(player.aim) * 60, 6, PALETTE.bolt, 0.1);
        player.vx -= Math.cos(player.aim) * 9;
        player.vy -= Math.sin(player.aim) * 9;
      }
    }
    if (input.nova && state.novas > 0 && !harmless) {
      events |= fireNova();
    }
    return events;
  }

  function stepCollisions(dt) {
    let events = 0;
    // Bolts against enemies and the boss.
    for (const b of arsenal.bolts) {
      if (!b.active) continue;
      if (state.boss && !state.boss.dead) {
        const boss = state.boss;
        const rr = boss.radius * 0.94 + BOLT.radius;
        if (dist2(b.x, b.y, boss.x, boss.y) <= rr * rr) {
          boss.hp -= boss.coreOpen > 0 ? BOLT.damage * 2 : BOLT.damage;
          boss.flash = 0.08;
          fx.burst(b.x, b.y, 3, PALETTE.bossCore, 220, 2.4, 0.2);
          b.active = false;
          if (boss.hp <= 0) events |= killBoss();
          continue;
        }
      }
      for (const e of state.enemies) {
        if (e.dead || e.emerge > 0) continue;
        if (b.hitMark === e.id) continue;
        const rr = e.radius + BOLT.radius;
        if (dist2(b.x, b.y, e.x, e.y) <= rr * rr) {
          b.hitMark = e.id;
          events |= damageEnemy(e, BOLT.damage, b.x - b.vx * 0.02, b.y - b.vy * 0.02);
          if (b.pierce > 0) b.pierce--;
          else { b.active = false; break; }
        }
      }
    }
    if (player.dead) return events;

    // Enemy orbs against the ship, with graze detection on near misses.
    if (player.invulnerable <= 0) {
      for (const o of arsenal.orbs) {
        if (!o.active) continue;
        const touch = ORB.radius + player.radius - 2;
        const d2 = dist2(o.x, o.y, player.x, player.y);
        if (d2 <= touch * touch) {
          o.active = false;
          events |= hitPlayer('Shot down by enemy fire', o.x, o.y);
          if (player.dead) return events;
          break;
        }
        const grazeR = touch + RISK.grazeBand;
        if (!o.grazed && d2 <= grazeR * grazeR) {
          o.grazed = true;
          state.stats.grazes++;
          bumpChain();
          addScore(RISK.grazePoints, player.x, player.y - 30, 'GRAZE +' + RISK.grazePoints * state.mult, '#ffb3c8', 20);
          fx.burst(player.x, player.y, 5, '#ffb3c8', 170, 2.4, 0.3);
          events |= EVENT_GRAZE;
        }
      }
    }
    // Hull contact: the ship takes the hit, the enemy takes a ram.
    if (player.invulnerable <= 0 && player.dashT <= 0) {
      for (const e of state.enemies) {
        if (e.dead || e.emerge > 0) continue;
        const touch = e.radius + player.radius - 3;
        if (dist2(e.x, e.y, player.x, player.y) <= touch * touch) {
          const label = e.kind === KIND_LANCER && e.mode === 'lunge'
            ? 'Speared by a Lancer'
            : 'Ram-destroyed by a ' + enemyDisplayName(e.kind);
          events |= damageEnemy(e, 4, player.x, player.y);
          events |= hitPlayer(label, e.x, e.y);
          if (player.dead) return events;
          break;
        }
      }
      if (state.boss && !player.dead) {
        const boss = state.boss;
        const touch = boss.radius * 0.9 + player.radius;
        if (dist2(boss.x, boss.y, player.x, player.y) <= touch * touch) {
          events |= hitPlayer('Crushed by the ' + BOSS.name, boss.x, boss.y);
          if (player.dead) return events;
        }
      }
    }
    // Gems and powerups.
    for (const g of arsenal.gems) {
      if (!g.active) continue;
      const rr = GEM.radius + player.radius + 6;
      if (dist2(g.x, g.y, player.x, player.y) <= rr * rr) {
        g.active = false;
        state.stats.gems++;
        bumpChain();
        state.score += GEM.points * state.mult; // gems pay silently; kills do the shouting
        fx.burst(g.x, g.y, 5, PALETTE.gem, 170, 2.4, 0.3);
        events |= EVENT_GEM;
      }
    }
    for (const d of arsenal.drops) {
      if (!d.active) continue;
      const rr = 17 + player.radius + 4;
      if (dist2(d.x, d.y, player.x, player.y) <= rr * rr) {
        d.active = false;
        events |= applyPowerup(d.kind, d.x, d.y);
      }
    }
    return events;
  }

  /** Enemies shoulder each other aside so the swarm reads as bodies, not a stack. */
  function separateEnemies() {
    const list = state.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const rr = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < rr * rr) {
          const d = Math.sqrt(d2);
          const push = (rr - d) / d * 0.5;
          a.x -= dx * push * 0.6;
          a.y -= dy * push * 0.6;
          b.x += dx * push * 0.6;
          b.y += dy * push * 0.6;
        }
      }
    }
  }

  function step(dt, input, harmless) {
    let events = 0;
    state.time += dt;
    state.trauma = Math.max(0, state.trauma - dt * 1.7);
    if (state.novaFlash > 0) state.novaFlash = Math.max(0, state.novaFlash - dt);
    if (state.hurtFlash > 0) state.hurtFlash = Math.max(0, state.hurtFlash - dt);
    if (state.bannerT > 0) state.bannerT = Math.max(0, state.bannerT - dt);
    if (state.rapidT > 0) state.rapidT = Math.max(0, state.rapidT - dt);
    if (state.magnetT > 0) state.magnetT = Math.max(0, state.magnetT - dt);
    if (state.chainTimer > 0) {
      state.chainTimer -= dt;
      if (state.chainTimer <= 0) { state.chain = 0; state.mult = 1; }
    }

    if (harmless) {
      // Title backdrop: a loose patrol of shards circling the arena centre.
      const cx = FIELD.width / 2 + Math.cos(state.time * 0.4) * 260;
      const cy = FIELD.height / 2 + Math.sin(state.time * 0.55) * 150;
      const ghost = { x: cx, y: cy, vx: 0, vy: 0, radius: 10, dead: false };
      if (state.enemies.length < 9 && random() < dt * 1.4) {
        const e = spawnEnemy(random() < 0.6 ? 'shard' : 'serpent', range(random, 80, FIELD.width - 80), range(random, 80, FIELD.height - 80), 3, false, random);
        e.id = nextId++;
        e.emerge = 0;
        state.enemies.push(e);
      }
      for (const e of state.enemies) stepEnemy(e, dt, { player: ghost, random, fireOrb: () => {} });
      separateEnemies();
      // Ambient sparkles so the title sky breathes behind the logo.
      if (random() < dt * 2.2) {
        fx.burst(range(random, 80, FIELD.width - 80), range(random, 80, FIELD.height - 80), 7, '#57f7ff', 90, 2.4, 0.7);
      }
      if (random() < dt * 0.7) {
        fx.ring(range(random, 120, FIELD.width - 120), range(random, 120, FIELD.height - 120), 60, '#8b6bff', 3, 0.6);
      }
      fx.step(dt);
      return events;
    }

    if (state.phase === 'banner') {
      state.bannerT -= dt;
      if (state.bannerT <= 0) events |= startWave(state.wave + 1);
    }

    events |= stepPlayer(dt, input, false);

    // The director feeds the wave; the boss launches its own escorts.
    if (state.phase === 'wave' && state.director) {
      const orders = state.director.update(dt, state.enemies.length, player);
      for (const order of orders) spawnFromOrder(order);
    }

    const enemyCtx = {
      player, random,
      fireOrb: (x, y, angle, scale) => arsenal.fireOrb(x, y, angle, scale),
    };
    for (const e of state.enemies) {
      if (!e.dead) stepEnemy(e, dt, enemyCtx);
    }
    separateEnemies();

    if (state.boss) {
      const bossEvent = stepBoss(state.boss, dt, {
        player, random, time: state.time,
        fireOrb: (x, y, angle, scale) => arsenal.fireOrb(x, y, angle, scale),
        fireOrbRing: (x, y, count, base, scale, gap) => arsenal.fireOrbRing(x, y, count, base, scale, gap),
        launchMinions: (boss) => {
          for (let i = 0; i < 3; i++) {
            const kind = i === 0 ? 'serpent' : 'shard';
            const e = spawnEnemy(kind, boss.x + (i - 1) * 60, boss.y + 60, state.wave, false, random);
            e.id = nextId++;
            state.enemies.push(e);
            fx.ring(e.x, e.y, 26, KIND_COLORS[kind], 3, 0.3);
          }
        },
      });
      if (bossEvent === 'burst' || bossEvent === 'ring' || bossEvent === 'charge') events |= EVENT_BOSS_BURST;
      if (bossEvent === 'phase') {
        fx.popup(state.boss.x, Math.max(160, state.boss.y - 84), 'PHASE ' + state.boss.phase + '!', PALETTE.danger, 28);
        fx.ring(state.boss.x, state.boss.y, 130, PALETTE.danger, 5, 0.45);
        addTrauma(0.3);
      }
      if (bossEvent === 'chargeWarn') fx.popup(state.boss.x, Math.max(160, state.boss.y - 84), 'CHARGE INCOMING!', PALETTE.danger, 24);
    }

    const targets = state.boss ? state.enemies.concat([state.boss]) : state.enemies;
    arsenal.step(dt, player, targets, state.magnetT > 0);
    events |= stepCollisions(dt);
    state.enemies = state.enemies.filter((e) => !e.dead);

    if (state.phase === 'wave' && state.director && !player.dead) {
      if (state.director.isDone(state.enemies.length, !!state.boss)) {
        state.phase = 'banner';
        state.bannerT = WAVE.bannerTime;
        const bonus = WAVE.clearBonusPerWave * state.wave;
        state.score += bonus;
        state.bannerTitle = 'WAVE ' + state.wave + ' CLEAR';
        state.bannerSub = 'BONUS +' + bonus;
        if ((state.wave + 1) % WAVE.lifeEveryWaves === 0 && state.lives < PLAYER.maxLives) {
          state.lives++;
          state.bannerSub += ' · EXTRA SHIP';
        }
        fx.ring(player.x, player.y, 180, PALETTE.good, 5, 0.5);
        events |= EVENT_WAVE_CLEAR;
      }
    }

    fx.step(dt);
    return events;
  }

  reset();
  return { state, reset, step, stageWave, debugSpawn };
}
