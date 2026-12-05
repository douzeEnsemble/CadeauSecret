// Générateur pseudo-aléatoire reproductible (mulberry32), pour des tirages déterministes.
export function seeded(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hasard qui rejoue une suite de valeurs, puis boucle.
export function sequence(values) {
  let index = 0;
  return () => values[index++ % values.length];
}
