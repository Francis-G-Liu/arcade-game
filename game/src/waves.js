// The wave director: spends each wave's budget through named formations, each
// arrival announced by a portal ring so nothing ever materialises on the ship.
// Boss waves field the DREADNOUGHT plus a trickle of escorts. The world asks the
// director for spawns; the director never touches the world directly.
import { ENEMIES, FIELD, WAVE, waveBudget, waveRoster, BOSS, ELITE } from './config.js';
import { pickWeighted, range } from './rng.js';

const FORMATIONS = ['edgeStream', 'pincer', 'ring', 'clusterDrop', 'escort'];

export function isBossWave(wave) {
  return wave % BOSS.everyWaves === 0;
}

/**
 * Create the director for one wave. `update(dt, aliveCount, player)` returns a
 * list of spawn orders {kind, x, y, elite} whose portals have finished charging;
 * `portals` is the live list the renderer draws as warning rings. `done` turns
 * true when the budget is spent and every portal has fired.
 */
export function createDirector(wave, random) {
  const bossWave = isBossWave(wave);
  let budget = bossWave ? Math.round(waveBudget(wave) * 0.45) : waveBudget(wave);
  const totalBudget = budget;
  const roster = waveRoster(wave);
  const portals = [];
  let spawnT = 0.8;
  let formationT = 0;
  let bossLaunched = false;

  function edgePoint(minDist, player) {
    for (let tries = 0; tries < 14; tries++) {
      const edge = Math.floor(random() * 4);
      let x = 0;
      let y = 0;
      if (edge === 0) { x = range(random, 70, FIELD.width - 70); y = FIELD.wall + 34; }
      else if (edge === 1) { x = range(random, 70, FIELD.width - 70); y = FIELD.height - FIELD.wall - 34; }
      else if (edge === 2) { x = FIELD.wall + 34; y = range(random, 70, FIELD.height - 70); }
      else { x = FIELD.width - FIELD.wall - 34; y = range(random, 70, FIELD.height - 70); }
      const dx = x - player.x;
      const dy = y - player.y;
      if (dx * dx + dy * dy > minDist * minDist) return { x, y };
    }
    return { x: FIELD.wall + 40, y: FIELD.wall + 40 };
  }

  function queuePortal(kind, x, y) {
    const elite = kind !== 'mini' && random() < ELITE.chance && wave >= 3;
    portals.push({ kind, x, y, elite, t: WAVE.portalTime, maxT: WAVE.portalTime });
    budget -= ENEMIES[kind].cost;
  }

  function affordable(kind) {
    return ENEMIES[kind].cost <= budget;
  }

  function pickKind() {
    for (let tries = 0; tries < 8; tries++) {
      const kind = pickWeighted(random, roster);
      if (affordable(kind)) return kind;
    }
    return affordable('shard') ? 'shard' : null;
  }

  /** Launch one formation: a readable pattern, not a random drizzle. */
  function launchFormation(player) {
    const name = FORMATIONS[Math.floor(random() * (bossWave ? 2 : FORMATIONS.length))];
    if (name === 'ring') {
      // A circle of Shards around the ship at portal range: dash out or nova.
      const count = Math.min(10, 5 + Math.floor(wave / 2));
      const radius = 300;
      const base = random() * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        if (!affordable('shard')) break;
        const a = base + (i / count) * Math.PI * 2;
        const x = Math.min(FIELD.width - FIELD.wall - 30, Math.max(FIELD.wall + 30, player.x + Math.cos(a) * radius));
        const y = Math.min(FIELD.height - FIELD.wall - 30, Math.max(FIELD.wall + 30, player.y + Math.sin(a) * radius));
        queuePortal('shard', x, y);
      }
    } else if (name === 'pincer') {
      const y = range(random, 140, FIELD.height - 140);
      const n = 3 + Math.floor(random() * 3);
      for (let i = 0; i < n; i++) {
        const kind = pickKind();
        if (!kind) break;
        queuePortal(kind, FIELD.wall + 36, y + (i - n / 2) * 56);
        const kind2 = pickKind();
        if (!kind2) break;
        queuePortal(kind2, FIELD.width - FIELD.wall - 36, y + (i - n / 2) * 56);
      }
    } else if (name === 'clusterDrop') {
      const p = edgePoint(320, player);
      for (let i = 0; i < 3; i++) {
        const kind = wave >= 3 && affordable('cluster') ? 'cluster' : pickKind();
        if (!kind) break;
        queuePortal(kind, p.x + (i - 1) * 70, p.y + (i % 2) * 60);
      }
    } else if (name === 'escort' && wave >= 6 && affordable('aegis')) {
      const p = edgePoint(340, player);
      queuePortal('aegis', p.x, p.y);
      for (let i = 0; i < 3; i++) {
        const kind = pickKind();
        if (!kind) break;
        queuePortal(kind, p.x + (i - 1) * 90, p.y + 70);
      }
    } else {
      // edgeStream: a short file of enemies pouring from one edge.
      const p = edgePoint(300, player);
      const n = 3 + Math.floor(random() * 3);
      for (let i = 0; i < n; i++) {
        const kind = pickKind();
        if (!kind) break;
        queuePortal(kind, p.x + (random() - 0.5) * 90, p.y + (random() - 0.5) * 90);
      }
    }
  }

  function update(dt, aliveCount, player) {
    const orders = [];
    for (let i = portals.length - 1; i >= 0; i--) {
      const portal = portals[i];
      portal.t -= dt;
      if (portal.t <= 0) {
        orders.push({ kind: portal.kind, x: portal.x, y: portal.y, elite: portal.elite });
        portals.splice(i, 1);
      }
    }
    if (bossWave && !bossLaunched) {
      bossLaunched = true;
      orders.push({ kind: 'boss', x: FIELD.width / 2, y: -90, elite: false });
    }
    spawnT -= dt;
    formationT -= dt;
    const room = WAVE.maxAlive - aliveCount - portals.length;
    if (budget > 0 && room > 0) {
      if (formationT <= 0) {
        launchFormation(player);
        formationT = range(random, 3.2, 5.2);
        spawnT = WAVE.spawnGap;
      } else if (spawnT <= 0) {
        const kind = pickKind();
        if (kind) {
          const p = edgePoint(280, player);
          queuePortal(kind, p.x, p.y);
        }
        spawnT = WAVE.spawnGap * range(random, 0.7, 1.3);
      }
    }
    return orders;
  }

  /** Wave progress 0..1 for the HUD bar: budget spent plus field cleared. */
  function progress(aliveCount) {
    if (totalBudget <= 0) return 1;
    const spent = 1 - budget / totalBudget;
    const cleared = portals.length === 0 && budget <= 0 ? Math.max(0, 1 - aliveCount / 8) : 0;
    return Math.min(1, spent * 0.75 + cleared * 0.25);
  }

  function isDone(aliveCount, bossAlive) {
    return budget <= 0 && portals.length === 0 && aliveCount === 0 && !bossAlive;
  }

  return { update, progress, isDone, portals, bossWave, get budgetLeft() { return budget; } };
}
