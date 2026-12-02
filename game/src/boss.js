// The DREADNOUGHT: the boss that closes every fifth wave. A rotating siege core
// with three health phases — aimed bursts, then spirals and minion launches,
// then telegraphed charges across the arena. Its weak core flashes open between
// attacks; the world resolves bolt hits against `boss.radius` and reads `phase`
// and `flash` for the health bar and the core's glow.
import { BOSS, FIELD } from './config.js';
import { range } from './rng.js';

export function createBoss(wave, random) {
  const tier = Math.floor(wave / BOSS.everyWaves);
  const hp = BOSS.baseHp + (tier - 1) * BOSS.hpPerTier;
  return {
    x: FIELD.width / 2, y: -90,
    vx: 0, vy: 0,
    radius: BOSS.radius,
    hp, maxHp: hp,
    tier,
    angle: 0,
    flash: 0,
    phase: 1,
    mode: 'enter', // enter -> hover <-> attack patterns -> charge -> recover
    modeT: 0,
    attackT: 1.6,
    spiralA: 0,
    spiralT: 0,
    chargeX: 0, chargeY: 0,
    minionT: 6,
    coreOpen: 0, // >0 while the weak core is exposed (renderer pulses it)
    dead: false,
    seed: random() * Math.PI * 2,
  };
}

function phaseOf(boss) {
  const frac = boss.hp / boss.maxHp;
  if (frac > 0.66) return 1;
  if (frac > 0.33) return 2;
  return 3;
}

/**
 * Advance the boss. `ctx` provides the player, orb firing (single + ring), a
 * minion launcher and the random source. Returns an event string when something
 * loud happens ('burst', 'ring', 'charge', 'minions', 'phase') for sound cues.
 */
export function stepBoss(boss, dt, ctx) {
  const { player, random } = ctx;
  let event = '';
  if (boss.flash > 0) boss.flash = Math.max(0, boss.flash - dt);
  if (boss.coreOpen > 0) boss.coreOpen = Math.max(0, boss.coreOpen - dt);
  boss.angle += dt * (boss.phase === 3 ? 0.9 : 0.5);

  const newPhase = phaseOf(boss);
  if (newPhase !== boss.phase) {
    boss.phase = newPhase;
    boss.coreOpen = 1.6;
    event = 'phase';
  }

  if (boss.mode === 'enter') {
    boss.y += 130 * dt;
    if (boss.y >= 205) {
      boss.y = 205;
      boss.mode = 'hover';
      boss.modeT = 0;
    }
    return event;
  }

  if (boss.mode === 'chargeTelegraph') {
    boss.modeT -= dt;
    boss.chargeX = player.x;
    boss.chargeY = player.y;
    boss.vx *= Math.max(0, 1 - 6 * dt);
    boss.vy *= Math.max(0, 1 - 6 * dt);
    if (boss.modeT <= 0) {
      const dx = boss.chargeX - boss.x;
      const dy = boss.chargeY - boss.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      boss.vx = (dx / d) * 560;
      boss.vy = (dy / d) * 560;
      boss.mode = 'charge';
      boss.modeT = 0.85;
      event = 'charge';
    }
  } else if (boss.mode === 'charge') {
    boss.modeT -= dt;
    if (boss.modeT <= 0) {
      boss.mode = 'recover';
      boss.modeT = 1.1;
      boss.coreOpen = 1.4;
      boss.vx *= 0.2;
      boss.vy *= 0.2;
    }
  } else if (boss.mode === 'recover') {
    boss.modeT -= dt;
    boss.vx *= Math.max(0, 1 - 3 * dt);
    boss.vy *= Math.max(0, 1 - 3 * dt);
    if (boss.modeT <= 0) {
      boss.mode = 'hover';
      boss.attackT = 0.7;
    }
  } else {
    // Hover: a slow patrol across the upper arena, tracking the ship loosely.
    const patrolX = FIELD.width / 2 + Math.sin(ctx.time * 0.35 + boss.seed) * 330;
    const patrolY = 218 + Math.sin(ctx.time * 0.53 + boss.seed * 2) * 38;
    boss.vx += (patrolX - boss.x) * 1.4 * dt;
    boss.vy += (patrolY - boss.y) * 1.4 * dt;
    boss.vx *= Math.max(0, 1 - 1.8 * dt);
    boss.vy *= Math.max(0, 1 - 1.8 * dt);

    boss.attackT -= dt;
    if (boss.attackT <= 0) {
      const aim = Math.atan2(player.y - boss.y, player.x - boss.x);
      if (boss.phase === 1) {
        // Aimed 5-round fan, twice.
        for (let i = -2; i <= 2; i++) ctx.fireOrb(boss.x, boss.y + 30, aim + i * 0.11, 1.05);
        boss.attackT = range(random, 1.5, 2.1);
        event = 'burst';
      } else if (boss.phase === 2) {
        // A ring with a safe lane toward the ship, then a short spiral.
        ctx.fireOrbRing(boss.x, boss.y, 26, boss.angle, 0.92, aim);
        boss.spiralT = 1.5;
        boss.attackT = range(random, 2.6, 3.4);
        event = 'ring';
      } else {
        // Phase 3 alternates rings and charges.
        if (random() < 0.5) {
          ctx.fireOrbRing(boss.x, boss.y, 30, boss.angle * 1.7, 1.0, aim);
          boss.spiralT = 1.9;
          boss.attackT = range(random, 2.4, 3.0);
          event = 'ring';
        } else {
          boss.mode = 'chargeTelegraph';
          boss.modeT = 0.75;
          boss.attackT = 2.2;
          event = 'chargeWarn';
        }
      }
    }
    if (boss.spiralT > 0) {
      boss.spiralT -= dt;
      boss.spiralA += dt * 5.2;
      if (Math.floor(boss.spiralA / 0.52) !== Math.floor((boss.spiralA - dt * 5.2) / 0.52)) {
        ctx.fireOrb(boss.x, boss.y, boss.spiralA, 1.0);
        ctx.fireOrb(boss.x, boss.y, boss.spiralA + Math.PI, 1.0);
      }
    }
    if (boss.phase >= 2) {
      boss.minionT -= dt;
      if (boss.minionT <= 0) {
        boss.minionT = range(random, 5.5, 8);
        ctx.launchMinions(boss);
        event = 'minions';
      }
    }
  }

  boss.x += boss.vx * dt;
  boss.y += boss.vy * dt;
  const r = boss.radius;
  boss.x = Math.min(FIELD.width - FIELD.wall - r, Math.max(FIELD.wall + r, boss.x));
  boss.y = Math.min(FIELD.height - FIELD.wall - r, Math.max(FIELD.wall + r, boss.y));
  return event;
}
