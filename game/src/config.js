// UPFALL ISLES — tuning constants (keep tweaks here, not scattered).
export const GRAVITY = 15;
export const JUMP_SPEED = 6.2;
export const MOVE_SPEED = 5.0;
export const PLAYER_HEIGHT = 1.72;
export const PLAYER_RADIUS = 0.34;
export const REACH = 6.0;
// How close the player must be to touch a thing: a shard is picked up by walking into its box, while a
// Beacon reaches further out so you can deposit without climbing onto it (and without a jump landing
// you inside its solid, unbreakable cell).
export const SHARD_PICKUP_RADIUS = 1.4;
export const BEACON_DEPOSIT_RADIUS = 3.2;
export const COYOTE = 0.15;
export const JUMP_BUFFER = 0.15;
export const FLIP_DURATION = 0.6;
export const FLIP_COOLDOWN = 3.0;
export const TIDE_CYCLE = 90.0;
export const ISLANDS = [
  { id: 'hero', name: 'Hero Isle', pos: { x: 0, y: 0, z: 0 }, radius: 13, height: 7 },
  { id: 'east', name: 'East Isle', pos: { x: 42, y: 6, z: 12 }, radius: 9, height: 6 },
  { id: 'north', name: 'North Isle', pos: { x: -34, y: 9, z: -26 }, radius: 8, height: 5 },
  { id: 'far', name: 'Far Isle', pos: { x: 4, y: 14, z: 48 }, radius: 6, height: 5 },
  { id: 'deep', name: 'Deep Isle', pos: { x: -46, y: -4, z: 32 }, radius: 7, height: 6 },
];

export const BLOCK = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SKYWOOD: 4, LEAF: 5,
  CRYSTAL: 6, BEACON: 7, PLANK: 8, CLOUDWOOD: 9, SKYGLASS: 10,
};

export const BLOCK_INFO = {
  1: { name: 'Grass', color: 0x3aa89a, hard: 0.25, mine: 0.25 },
  2: { name: 'Dirt', color: 0x5b4a6b, hard: 0.25, mine: 0.25 },
  3: { name: 'Stone', color: 0x6a7390, hard: 0.9, mine: 0.6 },
  4: { name: 'Skywood', color: 0x8a6a4a, hard: 0.7, mine: 0.45 },
  5: { name: 'Leaf', color: 0x2f8f86, hard: 0.35, mine: 0.2 },
  6: { name: 'Crystal', color: 0xffb347, hard: 1.2, mine: 0.8, emissive: 0xff8a00 },
  7: { name: 'Beacon', color: 0x7c5cff, hard: 99, mine: 99, emissive: 0x5a3cff },
  8: { name: 'Plank', color: 0xb08a5a, hard: 0.5, mine: 0.35 },
  9: { name: 'Cloudwood', color: 0x9ad7e8, hard: 0.4, mine: 0.3 },
  10: { name: 'Skyglass', color: 0x6fd3ff, hard: 0.45, mine: 0.3, transparent: true },
};

export const HOTBAR = [1, 2, 3, 4, 8]; // grass dirt stone skywood plank
export const MAX_PARTICLES = 320;
export const SHARD_TOTAL = 12;
export const BEACON_CAPACITY = 4;
