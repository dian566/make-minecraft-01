// UPFALL ISLES — tuning constants and block catalogue.
// Rewritten fresh from the interface contract. Values are design parameters.

/** Block ids. Stored in the world's typed arrays, so numeric values matter. */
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

/** Block catalogue: name, colour/color, hardness, mine time, optional glow, transparent. */
export const BLOCK_INFO = {
  [BLOCK.GRASS]: { name: 'Grass', colour: 0x3aa89a, color: 0x3aa89a, hardness: 0.25, mine: 0.25 },
  [BLOCK.DIRT]: { name: 'Dirt', colour: 0x5b4a6b, color: 0x5b4a6b, hardness: 0.25, mine: 0.25 },
  [BLOCK.STONE]: { name: 'Stone', colour: 0x6a7390, color: 0x6a7390, hardness: 0.9, mine: 0.6 },
  [BLOCK.SKYWOOD]: { name: 'Skywood', colour: 0x8a6a4a, color: 0x8a6a4a, hardness: 0.7, mine: 0.45 },
  [BLOCK.LEAF]: { name: 'Leaf', colour: 0x2f8f86, color: 0x2f8f86, hardness: 0.35, mine: 0.2 },
  [BLOCK.CRYSTAL]: { name: 'Crystal', colour: 0xffb347, color: 0xffb347, hardness: 1.2, mine: 0.8, glow: 0xff8a00 },
  [BLOCK.BEACON]: { name: 'Beacon', colour: 0x7c5cff, color: 0x7c5cff, hardness: 99, mine: 99, glow: 0x5a3cff },
  [BLOCK.PLANK]: { name: 'Plank', colour: 0xb08a5a, color: 0xb08a5a, hardness: 0.5, mine: 0.35 },
  [BLOCK.CLOUDWOOD]: { name: 'Cloudwood', colour: 0x9ad7e8, color: 0x9ad7e8, hardness: 0.4, mine: 0.3 },
  [BLOCK.SKYGLASS]: { name: 'Skyglass', colour: 0x6fd3ff, color: 0x6fd3ff, hardness: 0.45, mine: 0.3, transparent: true },
};

/** Hotbar order: five placeable block ids. */
export const HOTBAR = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.SKYWOOD, BLOCK.PLANK];

/** Five floating islands. */
export const ISLANDS = [
  { id: 'hero', name: 'Hero Isle', pos: { x: 0, y: 0, z: 0 }, radius: 13, height: 7 },
  { id: 'east', name: 'East Isle', pos: { x: 42, y: 6, z: 12 }, radius: 9, height: 6 },
  { id: 'north', name: 'North Isle', pos: { x: -34, y: 9, z: -26 }, radius: 8, height: 5 },
  { id: 'far', name: 'Far Isle', pos: { x: 4, y: 14, z: 48 }, radius: 6, height: 5 },
  { id: 'deep', name: 'Deep Isle', pos: { x: -46, y: -4, z: 32 }, radius: 7, height: 6 },
];

export const FLIP_DURATION = 0.6;
export const FLIP_COOLDOWN = 3.0;
export const TIDE_CYCLE = 90.0;

export const GRAVITY = 15;
export const JUMP_SPEED = 6.2;
export const MOVE_SPEED = 5.0;
export const PLAYER_HEIGHT = 1.72;
export const PLAYER_RADIUS = 0.34;
export const REACH = 6.0;
export const COYOTE = 0.15;
export const JUMP_BUFFER = 0.15;

export const SHARD_TOTAL = 12;
export const MAX_PARTICLES = 320;
export const SHARD_PICKUP_RADIUS = 1.4;
export const BEACON_DEPOSIT_RADIUS = 3.2;
export const BEACON_CAPACITY = 4;
