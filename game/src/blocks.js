import { BLOCK, BLOCK_INFO } from './config.js';
import { makeRng } from './random.js';

const THREE = window.THREE;
const texCache = new Map();

function canvas(w = 32, h = 32) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Speckle is drawn from a generator seeded per block id, not Math.random: the same block keeps the
// same grain on every reload and in every screenshot, and two adjacent faces of one block type still
// read as the same material.
function noiseCanvas(ctx, base, speckle, rng) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rng() - 0.5) * speckle;
    img.data[i] = (base >> 16 & 255) + n;
    img.data[i + 1] = (base >> 8 & 255) + n;
    img.data[i + 2] = (base & 255) + n;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

export function makeTexture(id) {
  if (texCache.has(id)) return texCache.get(id);
  const info = BLOCK_INFO[id];
  const c = canvas(32, 32);
  const ctx = c.getContext('2d');
  const base = info.color;
  const rng = makeRng(id * 8617 + 13);
  noiseCanvas(ctx, base, 28, rng);
  // block-specific marks
  if (id === 1) { // grass tufts
    ctx.fillStyle = 'rgba(20,80,70,.35)';
    for (let i = 0; i < 40; i++) { ctx.fillRect(rng() * 32, rng() * 32, 2, 2); }
  } else if (id === 6) { // crystal facets
    ctx.fillStyle = 'rgba(255,220,120,.6)';
    for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.arc(rng()*32, rng()*32, 1+rng()*2,0,Math.PI*2); ctx.fill(); }
  } else if (id === 7) { // beacon runes
    ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, 20, 20);
    ctx.beginPath(); ctx.moveTo(16, 4); ctx.lineTo(16, 28); ctx.stroke();
  } else if (id === 10) { // skyglass
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    for (let i = 0; i < 8; i++) ctx.fillRect(rng()*28, rng()*28, 4, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  texCache.set(id, tex);
  return tex;
}

const matCache = new Map();
export function getMaterial(id) {
  if (matCache.has(id)) return matCache.get(id);
  const info = BLOCK_INFO[id];
  const m = new THREE.MeshStandardMaterial({
    map: makeTexture(id),
    color: 0xffffff,
    roughness: info.transparent ? 0.2 : 0.85,
    metalness: 0.05,
    transparent: !!info.transparent,
    opacity: info.transparent ? 0.45 : 1.0,
    emissive: info.emissive ? new THREE.Color(info.emissive) : 0x000000,
    emissiveIntensity: info.emissive ? 0.6 : 0,
  });
  matCache.set(id, m);
  return m;
}

export function isSolid(id) {
  return id !== BLOCK.AIR;
}
