// UPFALL ISLES — deterministic noise.
//
// Terrain, textures and shard placement all come out of these helpers, so a seed has to
// mean the same thing on every machine and every run: no Math.random anywhere in the
// world. The mixer is MurmurHash3's finalizer, which is cheap and avalanches hard enough
// that seed 7 and seed 8 share no visible terrain.

const UINT32 = 4294967296;

/**
 * MurmurHash3 finalizer. Scrambles an integer seed into a well-spread 32-bit value, so
 * neighbouring seeds do not produce neighbouring worlds.
 */
export function seedMix(seed) {
  let h = (seed >>> 0) || 1;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) || 1;
}

/**
 * A linear congruential generator (the Numerical Recipes constants) seeded through
 * seedMix. Returns a function that yields the next draw in [0, 1).
 */
export function makeRng(seed) {
  let state = seedMix(seed);
  return function next() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / UINT32;
  };
}

/**
 * Value noise for a column: hash the integer column into one LCG draw and map it onto
 * [-1, 1]. `seed` defaults to 1 so a quick call needs no bookkeeping.
 */
export function noise2(x, z, seed = 1) {
  const column = Math.floor(x * 97 + z * 131 + seed * 997) >>> 0;
  const draw = makeRng(column)();
  return draw * 2 - 1;
}

/** Smoothstep: flat at both ends, steep in the middle, so islands have soft shoulders. */
function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

/** Bilinear interpolation of the four noise2 corners, blended with smoothstep on each axis. */
export function smoothNoise(x, z, seed) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = smoothstep(x - x0);
  const fz = smoothstep(z - z0);

  const a = noise2(x0, z0, seed);
  const b = noise2(x0 + 1, z0, seed);
  const c = noise2(x0, z0 + 1, seed);
  const d = noise2(x0 + 1, z0 + 1, seed);

  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fz;
}

/**
 * Fractal Brownian motion: `octaves` layers of smoothNoise, each at double the frequency
 * and half the amplitude of the one before, offset to its own seed. Normalised by the
 * total amplitude so the result stays in [-1, 1] whatever the octave count.
 */
export function fbm(x, z, seed, octaves = 3) {
  let total = 0;
  let amplitude = 1;
  let frequency = 1;
  let amplitudeSum = 0;

  for (let octave = 0; octave < octaves; octave++) {
    const octaveSeed = seed + octave * 17;
    total += smoothNoise(x * frequency, z * frequency, octaveSeed) * amplitude;
    amplitudeSum += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }

  return amplitudeSum === 0 ? 0 : total / amplitudeSum;
}
