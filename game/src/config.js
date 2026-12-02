// LUMENFALL tuning: every number, colour and table the game runs on, in one place.
// The arena is a fixed 1280x720 logical field; the renderer scales it to the window,
// so no rule in the world depends on the screen size.

export const FIELD = { width: 1280, height: 720, wall: 24 };

/** Fixed simulation step: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 14,
  accel: 4200,
  friction: 8.5,
  maxSpeed: 415,
  dashSpeed: 1050,
  dashTime: 0.17,
  dashCooldown: 0.85,
  invulnerable: 2.2,
  startLives: 3,
  maxLives: 5,
  startNovas: 1,
  maxNovas: 3,
};

/** Five weapon levels. Each entry lists bolt angles (radians off aim), side offsets
 *  for parallel barrels, fire rate, pierce count and homing strength. Weapon drops
 *  raise the level; losing a ship drops it by one. */
export const WEAPONS = [
  { name: 'PULSE', rate: 7.5, bolts: [{ a: 0, o: 0 }], pierce: 0, homing: 0 },
  { name: 'TWIN PULSE', rate: 7.5, bolts: [{ a: 0, o: -7 }, { a: 0, o: 7 }], pierce: 0, homing: 0 },
  { name: 'TRIDENT', rate: 8, bolts: [{ a: 0, o: 0 }, { a: -0.13, o: 0 }, { a: 0.13, o: 0 }], pierce: 0, homing: 0 },
  { name: 'QUAD LANCE', rate: 8.5, bolts: [{ a: -0.05, o: -8 }, { a: 0.05, o: 8 }, { a: -0.2, o: 0 }, { a: 0.2, o: 0 }], pierce: 1, homing: 0 },
  { name: 'NOVA FAN', rate: 9, bolts: [{ a: 0, o: 0 }, { a: -0.11, o: -6 }, { a: 0.11, o: 6 }, { a: -0.24, o: 0 }, { a: 0.24, o: 0 }], pierce: 2, homing: 2.4 },
];

export const BOLT = { speed: 920, radius: 5, life: 0.85, damage: 1 };
export const ORB = { speed: 225, radius: 7, life: 5.5 };

export const NOVA = { damage: 7, flashTime: 0.5 };

/** Combo: every kill and gem refreshes the timer; the multiplier climbs one step
 *  per `perStep` chain links and pays out on everything scored. */
export const COMBO = { window: 2.6, perStep: 8, maxMult: 12 };

export const RISK = {
  pointBlankRange: 140, // a kill this close pays triple
  pointBlankBonus: 3,
  grazeBand: 30, // an enemy orb passing this close pays flat points and a chain link
  grazePoints: 25,
};

export const GEM = { radius: 6, points: 10, life: 9, magnetRange: 130, magnetSpeed: 640, drift: 60 };

/** Enemy roster. `cost` is the wave director's budget price; `hp` scales per wave. */
export const ENEMIES = {
  shard:   { name: 'Shard',   radius: 15, hp: 2,  speed: 148, points: 50,  cost: 1, gems: 1 },
  serpent: { name: 'Serpent', radius: 13, hp: 2,  speed: 196, points: 70,  cost: 2, gems: 1 },
  orbiter: { name: 'Orbiter', radius: 17, hp: 5,  speed: 118, points: 120, cost: 3, gems: 2, fireEvery: 2.5, keepRange: 305 },
  cluster: { name: 'Cluster', radius: 21, hp: 5,  speed: 86,  points: 90,  cost: 3, gems: 2, splits: 3 },
  mini:    { name: 'Mite',    radius: 9,  hp: 1,  speed: 238, points: 30,  cost: 0, gems: 0 },
  lancer:  { name: 'Lancer',  radius: 14, hp: 3,  speed: 128, points: 110, cost: 3, gems: 2, lungeSpeed: 640, telegraph: 0.6, lungeTime: 0.4, recover: 0.8 },
  aegis:   { name: 'Aegis',   radius: 34, hp: 22, speed: 52,  points: 300, cost: 7, gems: 5 },
};

export const ELITE = { chance: 0.07, hpScale: 3, sizeScale: 1.28, pointScale: 5 };

export const BOSS = {
  name: 'DREADNOUGHT',
  radius: 62,
  baseHp: 330,
  hpPerTier: 220,
  points: 5000,
  everyWaves: 5,
};

export const WAVE = {
  bannerTime: 2.4,
  clearBonusPerWave: 250,
  lifeEveryWaves: 3,
  portalTime: 0.75, // spawn warning ring: every arrival is announced, every death readable
  maxAlive: 26,
  spawnGap: 0.55,
};

/** Budget points a wave may spend; boss waves spend theirs on escorts instead. */
export function waveBudget(wave) {
  return 14 + wave * 7;
}

/** Which enemies a wave may field, as [kind, weight] pairs. Later waves open the roster. */
export function waveRoster(wave) {
  if (wave === 1) return [['shard', 1]];
  if (wave === 2) return [['shard', 3], ['serpent', 2]];
  if (wave === 3) return [['shard', 3], ['serpent', 2], ['cluster', 1]];
  if (wave === 4) return [['shard', 3], ['serpent', 2], ['cluster', 2], ['orbiter', 1]];
  if (wave <= 7) return [['shard', 3], ['serpent', 3], ['cluster', 2], ['orbiter', 2], ['lancer', 1]];
  if (wave <= 10) return [['shard', 3], ['serpent', 3], ['cluster', 2], ['orbiter', 2], ['lancer', 2], ['aegis', 1]];
  return [['shard', 2], ['serpent', 3], ['cluster', 3], ['orbiter', 3], ['lancer', 3], ['aegis', 2]];
}

/** Enemy durability and speed creep per wave: the difficulty curve in two numbers. */
export function hpScale(wave) {
  return 1 + (wave - 1) * 0.16;
}
export function speedScale(wave) {
  return 1 + (wave - 1) * 0.035;
}

export const POWERUPS = {
  weapon: { letter: 'W', color: '#ffd93d', label: 'WEAPON UP' },
  shield: { letter: 'S', color: '#57f7ff', label: 'SHIELD' },
  nova:   { letter: 'N', color: '#ff9f43', label: 'NOVA +1' },
  rapid:  { letter: 'R', color: '#3dffb0', label: 'RAPID FIRE' },
  magnet: { letter: 'M', color: '#e056fd', label: 'GEM MAGNET' },
  life:   { letter: '+', color: '#ff6b9d', label: 'EXTRA SHIP' },
};

export const PALETTE = {
  voidTop: '#150b33',
  voidBottom: '#070418',
  grid: 'rgba(106,79,208,0.16)',
  wall: '#4a34a8',
  wallGlow: '#8b6bff',
  ship: '#eafcff',
  shipCore: '#57f7ff',
  shipWing: '#2e9bff',
  flame: '#ffb020',
  bolt: '#fff3a6',
  boltCore: '#ffffff',
  orb: '#ff4d8d',
  orbCore: '#ffd3e6',
  shard: '#ff3860',
  serpent: '#3dffb0',
  orbiter: '#57f7ff',
  cluster: '#ff9f43',
  mini: '#ffc46b',
  lancer: '#ff5d3d',
  aegis: '#b18cff',
  boss: '#ff3860',
  bossCore: '#ffd93d',
  elite: '#ffd93d',
  gem: '#7df9ff',
  gemCore: '#eaffff',
  text: '#f5f0ff',
  muted: '#a99fd6',
  danger: '#ff3860',
  good: '#3dffb0',
  gold: '#ffd93d',
  panel: 'rgba(18,10,44,0.94)',
  panelEdge: '#6a4fd0',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const FONT_DISPLAY = '"Arial Black", "Trebuchet MS", system-ui, sans-serif';

export const BEST_KEY = 'lumenfall.best';
