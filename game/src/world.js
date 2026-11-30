// UPFALL ISLES — world builder: floating islands, block store, chunk meshing.
// Written fresh. Uses global THREE.
//
// The store keeps one id per integer cell. Rendering merges every exposed face of a 16x16
// column chunk into one BufferGeometry per block type, so a 6,000-block world draws in a few
// dozen calls instead of 6,000. A block edit marks its chunk (and the neighbours, whose faces
// may become exposed) dirty; the next flush rebuilds only those.

import { BLOCK, BLOCK_INFO, ISLANDS } from './config.js';
import { makeRng, fbm } from './random.js';
import { getMaterial, isSolid } from './blocks.js';

const T = (x, y, z) => `${x},${y},${z}`;
const CHUNK = 16;

// One quad per cube face, wound counter-clockwise seen from outside.
const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { n: [-1, 0, 0], c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { n: [0, 1, 0], c: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], c: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
  { n: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
];
const UVS = [[0, 0], [0, 1], [1, 1], [1, 0]];

function isTransparent(id) {
  return Boolean(BLOCK_INFO[id] && BLOCK_INFO[id].transparent);
}

export function createWorld(scene) {
  const blockMap = new Map();
  const group = new THREE.Group();
  scene.add(group);

  /** chunk key -> { cx, cz, meshGroup, cells: Set<cellKey> } */
  const chunks = new Map();
  /** chunk keys that need a rebuild on the next flush. */
  const dirty = new Set();

  function get(x, y, z) { return blockMap.get(T(x, y, z)) || 0; }

  function chunkKeyFor(x, z) { return `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`; }

  function chunkFor(x, z, create) {
    const key = chunkKeyFor(x, z);
    let ch = chunks.get(key);
    if (!ch && create) {
      ch = {
        cx: Math.floor(x / CHUNK),
        cz: Math.floor(z / CHUNK),
        meshGroup: new THREE.Group(),
        cells: new Set(),
      };
      chunks.set(key, ch);
      group.add(ch.meshGroup);
    }
    return ch;
  }

  function markDirtyAround(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) { dirty.add(`${cx},${cz}`); continue; }
        // Only neighbours that actually touch this block's column need a rebuild.
        if (dx !== 0 && (x % CHUNK === 0 || (x + 1) % CHUNK === 0)) dirty.add(`${cx + dx},${cz}`);
        if (dz !== 0 && (z % CHUNK === 0 || (z + 1) % CHUNK === 0)) dirty.add(`${cx},${cz + dz}`);
      }
    }
  }

  function setBlock(x, y, z, id) {
    const k = T(x, y, z);
    const prev = blockMap.get(k) || 0;
    if (id === 0 || id === undefined) {
      if (!prev) return;
      blockMap.delete(k);
      const ch = chunkFor(x, z, false);
      if (ch) ch.cells.delete(k);
    } else {
      blockMap.set(k, id);
      chunkFor(x, z, true).cells.add(k);
    }
    markDirtyAround(x, z);
  }

  /**
   * Rebuild every dirty chunk: for each block type, one geometry holding every face that
   * touches air. Face order is recorded so a raycast hit can name the block it hit.
   */
  function flush() {
    if (dirty.size === 0) return false;
    for (const key of dirty) {
      const ch = chunks.get(key);
      if (!ch) continue;
      for (const mesh of ch.meshGroup.children) mesh.geometry.dispose();
      ch.meshGroup.clear();

      const buffers = new Map(); // id -> { pos, norm, uv, quads }
      for (const cell of ch.cells) {
        const id = blockMap.get(cell);
        if (!id) continue;
        const [x, y, z] = cell.split(',').map(Number);
        let buf = buffers.get(id);
        if (!buf) { buf = { pos: [], norm: [], uv: [], quads: [] }; buffers.set(id, buf); }
        for (const face of FACES) {
          const nx = x + face.n[0], ny = y + face.n[1], nz = z + face.n[2];
          const neighbour = blockMap.get(T(nx, ny, nz)) || 0;
          if (neighbour !== 0 && !isTransparent(neighbour) && !isTransparent(id)) continue;
          buf.quads.push({ x, y, z, id });
          for (const tri of [0, 1, 2, 0, 2, 3]) {
            const corner = face.c[tri];
            buf.pos.push(x + corner[0], y + corner[1], z + corner[2]);
            buf.norm.push(face.n[0], face.n[1], face.n[2]);
            buf.uv.push(UVS[tri][0], UVS[tri][1]);
          }
        }
      }

      for (const [id, buf] of buffers) {
        if (buf.pos.length === 0) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
        geo.computeBoundingSphere();
        const mat = getMaterial(id);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = !isTransparent(id);
        mesh.receiveShadow = true;
        mesh.userData.quads = buf.quads;
        ch.meshGroup.add(mesh);
      }
    }
    dirty.clear();
    return true;
  }

  /** Nearest block hit by a ray, resolved through the merged faces. */
  function pick(raycaster, maxDistance) {
    const hits = raycaster.intersectObjects(group.children, true);
    for (const hit of hits) {
      if (maxDistance != null && hit.distance > maxDistance) return null;
      const quads = hit.object.userData && hit.object.userData.quads;
      if (!quads) continue;
      const quad = quads[Math.floor(hit.faceIndex / 2)];
      if (!quad) continue;
      return {
        x: quad.x, y: quad.y, z: quad.z, id: quad.id,
        distance: hit.distance,
        normal: hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0),
      };
    }
    return null;
  }

  function isSolidAt(x, y, z) { return isSolid(get(x, y, z)); }

  // Generate islands.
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
        // Underside crystals hang from each island, so flipping under one has something to mine.
        if (dist < radius * 0.75 && rng() < 0.18) {
          setBlock(pos.x + dx, pos.y - 1, pos.z + dz, BLOCK.CRYSTAL);
          if (rng() < 0.4) setBlock(pos.x + dx, pos.y - 2, pos.z + dz, BLOCK.CRYSTAL);
        }
      }
    }
    const treeCount = Math.max(2, Math.floor(radius / 3));
    let placed = 0;
    let tries = 0;
    while (placed < treeCount && tries < treeCount * 10) {
      tries++;
      const a = (rng() * Math.PI * 2);
      const r = rng() * (radius - 3) + 1;
      const tx = Math.round(pos.x + Math.cos(a) * r);
      const tz = Math.round(pos.z + Math.sin(a) * r);
      let ty = pos.y + height + 2;
      while (ty > pos.y && get(tx, ty, tz) === 0) ty--;
      if (get(tx, ty, tz) !== 0 && get(tx, ty + 1, tz) === 0) {
        // Keep the spawn plaza and the Beacon approach clear of trunks.
        if (isl.id === 'hero' && Math.hypot(tx - pos.x, tz - pos.z) < 7) continue;
        addTree(tx, ty + 1, tz, rng);
        placed++;
      }
    }
  });

  // Spawn court north of the Beacon: no trunk or leaf may hang over the plaza the player
  // arrives in, or the opening view is the inside of a canopy of leaves.
  for (let x = -3; x <= 3; x++) {
    for (let z = -9; z <= -3; z++) {
      for (let y = 0; y <= 22; y++) {
        const id = get(x, y, z);
        if (id === BLOCK.LEAF || id === BLOCK.SKYWOOD) setBlock(x, y, z, 0);
      }
    }
  }

  // Canopy: an inverted island floating directly above Hero Isle. Flipping at the spawn plaza
  // has to land on something — this is the underside you fall up onto, grass-side down.
  const canopyY = ISLANDS[0].pos.y + 24;
  const canopyR = 9;
  const crng = makeRng(4242);
  for (let dx = -canopyR; dx <= canopyR; dx++) {
    for (let dz = -canopyR; dz <= canopyR; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > canopyR) continue;
      const n = fbm(dx * 0.2, dz * 0.2, 31, 2) * 0.5 + 0.5;
      const thick = Math.max(2, Math.floor(4 * (1 - dist / canopyR) + n * 2));
      for (let i = 0; i < thick; i++) {
        // Grass is the lowest layer, so it is the floor once gravity is up.
        setBlock(dx, canopyY + i, dz, i === 0 ? BLOCK.GRASS : i === 1 ? BLOCK.DIRT : BLOCK.STONE);
      }
      if (dist < canopyR * 0.7 && crng() < 0.2) setBlock(dx, canopyY - 1, dz, BLOCK.CRYSTAL);
    }
  }

  // Beacon on Hero Isle's centre, on a small plank apron.
  let heroTop = 0;
  for (let y = 20; y >= -5; y--) { if (get(0, y, 0) !== 0) { heroTop = y; break; } }
  const beaconPos = { x: 0, y: heroTop + 1, z: 0 };
  setBlock(beaconPos.x, beaconPos.y, beaconPos.z, BLOCK.BEACON);
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    if (get(beaconPos.x + dx, heroTop, beaconPos.z + dz) === 0) setBlock(beaconPos.x + dx, heroTop, beaconPos.z + dz, BLOCK.PLANK);
  }

  // Spawn deck: a plank pier north of the Beacon, level with the plaza. The island falls away
  // there, and standing on the slope made the opening frame a wall of dirt.
  for (let x = -2; x <= 2; x++) {
    for (let z = -8; z <= -3; z++) {
      if (get(x, heroTop, z) === 0) setBlock(x, heroTop, z, BLOCK.PLANK);
    }
  }
  for (const [px, pz] of [[-2, -8], [2, -8], [-2, -3], [2, -3]]) {
    for (let y = heroTop - 1; y > heroTop - 6 && get(px, y, pz) === 0; y--) setBlock(px, y, pz, BLOCK.SKYWOOD);
  }

  // Twelve shards across the five islands, on the surface and clear of any block.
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
      const shardY = sy + 1 + Math.floor(rng() * 2);
      if (get(sx, shardY, sz) !== 0) continue;
      shardPositions.push({ x: sx + 0.5, y: shardY + 0.5, z: sz + 0.5, id: shardId++ });
      placed++;
    }
  });
  // Any island that could not fit its share gets a spare above the beacon.
  while (shardPositions.length < 12) {
    const ring = shardPositions.length - 8;
    shardPositions.push({ x: 2 + ring, y: heroTop + 3, z: 2, id: shardId++ });
  }
  shardPositions.length = 12;

  flush();

  return {
    group,
    blockMap,
    get,
    setBlock,
    flush,
    pick,
    isSolidAt,
    shardPositions,
    beaconPos,
    heroTop,
    dispose() {
      for (const ch of chunks.values()) {
        for (const mesh of ch.meshGroup.children) mesh.geometry.dispose();
      }
      chunks.clear();
      dirty.clear();
      scene.remove(group);
    },
  };
}
