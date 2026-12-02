// The screenshot scenes behind ?shot=combat|title|boss|over. Each one plays the
// real rules forward from a staged wave, steered by an autopilot (aim with
// lead, kite at range, dodge orbs, dash out of corners), so every frame is
// what a real game looks like and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { EVENT_KILL, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function nearestEnemy(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (e.dead || e.emerge > 0) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = e; }
  }
  return { enemy: best, dist: Math.sqrt(bestD) };
}

function nearestPickup(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const d of state.arsenal.drops) {
    if (!d.active) continue;
    const dx = d.x - p.x;
    const dy = d.y - p.y;
    const dist = dx * dx + dy * dy;
    if (dist < bestD) { bestD = dist; best = d; }
  }
  if (best) return best;
  for (const g of state.arsenal.gems) {
    if (!g.active) continue;
    const dx = g.x - p.x;
    const dy = g.y - p.y;
    const dist = dx * dx + dy * dy;
    if (dist < bestD) { bestD = dist; best = g; }
  }
  return best;
}

/**
 * The careful pilot: aims at the nearest threat (the boss when it looms),
 * holds a kiting range, strafes, bends away from incoming orbs, and dashes
 * when cornered. The careless pilot chases pickups and never dodges — good
 * enough to score, not good enough to live.
 */
function autopilot(state, careless) {
  const p = state.player;
  const { enemy, dist } = nearestEnemy(state);
  const boss = state.boss;
  let target = enemy;
  if (boss && (!enemy || dist > 210)) target = boss;

  let aimX = p.x + Math.cos(p.aim) * 200;
  let aimY = p.y + Math.sin(p.aim) * 200;
  if (target) {
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const lead = d / 920;
    aimX = target.x + (target.vx || 0) * lead;
    aimY = target.y + (target.vy || 0) * lead;
  }

  let mx = 0;
  let my = 0;
  let dash = false;
  let nova = false;

  if (careless) {
    const pickup = nearestPickup(state);
    if (pickup) {
      const dx = pickup.x - p.x;
      const dy = pickup.y - p.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      mx = dx / d;
      my = dy / d;
    } else if (enemy) {
      const dx = enemy.x - p.x;
      const dy = enemy.y - p.y;
      const d = dist || 1;
      mx = dx / d * 0.6;
      my = dy / d * 0.6;
    }
  } else {
    if (enemy) {
      const dx = p.x - enemy.x;
      const dy = p.y - enemy.y;
      const d = dist || 1;
      if (dist < 250) {
        const push = (250 - dist) / 250 * 2.1;
        mx += dx / d * push;
        my += dy / d * push;
      } else if (dist > 380) {
        mx -= dx / d * 0.55;
        my -= dy / d * 0.55;
      }
      // Strafe around the threat so aimed orbs miss.
      const strafe = Math.sin(state.time * 0.9) * 0.65;
      mx += (-dy / d) * strafe;
      my += (dx / d) * strafe;
      if (dist < 78 && p.dashCd <= 0) dash = true;
    }
    // Bend away from orbs on a collision line.
    for (const o of state.arsenal.orbs) {
      if (!o.active) continue;
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 120) {
        const cross = o.vx * dy - o.vy * dx;
        const side = cross >= 0 ? 1 : -1;
        const push = (120 - d) / 120 * 1.7;
        mx += (-o.vy / 235) * side * push;
        my += (o.vx / 235) * side * push;
        if (d < 46 && p.dashCd <= 0) dash = true;
      }
    }
    const pickup = nearestPickup(state);
    if (pickup) {
      const dx = pickup.x - p.x;
      const dy = pickup.y - p.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 340) {
        mx += dx / d * 0.55;
        my += dy / d * 0.55;
      }
    }
    // Stay off the walls.
    if (p.x < FIELD.wall + 110) mx += 0.9;
    if (p.x > FIELD.width - FIELD.wall - 110) mx -= 0.9;
    if (p.y < FIELD.wall + 110) my += 0.9;
    if (p.y > FIELD.height - FIELD.wall - 110) my -= 0.9;
  }

  const len = Math.sqrt(mx * mx + my * my);
  if (len > 1) { mx /= len; my /= len; }
  return { moveX: mx, moveY: my, aimX, aimY, firing: !!target, dash, nova };
}

function run(world, seconds, careless) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (world.step(STEP, autopilot(world.state, careless), false) & EVENT_OVER) break;
  }
}

function countActive(list) {
  let n = 0;
  for (const item of list) if (item.active) n++;
  return n;
}

/** The cover: a dense wave-8 brawl frozen mid-explosion — penta bolts in the
 *  air, a Lancer painting its line, gems streaming in, combo at x8. */
function stageCombat(world) {
  world.stageWave(8, { score: 28450, weapon: 5, chain: 56, lives: 3, novas: 2, kills: 214 });
  const state = world.state;
  state.player.shield = true;
  state.rapidT = 6;
  state.magnetT = 5;
  // A hand-placed opening formation, then the real director takes over.
  const ring = [
    ['shard', 300, 210], ['serpent', 980, 180], ['shard', 1060, 420], ['serpent', 240, 500],
    ['cluster', 880, 540], ['orbiter', 170, 320], ['orbiter', 1120, 250], ['shard', 640, 130],
    ['lancer', 420, 560], ['serpent', 760, 590], ['cluster', 330, 150], ['shard', 920, 360],
    ['aegis', 1080, 560], ['shard', 520, 640],
  ];
  for (const [kind, x, y] of ring) world.debugSpawn(kind, x, y, kind === 'aegis');
  state.arsenal.dropGems(560, 300, 5);
  state.arsenal.dropGems(730, 430, 5);
  state.arsenal.dropPowerup(640, 520, 'rapid');
  run(world, 2.6, false);
  // Hunt for the money frame: a kill exploding with the field still crowded.
  for (let i = 0; i < 14 / STEP; i++) {
    const { enemy, dist } = nearestEnemy(state);
    if (enemy && dist < 330 && state.enemies.length >= 10 && countActive(state.arsenal.bolts) >= 12) {
      enemy.hp = 1;
      break;
    }
    if (world.step(STEP, autopilot(state, false), false) & EVENT_OVER) return;
  }
  for (let i = 0; i < 4 / STEP; i++) {
    if (world.step(STEP, autopilot(state, false), false) & EVENT_KILL) break;
  }
  // Pose a Lancer mid-telegraph and let the explosion bloom for three frames.
  for (const e of state.enemies) {
    if (e.kind === 'lancer' && !e.dead) {
      e.mode = 'telegraph';
      e.modeT = 0.5;
      e.aimX = state.player.x;
      e.aimY = state.player.y;
      break;
    }
  }
  // And an Orbiter about to fire, so enemy orbs share the frame.
  for (const e of state.enemies) {
    if (e.kind === 'orbiter' && !e.dead) {
      e.fireT = 0.01;
      break;
    }
  }
  // Top the field back up: a fresh pincer closes in around the ship so the
  // frame shows the whole roster at once, then three frames of real play.
  const p = state.player;
  const reinforcements = [
    ['serpent', p.x - 250, p.y - 140], ['shard', p.x + 280, p.y - 110],
    ['cluster', p.x - 220, p.y + 160], ['shard', p.x + 240, p.y + 180],
    ['serpent', p.x + 80, p.y - 240], ['lancer', p.x - 300, p.y + 30],
    ['orbiter', p.x - 270, p.y - 30], ['shard', p.x - 120, p.y + 230],
  ];
  for (const [kind, x, y] of reinforcements) {
    const cx = Math.min(FIELD.width - FIELD.wall - 40, Math.max(FIELD.wall + 40, x));
    const cy = Math.min(FIELD.height - FIELD.wall - 40, Math.max(FIELD.wall + 40, y));
    world.debugSpawn(kind, cx, cy, false);
  }
  for (const e of state.enemies) {
    if (e.kind === 'lancer' && !e.dead && e.mode !== 'telegraph') {
      e.mode = 'telegraph';
      e.modeT = 0.55;
      e.aimX = p.x;
      e.aimY = p.y;
    }
    e.flash = 0;
  }
  state.magnetT = 8;
  state.rapidT = 5;
  for (let i = 0; i < 3; i++) world.step(STEP, autopilot(state, false), false);
  state.chainTimer = 2.6;
}

/** The boss: wave 10, phase 2 — spiral orbs, minions out, core exposed. */
function stageBoss(world) {
  world.stageWave(10, { score: 61800, weapon: 5, chain: 64, lives: 2, novas: 1, kills: 386 });
  const state = world.state;
  state.player.shield = true;
  world.debugSpawn('orbiter', 220, 300, false);
  world.debugSpawn('orbiter', 1060, 300, false);
  world.debugSpawn('serpent', 300, 560, false);
  world.debugSpawn('shard', 980, 560, false);
  run(world, 3.2, false);
  if (state.boss) {
    state.boss.hp = Math.floor(state.boss.maxHp * 0.55);
    state.boss.minionT = 0.05;
  }
  for (let i = 0; i < 16 / STEP; i++) {
    const boss = state.boss;
    if (boss && boss.phase === 2 && boss.spiralT > 0.4 && countActive(state.arsenal.orbs) >= 16 && state.enemies.length >= 4) break;
    if (world.step(STEP, autopilot(state, false), false) & EVENT_OVER) return;
  }
  if (state.boss) {
    // Centre the DREADNOUGHT under its health bar for the portrait.
    state.boss.x = 600;
    state.boss.y = 238;
    state.boss.vx = 0;
    state.boss.vy = 0;
    state.boss.coreOpen = 1.2;
    state.boss.flash = 0;
    for (const p of state.fx.popups) p.active = false;
    // A fresh orb ring blooming around the hull, safe lane toward the ship.
    const aim = Math.atan2(state.player.y - state.boss.y, state.player.x - state.boss.x);
    state.arsenal.fireOrbRing(state.boss.x, state.boss.y, 26, state.boss.angle, 0.95, aim);
  }
  // Escorts at mid-field so the frame shows the whole fight, not just the boss.
  const p = state.player;
  const escorts = [
    ['shard', p.x - 300, p.y - 60], ['serpent', p.x + 310, p.y - 140],
    ['cluster', p.x + 240, p.y + 160], ['lancer', p.x - 260, p.y + 150],
  ];
  for (const [kind, x, y] of escorts) {
    const cx = Math.min(FIELD.width - FIELD.wall - 40, Math.max(FIELD.wall + 40, x));
    const cy = Math.min(FIELD.height - FIELD.wall - 40, Math.max(FIELD.wall + 40, y));
    world.debugSpawn(kind, cx, cy, false);
  }
  for (const e of state.enemies) {
    if (e.kind === 'lancer' && !e.dead) {
      e.mode = 'telegraph';
      e.modeT = 0.9;
      e.aimX = p.x;
      e.aimY = p.y;
    }
    e.flash = 0;
  }
  // Sixteen frames: the orb ring clears the hull and the escorts close in.
  for (let i = 0; i < 16; i++) world.step(STEP, autopilot(state, false), false);
  state.chainTimer = 2.6;
}

/** Game over: a careless pilot run down on wave 7 — the Lancer lands the last blow. */
function stageOver(world) {
  world.stageWave(7, { score: 19350, weapon: 3, chain: 18, lives: 2, novas: 0, kills: 158 });
  const state = world.state;
  // Play carelessly until the first ship is lost.
  for (let i = 0; i < 90 / STEP; i++) {
    if (world.step(STEP, autopilot(state, true), false) & EVENT_OVER) break;
    if (state.lives === 1) break;
  }
  if (!state.player.dead) {
    // A Lancer lines up the killing lunge while the pilot holds still.
    const lancer = world.debugSpawn('lancer', state.player.x - 250, state.player.y - 30, false);
    lancer.mode = 'telegraph';
    lancer.modeT = 0.05;
    lancer.aimX = state.player.x;
    lancer.aimY = state.player.y;
    const idle = { moveX: 0, moveY: 0, aimX: state.player.x + 100, aimY: state.player.y, firing: false, dash: false, nova: false };
    for (let i = 0; i < 8 / STEP; i++) {
      state.player.invulnerable = 0;
      if (world.step(STEP, idle, false) & EVENT_OVER) break;
    }
  }
  if (!state.player.dead) {
    const idle = { moveX: 0, moveY: 0, aimX: state.player.x + 100, aimY: state.player.y, firing: false, dash: false, nova: false };
    for (let i = 0; i < 60 / STEP; i++) {
      state.player.invulnerable = 0;
      if (world.step(STEP, idle, false) & EVENT_OVER) break;
    }
  }
  // A run that reached wave 7 has minutes behind it; the stats say so.
  state.time = 227;
  state.waveKills = 23;
  state.stats.grazes = Math.max(state.stats.grazes, 11);
  state.stats.pointBlanks = Math.max(state.stats.pointBlanks, 7);
  state.stats.bestChain = Math.max(state.stats.bestChain, 41);
  for (let i = 0; i < 14; i++) state.fx.step(STEP);
  alignBlink(world);
}

/** Advance until the blinking prompt is in its visible phase. */
function alignBlink(world) {
  for (let i = 0; i < 200; i++) {
    if ((world.state.time * 1.5) % 2 < 1.25) break;
    world.state.time += STEP;
    world.state.fx.step(STEP);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it, the
 * best score to show, and whether the run set a new best. Unknown names give
 * the title.
 */
export function stageShot(name, world) {
  if (name === 'combat') {
    stageCombat(world);
    return { screen: SCREEN_PLAY, best: 41200, newBest: false };
  }
  if (name === 'boss') {
    stageBoss(world);
    return { screen: SCREEN_PLAY, best: 84500, newBest: false };
  }
  if (name === 'over') {
    stageOver(world);
    return { screen: SCREEN_OVER, best: world.state.score, newBest: true };
  }
  world.reset();
  const idle = { moveX: 0, moveY: 0, aimX: 640, aimY: 200, firing: false, dash: false, nova: false };
  for (let i = 0; i < 5 / STEP; i++) world.step(STEP, idle, true);
  alignBlink(world);
  return { screen: SCREEN_TITLE, best: 41200, newBest: false };
}
