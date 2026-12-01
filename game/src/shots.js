// The screenshot scenes behind ?shot=title|play|wave5|over. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot (chase the nearest mote,
// keep clear of shades, pulse when one closes in, dash when cornered), so every frame is
// what a real game looks like and the same seed always gives the same frame.
import { CHARGE, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function nearestMote(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const m of state.motes) {
    if (!m.active) continue;
    const dx = m.x - p.x;
    const dy = m.y - p.y;
    const d = dx * dx + dy * dy - (m.gold ? 40000 : 0);
    if (d < bestD) { bestD = d; best = m; }
  }
  return best;
}

function nearestShade(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const s of state.shades) {
    if (!s.active || s.fade > 0) continue;
    const dx = s.x - p.x;
    const dy = s.y - p.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = s; }
  }
  return { shade: best, dist: Math.sqrt(bestD) };
}

/**
 * Steer toward a mote. The careful pilot bends away from shades, pulses when one
 * closes in and dashes when cornered. The careless pilot only chases motes and pulses
 * at the last moment — good enough to banish a few shades, not good enough to live.
 */
function autopilot(state, careless) {
  const p = state.player;
  const mote = nearestMote(state);
  let mx = 0;
  let my = 0;
  if (mote) {
    const dx = mote.x - p.x;
    const dy = mote.y - p.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    mx = dx / d;
    my = dy / d;
  }
  const { shade, dist } = nearestShade(state);
  let pulse = false;
  let dash = false;
  if (shade && careless) {
    if (dist < 125 && state.charge >= CHARGE.pulseCost && state.pulseCd <= 0) pulse = true;
  } else if (shade) {
    const dx = p.x - shade.x;
    const dy = p.y - shade.y;
    const d = dist || 1;
    if (dist < 195) {
      const push = (195 - dist) / 195 * 1.9;
      mx += (dx / d) * push;
      my += (dy / d) * push;
    }
    if (dist < 185 && state.charge >= CHARGE.pulseCost && state.pulseCd <= 0) pulse = true;
    if (dist < 88 && p.dashCd <= 0) dash = true;
  }
  const len = Math.sqrt(mx * mx + my * my);
  if (len > 1) { mx /= len; my /= len; }
  return { moveX: mx, moveY: my, pulse, dash };
}

function run(world, seconds, careless) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (world.step(STEP, autopilot(world.state, careless), false) & EVENT_OVER) break;
  }
}

function activeShades(state) {
  let n = 0;
  for (const s of state.shades) if (s.active && s.fade <= 0) n++;
  return n;
}

/** Stop mid-chase: a chain running, shades closing in, motes on the field — the cover. */
function finishChase(world) {
  for (let i = 0; i < 20 / STEP; i++) {
    const state = world.state;
    if (state.phase === 'wave' && state.mult >= 3 && activeShades(state) >= 2 && state.charge >= 3) {
      const { dist } = nearestShade(state);
      if (dist < 175) break;
    }
    if (world.step(STEP, autopilot(state, false), false) & EVENT_OVER) return;
  }
  for (let i = 0; i < 3; i++) world.step(STEP, autopilot(world.state, false), false);
}

/** Keep playing until a shade is inside the lantern's light with others still hunting
 *  outside it, then fire one pulse and stop a few steps into its ring. The pilot holds
 *  its own pulses while waiting, so the charge is there when the moment comes. */
function finishWithPulse(world) {
  for (let i = 0; i < 25 / STEP; i++) {
    const state = world.state;
    if (state.phase === 'wave' && state.charge >= 4 && state.pulseCd <= 0) {
      const light = world.lightRadius();
      let inLight = 0;
      let active = 0;
      for (const s of state.shades) {
        if (!s.active || s.fade > 0) continue;
        active++;
        const dx = s.x - state.player.x;
        const dy = s.y - state.player.y;
        if (dx * dx + dy * dy <= (light + s.radius) * (light + s.radius)) inLight++;
      }
      if (inLight >= 1 && active - inLight >= 1) break;
    }
    const input = autopilot(state, false);
    input.pulse = false;
    if (world.step(STEP, input, false) & EVENT_OVER) return;
  }
  const input = autopilot(world.state, false);
  input.pulse = true;
  world.step(STEP, input, false);
  for (let i = 0; i < 5; i++) {
    const next = autopilot(world.state, false);
    next.pulse = false;
    world.step(STEP, next, false);
  }
}

/** Advance a staged scene until its blinking prompt is in its visible phase. */
function alignBlink(world, harmless) {
  const idle = { moveX: 0, moveY: 0, pulse: false, dash: false };
  for (let i = 0; i < 240; i++) {
    if ((world.state.time * 1.6) % 2 < 1.0) break;
    world.step(STEP, idle, harmless);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. Any unknown name is the title.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    world.reset();
    run(world, 13, false);
    finishChase(world);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'wave5') {
    world.stageWave(5, 4820);
    run(world, 7, false);
    finishWithPulse(world);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'over') {
    world.reset();
    // A careless pilot who never dodges: the shades finish the job, as they do for
    // anyone who only chases motes.
    run(world, 300, true);
    alignBlink(world, false);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  world.reset();
  for (let i = 0; i < 5 / STEP; i++) world.step(STEP, { moveX: 0, moveY: 0, pulse: false, dash: false }, true);
  alignBlink(world, true);
  return { screen: SCREEN_TITLE, best: 12340 };
}
