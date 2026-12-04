// random.js: a small seeded generator so one seed always builds the same sector.
// mulberry32 — a tiny, well-known public-domain style PRNG written out here so the
// game needs no library.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh generator for one seed. */
export function rngFor(seed) {
  return mulberry32(seed);
}

/** A number in [min, max). */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** An integer in [min, max]. */
export function intRange(rng, min, max) {
  return Math.floor(range(rng, min, max + 1));
}

/** One item from a list. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
