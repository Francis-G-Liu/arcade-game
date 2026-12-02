// The enemy roster and how each kind hunts. Six silhouettes, six behaviours:
// Shards chase, Serpents weave, Orbiters keep their distance and shoot, Clusters
// burst into Mites, Lancers telegraph a lunge, and the Aegis simply endures.
// The world owns collisions and scoring; this file only moves and aims them.
import { ENEMIES, ELITE, FIELD, hpScale, speedScale } from './config.js';
import { range } from './rng.js';

export const KIND_SHARD = 'shard';
export const KIND_SERPENT = 'serpent';
export const KIND_ORBITER = 'orbiter';
export const KIND_CLUSTER = 'cluster';
export const KIND_MINI = 'mini';
export const KIND_LANCER = 'lancer';
export const KIND_AEGIS = 'aegis';

/** Build one enemy of `kind` at (x, y), scaled for the wave. `elite` goldens it:
 *  bigger, tougher, worth five times the points and guaranteed to drop a powerup. */
export function spawnEnemy(kind, x, y, wave, elite, random) {
  const spec = ENEMIES[kind];
  const hp = Math.max(1, Math.round(spec.hp * hpScale(wave) * (elite ? ELITE.hpScale : 1)));
  return {
    kind,
    x, y, vx: 0, vy: 0, kx: 0, ky: 0,
    radius: spec.radius * (elite ? ELITE.sizeScale : 1),
    hp, maxHp: hp,
    elite: !!elite,
    points: spec.points * (elite ? ELITE.pointScale : 1),
    gems: spec.gems + (elite ? 3 : 0),
    speed: spec.speed * speedScale(wave) * range(random, 0.9, 1.1),
    angle: 0,
    wobble: random() * Math.PI * 2,
    seed: random() * Math.PI * 2,
    flash: 0, // white hit-flash timer, read by the renderer
    emerge: 0.3, // harmless while materialising out of its portal
    mode: 'stalk',
    modeT: range(random, 1.1, 2.2),
    aimX: 0, aimY: 0,
    fireT: spec.fireEvery ? range(random, 0.8, spec.fireEvery) : 0,
    strafeDir: random() < 0.5 ? -1 : 1,
    dead: false,
  };
}

/** Mites burst out of a dying Cluster in a ring, already at speed. */
export function spawnMites(cluster, wave, random) {
  const mites = [];
  const count = ENEMIES.cluster.splits;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + random() * 0.6;
    const m = spawnEnemy(KIND_MINI, cluster.x + Math.cos(a) * 16, cluster.y + Math.sin(a) * 16, wave, false, random);
    m.vx = Math.cos(a) * 200;
    m.vy = Math.sin(a) * 200;
    m.emerge = 0.12;
    mites.push(m);
  }
  return mites;
}

function seek(e, player, speed) {
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  e.vx = (dx / d) * speed;
  e.vy = (dy / d) * speed;
  e.angle = Math.atan2(dy, dx);
  return d;
}

/**
 * Advance one enemy by dt. `ctx` carries the player, the wave, the orb-firing
 * callback (Orbiters) and the random source. Knockback velocity (kx, ky) is
 * folded in here and decays; the Aegis shrugs most of it off.
 */
export function stepEnemy(e, dt, ctx) {
  if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);
  if (e.emerge > 0) {
    e.emerge = Math.max(0, e.emerge - dt);
    return;
  }
  const { player, random } = ctx;
  const spec = ENEMIES[e.kind];
  e.wobble += dt * 3.4;

  if (e.kind === KIND_SHARD) {
    const d = seek(e, player, e.speed);
    const wob = Math.sin(e.wobble + e.seed) * 34;
    e.vx += (-(player.y - e.y) / (d || 1)) * wob;
    e.vy += ((player.x - e.x) / (d || 1)) * wob;
  } else if (e.kind === KIND_SERPENT) {
    const d = seek(e, player, e.speed);
    const sway = Math.sin(e.wobble * 1.9 + e.seed) * 150;
    e.vx += (-(player.y - e.y) / (d || 1)) * sway;
    e.vy += ((player.x - e.x) / (d || 1)) * sway;
  } else if (e.kind === KIND_MINI) {
    seek(e, player, e.speed);
    e.vx += Math.sin(e.wobble * 4 + e.seed) * 60;
    e.vy += Math.cos(e.wobble * 4.3 + e.seed) * 60;
  } else if (e.kind === KIND_CLUSTER) {
    seek(e, player, e.speed);
    e.angle += dt * 0.7;
  } else if (e.kind === KIND_AEGIS) {
    seek(e, player, e.speed);
    e.angle += dt * 0.45;
  } else if (e.kind === KIND_ORBITER) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const radial = (d - spec.keepRange) / spec.keepRange;
    const tx = -dy / d;
    const ty = dx / d;
    e.vx = (dx / d) * e.speed * Math.max(-1, Math.min(1, radial * 1.6)) + tx * e.speed * 0.75 * e.strafeDir;
    e.vy = (dy / d) * e.speed * Math.max(-1, Math.min(1, radial * 1.6)) + ty * e.speed * 0.75 * e.strafeDir;
    e.angle = Math.atan2(dy, dx);
    e.modeT -= dt;
    if (e.modeT <= 0) {
      e.strafeDir *= -1;
      e.modeT = range(random, 1.6, 3.2);
    }
    e.fireT -= dt;
    if (e.fireT <= 0 && d < 640) {
      e.fireT = spec.fireEvery * range(random, 0.85, 1.15);
      // Aimed with a touch of lead: dodging means moving, not just standing still.
      const lead = 0.32;
      const aimX = player.x + player.vx * lead;
      const aimY = player.y + player.vy * lead;
      ctx.fireOrb(e.x, e.y, Math.atan2(aimY - e.y, aimX - e.x), 1);
      e.flash = Math.max(e.flash, 0.06);
    }
  } else if (e.kind === KIND_LANCER) {
    e.modeT -= dt;
    if (e.mode === 'stalk') {
      const d = seek(e, player, e.speed);
      if (e.modeT <= 0 && d < 430) {
        e.mode = 'telegraph';
        e.modeT = spec.telegraph;
      }
    } else if (e.mode === 'telegraph') {
      // Brakes, shudders, and paints its line: the warning is the fairness.
      e.vx *= Math.max(0, 1 - 8 * dt);
      e.vy *= Math.max(0, 1 - 8 * dt);
      e.aimX = player.x;
      e.aimY = player.y;
      e.angle = Math.atan2(e.aimY - e.y, e.aimX - e.x);
      if (e.modeT <= 0) {
        e.mode = 'lunge';
        e.modeT = spec.lungeTime;
        const dx = e.aimX - e.x;
        const dy = e.aimY - e.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        e.vx = (dx / d) * spec.lungeSpeed;
        e.vy = (dy / d) * spec.lungeSpeed;
      }
    } else if (e.mode === 'lunge') {
      if (e.modeT <= 0) {
        e.mode = 'recover';
        e.modeT = spec.recover;
        e.vx *= 0.25;
        e.vy *= 0.25;
      }
    } else {
      e.vx *= Math.max(0, 1 - 4 * dt);
      e.vy *= Math.max(0, 1 - 4 * dt);
      if (e.modeT <= 0) {
        e.mode = 'stalk';
        e.modeT = range(random, 1.2, 2.4);
      }
    }
  }

  const knockScale = e.kind === KIND_AEGIS ? 0.15 : 1;
  e.x += (e.vx + e.kx * knockScale) * dt;
  e.y += (e.vy + e.ky * knockScale) * dt;
  const decay = Math.max(0, 1 - 6 * dt);
  e.kx *= decay;
  e.ky *= decay;

  const r = e.radius;
  e.x = Math.min(FIELD.width - FIELD.wall - r, Math.max(FIELD.wall + r, e.x));
  e.y = Math.min(FIELD.height - FIELD.wall - r, Math.max(FIELD.wall + r, e.y));
}

/** The name a death is blamed on, for the game-over screen's cause line. */
export function enemyDisplayName(kind) {
  return ENEMIES[kind] ? ENEMIES[kind].name : 'something';
}
