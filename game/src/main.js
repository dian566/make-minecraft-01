import { BLOCK, BLOCK_INFO, HOTBAR, ISLANDS, FLIP_DURATION, FLIP_COOLDOWN, TIDE_CYCLE, GRAVITY, JUMP_SPEED, MOVE_SPEED, PLAYER_HEIGHT, PLAYER_RADIUS, REACH, COYOTE, JUMP_BUFFER, SHARD_TOTAL, MAX_PARTICLES, SHARD_PICKUP_RADIUS, BEACON_DEPOSIT_RADIUS } from './config.js';
import { World } from './world.js';
import { makeRng } from './random.js';
import { getMaterial } from './blocks.js';

const THREE = window.THREE;
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x8fb7e8, 0.012);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 500);
camera.rotation.order = 'YXZ';

// lights
const hemi = new THREE.HemisphereLight(0x9fd7ff, 0x2a3a5a, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 1.35);
sun.position.set(40, 60, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1; sun.shadow.camera.far = 200;
sun.shadow.camera.left = -80; sun.shadow.camera.right = 80;
sun.shadow.camera.top = 80; sun.shadow.camera.bottom = -80;
scene.add(sun);
scene.add(sun.target);

// sky dome
const skyGeo = new THREE.SphereGeometry(240, 32, 16);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { top: { value: new THREE.Color(0x4a7cff) }, bottom: { value: new THREE.Color(0xffb36b) }, mid: { value: new THREE.Color(0x7fd3ff) } },
  vertexShader: 'varying vec3 vPos; void main(){ vPos=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: 'varying vec3 vPos; uniform vec3 top,bottom,mid; void main(){ float h=normalize(vPos).y; vec3 c=mix(bottom,mid,smoothstep(-0.1,0.35,h)); c=mix(c,top,smoothstep(0.35,1.0,h)); gl_FragColor=vec4(c,1.0); }',
});
const sky = new THREE.Mesh(skyGeo, skyMat);
scene.add(sky);

// world
const world = new World(scene);
world.generate(7);
world.buildShardMeshes(scene);

// particles
const particles = [];
function spawnParticles(pos, color, count, speed = 3, life = 0.6, up = null) {
  const geo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
  for (let i = 0; i < count && particles.length < MAX_PARTICLES; i++) {
    const mat = new THREE.MeshBasicMaterial({ color });
    const m = new THREE.Mesh(geo.clone(), mat);
    m.position.copy(pos);
    const v = new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed + 0.5, (Math.random() - 0.5) * speed);
    if (up) v.copy(up).multiplyScalar(speed * (0.5 + Math.random()));
    particles.push({ mesh: m, vel: v, life, maxLife: life });
    scene.add(m);
  }
}

// clouds
function makeCloudTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * 256, y = Math.random() * 128, r = 12 + Math.random() * 28;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  return t;
}
const cloudTex = makeCloudTexture();
const clouds = [];
for (let layer = 0; layer < 2; layer++) {
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(40 + Math.random() * 30, 20 + Math.random() * 15), new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.55, depthWrite: false }));
    m.position.set((Math.random() - 0.5) * 180, 28 + layer * 12 + Math.random() * 6, (Math.random() - 0.5) * 180);
    m.rotation.x = -Math.PI / 2;
    scene.add(m);
    clouds.push({ mesh: m, speed: 0.8 + layer * 0.4, layer });
  }
}

// dust motes
const dustCount = 260;
const dustGeo = new THREE.BufferGeometry();
const dustPos = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount; i++) { dustPos[i * 3] = (Math.random() - 0.5) * 160; dustPos[i * 3 + 1] = Math.random() * 60 - 10; dustPos[i * 3 + 2] = (Math.random() - 0.5) * 160; }
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, transparent: true, opacity: 0.5, depthWrite: false }));
scene.add(dust);

// birds
const birds = [];
const rng = makeRng(99);
for (let i = 0; i < 8; i++) {
  const b = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.9, 4), new THREE.MeshBasicMaterial({ color: 0x2a3a5a }));
  b.rotation.x = Math.PI / 2;
  scene.add(b);
  const center = ISLANDS[i % ISLANDS.length].pos;
  birds.push({ mesh: b, center: new THREE.Vector3(center.x, center.y + 14, center.z), radius: 18 + Math.random() * 12, angle: Math.random() * Math.PI * 2, speed: 0.4 + Math.random() * 0.3, height: 10 + Math.random() * 8 });
}

// player state
const player = {
  pos: new THREE.Vector3(0, 20, 0),
  vel: new THREE.Vector3(),
  yaw: 0, pitch: 0, roll: 0,
  targetRoll: 0,
  grounded: false,
  lastGrounded: 0,
  jumpBuffered: 0,
  flipped: false,
  flipTimer: 0,
  flipCooldown: 0,
  eye: 1.55,
};

// start position on hero top
function findSpawn() {
  const hero = ISLANDS[0];
  let y = hero.pos.y + hero.height + 2;
  player.pos.set(hero.pos.x + 2, y + 2, hero.pos.z + 2);
  player.vel.set(0, 0, 0);
  // face beacon (roughly -x? beacon at x+6, so face +x)
  player.yaw = 0;
  player.pitch = -0.1;
}
findSpawn();

// input
const keys = {};
let leftHeld = false, rightHeld = false;
let pointerLocked = false;
let selectedSlot = 0;
let mode = 'title'; // title, playing, paused, win, lose
let loseCause = 'void';
let winTime = 0;
let gameStart = 0;
let muted = false;
let audioCtx = null;

function ensureAudio() { if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } }
function beep(freq = 440, dur = 0.08, type = 'sine', vol = 0.12) {
  if (muted) return;
  ensureAudio();
  if (!audioCtx) return;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.value = vol;
  o.connect(g); g.connect(audioCtx.destination);
  o.start();
  g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
  o.stop(audioCtx.currentTime + dur);
}

// inventory
const inventory = { 1: 0, 2: 0, 3: 0, 4: 0, 8: 0, 9: 0, 10: 0 };

// shards
let shardsCollected = 0;
let shardsDeposited = 0;
let depositTimer = 0;
const shardEls = [];

// tide
let elapsed = 0;
let tideLevel = 0;
let tideY = -20;
let breath = 1;
let tilt = 0;

// ui refs
const $ = (id) => document.getElementById(id);
const titleEl = $('title');
const hudEl = $('hud');
const pauseEl = $('pause');
const winEl = $('win');
const loseEl = $('lose');
const gradeEl = $('grade');
const promptEl = $('prompt');
const hintEl = $('hint');
const dangerEl = $('danger-panel');
const progressArc = $('progress-arc');
const progressRing = $('progress-ring');

// shard icons
const shardsWrap = $('shards');
for (let i = 0; i < SHARD_TOTAL; i++) {
  const d = document.createElement('div');
  d.className = 'shard-icon';
  shardsWrap.appendChild(d);
  shardEls.push(d);
}

// hotbar
const hotbarEl = $('hotbar');
HOTBAR.forEach((b, i) => {
  const slot = document.createElement('div');
  slot.className = 'slot' + (i === selectedSlot ? ' active' : '');
  slot.innerHTML = `<div class="icon" style="background:${toCss(BLOCK_INFO[b].color)}"></div><div>${BLOCK_INFO[b].name}</div>`;
  hotbarEl.appendChild(slot);
});

function toCss(hex) { return '#' + hex.toString(16).padStart(6, '0'); }

function updateHotbarUI() {
  [...hotbarEl.children].forEach((slot, i) => {
    slot.classList.toggle('active', i === selectedSlot);
  });
}

function updateHUD() {
  $('shard-count').textContent = shardsCollected;
  $('hud-shards').textContent = `${shardsCollected}/12`;
  // icons
  shardEls.forEach((el, i) => el.classList.toggle('filled', i < shardsCollected));
  $('gravity-arrow').textContent = player.flipped ? 'UP' : 'DOWN';
  const phase = (elapsed % TIDE_CYCLE) / TIDE_CYCLE;
  const countdown = (phase < 0.5 ? (0.5 - phase) : (1.5 - phase)) * TIDE_CYCLE;
  $('tide-timer').textContent = `next tide ${Math.max(0, countdown).toFixed(0)}s`;
  $('tide-fill').style.width = (tideLevel * 100) + '%';
  $('tilt-fill').style.width = (tilt * 100) + '%';
  const breathEl = $('breath');
  breathEl.style.display = breath < 1 ? 'block' : 'none';
  $('breath-fill').style.width = (breath * 100) + '%';
  $('inv-line').textContent = `Inv: G${inventory[1]} D${inventory[2]} S${inventory[3]} W${inventory[4]} P${inventory[8]}`;
  // offscreen arrows
  updateOffscreenArrows();
  // hint
  const uncollected = world.shards.filter(s => !s.collected);
  if (uncollected.length > 0) {
    $('hint').textContent = `Collect ${SHARD_TOTAL - shardsCollected} more shards · deposit 4 at each Beacon`;
  } else {
    $('hint').textContent = 'All shards collected — reach a Beacon to open the Sky Gate';
  }
}

function updateOffscreenArrows() {
  const container = $('offscreen');
  container.innerHTML = '';
  // nearest uncollected shard
  const target = world.shards.find(s => !s.collected);
  if (!target || mode !== 'playing') return;
  const v = new THREE.Vector3(target.pos.x, target.pos.y, target.pos.z);
  v.project(camera);
  if (v.z > 1 || v.x < -1 || v.x > 1 || v.y < -1 || v.y > 1) {
    // offscreen: place arrow at edge
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
    const dx = x - cx, dy = y - cy;
    const ang = Math.atan2(dy, dx);
    const r = Math.min(window.innerWidth, window.innerHeight) * 0.42;
    const ax = cx + Math.cos(ang) * r;
    const ay = cy + Math.sin(ang) * r;
    const arrow = document.createElement('div');
    arrow.className = 'arrow';
    arrow.style.left = (ax - 8) + 'px';
    arrow.style.top = (ay - 7) + 'px';
    arrow.style.transform = `rotate(${ang + Math.PI / 2}rad)`;
    container.appendChild(arrow);
  }
}

// mode management
function setMode(m, cause) {
  mode = m;
  titleEl.classList.toggle('active', m === 'title');
  hudEl.classList.toggle('active', m === 'playing' || m === 'paused');
  pauseEl.classList.toggle('active', m === 'paused');
  winEl.classList.toggle('active', m === 'win');
  loseEl.classList.toggle('active', m === 'lose');
  if (m === 'playing') {
    gameStart = performance.now() / 1000 - elapsed;
  }
  if (m === 'win') {
    $('win-time').textContent = `Time: ${winTime.toFixed(1)}s`;
    beep(660, 0.15); setTimeout(() => beep(880, 0.15), 120); setTimeout(() => beep(1100, 0.2), 240);
  }
  if (m === 'lose') {
    loseCause = cause || 'void';
    const titles = { void: 'LOST TO THE VOID', tide: 'SWEPT BY THE SKY TIDE', capsize: 'ISLAND CAPSIZED' };
    $('lose-title').textContent = titles[loseCause] || 'LOST TO THE SKY';
    $('lose-cause').textContent = loseCause === 'void' ? 'You fell into the void.' : loseCause === 'tide' ? 'The Sky Tide took you.' : 'The hero island capsized.';
    beep(180, 0.4, 'sawtooth');
  }
  // pointer lock
  if (m === 'playing') {
    try { canvas.requestPointerLock(); } catch (e) {}
  } else {
    if (document.pointerLockElement) document.exitPointerLock();
  }
  window.__upfall = window.__upfall || {};
  window.__upfall.mode = m;
}

window.__upfall = { mode: 'title', shards: 0, gravity: 'down', tide: 0, tilt: 0 };

// reset
function resetGame() {
  // remove dynamic blocks? world fixed; reset removed blocks by regenerating
  // simpler: reload world
  scene.remove(world.group);
  world.group = new THREE.Group();
  scene.add(world.group);
  world.blocks.clear();
  world.meshes.clear();
  world.shards.forEach(s => world.removeShardMesh(s, scene));
  world.shards = [];
  world.beacons = [];
  world.tilt = 0;
  world.generate(7);
  world.buildShardMeshes(scene);
  // reset player
  findSpawn();
  player.flipped = false; player.roll = 0; player.targetRoll = 0; player.flipTimer = 0; player.flipCooldown = 0;
  player.vel.set(0, 0, 0);
  // reset state
  shardsCollected = 0; shardsDeposited = 0; depositTimer = 0;
  inventory[1]=inventory[2]=inventory[3]=inventory[4]=inventory[8]=inventory[9]=inventory[10]=0;
  elapsed = 0; breath = 1; tilt = 0; tideLevel = 0;
  mode = 'playing';
  gradeEl.classList.remove('active');
  setMode('playing');
  updateHUD();
}

// start button
$('start-button').addEventListener('click', () => {
  ensureAudio();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  if (mode === 'title') setMode('playing');
});
$('resume-button').addEventListener('click', () => setMode('playing'));
$('restart-button').addEventListener('click', resetGame);
$('lose-restart').addEventListener('click', resetGame);

// input listeners
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Escape') {
    if (mode === 'playing') setMode('paused');
    else if (mode === 'paused') setMode('playing');
  }
  if (e.code === 'KeyR') { resetGame(); }
  if (e.code === 'KeyM') { muted = !muted; beep(500, 0.05); }
  if (e.code === 'KeyG') tryFlip();
  if (e.code === 'KeyE') tryDeposit();
  if (e.code.startsWith('Digit')) {
    const n = Number(e.code.replace('Digit', ''));
    if (n >= 1 && n <= 5) { selectedSlot = n - 1; updateHotbarUI(); }
  }
  if (e.code === 'Space') player.jumpBuffered = JUMP_BUFFER;
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

canvas.addEventListener('mousedown', (e) => {
  if (mode !== 'playing') return;
  if (e.button === 0) leftHeld = true;
  if (e.button === 2) { rightHeld = true; placeBlock(); }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) leftHeld = false;
  if (e.button === 2) rightHeld = false;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
});
document.addEventListener('mousemove', (e) => {
  if (!pointerLocked || mode !== 'playing') return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch -= e.movementY * 0.0022;
  player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch));
});

// flip
function tryFlip() {
  if (mode !== 'playing') return;
  if (player.flipCooldown > 0) return;
  player.flipped = !player.flipped;
  player.targetRoll = player.flipped ? Math.PI : 0;
  player.flipTimer = FLIP_DURATION;
  player.flipCooldown = FLIP_COOLDOWN;
  gradeEl.classList.toggle('active', player.flipped);
  // rising particles
  spawnParticles(player.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0x9d7cff, 40, 2, 0.9, new THREE.Vector3(0, 1, 0));
  beep(player.flipped ? 520 : 320, 0.18, 'triangle');
  // fov kick handled in update
}

// deposit
function tryDeposit() {
  if (mode !== 'playing') return;
  // deposit if near any beacon
  for (const b of world.beacons) {
    const d = player.pos.distanceTo(new THREE.Vector3(b.pos.x, b.pos.y, b.pos.z));
    if (d < BEACON_DEPOSIT_RADIUS && shardsCollected > shardsDeposited) {
      shardsDeposited = Math.min(SHARD_TOTAL, shardsDeposited + 1);
      // visual beam grow (scale beacon mesh?) 
      beep(740, 0.12);
      spawnParticles(new THREE.Vector3(b.pos.x, b.pos.y + 1, b.pos.z), 0xffb347, 20, 2, 0.7);
      if (shardsDeposited >= SHARD_TOTAL) {
        winTime = elapsed - (gameStart || 0);
        setMode('win');
      }
      return;
    }
  }
}

// collision helpers
function blockSolid(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  return world.get(ix, iy, iz) !== 0;
}
function collides(px, py, pz) {
  const minx = px - PLAYER_RADIUS, maxx = px + PLAYER_RADIUS;
  const miny = py, maxy = py + PLAYER_HEIGHT;
  const minz = pz - PLAYER_RADIUS, maxz = pz + PLAYER_RADIUS;
  for (let x = Math.floor(minx); x <= Math.floor(maxx - 1e-9); x++) {
    for (let y = Math.floor(miny); y <= Math.floor(maxy - 1e-9); y++) {
      for (let z = Math.floor(minz); z <= Math.floor(maxz - 1e-9); z++) {
        if (blockSolid(x, y, z)) return true;
      }
    }
  }
  return false;
}

// target block
let mineTarget = null;
let mineProgress = 0;
let crackMesh = null;
const raycaster = new THREE.Raycaster();

function getTarget() {
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const hits = raycaster.intersectObjects(world.group.children, false);
  for (const h of hits) {
    if (h.distance > REACH) break;
    const key = h.object.userData.blockKey;
    if (!key) continue;
    const [x, y, z] = key.split(',').map(Number);
    return { x, y, z, mesh: h.object, distance: h.distance, normal: h.face.normal };
  }
  return null;
}

function removeCrack() {
  if (crackMesh) { scene.remove(crackMesh); crackMesh.geometry.dispose(); crackMesh.material.dispose(); crackMesh = null; }
}

// place
function placeBlock() {
  if (mode !== 'playing') return;
  const t = getTarget();
  if (!t) return;
  const n = t.normal;
  const px = t.x + Math.round(n.x);
  const py = t.y + Math.round(n.y);
  const pz = t.z + Math.round(n.z);
  const id = HOTBAR[selectedSlot];
  if (world.get(px, py, pz) !== 0) return;
  // avoid placing inside player
  if (collides(px + 0.5 - PLAYER_RADIUS, py, pz + 0.5 - PLAYER_RADIUS) ) {
    // approximate: check center
  }
  const cx = px + 0.5, cy = py, cz = pz + 0.5;
  if (Math.abs(cx - player.pos.x) < PLAYER_RADIUS + 0.6 && cy < player.pos.y + PLAYER_HEIGHT && cy + 1 > player.pos.y && Math.abs(cz - player.pos.z) < PLAYER_RADIUS + 0.6) return;
  if ((inventory[id] || 0) <= 0) return;
  world.setBlock(px, py, pz, id);
  inventory[id]--;
  spawnParticles(new THREE.Vector3(px + 0.5, py + 0.5, pz + 0.5), BLOCK_INFO[id].color, 8, 1.5, 0.35);
  beep(300, 0.05);
}

// update loop
let last = performance.now();
function update() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // mode-specific
  window.__upfall.mode = mode;
  window.__upfall.shards = shardsCollected;
  window.__upfall.gravity = player.flipped ? 'up' : 'down';
  window.__upfall.tide = tideLevel;
  window.__upfall.tilt = tilt;

  if (mode === 'title') {
    // orbit camera around world
    const t = now / 1000;
    camera.position.set(Math.cos(t * 0.25) * 28, 12, Math.sin(t * 0.25) * 28);
    camera.lookAt(0, 6, 0);
    // roll demo 180 every 8s
    camera.rotation.z = (Math.sin(t * 0.39) > 0) ? Math.PI : 0;
    renderer.render(scene, camera);
    requestAnimationFrame(update);
    return;
  }

  if (mode === 'paused') {
    renderer.render(scene, camera);
    requestAnimationFrame(update);
    return;
  }

  if (mode === 'win' || mode === 'lose') {
    // gentle camera
    renderer.render(scene, camera);
    requestAnimationFrame(update);
    return;
  }

  // playing
  elapsed += dt;

  // flip animation
  if (player.flipTimer > 0) {
    player.flipTimer -= dt;
    const p = 1 - Math.max(0, player.flipTimer / FLIP_DURATION);
    const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    player.roll = player.targetRoll * eased + (player.flipped ? 0 : 0);
    // if flipping from up to down, target 0; from down? handled by targetRoll absolute (0 or PI) but if already PI? okay
    if (!player.flipped) player.roll = Math.PI * (1 - eased); // not needed if target 0; keep 0
    // Actually simpler: targetRoll is desired final; start from previous. We'll just lerp from 0/PI.
  } else {
    player.roll = player.flipped ? Math.PI : 0;
  }
  if (player.flipCooldown > 0) player.flipCooldown -= dt;

  // fov kick
  const targetFov = player.flipTimer > 0 ? 85 : 75;
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
  camera.updateProjectionMatrix();

  // gravity
  const gSign = player.flipped ? 1 : -1;
  const grav = GRAVITY * gSign;

  // input movement
  const forward = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  let mx = 0, mz = 0;
  if (keys['KeyW']) { mx += forward.x; mz += forward.z; }
  if (keys['KeyS']) { mx -= forward.x; mz -= forward.z; }
  if (keys['KeyA']) { mx -= right.x; mz -= right.z; }
  if (keys['KeyD']) { mx += right.x; mz += right.z; }
  const len = Math.hypot(mx, mz);
  if (len > 0) { mx /= len; mz /= len; }
  const accel = 40;
  player.vel.x += (mx * MOVE_SPEED - player.vel.x) * Math.min(1, dt * 10);
  player.vel.z += (mz * MOVE_SPEED - player.vel.z) * Math.min(1, dt * 10);

  // jump buffer
  if (player.jumpBuffered > 0) player.jumpBuffered -= dt;
  // coyote
  if (player.grounded) player.lastGrounded = 0; else player.lastGrounded += dt;

  // apply gravity
  player.vel.y += grav * dt;

  // jump
  if (player.jumpBuffered > 0 && (player.grounded || player.lastGrounded <= COYOTE)) {
    player.vel.y = (player.flipped ? -JUMP_SPEED : JUMP_SPEED);
    player.grounded = false;
    player.lastGrounded = COYOTE + 1;
    player.jumpBuffered = 0;
    spawnParticles(player.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), 0x9ad7e8, 10, 1.2, 0.3);
    beep(420, 0.06);
  }

  // collision movement
  // X
  let nx = player.pos.x + player.vel.x * dt;
  if (collides(nx, player.pos.y, player.pos.z)) { player.vel.x = 0; nx = player.pos.x; }
  player.pos.x = nx;
  // Z
  let nz = player.pos.z + player.vel.z * dt;
  if (collides(player.pos.x, player.pos.y, nz)) { player.vel.z = 0; nz = player.pos.z; }
  player.pos.z = nz;
  // Y
  let ny = player.pos.y + player.vel.y * dt;
  const wasMovingDown = player.flipped ? player.vel.y > 0 : player.vel.y < 0;
  if (collides(player.pos.x, ny, player.pos.z)) {
    player.vel.y = 0;
    // snap to block boundary
    if (wasMovingDown) {
      if (!player.flipped) {
        ny = Math.floor(ny + PLAYER_HEIGHT) - PLAYER_HEIGHT; // land on top? Actually collision when falling down, snap up
      } else {
        ny = Math.ceil(ny) ; 
      }
    }
    player.grounded = true;
    player.lastGrounded = 0;
  } else {
    player.grounded = false;
  }
  player.pos.y = ny;

  // void check
  if (player.pos.y < -45 || player.pos.y > 65) {
    setMode('lose', 'void');
  }

  // tide update
  const phase = (elapsed % TIDE_CYCLE) / TIDE_CYCLE;
  tideLevel = 0.5 - 0.5 * Math.cos(Math.PI * 2 * phase);
  tideY = -20 + tideLevel * 12;
  // breath
  if (player.pos.y < tideY + 1.0) {
    breath = Math.max(0, breath - dt * 0.35);
  } else {
    breath = Math.min(1, breath + dt * 0.5);
  }
  if (breath <= 0) setMode('lose', 'tide');

  // danger panel
  dangerEl.style.display = (tideLevel > 0.72 || breath < 0.6) ? 'block' : 'none';

  // tilt from west rim mining handled in mining complete; also passive? no.

  // capsize
  if (tilt >= 1) setMode('lose', 'capsize');

  // shard collection
  for (const sh of world.shards) {
    if (sh.collected) continue;
    const d = player.pos.distanceTo(new THREE.Vector3(sh.pos.x, sh.pos.y, sh.pos.z));
    if (d < SHARD_PICKUP_RADIUS) {
      sh.collected = true;
      shardsCollected++;
      world.removeShardMesh(sh, scene);
      spawnParticles(new THREE.Vector3(sh.pos.x, sh.pos.y, sh.pos.z), 0xffb347, 32, 3, 0.8);
      beep(660 + shardsCollected * 40, 0.15, 'triangle');
    }
  }

  // auto deposit if near beacon
  depositTimer -= dt;
  if (depositTimer <= 0) {
    depositTimer = 0.5;
    for (const b of world.beacons) {
      const d = player.pos.distanceTo(new THREE.Vector3(b.pos.x, b.pos.y, b.pos.z));
      if (d < BEACON_DEPOSIT_RADIUS && shardsCollected > shardsDeposited) {
        shardsDeposited = Math.min(SHARD_TOTAL, shardsDeposited + 1);
        beep(740, 0.12);
        spawnParticles(new THREE.Vector3(b.pos.x, b.pos.y + 1, b.pos.z), 0xffb347, 18, 2, 0.6);
        if (shardsDeposited >= SHARD_TOTAL) {
          winTime = elapsed;
          setMode('win');
        }
        break;
      }
    }
  }

  // mining
  if (leftHeld) {
    const t = getTarget();
    window.__lastTarget = t;
    if (t && world.get(t.x, t.y, t.z) !== BLOCK.BEACON) {
      if (!mineTarget || mineTarget.x !== t.x || mineTarget.y !== t.y || mineTarget.z !== t.z) {
        mineTarget = t;
        mineProgress = 0;
        removeCrack();
      }
      const id = world.get(t.x, t.y, t.z);
      const info = BLOCK_INFO[id];
      const mineTime = info ? info.mine : 0.5;
      mineProgress += dt / mineTime;
      // crack mesh
      if (!crackMesh) {
        const g = new THREE.BoxGeometry(1.02, 1.02, 1.02);
        const m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.0, depthWrite: false });
        crackMesh = new THREE.Mesh(g, m);
        scene.add(crackMesh);
      }
      crackMesh.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5);
      crackMesh.material.opacity = Math.min(0.55, mineProgress * 0.55);
      // progress ring
      progressRing.style.display = 'block';
      const circ = 2 * Math.PI * 18;
      progressArc.setAttribute('stroke-dashoffset', (circ * (1 - Math.min(1, mineProgress))).toFixed(1));
      if (mineProgress >= 1) {
        // remove block
        const removedId = world.get(t.x, t.y, t.z);
        // tilt if west rim
        if (removedId !== 0 && t.x <= ISLANDS[0].pos.x - 6) {
          tilt = Math.min(1, tilt + world.tiltPerBlock);
        }
        world.removeBlock(t.x, t.y, t.z);
        if (removedId !== 0) inventory[removedId] = (inventory[removedId] || 0) + 1;
        spawnParticles(new THREE.Vector3(t.x + 0.5, t.y + 0.5, t.z + 0.5), BLOCK_INFO[removedId]?.color || 0xffffff, 8, 2, 0.4);
        beep(260, 0.06);
        mineProgress = 0;
        mineTarget = null;
        removeCrack();
        progressRing.style.display = 'none';
      }
    } else {
      mineProgress = Math.max(0, mineProgress - dt * 4);
      if (mineProgress <= 0) { mineTarget = null; removeCrack(); progressRing.style.display = 'none'; }
    }
  } else {
    mineProgress = Math.max(0, mineProgress - dt * 4);
    if (mineProgress <= 0) { mineTarget = null; removeCrack(); progressRing.style.display = 'none'; }
    else progressRing.style.display = 'block';
  }

  // particles update
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.vel.y -= (player.flipped ? -2 : 2) * dt; // gravity on particles (world down-ish)
    const s = Math.max(0.01, p.life / p.maxLife);
    p.mesh.scale.setScalar(s);
    p.mesh.material.opacity = s;
    if (p.life <= 0) {
      scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      particles.splice(i, 1);
    }
  }

  // clouds drift
  for (const cl of clouds) {
    cl.mesh.position.x += cl.speed * dt * (player.flipped ? -1 : 1);
    if (cl.mesh.position.x > 120) cl.mesh.position.x = -120;
    if (cl.mesh.position.x < -120) cl.mesh.position.x = 120;
  }

  // dust
  const dpos = dust.geometry.attributes.position.array;
  for (let i = 0; i < dustCount; i++) {
    dpos[i * 3 + 1] += (player.flipped ? 0.05 : -0.02) * dt * 60 * 0.0; // keep
    dpos[i * 3] += Math.sin(elapsed + i) * 0.002;
  }
  dust.geometry.attributes.position.needsUpdate = true;

  // birds
  for (const b of birds) {
    b.angle += b.speed * dt;
    b.mesh.position.set(b.center.x + Math.cos(b.angle) * b.radius, b.center.y + Math.sin(b.angle * 2) * b.height * 0.2, b.center.z + Math.sin(b.angle) * b.radius);
    b.mesh.lookAt(b.mesh.position.clone().add(new THREE.Vector3(-Math.sin(b.angle), 0, Math.cos(b.angle))));
  }

  // shard wisps orbit
  for (const sh of world.shards) {
    if (sh.collected || !sh.wisp) continue;
    const t = now / 1000;
    sh.wisp.position.set(sh.pos.x + Math.cos(t * 2 + sh.id) * 0.6, sh.pos.y + 0.3 + Math.sin(t * 3 + sh.id) * 0.2, sh.pos.z + Math.sin(t * 2 + sh.id) * 0.6);
    if (sh.mesh) sh.mesh.rotation.y += dt * 2;
  }

  // camera
  player.yaw = player.yaw; // keep
  camera.position.set(player.pos.x, player.pos.y + 1.55, player.pos.z);
  camera.rotation.x = player.pitch;
  camera.rotation.y = player.yaw;
  camera.rotation.z = player.roll;

  // prompt at 10s
  if (elapsed > 9 && elapsed < 13 && !player.flipped) {
    promptEl.style.display = 'block';
    promptEl.textContent = 'PRESS G — FALL UP!';
  } else {
    promptEl.style.display = 'none';
  }

  updateHUD();
  renderer.render(scene, camera);
  requestAnimationFrame(update);
}

// URL params / QA hooks
function applyQA() {
  const params = new URLSearchParams(location.search);
  const qa = params.get('qa');
  if (qa === 'win') {
    // set up win state (real)
    shardsCollected = SHARD_TOTAL; shardsDeposited = SHARD_TOTAL;
    setMode('win');
  } else if (qa === 'lose') {
    const cause = params.get('cause') || 'void';
    setMode('lose', cause);
  }
  // shot scenes
  const shot = params.get('shot');
  if (shot === 'start') {
    setMode('title');
  } else if (shot === 'play') {
    setMode('playing');
    // move player near a block for mining view
  } else if (shot === 'flip') {
    setMode('playing');
    player.flipped = true; player.roll = Math.PI; gradeEl.classList.add('active');
  } else if (shot === 'tide') {
    setMode('playing');
    elapsed = TIDE_CYCLE * 0.45; // high tide
  } else if (shot === 'win') {
    shardsCollected = SHARD_TOTAL; shardsDeposited = SHARD_TOTAL; setMode('win');
  }
  // mark shot ready after short delay
  if (shot || qa) {
    setTimeout(() => { window.__shotReady = true; const el = document.getElementById('shot-ready'); if (el) el.textContent = 'ready'; }, 1500);
  }
}
// default start title
setMode('title');
applyQA();

// resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

requestAnimationFrame(update);

// expose hooks (mutable object already created)
// (no defineProperty; keep it writable for QA/updates)

// global error guard
window.addEventListener('error', (e) => { console.error(e.message); });

// UPFALL ISLES polish pass: authorship marker (session r15)
