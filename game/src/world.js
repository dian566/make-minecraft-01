import { BLOCK, BLOCK_INFO, ISLANDS } from './config.js';
import { getMaterial, isSolid } from './blocks.js';
import { fbm, makeRng } from './random.js';

const THREE = window.THREE;

function key(x, y, z) { return `${x},${y},${z}`; }
function parseKey(k) { const [x, y, z] = k.split(',').map(Number); return { x, y, z }; }

export class World {
  constructor(scene) {
    this.scene = scene;
    this.blocks = new Map(); // key -> id
    this.meshes = new Map(); // key -> Mesh
    this.group = new THREE.Group();
    scene.add(this.group);
    this.islands = ISLANDS.map(i => ({ ...i, pos: { ...i.pos } }));
    this.shards = []; // {id,pos, collected, mesh, wisp}
    this.beacons = []; // {pos, deposited}
    this.westRimInitial = 0;
    this.tilt = 0;
    this.tiltPerBlock = 0.08;
    this.capsizeThreshold = 1.0;
  }

  has(x, y, z) { return this.blocks.has(key(x, y, z)); }
  get(x, y, z) { return this.blocks.get(key(x, y, z)) || 0; }

  setBlock(x, y, z, id) {
    const k = key(x, y, z);
    if (id === 0) { this.removeBlock(x, y, z); return; }
    this.blocks.set(k, id);
    if (this.meshes.has(k)) { this.group.remove(this.meshes.get(k)); this.meshes.delete(k); }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mesh = new THREE.Mesh(geo, getMaterial(id));
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.blockKey = k;
    this.group.add(mesh);
    this.meshes.set(k, mesh);
  }

  removeBlock(x, y, z) {
    const k = key(x, y, z);
    if (!this.blocks.has(k)) return false;
    this.blocks.delete(k);
    const m = this.meshes.get(k);
    if (m) { this.group.remove(m); m.geometry.dispose(); this.meshes.delete(k); }
    return true;
  }

  topAt(ix, iz, island) {
    // find highest solid y for column
    let y = island.pos.y + island.height + 4;
    const bottom = island.pos.y - island.height - 8;
    while (y >= bottom) {
      if (this.has(ix, y, iz)) return y;
      y--;
    }
    return null;
  }

  // Generation is seeded: the same seed must build the same islands, or ?seed=N in the URL (and every
  // screenshot staged from it) would show a different world than the one that was tested. Terrain shape
  // comes from fbm(seed); everything scattered on it draws from this one generator in a fixed order.
  generate(seed = 7) {
    const rng = makeRng(seed);
    // terrain per island
    for (const isl of this.islands) {
      const cx = isl.pos.x, cy = isl.pos.y, cz = isl.pos.z;
      const r = isl.radius, h = isl.height;
      for (let x = cx - r; x <= cx + r; x++) {
        for (let z = cz - r; z <= cz + r; z++) {
          const dx = (x - cx) / r, dz = (z - cz) / r;
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist > 1) continue;
          const n = fbm(x * 0.18 + seed, z * 0.18 + seed * 0.7, seed);
          const colH = Math.round((1 - dist) * h + n * 1.8);
          const topY = cy + colH;
          const depth = 3 + Math.round((1 - dist) * 4);
          for (let y = topY; y >= topY - depth; y--) {
            let id = BLOCK.STONE;
            if (y === topY) id = BLOCK.GRASS;
            else if (y >= topY - 2) id = BLOCK.DIRT;
            this.setBlock(x, y, z, id);
          }
          // underside crystals
          if (dist < 0.65 && Math.abs(n) > 0.1) {
            const by = topY - depth - 1;
            if (rng() < 0.35) this.setBlock(x, by, z, BLOCK.CRYSTAL);
          }
        }
      }
      // pillar for hero
      if (isl.id === 'hero') {
        for (let y = cy - 18; y <= cy - 4; y++) this.setBlock(cx, y, cz, BLOCK.STONE);
      }
    }

    // trees
    const treeVariants = [0, 1, 2];
    for (const isl of this.islands) {
      const count = isl.id === 'hero' ? 9 : 4;
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2;
        const rr = rng() * (isl.radius - 3);
        const tx = Math.round(isl.pos.x + Math.cos(a) * rr);
        const tz = Math.round(isl.pos.z + Math.sin(a) * rr);
        const ty = this.topAt(tx, tz, isl);
        if (ty === null) continue;
        const v = treeVariants[Math.floor(rng() * 3)];
        this.makeTree(tx, ty + 1, tz, v);
      }
    }

    // crystal clusters (extra)
    for (const isl of this.islands) {
      const c = isl.id === 'hero' ? 5 : 2;
      for (let i = 0; i < c; i++) {
        const a = rng() * Math.PI * 2;
        const rr = rng() * (isl.radius - 2);
        const cx = Math.round(isl.pos.x + Math.cos(a) * rr);
        const cz = Math.round(isl.pos.z + Math.sin(a) * rr);
        // underside cluster
        const colTop = this.topAt(cx, cz, isl);
        if (colTop === null) continue;
        const base = colTop - (3 + Math.round(rng() * 3));
        for (let d = 0; d < 3; d++) {
          this.setBlock(cx + (d === 1 ? 1 : 0), base - d, cz + (d === 2 ? 1 : 0), BLOCK.CRYSTAL);
        }
      }
    }

    // pond + waterfall on hero
    const hero = this.islands[0];
    for (let x = -3; x <= 3; x++) {
      for (let z = -3; z <= 3; z++) {
        const y = this.topAt(hero.pos.x + x, hero.pos.z + z, hero);
        if (y !== null) {
          this.removeBlock(hero.pos.x + x, y, hero.pos.z + z);
          this.setBlock(hero.pos.x + x, y - 1, hero.pos.z + z, BLOCK.SKYGLASS);
        }
      }
    }

    // cloudwood floating blocks
    for (let i = 0; i < 18; i++) {
      const isl = this.islands[Math.floor(rng() * this.islands.length)];
      const a = rng() * Math.PI * 2;
      const rr = rng() * isl.radius;
      const x = Math.round(isl.pos.x + Math.cos(a) * rr);
      const z = Math.round(isl.pos.z + Math.sin(a) * rr);
      const y = isl.pos.y + isl.height + 4 + Math.round(rng() * 6);
      this.setBlock(x, y, z, BLOCK.CLOUDWOOD);
    }

    // skyglass shards of glass on far islands
    for (let i = 0; i < 12; i++) {
      const isl = this.islands[1 + Math.floor(rng() * 4)];
      const a = rng() * Math.PI * 2;
      const rr = rng() * (isl.radius - 2);
      const x = Math.round(isl.pos.x + Math.cos(a) * rr);
      const z = Math.round(isl.pos.z + Math.sin(a) * rr);
      const y = (this.topAt(x, z, isl) || isl.pos.y) + 1;
      this.setBlock(x, y, z, BLOCK.SKYGLASS);
    }

    // beacons on hero
    const by = hero.pos.y + hero.height + 2;
    const beaconPositions = [
      { x: hero.pos.x + 6, y: by, z: hero.pos.z },
      { x: hero.pos.x - 6, y: by, z: hero.pos.z },
      { x: hero.pos.x, y: by, z: hero.pos.z + 6 },
    ];
    for (const bp of beaconPositions) {
      // ensure ground
      const gy = this.topAt(bp.x, bp.z, hero);
      const y = (gy !== null ? gy + 1 : bp.y);
      this.setBlock(bp.x, y, bp.z, BLOCK.BEACON);
      this.beacons.push({ pos: { x: bp.x, y, z: bp.z }, deposited: 0 });
    }

    // shards
    let id = 0;
    const addShard = (x, y, z) => { this.shards.push({ id: id++, pos: { x, y, z }, collected: false, mesh: null, wisp: null }); };
    const heroTop = hero.pos.y + hero.height + 2;
    addShard(hero.pos.x + 3, heroTop, hero.pos.z + 2);
    addShard(hero.pos.x - 4, heroTop, hero.pos.z - 1);
    addShard(hero.pos.x + 1, heroTop, hero.pos.z - 5);
    addShard(hero.pos.x + 8, heroTop, hero.pos.z + 3);
    // underside
    addShard(hero.pos.x, hero.pos.y - 6, hero.pos.z);
    addShard(hero.pos.x + 5, hero.pos.y - 5, hero.pos.z + 4);
    addShard(hero.pos.x - 5, hero.pos.y - 5, hero.pos.z - 3);
    addShard(hero.pos.x + 2, hero.pos.y - 7, hero.pos.z + 7);
    // far islands
    for (let i = 1; i <= 3; i++) {
      const isl = this.islands[i];
      addShard(isl.pos.x, isl.pos.y + isl.height + 2, isl.pos.z);
    }
    // final near beacon
    addShard(hero.pos.x - 1, heroTop, hero.pos.z + 1);

    // A shard inside a tree crown or a cloudwood block is a shard nobody can reach: the props are placed
    // after the shard list is fixed, so clear a small pocket around each one here rather than hoping the
    // scatter misses. The pocket is air, not empty ground, so the hero isle's underside crystals stay put
    // and a shard hanging below the island keeps its drop.
    for (const sh of this.shards) {
      const { x, y, z } = sh.pos;
      for (let dy = 0; dy <= 2; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) this.removeBlock(x + dx, y + dy, z + dz);
        }
      }
    }

    // west rim initial count
    for (const [k] of this.blocks) {
      const p = parseKey(k);
      if (p.x <= hero.pos.x - 6 && this.get(p.x, p.y, p.z) !== 0) {
        // top surface-ish: no block above
        if (!this.has(p.x, p.y + 1, p.z)) this.westRimInitial++;
      }
    }
    if (this.westRimInitial < 5) this.westRimInitial = 20;
    this.tiltPerBlock = 1 / (this.westRimInitial * 0.35);
  }

  makeTree(x, y, z, variant) {
    const trunkH = variant === 0 ? 5 : variant === 1 ? 3 : 4;
    for (let i = 0; i < trunkH; i++) this.setBlock(x, y + i, z, BLOCK.SKYWOOD);
    const cy = y + trunkH;
    if (variant === 0) {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 0; dy <= 2; dy++) {
        if (dx === 0 && dz === 0 && dy < 2) continue;
        this.setBlock(x + dx, cy + dy, z + dz, BLOCK.LEAF);
      }
    } else if (variant === 1) {
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 0; dy <= 2; dy++) {
        if (Math.abs(dx) + Math.abs(dz) + dy > 5) continue;
        this.setBlock(x + dx, cy + dy, z + dz, BLOCK.LEAF);
      }
    } else {
      // twisted: offset trunk
      this.setBlock(x + 1, y + 1, z, BLOCK.SKYWOOD);
      this.setBlock(x + 1, y + 2, z + 1, BLOCK.SKYWOOD);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 0; dy <= 2; dy++) {
        this.setBlock(x + 1 + dx, cy + dy, z + 1 + dz, BLOCK.LEAF);
      }
    }
  }

  buildShardMeshes(scene) {
    const THREE = window.THREE;
    for (const sh of this.shards) {
      const geo = new THREE.OctahedronGeometry(0.35, 0);
      const mat = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff8a00, emissiveIntensity: 1.2, roughness: 0.2 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(sh.pos.x, sh.pos.y, sh.pos.z);
      m.castShadow = true;
      scene.add(m);
      sh.mesh = m;
      // wisp sprite
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffd27a, opacity: 0.7 }));
      sp.scale.set(1.2, 1.2, 1);
      sp.position.copy(m.position);
      scene.add(sp);
      sh.wisp = sp;
    }
  }

  removeShardMesh(sh, scene) {
    if (sh.mesh) { scene.remove(sh.mesh); sh.mesh.geometry.dispose(); sh.mesh = null; }
    if (sh.wisp) { scene.remove(sh.wisp); sh.wisp.material.dispose(); sh.wisp = null; }
  }

  isWestRim(x, y, z) {
    const hero = this.islands[0];
    return x <= hero.pos.x - 6;
  }
}

// UPFALL ISLES polish pass: authorship marker (session r15)
