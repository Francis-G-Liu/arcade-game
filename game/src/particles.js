// The juice layer: sparks, shards, shockwave rings, engine trails and floating
// score text. Pure state with no drawing in it — the world spawns effects here and
// the renderer paints whatever is alive, so screenshot scenes replay them exactly.

const MAX_PARTICLES = 700;
const MAX_RINGS = 24;
const MAX_POPUPS = 32;

export function createFx(random) {
  const particles = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#fff', drag: 2, shape: 0, rot: 0, spin: 0 });
  }
  const rings = [];
  for (let i = 0; i < MAX_RINGS; i++) {
    rings.push({ active: false, x: 0, y: 0, r: 0, maxR: 100, life: 0, maxLife: 0.4, color: '#fff', width: 4 });
  }
  const popups = [];
  for (let i = 0; i < MAX_POPUPS; i++) {
    popups.push({ active: false, x: 0, y: 0, text: '', color: '#fff', size: 20, age: 0, life: 1 });
  }

  function spawn(x, y, vx, vy, life, size, color, shape) {
    for (const p of particles) {
      if (p.active) continue;
      p.active = true;
      p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.life = life; p.maxLife = life;
      p.size = size; p.color = color;
      p.drag = shape === 2 ? 1.2 : 2.6;
      p.shape = shape || 0; // 0 spark dot, 1 shard triangle, 2 soft glow puff
      p.rot = random() * Math.PI * 2;
      p.spin = (random() - 0.5) * 14;
      return;
    }
  }

  /** A radial spray of sparks — the workhorse explosion. */
  function burst(x, y, count, color, speed, size, life) {
    for (let i = 0; i < count; i++) {
      const a = random() * Math.PI * 2;
      const v = speed * (0.25 + random() * 0.95);
      spawn(x, y, Math.cos(a) * v, Math.sin(a) * v, life * (0.45 + random() * 0.8), size * (0.5 + random() * 0.9), color, 0);
    }
  }

  /** Tumbling triangular shards in a directed cone (ship wreckage, aegis plates). */
  function shards(x, y, count, color, dirAngle, spread, speed) {
    for (let i = 0; i < count; i++) {
      const a = dirAngle + (random() - 0.5) * spread;
      const v = speed * (0.4 + random() * 0.9);
      spawn(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.5 + random() * 0.6, 4 + random() * 6, color, 1);
    }
  }

  /** One soft glow puff (engine trail, muzzle smoke, dash ghost). */
  function puff(x, y, vx, vy, size, color, life) {
    spawn(x, y, vx, vy, life || 0.35, size, color, 2);
  }

  /** An expanding shockwave ring. */
  function ring(x, y, maxR, color, width, life) {
    for (const r of rings) {
      if (r.active) continue;
      r.active = true;
      r.x = x; r.y = y; r.r = 6; r.maxR = maxR;
      r.color = color; r.width = width || 4;
      r.life = life || 0.4; r.maxLife = r.life;
      return;
    }
  }

  /** Floating score text; simultaneous popups stack upward instead of overlapping. */
  function popup(x, y, text, color, size) {
    let stacked = 0;
    for (const p of popups) if (p.active) stacked++;
    for (const p of popups) {
      if (p.active) continue;
      p.active = true;
      p.x = x + ((stacked % 3) - 1) * 16;
      p.y = y - (stacked % 4) * 26;
      p.text = text;
      p.color = color || '#f5f0ff';
      p.size = size || 20;
      p.age = 0;
      p.life = 1.05;
      return;
    }
  }

  /** A full enemy death: sparks, shards, a ring and a core flash. */
  function explode(x, y, color, scale) {
    const s = scale || 1;
    burst(x, y, Math.round(16 * s), color, 330, 3.6, 0.6);
    burst(x, y, Math.round(8 * s), '#ffffff', 210, 2.6, 0.4);
    shards(x, y, Math.round(6 * s), color, random() * Math.PI * 2, Math.PI * 2, 260);
    ring(x, y, 46 * s, color, 3.5, 0.32);
    puff(x, y, 0, 0, 15 * s, color, 0.26);
  }

  function clear() {
    for (const p of particles) p.active = false;
    for (const r of rings) r.active = false;
    for (const p of popups) p.active = false;
  }

  function step(dt) {
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const drag = Math.max(0, 1 - p.drag * dt);
      p.vx *= drag;
      p.vy *= drag;
      p.rot += p.spin * dt;
    }
    for (const r of rings) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) { r.active = false; continue; }
      const t = 1 - r.life / r.maxLife;
      r.r = 6 + (r.maxR - 6) * (1 - (1 - t) * (1 - t));
    }
    for (const p of popups) {
      if (!p.active) continue;
      p.age += dt;
      p.y -= 46 * dt;
      if (p.age >= p.life) p.active = false;
    }
  }

  return { particles, rings, popups, burst, shards, puff, ring, popup, explode, clear, step };
}
