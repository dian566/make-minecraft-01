// UPFALL ISLES — procedural block materials. Rewritten fresh from the interface contract.

import { BLOCK, BLOCK_INFO } from './config.js';
import { makeRng } from './random.js';

const textureCache = new Map();
const materialCache = new Map();

function toCssHex(h) { return '#' + h.toString(16).padStart(6, '0'); }

export function makeTexture(id) {
  if (textureCache.has(id)) return textureCache.get(id);
  const info = BLOCK_INFO[id] ?? BLOCK_INFO[BLOCK.STONE];
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');

  const base = info.color ?? info.colour ?? 0x808080;
  const r0 = (base >> 16) & 255;
  const g0 = (base >> 8) & 255;
  const b0 = base & 255;

  const rng = makeRng(id * 8617 + 13);
  const img = ctx.createImageData(32, 32);
  for (let i = 0; i < 32 * 32; i++) {
    const speckle = (rng() * 28) - 14;
    img.data[i * 4] = Math.max(0, Math.min(255, r0 + speckle));
    img.data[i * 4 + 1] = Math.max(0, Math.min(255, g0 + speckle));
    img.data[i * 4 + 2] = Math.max(0, Math.min(255, b0 + speckle));
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // Block-specific marks.
  if (id === BLOCK.GRASS) {
    ctx.fillStyle = 'rgba(10, 60, 55, 0.45)';
    for (let t = 0; t < 40; t++) {
      const x = Math.floor(Math.random() * 31);
      const y = Math.floor(Math.random() * 31);
      ctx.fillRect(x, y, 2, 2);
    }
  } else if (id === BLOCK.CRYSTAL) {
    ctx.fillStyle = 'rgba(255, 240, 200, 0.7)';
    for (let t = 0; t < 12; t++) {
      const x = 2 + Math.floor(Math.random() * 28);
      const y = 2 + Math.floor(Math.random() * 28);
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === BLOCK.BEACON) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(6, 6, 20, 20);
    ctx.beginPath();
    ctx.moveTo(16, 6);
    ctx.lineTo(16, 26);
    ctx.stroke();
  } else if (id === BLOCK.SKYGLASS) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let t = 0; t < 8; t++) {
      const x = Math.floor(Math.random() * 28);
      const y = Math.floor(Math.random() * 28);
      ctx.fillRect(x, y, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  textureCache.set(id, tex);
  return tex;
}

export function getMaterial(id) {
  if (materialCache.has(id)) return materialCache.get(id);
  const info = BLOCK_INFO[id] ?? BLOCK_INFO[BLOCK.STONE];
  const transparent = Boolean(info.transparent);
  const mat = new THREE.MeshStandardMaterial({
    map: makeTexture(id),
    color: 0xffffff,
    roughness: transparent ? 0.2 : 0.85,
    metalness: 0.05,
    transparent: transparent,
    opacity: transparent ? 0.45 : 1.0,
  });
  if (info.glow != null) {
    mat.emissive = new THREE.Color(info.glow);
    mat.emissiveIntensity = 0.6;
  }
  materialCache.set(id, mat);
  return mat;
}

export function isSolid(id) {
  return id !== BLOCK.AIR;
}
