// UPFALL ISLES — world builder: floating islands, block store, mesh management.
// Written fresh. Uses global THREE.

import { BLOCK, BLOCK_INFO, ISLANDS } from './config.js';
import { makeRng, fbm } from './random.js';
import { getMaterial, isSolid } from './blocks.js';

const T = (x, y, z) => `${x},${y},${z}`;

export function createWorld(scene) {
  const blockMap = new Map();
  const meshMap = new Map();
  const group = new THREE.Group();
  scene.add(group);

  function get(x, y, z) { return blockMap.get(T(x, y, z)) || 0; }

  function setBlock(x, y, z, id) {
    const k = T(x, y, z);
    const old = meshMap.get(k);
    if (old) { group.remove(old); meshMap.delete(k); }
    if (id === 0 || id === undefined) { blockMap.delete(k); return; }
    blockMap.set(k, id);
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), getMaterial(id));
    m.position.set(x + 0.5, y + 0.5, z + 0.5);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData = { x, y, z, id };
    group.add(m);
    meshMap.set(k, m);
  }

  function isSolidAt(x, y, z) { return isSolid(get(x, y, z)); }

  // Generate islands
  const shardPositions = [];
  let shardId = 0;

  function addTree(cx, cy, cz, rng) {
    const h = 3 + Math.floor(rng() * 2);
    for (let i = 0; i < h; i++) setBlock(cx, cy + i, cz, BLOCK.SKYWOOD);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = 0; dy <= 2; dy++) {
        for (let dz = -2; dz <= 2; dz++) {
          if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) > 3) continue;
          const tx = cx + dx, ty = cy + h - 1 + dy, tz = cz + dz;
          if (get(tx, ty, tz) === 0) setBlock(tx, ty, tz, BLOCK.LEAF);
        }
      }
    }
  }

  ISLANDS.forEach((isl, idx) => {
    const pos = isl.pos;
    const radius = isl.radius;
    const height = isl.height;
    const rng = makeRng((idx + 1) * 7919 + 13);
    // columns
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const dist = Math.hypot(dx, dz);
        if (dist > radius) continue;
        const n = fbm((pos.x + dx) * 0.12, (pos.z + dz) * 0.12, 7 + idx, 3) * 0.5 + 0.5;
        const colH = Math.max(2, Math.floor(height * (1 - (dist / radius) * 0.8) + n * 2.2));
        for (let dy = 0; dy < colH; dy++) {
          const y = pos.y + dy;
          let id;
          if (dy === colH - 1) id = BLOCK.GRASS;
          else if (dy >= colH - 3) id = BLOCK.DIRT;
          else id = BLOCK.STONE;
          setBlock(pos.x + dx, y, pos.z + dz, id);
        }
        // underside crystals hanging
        if (dist < radius * 0.75 && rng() < 0.18) {
          setBlock(pos.x + dx, pos.y - 1, pos.z + dz, BLOCK.CRYSTAL);
          if (rng() < 0.4) setBlock(pos.x + dx, pos.y - 2, pos.z + dz, BLOCK.CRYSTAL);
        }
        // occasional cloudwood veins
        if (dy === 0 && rng() < 0.05) {
          // place cloudwood on top as decoration? skip
        }
      }
    }
    // trees scattered on top (avoid center beacon area)
    const treeCount = Math.max(2, Math.floor(radius / 3));
    let placed = 0;
    let tries = 0;
    while (placed < treeCount && tries < treeCount * 10) {
      tries++;
      const a = (rng() * Math.PI * 2);
      const r = rng() * (radius - 3) + 1;
      const tx = Math.round(pos.x + Math.cos(a) * r);
      const tz = Math.round(pos.z + Math.sin(a) * r);
      // find top y
      let ty = pos.y + height + 2;
      while (ty > pos.y && get(tx, ty, tz) === 0) ty--;
      if (get(tx, ty, tz) !== 0 && get(tx, ty + 1, tz) === 0) {
        // ensure not too close to center for hero beacon
        if (isl.id === 'hero' && Math.hypot(tx - pos.x, tz - pos.z) < 4) continue;
        addTree(tx, ty + 1, tz, rng);
        placed++;
      }
    }
    // shards: place (SHARD_TOTAL / 5) per island roughly
  });

  // Beacon on hero island center top
  let heroTop = 0;
  for (let y = 20; y >= -5; y--) { if (get(0, y, 0) !== 0) { heroTop = y; break; } }
  const beaconPos = { x: 0, y: heroTop + 1, z: 0 };
  setBlock(beaconPos.x, beaconPos.y, beaconPos.z, BLOCK.BEACON);
  // platform around beacon
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    if (get(beaconPos.x + dx, heroTop, beaconPos.z + dz) === 0) setBlock(beaconPos.x + dx, heroTop, beaconPos.z + dz, BLOCK.PLANK);
  }

  // Place 12 shards
  const perIsland = [3, 3, 2, 2, 2];
  ISLANDS.forEach((isl, idx) => {
    const pos = isl.pos;
    const rng = makeRng((idx + 1) * 9973 + 7);
    const count = perIsland[idx] || 2;
    let placed = 0, tries = 0;
    while (placed < count && tries < count * 20) {
      tries++;
      const a = rng() * Math.PI * 2;
      const r = rng() * (isl.radius - 2) + 1;
      const sx = Math.round(pos.x + Math.cos(a) * r);
      const sz = Math.round(pos.z + Math.sin(a) * r);
      let sy = pos.y + isl.height + 2;
      while (sy > pos.y - 2 && get(sx, sy, sz) === 0) sy--;
      // place shard above surface
      const shardY = sy + 1 + Math.floor(rng() * 2);
      // avoid inside solid
      if (get(sx, shardY, sz) !== 0) continue;
      shardPositions.push({ x: sx + 0.5, y: shardY + 0.5, z: sz + 0.5, id: shardId++ });
      placed++;
    }
  });
  // ensure exactly 12
  while (shardPositions.length < 12) {
    shardPositions.push({ x: 0, y: heroTop + 3, z: 0, id: shardId++ });
  }
  shardPositions.length = 12;

  return {
    group,
    blockMap,
    meshMap,
    get,
    setBlock,
    isSolidAt,
    shardPositions,
    beaconPos,
    heroTop,
    dispose() {
      scene.remove(group);
    },
  };
}
