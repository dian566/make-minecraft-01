// Seeds go through a 32-bit avalanche step before the LCG, because our callers seed with small,
// neighbouring integers (noise2 hashes a block column into one), and a raw LCG answers those with
// first draws that climb in lockstep: neighbouring columns would then share their noise value and the
// terrain shows it as a staircase. The mixer is the finalizer from MurmurHash3.
export function seedMix(seed) {
  let h = (seed >>> 0) || 1;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0 || 1;
}
export function makeRng(seed) {
  let s = seedMix(seed);
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export function noise2(x, z, seed = 1) {
  const r = makeRng((Math.floor(x * 97 + z * 131 + seed * 997) >>> 0));
  return r() * 2 - 1;
}
export function smoothNoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const a = noise2(ix, iz, seed);
  const b = noise2(ix + 1, iz, seed);
  const c = noise2(ix, iz + 1, seed);
  const d = noise2(ix + 1, iz + 1, seed);
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  return a * (1 - ux) * (1 - uz) + b * ux * (1 - uz) + c * (1 - ux) * uz + d * ux * uz;
}
export function fbm(x, z, seed, oct = 3) {
  let v = 0, a = 1, f = 1, max = 0;
  for (let i = 0; i < oct; i++) { v += smoothNoise(x * f, z * f, seed + i * 17) * a; max += a; a *= 0.5; f *= 2; }
  return v / max;
}
