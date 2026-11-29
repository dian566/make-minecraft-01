// UPFALL ISLES — the numbers the whole game agrees on.
//
// Gravity, movement, the flip, the tide and the shard economy are all tuned here so a
// designer can retune the feel of the game without hunting through the engine. The block
// table and the island table live here too: the world builder reads them to know what to
// put where, and the renderer reads them to know what a block looks like.

/** Block ids. Stored in the world's typed arrays, so their numeric values matter. */
export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SKYWOOD: 4,
  LEAF: 5,
  CRYSTAL: 6,
  BEACON: 7,
  PLANK: 8,
  CLOUDWOOD: 9,
  SKYGLASS: 10,
};

/**
 * One entry per solid block, keyed by id. `colour` is the base a texture is speckled
 * from, `hardness` and `mine` are in seconds (the Beacon is deliberately impossible to
 * mine), `glow` marks a block that emits light, and `transparent` marks glass. `color`
 * repeats the same hex value for the interface, which paints the hotbar swatches from it,
 * so one table feeds both the textured blocks and the flat HUD chips.
 */
export const BLOCK_INFO = {
  [BLOCK.GRASS]: {
    name: 'Grass',
    colour: 0x3aa89a,
    color: 0x3aa89a,
    hardness: 0.25,
    mine: 0.25,
  },
  [BLOCK.DIRT]: {
    name: 'Dirt',
    colour: 0x5b4a6b,
    color: 0x5b4a6b,
    hardness: 0.25,
    mine: 0.25,
  },
  [BLOCK.STONE]: {
    name: 'Stone',
    colour: 0x6a7390,
    color: 0x6a7390,
    hardness: 0.9,
    mine: 0.6,
  },
  [BLOCK.SKYWOOD]: {
    name: 'Skywood',
    colour: 0x8a6a4a,
    color: 0x8a6a4a,
    hardness: 0.7,
    mine: 0.45,
  },
  [BLOCK.LEAF]: {
    name: 'Leaf',
    colour: 0x2f8f86,
    color: 0x2f8f86,
    hardness: 0.35,
    mine: 0.2,
  },
  [BLOCK.CRYSTAL]: {
    name: 'Crystal',
    colour: 0xffb347,
    color: 0xffb347,
    hardness: 1.2,
    mine: 0.8,
    glow: 0xff8a00,
  },
  [BLOCK.BEACON]: {
    name: 'Beacon',
    colour: 0x7c5cff,
    color: 0x7c5cff,
    hardness: 99,
    mine: 99,
    glow: 0x5a3cff,
  },
  [BLOCK.PLANK]: {
    name: 'Plank',
    colour: 0xb08a5a,
    color: 0xb08a5a,
    hardness: 0.5,
    mine: 0.35,
  },
  [BLOCK.CLOUDWOOD]: {
    name: 'Cloudwood',
    colour: 0x9ad7e8,
    color: 0x9ad7e8,
    hardness: 0.4,
    mine: 0.3,
  },
  [BLOCK.SKYGLASS]: {
    name: 'Skyglass',
    colour: 0x6fd3ff,
    color: 0x6fd3ff,
    hardness: 0.45,
    mine: 0.3,
    transparent: true,
  },
};

/** What keys 1–5 put in the player's hand, in hotbar order. */
export const HOTBAR = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.SKYWOOD, BLOCK.PLANK];

/**
 * The archipelago. `hero` is where the player wakes up and where the Beacon stands; the
 * other four sit at their own altitudes so a flip always has something to land on. `pos` is
 * the centre of the island's top face in world space, and `radius`/`height` describe the
 * half-width of its footprint and how many block layers are stacked under it.
 */
export const ISLANDS = [
  { id: 'hero', name: 'Hero Isle', pos: { x: 0, y: 0, z: 0 }, radius: 13, height: 7 },
  { id: 'east', name: 'East Isle', pos: { x: 42, y: 6, z: 12 }, radius: 9, height: 6 },
  { id: 'north', name: 'North Isle', pos: { x: -34, y: 9, z: -26 }, radius: 8, height: 5 },
  { id: 'far', name: 'Far Isle', pos: { x: 4, y: 14, z: 48 }, radius: 6, height: 5 },
  { id: 'deep', name: 'Deep Isle', pos: { x: -46, y: -4, z: 32 }, radius: 7, height: 6 },
];

// --- The flip -------------------------------------------------------------------------
/** Seconds the camera and gravity take to roll over. Eased, never a snap. */
export const FLIP_DURATION = 0.6;
/** Seconds before G can be pressed again. */
export const FLIP_COOLDOWN = 3.0;

// --- The Sky Tide ---------------------------------------------------------------------
/** One full tide from slack to slack. */
export const TIDE_CYCLE = 90.0;

// --- Movement -------------------------------------------------------------------------
export const GRAVITY = 15;
export const JUMP_SPEED = 6.2;
export const MOVE_SPEED = 5.0;
export const PLAYER_HEIGHT = 1.72;
export const PLAYER_RADIUS = 0.34;
/** How far the crosshair reaches, in blocks. */
export const REACH = 6.0;
/** Grace period after walking off a ledge. */
export const COYOTE = 0.15;
/** A jump pressed this early still fires on landing. */
export const JUMP_BUFFER = 0.15;

// --- Shards and the Beacon ------------------------------------------------------------
/** Twelve shards across five islands, at most BEACON_CAPACITY in hand at once. */
export const SHARD_TOTAL = 12;
export const BEACON_CAPACITY = 4;
export const SHARD_PICKUP_RADIUS = 1.4;
export const BEACON_DEPOSIT_RADIUS = 3.2;

// --- Effects --------------------------------------------------------------------------
/** Hard cap on live particles so a busy dig cannot tank the frame rate. */
export const MAX_PARTICLES = 320;
