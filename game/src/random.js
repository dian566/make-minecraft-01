// UPFALL ISLES — seeded randomness. Rewritten fresh from the interface contract.

export function seedMix(seed) {
  let h = (seed >>> 0) || 1;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  h = h >>> 0;
  if (h === 0) h = 1;
  return h;
}

export function makeRng(seed) {
  let state = seedMix(seed);
  return function () {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function noise2(x, z, seed = 1) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const rng = makeRng(((xi * 97 + zi * 131 + seed * 997) | 0) >>> 0);
  const v = rng();
  return v * 2 - 1;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

export function smoothNoise(x, z, seed) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const x1 = x0 + 1;
  const z1 = z0 + 1;
  const fx = smoothstep(x - x0);
  const fz = smoothstep(z - z0);
  const n00 = noise2(x0, z0, seed);
  const n10 = noise2(x1, z0, seed);
  const n01 = noise2(x0, z1, seed);
  const n11 = noise2(x1, z1, seed);
  const a = n00 + (n10 - n00) * fx;
  const b = n01 + (n11 - n01) * fx;
  return a + (b - a) * fz;
}

export function fbm(x, z, seed, octaves = 3) {
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let ampSum = 0;
  for (let o = 0; o < octaves; o++) {
    sum += smoothNoise(x * freq, z * freq, seed + o * 17) * amp;
    ampSum += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / ampSum;
}
