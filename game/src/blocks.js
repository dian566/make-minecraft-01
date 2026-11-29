// UPFALL ISLES — every block surface is painted in code.
//
// There are no image files in this entry: each block gets one 32x32 canvas, speckled from
// its catalogue colour with a per-block seed and then stamped with a few marks so grass,
// crystal, beacon and skyglass are readable at a glance. Textures and materials are
// cached, because a chunk mesh asks for the same handful of ids thousands of times.

import { BLOCK, BLOCK_INFO } from './config.js';
import { makeRng } from './random.js';

const TEXTURE_SIZE = 32;
const SPECKLE = 28; // total spread of the grain: plus or minus 14 per channel
// The grain is laid down in cells rather than texel by texel: one offset per 8x8 cell reads
// as chunky pigment once the texture is magnified, and it keeps a wall of blocks from turning
// into a field of single-pixel noise that neither the eye nor a screenshot wants.
const GRAIN_CELL = 8;
const textureCache = new Map();
const materialCache = new Map();

/** Clamp a colour channel into 0–255 and drop the fraction. */
function clampChannel(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** Push one channel of a base colour by the same grain amount, so the hue survives. */
function shade(base, offset) {
  const red = (base >> 16) & 0xff;
  const green = (base >> 8) & 0xff;
  const blue = base & 0xff;
  return `rgb(${clampChannel(red + offset)}, ${clampChannel(green + offset)}, ${clampChannel(blue + offset)})`;
}

/** The little marks that make a block recognisable when the texture is one block big. */
function stampMarks(context, id, rng) {
  if (id === BLOCK.GRASS) {
    // Tufts of blades poking out of the top face.
    context.fillStyle = 'rgba(16, 74, 68, 0.55)';
    for (let i = 0; i < 40; i++) {
      const x = Math.floor(rng() * TEXTURE_SIZE);
      const y = Math.floor(rng() * TEXTURE_SIZE);
      context.fillRect(x, y, 2, 2);
    }
  }

  if (id === BLOCK.CRYSTAL) {
    // Facets catching the light, pale gold against the amber body.
    context.fillStyle = 'rgba(255, 244, 205, 0.9)';
    for (let i = 0; i < 12; i++) {
      const x = rng() * TEXTURE_SIZE;
      const y = rng() * TEXTURE_SIZE;
      const radius = 1 + rng() * 2;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    }
  }

  if (id === BLOCK.BEACON) {
    // A rune: a square with a line hanging from it, so the Beacon reads as built, not natural.
    context.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    context.lineWidth = 2;
    context.strokeRect(8.5, 8.5, 15, 15);
    context.beginPath();
    context.moveTo(TEXTURE_SIZE / 2, 10);
    context.lineTo(TEXTURE_SIZE / 2, 26);
    context.stroke();
  }

  if (id === BLOCK.SKYGLASS) {
    // Glints across the pane.
    context.fillStyle = 'rgba(255, 255, 255, 0.34)';
    for (let i = 0; i < 8; i++) {
      const x = rng() * (TEXTURE_SIZE - 4);
      const y = rng() * (TEXTURE_SIZE - 4);
      context.fillRect(x, y, 3 + rng() * 2, 3 + rng() * 2);
    }
  }
}

/**
 * The texture for one block id, drawn once and cached. Same id, same grain, forever: the
 * generator is seeded from the id alone.
 */
export function makeTexture(id) {
  const cached = textureCache.get(id);
  if (cached) return cached;

  const info = BLOCK_INFO[id] ?? BLOCK_INFO[BLOCK.STONE];
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext('2d');

  const rng = makeRng(id * 8617 + 13);
  for (let y = 0; y < TEXTURE_SIZE; y += GRAIN_CELL) {
    for (let x = 0; x < TEXTURE_SIZE; x += GRAIN_CELL) {
      const offset = Math.round((rng() - 0.5) * SPECKLE);
      context.fillStyle = shade(info.colour, offset);
      context.fillRect(x, y, GRAIN_CELL, GRAIN_CELL);
    }
  }

  stampMarks(context, id, rng);

  const texture = new THREE.CanvasTexture(canvas);
  // Nearest on both ends: every texel stays a hard-edged square of pigment, at any distance.
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  textureCache.set(id, texture);
  return texture;
}

/**
 * A standard material for one block id, cached. Glass is see-through and smooth; glowing
 * blocks (crystal, beacon) get their emissive colour so they read at night and under the
 * inverted sky.
 */
export function getMaterial(id) {
  const cached = materialCache.get(id);
  if (cached) return cached;

  const info = BLOCK_INFO[id] ?? BLOCK_INFO[BLOCK.STONE];
  const seeThrough = Boolean(info.transparent);

  const material = new THREE.MeshStandardMaterial({
    map: makeTexture(id),
    color: 0xffffff,
    roughness: seeThrough ? 0.2 : 0.85,
    metalness: 0.05,
    transparent: seeThrough,
    opacity: seeThrough ? 0.45 : 1.0,
  });

  if (info.glow !== undefined) {
    material.emissive.setHex(info.glow);
    material.emissiveIntensity = 0.6;
  }

  materialCache.set(id, material);
  return material;
}

/** Everything except air stops a player or a ray. */
export function isSolid(id) {
  return id !== BLOCK.AIR;
}
