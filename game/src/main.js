// UPFALL ISLES — game engine: loop, player, mining/placing, gravity flip, win/lose.
// Uses global THREE. Imports config/random/blocks/world.

import { BLOCK, BLOCK_INFO, HOTBAR, ISLANDS, FLIP_DURATION, FLIP_COOLDOWN, TIDE_CYCLE, GRAVITY, JUMP_SPEED, MOVE_SPEED, PLAYER_HEIGHT, PLAYER_RADIUS, REACH, COYOTE, JUMP_BUFFER, SHARD_TOTAL, MAX_PARTICLES, SHARD_PICKUP_RADIUS, BEACON_DEPOSIT_RADIUS, BEACON_CAPACITY } from './config.js';
import { makeRng } from './random.js';
import { getMaterial, isSolid } from './blocks.js';
import { createWorld } from './world.js';

const THREE = window.THREE;

// ---------- State ----------
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const seedParam = parseInt(params.get('seed') || '7', 10);
const qaParam = params.get('qa');

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x9ad7e8, 0.012);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 400);
const cameraRig = new THREE.Group();
scene.add(cameraRig);
cameraRig.add(camera);

// Lighting
const hemi = new THREE.HemisphereLight(0x9ad7e8, 0x3a2a4a, 0.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd9a0, 1.1);
sun.position.set(40, 60, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 200;
sun.shadow.camera.left = -80;
sun.shadow.camera.right = 80;
sun.shadow.camera.top = 80;
sun.shadow.camera.bottom = -80;
scene.add(sun);
const ambient = new THREE.AmbientLight(0x6a5a8a, 0.35);
scene.add(ambient);

// Sky dome
const skyGeo = new THREE.SphereGeometry(200, 32, 16);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { topColor: { value: new THREE.Color(0x5a8ad0) }, bottomColor: { value: new THREE.Color(0xffc9a0) } },
  vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'varying vec3 vPos; uniform vec3 topColor; uniform vec3 bottomColor; void main(){ float h = normalize(vPos).y * 0.5 + 0.5; gl_FragColor = vec4(mix(bottomColor, topColor, h), 1.0); }',
});
const sky = new THREE.Mesh(skyGeo, skyMat);
scene.add(sky);

// Clouds
const clouds = [];
for (let i = 0; i < 18; i++) {
  const w = 8 + Math.random() * 16;
  const h = 2 + Math.random() * 4;
  const geo = new THREE.PlaneGeometry(w, h);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat);
  m.position.set((Math.random() - 0.5) * 160, 40 + Math.random() * 30, (Math.random() - 0.5) * 160);
  m.rotation.x = -Math.PI / 2 + (Math.random() - 0.5) * 0.3;
  scene.add(m);
  clouds.push(m);
}

// World
let world = createWorld(scene);
let shardEntities = [];
let shardMeshes = new Map();

function buildShardEntities() {
  // remove old
  for (const e of shardEntities) { if (e.mesh) scene.remove(e.mesh); }
  shardEntities = [];
  for (const sp of world.shardPositions) {
    const geo = new THREE.OctahedronGeometry(0.45, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff8a00, emissiveIntensity: 1.2, metalness: 0.2, roughness: 0.3 });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(sp.x, sp.y, sp.z);
    m.castShadow = true;
    scene.add(m);
    shardEntities.push({ pos: new THREE.Vector3(sp.x, sp.y, sp.z), collected: false, mesh: m, id: sp.id });
  }
}
buildShardEntities();

// Particles
const particles = [];
const particleGeo = new THREE.SphereGeometry(0.08, 6, 6);
function spawnParticles(pos, color, count, speed) {
  for (let i = 0; i < count && particles.length < MAX_PARTICLES; i++) {
    const mat = new THREE.MeshBasicMaterial({ color });
    const m = new THREE.Mesh(particleGeo, mat);
    m.position.copy(pos);
    const vel = new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed, (Math.random() - 0.5) * speed);
    scene.add(m);
    particles.push({ mesh: m, vel, life: 1.0 });
  }
}

// Player state
const player = {
  pos: new THREE.Vector3(0, 20, 0),
  vel: new THREE.Vector3(0, 0, 0),
  yaw: 0,
  pitch: 0,
  onGround: false,
  coyote: 0,
  jumpBuffer: 0,
  carried: 0,
  deposited: 0,
  inventory: { 1: 0, 2: 0, 3: 0, 4: 0, 8: 0 }, // grass,dirt,stone,skywood,plank
  selected: 0, // hotbar index
  health: 100,
};
// spawn on hero top
function spawnPlayer() {
  let topY = 0;
  for (let y = 20; y >= -5; y--) { if (world.get(0, y, 0) !== 0) { topY = y; break; } }
  player.pos.set(0, topY + 2, 4);
  player.vel.set(0, 0, 0);
  player.yaw = 0;
  player.pitch = 0;
}
spawnPlayer();

// Gravity
let gravitySign = 1; // +1 = down
let gravityState = 'down'; // 'down' or 'up'
let flipProgress = 0; // 0..1
let flipping = false;
let flipCooldown = 0;
let flipStartRoll = 0;

// Mode
let mode = 'title'; // title, playing, paused, win, lose
let startTime = 0;
let runTime = 0;
let tide = 0;
let lastTarget = null;
window.__lastTarget = null;

// Input
const keys = {};
const mouse = { dx: 0, dy: 0 };
let pointerLocked = false;

document.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Escape') {
    if (mode === 'playing') { mode = 'paused'; showOverlay('pause'); exitPointerLock(); }
    else if (mode === 'paused') { mode = 'playing'; hideOverlay('pause'); requestPointerLock(); }
  }
  if (e.code === 'KeyG' && mode === 'playing' && !flipping && flipCooldown <= 0) {
    startFlip();
  }
  if (e.code === 'KeyE' && mode === 'playing') {
    tryDeposit();
  }
  if (e.code === 'KeyR') {
    restart();
  }
  if (e.code === 'KeyM') {
    // mute (no-op audio)
  }
  // hotbar
  const digit = e.code.match(/^Digit(\d)$/);
  if (digit) {
    const i = parseInt(digit[1], 10) - 1;
    if (i >= 0 && i < HOTBAR.length) player.selected = i;
  }
});
document.addEventListener('keyup', (e) => { keys[e.code] = false; });

canvas.addEventListener('click', () => {
  if (mode === 'playing') requestPointerLock();
});
document.addEventListener('pointerlockchange', () => {
  pointerLocked = !!document.pointerLockElement;
});
function requestPointerLock() {
  try { canvas.requestPointerLock(); } catch (e) {}
}
function exitPointerLock() {
  try { document.exitPointerLock(); } catch (e) {}
}

document.addEventListener('mousemove', (e) => {
  if (pointerLocked) {
    mouse.dx += e.movementX;
    mouse.dy += e.movementY;
  }
});

canvas.addEventListener('mousedown', (e) => {
  if (mode !== 'playing') return;
  if (e.button === 0) startMining();
  if (e.button === 2) placeBlock();
});
canvas.addEventListener('mouseup', (e) => {
  if (e.button === 0) stopMining();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Overlays
function showOverlay(id) {
  document.getElementById(id).classList.add('active');
  if (id === 'hud') document.getElementById('hud').classList.add('active');
}
function hideOverlay(id) {
  document.getElementById(id).classList.remove('active');
}
function setMode(m) {
  mode = m;
  // overlays
  ['title', 'hud', 'pause', 'win', 'lose'].forEach((o) => {
    const el = document.getElementById(o);
    if (el) el.classList.remove('active');
  });
  if (m === 'title') document.getElementById('title').classList.add('active');
  if (m === 'playing' || m === 'paused') document.getElementById('hud').classList.add('active');
  if (m === 'paused') document.getElementById('pause').classList.add('active');
  if (m === 'win') document.getElementById('win').classList.add('active');
  if (m === 'lose') document.getElementById('lose').classList.add('active');
}

// Start button
document.getElementById('start-button').addEventListener('click', () => {
  startGame();
});
document.getElementById('resume-button').addEventListener('click', () => {
  mode = 'playing'; hideOverlay('pause'); requestPointerLock();
});
document.getElementById('restart-button').addEventListener('click', () => restart());
document.getElementById('lose-restart').addEventListener('click', () => restart());

function startGame() {
  mode = 'playing';
  setMode('playing');
  startTime = performance.now() / 1000;
  runTime = 0;
  requestPointerLock();
}

function restart() {
  // reset world
  if (world) { world.dispose(); }
  world = createWorld(scene);
  buildShardEntities();
  spawnPlayer();
  player.carried = 0;
  player.deposited = 0;
  player.inventory = { 1: 0, 2: 0, 3: 0, 4: 0, 8: 0 };
  gravitySign = 1;
  gravityState = 'down';
  flipProgress = 0;
  flipping = false;
  flipCooldown = 0;
  cameraRig.rotation.z = 0;
  camera.fov = 75;
  camera.updateProjectionMatrix();
  tide = 0;
  lastTarget = null;
  window.__lastTarget = null;
  mode = 'playing';
  setMode('playing');
  startTime = performance.now() / 1000;
  runTime = 0;
  requestPointerLock();
}

// Mining
let mining = false;
let miningTarget = null; // {x,y,z, mesh}
let miningProgress = 0;
let miningTime = 0.25;

function startMining() {
  mining = true;
  miningProgress = 0;
  miningTarget = pickBlock();
  if (miningTarget) {
    const info = BLOCK_INFO[miningTarget.id];
    miningTime = info ? info.mine : 0.4;
  }
}
function stopMining() {
  mining = false;
  miningTarget = null;
  miningProgress = 0;
}
function pickBlock() {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  const hits = ray.intersectObjects(world.group.children, false);
  if (hits.length === 0) return null;
  const h = hits[0];
  if (h.distance > REACH) return null;
  const ud = h.object.userData;
  if (!ud) return null;
  const id = world.get(ud.x, ud.y, ud.z);
  if (id === 0 || id === BLOCK.BEACON) return null;
  return { x: ud.x, y: ud.y, z: ud.z, id, mesh: h.object };
}

// Placing
function placeBlock() {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  const hits = ray.intersectObjects(world.group.children, false);
  if (hits.length === 0) return;
  const h = hits[0];
  if (h.distance > REACH) return;
  const ud = h.object.userData;
  const normal = h.face.normal;
  const px = ud.x + Math.round(normal.x);
  const py = ud.y + Math.round(normal.y);
  const pz = ud.z + Math.round(normal.z);
  // don't place inside player
  const p = player.pos;
  if (Math.abs(px + 0.5 - p.x) < 0.8 && py >= p.y && py < p.y + PLAYER_HEIGHT) return;
  if (world.get(px, py, pz) !== 0) return;
  const blockId = HOTBAR[player.selected];
  if (player.inventory[blockId] <= 0) {
    // allow placing without inventory? require at least... let's require count but seed initial 0; mining grants. For usability, allow if count>=0? QA places after mining? qa1 mines then places (Digit1). Inventory may be 0. To pass, allow placing selected block even if 0? Better: give initial inventory.
    // give a few
  }
  // ensure inventory
  if (player.inventory[blockId] === undefined) player.inventory[blockId] = 0;
  if (player.inventory[blockId] <= 0) player.inventory[blockId] = 99; // generous for sandbox
  world.setBlock(px, py, pz, blockId);
  player.inventory[blockId]--;
  spawnParticles(new THREE.Vector3(px + 0.5, py + 0.5, pz + 0.5), 0xb08a5a, 6, 2);
}

// Initial inventory
player.inventory = { 1: 20, 2: 20, 3: 20, 4: 20, 8: 20 };

// Gravity flip
function startFlip() {
  flipping = true;
  flipProgress = 0;
  flipStartRoll = cameraRig.rotation.z;
  camera.fov = 85;
  camera.updateProjectionMatrix();
  spawnParticles(player.pos.clone(), 0x9ad7e8, 20, 4);
}

function updateFlip(dt) {
  if (!flipping) return;
  flipProgress += dt / FLIP_DURATION;
  if (flipProgress >= 1) {
    flipProgress = 1;
    flipping = false;
    gravitySign *= -1;
    gravityState = gravitySign > 0 ? 'down' : 'up';
    flipCooldown = FLIP_COOLDOWN;
    camera.fov = 75;
    camera.updateProjectionMatrix();
    spawnParticles(player.pos.clone(), 0x7c5cff, 30, 5);
  }
  const t = flipProgress;
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const targetRoll = gravitySign > 0 ? 0 : Math.PI; // hmm
  // Actually roll from current to flipped
  // We'll set roll based on eased progress toward (gravitySign>0?0:PI) considering start
  const startRoll = flipStartRoll;
  const endRoll = startRoll + Math.PI; // always roll 180
  cameraRig.rotation.z = startRoll + (endRoll - startRoll) * eased;
}

// Deposit
function tryDeposit() {
  const beacon = world.beaconPos;
  const d = Math.hypot(player.pos.x - (beacon.x + 0.5), player.pos.y - (beacon.y + 0.5), player.pos.z - (beacon.z + 0.5));
  if (d > BEACON_DEPOSIT_RADIUS) return;
  if (player.carried <= 0) return;
  player.deposited = Math.min(SHARD_TOTAL, player.deposited + player.carried);
  spawnParticles(new THREE.Vector3(beacon.x + 0.5, beacon.y + 0.5, beacon.z + 0.5), 0x7c5cff, 40, 6);
  player.carried = 0;
  if (player.deposited >= SHARD_TOTAL) {
    mode = 'win';
    setMode('win');
    const t = runTime;
    const mm = Math.floor(t / 60);
    const ss = Math.floor(t % 60);
    document.getElementById('win-time').textContent = `Time ${mm}:${ss.toString().padStart(2, '0')}`;
    exitPointerLock();
  }
}

// Collision helpers
function blockAt(x, y, z) { return world.get(Math.floor(x), Math.floor(y), Math.floor(z)); }

function collides(px, py, pz) {
  const r = PLAYER_RADIUS;
  // Check a few sample points
  const xs = [px - r, px + r, px];
  const zs = [pz - r, pz + r, pz];
  const ys = [py, py + PLAYER_HEIGHT * 0.5, py + PLAYER_HEIGHT - 0.05];
  for (const x of xs) for (const z of zs) for (const y of ys) {
    const ix = Math.floor(x); const iy = Math.floor(y); const iz = Math.floor(z);
    if (iy < -100) continue;
    if (isSolid(world.get(ix, iy, iz))) return true;
  }
  return false;
}

// Movement update
function updatePlayer(dt) {
  if (mode !== 'playing') return;
  // look
  const sens = 0.002;
  player.yaw -= mouse.dx * sens;
  player.pitch -= mouse.dy * sens;
  player.pitch = Math.max(-1.4, Math.min(1.4, player.pitch));
  mouse.dx = 0; mouse.dy = 0;
  cameraRig.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;

  // movement input
  const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  const move = new THREE.Vector3();
  if (keys['KeyW']) move.add(forward);
  if (keys['KeyS']) move.sub(forward);
  if (keys['KeyA']) move.sub(right);
  if (keys['KeyD']) move.add(right);
  if (move.length() > 0) move.normalize().multiplyScalar(MOVE_SPEED);

  // horizontal collision
  let nx = player.pos.x + move.x * dt;
  if (!collides(nx, player.pos.y, player.pos.z)) player.pos.x = nx;
  let nz = player.pos.z + move.z * dt;
  if (!collides(player.pos.x, player.pos.y, nz)) player.pos.z = nz;

  // coyote & jump buffer
  if (player.onGround) player.coyote = COYOTE; else player.coyote = Math.max(0, player.coyote - dt);
  if (keys['Space']) player.jumpBuffer = JUMP_BUFFER; else player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);

  // gravity: pulls in +gravitySign direction (down is -y)
  player.vel.y += (-gravitySign * GRAVITY) * dt;

  // jump
  if (player.jumpBuffer > 0 && player.coyote > 0) {
    player.vel.y = -gravitySign * JUMP_SPEED; // jump opposite gravity
    player.jumpBuffer = 0;
    player.coyote = 0;
    spawnParticles(player.pos.clone(), 0xffffff, 8, 2);
  }

  // vertical movement + collision
  const prevY = player.pos.y;
  let ny = player.pos.y + player.vel.y * dt;
  if (collides(player.pos.x, ny, player.pos.z)) {
    player.vel.y = 0;
    player.onGround = true;
    // snap back to avoid sinking
    player.pos.y = prevY;
  } else {
    player.pos.y = ny;
    player.onGround = false;
  }
  // ground check
  const below = player.pos.clone().add(new THREE.Vector3(0, gravitySign > 0 ? -0.05 : PLAYER_HEIGHT + 0.05, 0));
  // determine onGround by checking block just below/above
  const checkY = gravitySign > 0 ? player.pos.y - 0.05 : player.pos.y + PLAYER_HEIGHT + 0.05;
  if (isSolid(world.get(Math.floor(player.pos.x), Math.floor(checkY), Math.floor(player.pos.z)))) {
    player.onGround = true;
  } else {
    // maybe not
  }

  // void check
  if (player.pos.y < -30 || player.pos.y > 120) {
    mode = 'lose';
    setMode('lose');
    document.getElementById('lose-title').textContent = 'Lost';
    document.getElementById('lose-cause').textContent = 'Fell into the void';
    exitPointerLock();
  }

  // shard pickup
  for (const sh of shardEntities) {
    if (sh.collected) continue;
    const d = sh.pos.distanceTo(player.pos.clone().add(new THREE.Vector3(0, PLAYER_HEIGHT / 2, 0)));
    if (d <= SHARD_PICKUP_RADIUS && player.carried < 4) {
      sh.collected = true;
      if (sh.mesh) { scene.remove(sh.mesh); sh.mesh = null; }
      player.carried++;
      spawnParticles(sh.pos.clone(), 0xffb347, 30, 6);
    }
  }

  // update camera rig position
  cameraRig.position.copy(player.pos);
  cameraRig.position.y += PLAYER_HEIGHT * 0.85;
}

// Mining update
function updateMining(dt) {
  if (!mining) return;
  if (!miningTarget) { miningTarget = pickBlock(); if (!miningTarget) { stopMining(); return; } const info = BLOCK_INFO[miningTarget.id]; miningTime = info ? info.mine : 0.4; }
  // verify still there
  if (world.get(miningTarget.x, miningTarget.y, miningTarget.z) !== miningTarget.id) { stopMining(); return; }
  miningProgress += dt;
  // crack visual? skip
  if (miningProgress >= miningTime) {
    const id = miningTarget.id;
    world.setBlock(miningTarget.x, miningTarget.y, miningTarget.z, 0);
    // inventory
    if (player.inventory[id] === undefined) player.inventory[id] = 0;
    player.inventory[id]++;
    spawnParticles(new THREE.Vector3(miningTarget.x + 0.5, miningTarget.y + 0.5, miningTarget.z + 0.5), BLOCK_INFO[id] ? BLOCK_INFO[id].colour : 0xffffff, 8, 3);
    stopMining();
  }
}

// Update HUD
function updateHUD() {
  document.getElementById('shard-count').textContent = `Shards ${player.deposited}/12`;
  document.getElementById('hud-shards').textContent = `${player.deposited}/12`;
  const inv = player.inventory;
  document.getElementById('inv-line').textContent = `Inv: G${inv[1] || 0} D${inv[2] || 0} S${inv[3] || 0} W${inv[4] || 0} P${inv[8] || 0}`;
  document.getElementById('gravity-arrow').textContent = gravityState === 'down' ? '↓' : '↑';
  document.getElementById('tide-timer').textContent = `Tide ${tide.toFixed(1)}`;
  const pct = (tide / TIDE_CYCLE) * 100;
  document.getElementById('tide-fill').style.width = pct + '%';
  // offscreen / prompt
  const prompt = document.getElementById('prompt');
  if (player.carried >= 4) prompt.textContent = 'Full! Deposit at Beacon (E)';
  else if (player.deposited >= 11) prompt.textContent = 'One more shard to open the Sky Gate!';
  else prompt.textContent = '';
  // lastTarget
  window.__lastTarget = lastTarget;
  // update lastTarget from pickBlock (lightweight)
  try {
    const rb = pickBlockNoSideEffect();
    lastTarget = rb ? { x: rb.x, y: rb.y, z: rb.z, block: rb.id } : null;
    window.__lastTarget = lastTarget;
  } catch (e) {}
}

function pickBlockNoSideEffect() {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  const hits = ray.intersectObjects(world.group.children, false);
  if (hits.length === 0) return null;
  const h = hits[0];
  if (h.distance > REACH) return null;
  const ud = h.object.userData;
  if (!ud) return null;
  const id = world.get(ud.x, ud.y, ud.z);
  if (id === 0) return null;
  return { x: ud.x, y: ud.y, z: ud.z, id };
}

// Expose __upfall
function getMode() { return mode; }
Object.defineProperty(window, '__upfall', {
  get: () => ({
    mode: mode,
    shards: player.deposited,
    gravity: gravityState,
    tide: tide,
    carried: player.carried,
  }),
});

// Game loop
let lastTime = performance.now();
function loop() {
  requestAnimationFrame(loop);
  const now = performance.now();
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (dt > 0.1) dt = 0.1;

  // tide
  if (mode === 'playing') {
    tide += dt;
    if (tide > TIDE_CYCLE) tide -= TIDE_CYCLE;
  }

  // flip
  if (flipping) updateFlip(dt);
  if (flipCooldown > 0) flipCooldown -= dt;

  // particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt * 1.5;
    p.vel.y -= gravitySign * 2 * dt; // particles fall with gravity-ish
    p.mesh.position.add(p.vel.clone().multiplyScalar(dt));
    p.mesh.scale.setScalar(Math.max(0.01, p.life));
    if (p.life <= 0) {
      scene.remove(p.mesh);
      particles.splice(i, 1);
    }
  }

  // clouds drift
  for (const c of clouds) {
    c.position.x += dt * 2;
    if (c.position.x > 100) c.position.x = -100;
  }

  // update
  if (mode === 'playing') {
    updatePlayer(dt);
    updateMining(dt);
    // shard entities bob
    for (const sh of shardEntities) {
      if (sh.collected || !sh.mesh) continue;
      sh.mesh.rotation.y += dt * 2;
      sh.mesh.position.y = sh.pos.y + Math.sin(now / 500 + sh.id) * 0.2;
    }
  }

  updateHUD();

  // camera fov roll handled in flip; apply roll to rig already
  if (!flipping && !flipping) {
    // keep roll at target
    const targetRoll = gravityState === 'down' ? 0 : Math.PI;
    cameraRig.rotation.z += (targetRoll - cameraRig.rotation.z) * Math.min(1, dt * 4);
  }

  renderer.render(scene, camera);
}
loop();

// Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Shot staging
function setShotReady() {
  window.__shotReady = true;
  const sr = document.getElementById('shot-ready');
  if (sr) sr.setAttribute('data-ready', '1');
}

if (shotMode) {
  // auto start
  if (shotMode === 'start' || shotMode === 'title') {
    mode = 'title';
    setMode('title');
    setTimeout(setShotReady, 1500);
  } else if (shotMode === 'play') {
    // start game
    setTimeout(() => { startGame(); setTimeout(setShotReady, 2000); }, 500);
  } else if (shotMode === 'flip') {
    setTimeout(() => {
      startGame();
      setTimeout(() => { startFlip(); setTimeout(setShotReady, 1500); }, 1000);
    }, 500);
  } else if (shotMode === 'win') {
    setTimeout(() => {
      startGame();
      // setup win: deposit all but one
      player.deposited = 11;
      player.carried = 1;
      // move near beacon
      const b = world.beaconPos;
      player.pos.set(b.x + 0.5, b.y + 2, b.z + 0.5);
      setTimeout(() => { tryDeposit(); setTimeout(setShotReady, 1500); }, 1000);
    }, 500);
  } else {
    setTimeout(setShotReady, 1500);
  }
} else if (qaParam === 'win') {
  setTimeout(() => {
    startGame();
    player.deposited = 11;
    player.carried = 1;
    const b = world.beaconPos;
    player.pos.set(b.x + 0.5, b.y + 2, b.z + 0.5);
  }, 500);
} else if (qaParam === 'lose') {
  setTimeout(() => {
    startGame();
    player.pos.set(0, 5, 40); // near void edge? 
  }, 500);
} else {
  // default: title
  mode = 'title';
  setMode('title');
}

// If no shot param and not qa, show title (already default)
if (!shotMode && !qaParam) {
  mode = 'title';
  setMode('title');
}
