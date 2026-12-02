// Everything the ship fires and everything that falls out of a wreck: the five
// weapon levels, player bolts (with pierce and light homing at the top level),
// enemy orbs, score gems that stream toward the ship, and the six powerups.
// The world resolves hits; this file moves projectiles and drops.
import { BOLT, FIELD, GEM, ORB, POWERUPS, WEAPONS } from './config.js';
import { range } from './rng.js';

const MAX_BOLTS = 340;
const MAX_ORBS = 220;
const MAX_GEMS = 140;
const MAX_DROPS = 12;

export function createArsenal(random) {
  const bolts = [];
  for (let i = 0; i < MAX_BOLTS; i++) bolts.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, pierce: 0, homing: 0, hitMark: 0 });
  const orbs = [];
  for (let i = 0; i < MAX_ORBS; i++) orbs.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, grazed: false });
  const gems = [];
  for (let i = 0; i < MAX_GEMS; i++) gems.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, phase: 0 });
  const drops = [];
  for (let i = 0; i < MAX_DROPS; i++) drops.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, kind: 'weapon', age: 0, phase: 0 });

  /** Fire the current weapon level from the ship's nose toward the aim angle.
   *  Returns true when a volley actually left the barrels. */
  function fireVolley(player, level, aimAngle, rapid) {
    const spec = WEAPONS[level - 1];
    let fired = false;
    for (const boltSpec of spec.bolts) {
      for (const b of bolts) {
        if (b.active) continue;
        const a = aimAngle + boltSpec.a;
        const px = -Math.sin(aimAngle) * boltSpec.o;
        const py = Math.cos(aimAngle) * boltSpec.o;
        b.active = true;
        b.x = player.x + Math.cos(aimAngle) * 16 + px;
        b.y = player.y + Math.sin(aimAngle) * 16 + py;
        b.vx = Math.cos(a) * BOLT.speed + player.vx * 0.25;
        b.vy = Math.sin(a) * BOLT.speed + player.vy * 0.25;
        b.life = BOLT.life;
        b.pierce = spec.pierce;
        b.homing = spec.homing;
        b.hitMark = 0;
        fired = true;
        break;
      }
    }
    return fired;
  }

  function fireCooldown(level, rapid) {
    const rate = WEAPONS[level - 1].rate * (rapid ? 1.8 : 1);
    return 1 / rate;
  }

  /** One enemy orb. `speedScale` lets the boss throw faster patterns. */
  function fireOrb(x, y, angle, speedScale) {
    for (const o of orbs) {
      if (o.active) continue;
      o.active = true;
      o.x = x; o.y = y;
      o.vx = Math.cos(angle) * ORB.speed * (speedScale || 1);
      o.vy = Math.sin(angle) * ORB.speed * (speedScale || 1);
      o.life = ORB.life;
      o.grazed = false;
      return;
    }
  }

  /** A ring of orbs — the boss's signature. `gapAt` leaves a safe lane. */
  function fireOrbRing(x, y, count, baseAngle, speedScale, gapAt) {
    for (let i = 0; i < count; i++) {
      const a = baseAngle + (i / count) * Math.PI * 2;
      if (gapAt !== undefined) {
        let diff = Math.abs(((a - gapAt) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
        if (diff < 0.34) continue;
      }
      fireOrb(x, y, a, speedScale);
    }
  }

  function dropGems(x, y, count) {
    let made = 0;
    for (const g of gems) {
      if (g.active) continue;
      const a = random() * Math.PI * 2;
      const v = range(random, 40, GEM.drift + 90);
      g.active = true;
      g.x = x; g.y = y;
      g.vx = Math.cos(a) * v;
      g.vy = Math.sin(a) * v;
      g.age = 0;
      g.phase = random() * Math.PI * 2;
      made++;
      if (made >= count) break;
    }
  }

  function dropPowerup(x, y, kind) {
    for (const d of drops) {
      if (d.active) continue;
      d.active = true;
      d.kind = kind;
      d.x = x; d.y = y;
      const a = random() * Math.PI * 2;
      d.vx = Math.cos(a) * 55;
      d.vy = Math.sin(a) * 55;
      d.age = 0;
      d.phase = random() * Math.PI * 2;
      return;
    }
  }

  /** Which powerup a wreck yields: weapons early, survival later, a ship rarely. */
  function rollPowerup(weaponLevel, lives) {
    const roll = random();
    if (lives <= 2 && roll < 0.1) return 'life';
    if (weaponLevel < 5 && roll < 0.42) return 'weapon';
    if (roll < 0.58) return 'shield';
    if (roll < 0.72) return 'nova';
    if (roll < 0.86) return 'rapid';
    return 'magnet';
  }

  function clearOrbs() {
    for (const o of orbs) o.active = false;
  }

  function clear() {
    for (const b of bolts) b.active = false;
    for (const o of orbs) o.active = false;
    for (const g of gems) g.active = false;
    for (const d of drops) d.active = false;
  }

  /**
   * Move projectiles and pickups. Homing bolts steer toward the nearest enemy
   * the world passes in via `targets` (enemies plus boss); gems stream to the
   * ship inside magnet range, or everywhere while a magnet powerup runs.
   */
  function step(dt, player, targets, magnetAll) {
    for (const b of bolts) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) { b.active = false; continue; }
      if (b.homing > 0) {
        let best = null;
        let bestD = 320 * 320;
        for (const t of targets) {
          const dx = t.x - b.x;
          const dy = t.y - b.y;
          const d = dx * dx + dy * dy;
          if (d < bestD) { bestD = d; best = t; }
        }
        if (best) {
          const want = Math.atan2(best.y - b.y, best.x - b.x);
          const have = Math.atan2(b.vy, b.vx);
          let diff = ((want - have) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
          const turn = Math.max(-b.homing * dt, Math.min(b.homing * dt, diff));
          const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
          b.vx = Math.cos(have + turn) * sp;
          b.vy = Math.sin(have + turn) * sp;
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < FIELD.wall - 8 || b.x > FIELD.width - FIELD.wall + 8 || b.y < FIELD.wall - 8 || b.y > FIELD.height - FIELD.wall + 8) b.active = false;
    }
    for (const o of orbs) {
      if (!o.active) continue;
      o.life -= dt;
      if (o.life <= 0) { o.active = false; continue; }
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (o.x < FIELD.wall - 10 || o.x > FIELD.width - FIELD.wall + 10 || o.y < FIELD.wall - 10 || o.y > FIELD.height - FIELD.wall + 10) o.active = false;
    }
    const magnetR = magnetAll ? 4000 : GEM.magnetRange;
    for (const g of gems) {
      if (!g.active) continue;
      g.age += dt;
      if (g.age > GEM.life) { g.active = false; continue; }
      const dx = player.x - g.x;
      const dy = player.y - g.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < magnetR && !player.dead) {
        const pull = GEM.magnetSpeed * (1 - d / (magnetR + 1)) + 160;
        g.vx += (dx / d) * pull * 3.2 * dt;
        g.vy += (dy / d) * pull * 3.2 * dt;
        const sp = Math.sqrt(g.vx * g.vx + g.vy * g.vy);
        if (sp > GEM.magnetSpeed) { g.vx = g.vx / sp * GEM.magnetSpeed; g.vy = g.vy / sp * GEM.magnetSpeed; }
      } else {
        g.vx *= Math.max(0, 1 - 2.2 * dt);
        g.vy *= Math.max(0, 1 - 2.2 * dt);
      }
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.x = Math.min(FIELD.width - FIELD.wall - 4, Math.max(FIELD.wall + 4, g.x));
      g.y = Math.min(FIELD.height - FIELD.wall - 4, Math.max(FIELD.wall + 4, g.y));
    }
    for (const d of drops) {
      if (!d.active) continue;
      d.age += dt;
      if (d.age > 14) { d.active = false; continue; }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= Math.max(0, 1 - 1.6 * dt);
      d.vy *= Math.max(0, 1 - 1.6 * dt);
      d.x = Math.min(FIELD.width - FIELD.wall - 14, Math.max(FIELD.wall + 14, d.x));
      d.y = Math.min(FIELD.height - FIELD.wall - 14, Math.max(FIELD.wall + 14, d.y));
    }
  }

  return { bolts, orbs, gems, drops, fireVolley, fireCooldown, fireOrb, fireOrbRing, dropGems, dropPowerup, rollPowerup, clearOrbs, clear, step };
}

export function powerupLabel(kind) {
  return POWERUPS[kind] ? POWERUPS[kind].label : kind;
}
