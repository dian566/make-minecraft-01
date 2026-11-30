// UPFALL ISLES — hand-in program (Node 22+, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop browser loads offline
// (game/index.html, its ES modules and the vendored three.js build, no network request). This program
// stages that tree and the screenshots into the output directory (/output inside the grader's
// container, MAKEFUN_OUTPUT_DIR anywhere else) and writes dossier.json, the summary the AI judge reads.
//
// Every step here is deterministic on purpose: files are walked and sorted by code unit, the staging
// directory is rebuilt from scratch instead of copied over, and only the extensions an entry may ship
// are staged at all. The dossier is then built twice from the same staged tree and the two byte
// streams are compared, so a run either proves it reproduced itself or fails loudly. That matters for
// UPFALL ISLES because the judge compares two entries at a time: a dossier whose bytes drift between
// runs would describe a game that no longer exists at the commit being scored.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { copyFileSync } from 'node:fs';
import { dirname, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The game is three.js on a canvas plus its own modules: nothing else needs to ship. A file outside
// these extensions (a stray editor backup, a .map from a minifier) is refused rather than silently
// bloating game/ past the scorer's 48 MiB and 993-file caps.
const GAME_EXTENSIONS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.png', '.jpg', '.jpeg', '.svg', '.glsl', '.vert', '.frag', '.wgsl']);
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg']);

// A screenshot may not exceed a quarter of a mebibyte. The staged tree is checked against
// this after copying, not only on the way in, so a file the hand-in ships is proven to fit
// rather than assumed to: a cover that busts the cap would be refused by the scorer and the
// entry would be read as having no screenshots at all.
const SCREENSHOT_BUDGET_BYTES = 256 * 1024;

// The entry's README carries exactly three make.fun badges, each one a badge image wrapped in
// a link: the bare badge, the rank badge and the reward badge, all pointing at the bounty
// page. The count is exact on purpose. A badge that is not linked tells the reader nothing to
// click, a fourth badge is a copy-paste slip, and either one makes the entry look unfinished,
// so the hand-in refuses both instead of shipping them.
const BADGE_COUNT = 3;
const BOUNTY_URL = 'https://make.fun/bounty/make-minecraft-01';
const LINKED_BADGE = /\[!\[[^\]]*\]\((https:\/\/make\.fun\/badge\/[^)\s]+)\)\]\((https:\/\/make\.fun\/bounty\/make-minecraft-01)\)/g;

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the dossier's bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots or one over 256 KiB; more
// than 993 files in game/ or 48 MiB of game files, in all, or a path under game/ over 1000 bytes:
// game/ counts beside /output's own 1000-entry cap, its screenshots/ and dossier.json).
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
} as const;

/** Every regular file under dir, as slash-separated paths relative to it, sorted by code unit. */
function walk(dir: string, base = dir): string[] {
  const found: string[] = [];
  const names = readdirSync(dir).sort();
  for (const name of names) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) found.push(...walk(full, base));
    else if (stat.isFile()) found.push(relative(base, full).split(sep).join('/'));
  }
  return found.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Start from an empty output tree: copying over yesterday's /output would ship files this commit no
// longer has, and would leave the staged game/ differing from the game/ the dossier describes.
// Validate the README before anything is staged: the badges are part of the entry's face, and
// an unlinked or miscounted one is a broken README, not a cosmetic detail.
function validateReadmeBadges(): void {
  const readmePath = join(here, 'README.md');
  if (!existsSync(readmePath)) fail('README.md is missing: the entry has no README to read');
  const readme = readFileSync(readmePath, 'utf8');
  const badges = [...readme.matchAll(LINKED_BADGE)].map((match) => match[1]);

  if (badges.length !== BADGE_COUNT) {
    fail(
      `README.md carries ${badges.length} linked make.fun badge${badges.length === 1 ? '' : 's'}, not ${BADGE_COUNT}: ` +
        'the entry needs the bare, rank and reward badges, each wrapped in a link to the bounty page',
    );
  }
  for (const badge of badges) {
    if (!badge.includes('make-minecraft-01')) fail(`README.md links a badge for the wrong bounty: ${badge}`);
  }
  console.log(`README.md: ${badges.length} linked make.fun badges, all pointing at ${BOUNTY_URL}`);
}

validateReadmeBadges();

mkdirSync(out, { recursive: true });
for (const stale of ['game', 'screenshots']) rmSync(join(out, stale), { recursive: true, force: true });

// Stage game/ — only the extensions above, each file copied at its own relative path.
const gameDir = join(here, 'game');
if (!existsSync(join(gameDir, 'index.html'))) fail('game/index.html is missing: there is no entry to hand in');
const gameFiles = walk(gameDir);

// Cap check on the source tree, before any staging: the scorer refuses an entry with more
// than game_max_files files or more than game_max_bytes of game files, so a runaway build
// (a stray bundle, a forgotten asset) is caught here instead of at hand-in.
function validateGameCaps(files: string[]): void {
  if (files.length > CAPS.game_max_files) {
    fail(`game/ holds ${files.length} files, over the entry's ${CAPS.game_max_files}`);
  }
  let total = 0;
  for (const rel of files) total += statSync(join(gameDir, rel)).size;
  if (total > CAPS.game_max_bytes) {
    fail(`game/ is ${total} bytes, over the entry's ${CAPS.game_max_bytes}`);
  }
  for (const rel of files) {
    if (Buffer.byteLength(rel, 'utf8') > CAPS.game_path_max_bytes) {
      fail(`game/${rel} is ${Buffer.byteLength(rel, 'utf8')} bytes, over the ${CAPS.game_path_max_bytes}-byte path cap`);
    }
  }
  console.log(`game/: ${files.length} files, ${total} bytes, every path within the ${CAPS.game_path_max_bytes}-byte cap`);
}

validateGameCaps(gameFiles);

for (const rel of gameFiles) {
  const ext = extname(rel).toLowerCase();
  if (!GAME_EXTENSIONS.has(ext)) fail(`game/${rel}: an entry ships source, assets and vendored *.min.js builds, not ${ext || 'extensionless files'}`);
  const dest = join(out, 'game', rel);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(join(gameDir, rel), dest);
}

// Stage screenshots/ — PNG and JPEG only, in name order (the first is the cover).
const shotsDir = join(here, 'screenshots');
const shots = existsSync(shotsDir) ? walk(shotsDir) : [];
if (shots.length === 0) fail('screenshots/ holds no image: the first is the cover');
if (shots.length > CAPS.screenshots.max) fail(`screenshots/ holds ${shots.length} images, over the entry's ${CAPS.screenshots.max}`);
mkdirSync(join(out, 'screenshots'), { recursive: true });
for (const rel of shots) {
  const ext = extname(rel).toLowerCase();
  if (!IMAGE_EXTENSIONS.has(ext)) fail(`screenshots/${rel}: a screenshot is a PNG or a JPEG, not ${ext || 'extensionless'}`);
  const bytes = statSync(join(shotsDir, rel)).size;
  if (bytes > CAPS.screenshots.max_bytes) fail(`screenshots/${rel} is ${bytes} bytes, over the ${CAPS.screenshots.max_bytes} an entry may ship`);
  copyFileSync(join(shotsDir, rel), join(out, 'screenshots', rel));
}

// Validate what was actually staged. Each shot is weighed again from the output tree and the
// run stops with the offending file and its size, so an oversized render is never handed in
// quietly (or discovered by the scorer instead of here).
function validateScreenshotSizes(): void {
  for (const rel of walk(join(out, 'screenshots'))) {
    const bytes = statSync(join(out, 'screenshots', rel)).size;
    if (bytes === 0) fail(`screenshots/${rel} is empty: a blank render is not a screenshot`);
    if (bytes > SCREENSHOT_BUDGET_BYTES) {
      const kib = (bytes / 1024).toFixed(1);
      fail(`screenshots/${rel} is ${bytes} bytes (${kib} KiB), over the ${SCREENSHOT_BUDGET_BYTES}-byte (256 KiB) budget: re-render it smaller, do not ship it`);
    }
  }
  console.log(`screenshots: ${shots.length} staged, every one within the ${SCREENSHOT_BUDGET_BYTES}-byte (256 KiB) budget`);
}

validateScreenshotSizes();

// Dimension check: every screenshot must be a real render no wider/taller than 1280 px on its
// long side, so an oversized or upscaled render is refused here instead of at scoring time.
function readImageDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length - 9) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xc0 || marker === 0xc2) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      const segLen = buf.readUInt16BE(i + 2);
      i += 2 + segLen;
    }
  }
  return null;
}

function validateScreenshotDimensions(): void {
  for (const rel of walk(join(out, 'screenshots'))) {
    const buf = readFileSync(join(out, 'screenshots', rel));
    const dims = readImageDimensions(buf);
    if (!dims) fail(`screenshots/${rel}: not a readable PNG or JPEG`);
    const longSide = Math.max(dims.width, dims.height);
    if (longSide > 1280) {
      fail(`screenshots/${rel} is ${dims.width}x${dims.height}, over the 1280-px long-side cap`);
    }
  }
  console.log('screenshots: every render within the 1280-px long-side cap');
}

validateScreenshotDimensions();

// Build the dossier twice from the staged tree and compare the two byte streams. buildDossier already
// sorts paths and canonicalises its JSON, so this is a real assertion about the staged files (and a
// cheap one: no timestamps, no directory-listing order, nothing about this machine reaches the bytes).
const first = buildDossier(out, CAPS);
const second = buildDossier(out, CAPS);
if (first.length !== second.length) fail(`dossier bytes are not reproducible: ${first.length} then ${second.length} bytes`);
for (let i = 0; i < first.length; i++) {
  if (first[i] !== second[i]) fail(`dossier bytes are not reproducible: they first differ at byte ${i}`);
}
if (first.length > DOSSIER_MAX_BYTES) fail(`dossier.json is ${first.length} bytes, over the ${DOSSIER_MAX_BYTES} a dossier may hold`);
writeFileSync(join(out, 'dossier.json'), first);

// The bytes are written from `first`; read them back so the digest printed is of what is on disk.
const onDisk = new Uint8Array(readFileSync(join(out, 'dossier.json')));
const sha256 = createHash('sha256').update(onDisk).digest('hex');
const stagedBytes = walk(join(out, 'game')).reduce((sum, rel) => sum + statSync(join(out, 'game', rel)).size, 0);
console.log(`UPFALL ISLES: ${gameFiles.length} game files (${stagedBytes} bytes), ${shots.length} screenshots, dossier ${onDisk.length} bytes sha256 ${sha256}`);
