// Seeded randomness: one small generator (mulberry32) so a ?seed=N run and every
// screenshot scene replay exactly, while an unseeded visit still plays differently.

export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** An integer in [min, max], both ends included. */
export function intRange(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** One entry of `list`, chosen by the generator. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

/** Weighted choice over [value, weight] pairs. */
export function pickWeighted(random, pairs) {
  let total = 0;
  for (const pair of pairs) total += pair[1];
  let roll = random() * total;
  for (const pair of pairs) {
    roll -= pair[1];
    if (roll < 0) return pair[0];
  }
  return pairs[pairs.length - 1][0];
}
