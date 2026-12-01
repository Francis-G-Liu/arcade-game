// MOTHLIGHT tuning: every number and colour the game uses, in one place.
// The playfield is a fixed 1280x720 logical arena; the renderer scales it to the window,
// so no rule in the world depends on the screen size.

export const FIELD = { width: 1280, height: 720, wall: 26 };

/** Fixed simulation step: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 15,
  accel: 3400,
  friction: 9.5,
  maxSpeed: 430,
  dashSpeed: 980,
  dashTime: 0.16,
  dashCooldown: 1.1,
  invulnerable: 2.0,
  startLives: 3,
  maxLives: 5,
};

/** Charge is spent on pulses and earned from motes; the lantern's glow grows with it. */
export const CHARGE = {
  max: 6,
  start: 2,
  pulseCost: 2,
  lightBase: 96,
  lightPerCell: 11,
};

export const PULSE = {
  radius: 205,
  growTime: 0.32,
  knockback: 620,
  stunTime: 1.25,
  cooldown: 0.45,
};

export const MOTE = {
  radius: 11,
  goldRadius: 13,
  lifetime: 13,
  spawnEvery: 1.15,
  maxAlive: 7,
  drift: 26,
  points: 10,
  goldPoints: 50,
  goldChance: 0.14,
  charge: 1,
  goldCharge: 2,
};

/** Chain: collecting again inside the window keeps the multiplier climbing. */
export const CHAIN = {
  window: 2.6,
  perStep: 3,
  maxMult: 8,
};

export const GRAZE = {
  band: 30,
  points: 15,
  cooldown: 1.6,
};

export const SHADE = {
  drifter: { radius: 19, speed: 126, points: 25, hp: 1 },
  darter: { radius: 16, speed: 102, points: 40, hp: 1, dashSpeed: 575, telegraph: 0.62, dashTime: 0.42, recover: 0.85 },
  brute: { radius: 30, speed: 66, points: 70, hp: 2 },
  spawnFade: 0.85,
  minSpawnDist: 280,
  speedPerWave: 0.07,
  respawnDelay: 2.4,
};

/** Wave quota: motes to gather before the next wave. Shades: how many hunt at once. */
export function waveQuota(wave) {
  return 7 + wave * 2;
}

export function waveShadeCount(wave) {
  return Math.min(11, 2 + wave);
}

/** Which shade kinds a wave mixes in, as [drifter, darter, brute] weights. */
export function waveMix(wave) {
  if (wave < 3) return [1, 0, 0];
  if (wave < 5) return [3, 2, 0];
  if (wave < 8) return [3, 2, 1];
  return [2, 3, 2];
}

export const WAVE = {
  bannerTime: 2.2,
  clearBonusPerWave: 100,
  lifeEveryWaves: 3,
};

export const PALETTE = {
  voidTop: '#17102e',
  voidBottom: '#0a0618',
  wall: '#3d2b6e',
  wallGlow: '#6a4fd0',
  mothBody: '#ffd166',
  mothWing: '#ff9f43',
  mothDark: '#7a4a12',
  mote: '#57f7ff',
  moteCore: '#e8feff',
  gold: '#ffd93d',
  goldCore: '#fff6c9',
  shade: '#241239',
  shadeRim: '#8b5cf6',
  shadeEye: '#ff3860',
  darterEye: '#ffb020',
  bruteRim: '#e056fd',
  text: '#f5f0ff',
  muted: '#a99fd6',
  danger: '#ff3860',
  good: '#3dffb0',
  panel: 'rgba(24,14,52,0.97)',
  panelEdge: '#6a4fd0',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const FONT_DISPLAY = '"Arial Black", "Trebuchet MS", system-ui, sans-serif';

export const BEST_KEY = 'mothlight.best';
