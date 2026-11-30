import { fbm2, noise3 } from "./noise.js";

export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 64;
export const SEA_LEVEL = 22;
export const BLOCK = Object.freeze({
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  WATER: 5,
  LOG: 6,
  LEAVES: 7,
  PLANKS: 8,
  GLASS: 9,
  BEDROCK: 10
});

export const BLOCK_NAMES = Object.freeze([
  "Air", "Grass", "Dirt", "Stone", "Sand", "Water",
  "Wood", "Leaves", "Planks", "Glass", "Bedrock"
]);

export const HOTBAR_BLOCKS = Object.freeze([
  BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.SAND, BLOCK.WATER,
  BLOCK.LOG, BLOCK.LEAVES, BLOCK.PLANKS, BLOCK.GLASS
]);

export function terrainHeight(x, z, seed) {
  const broad = fbm2(x / 92, z / 92, seed, 4);
  const detail = fbm2(x / 28, z / 28, seed + 7919, 3);
  return Math.max(3, Math.min(WORLD_HEIGHT - 8, Math.floor(27 + broad * 13 + detail * 3)));
}

export function baseBlockAt(x, y, z, seed) {
  if (y < 0 || y >= WORLD_HEIGHT) return BLOCK.AIR;
  if (y === 0) return BLOCK.BEDROCK;

  const height = terrainHeight(x, z, seed);
  if (y <= height) {
    if (y === height) return height <= SEA_LEVEL + 2 ? BLOCK.SAND : BLOCK.GRASS;
    if (y >= height - 3 && height > SEA_LEVEL + 2) return BLOCK.DIRT;
    if (y >= height - 3 && height <= SEA_LEVEL + 2) return BLOCK.SAND;
    if (y < height - 3 && y < height - 5 && noise3(x / 15, y / 12, z / 15, seed + 2609) > 0.48) {
      return BLOCK.AIR;
    }
    return BLOCK.STONE;
  }
  return y <= SEA_LEVEL ? BLOCK.WATER : BLOCK.AIR;
}

export function treeAt(x, z, seed) {
  const chance = Math.floor(hashRandom(x, z, seed) * 100);
  if (chance > 2) return null;
  const height = terrainHeight(x, z, seed);
  if (height <= SEA_LEVEL + 2) return null;
  return { x, z, ground: height, trunk: 3 + Math.floor(hashRandom(x, z, seed ^ 0x5bd1e995) * 3) };
}

function hashRandom(x, z, seed) {
  let value = seed ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  value ^= value >>> 16;
  return (value >>> 0) / 4294967296;
}

export function treeBlockAt(x, y, z, seed) {
  for (let cx = x - 2; cx <= x + 2; cx++) {
    for (let cz = z - 2; cz <= z + 2; cz++) {
      const tree = treeAt(cx, cz, seed);
      if (!tree) continue;
      const trunkTop = tree.ground + tree.trunk;
      if (cx === x && cz === z && y > tree.ground && y <= trunkTop) return BLOCK.LOG;
      const dy = y - trunkTop;
      const dx = x - cx;
      const dz = z - cz;
      if (dy >= -1 && dy <= 2 && Math.abs(dx) <= 2 && Math.abs(dz) <= 2 &&
          Math.abs(dx) + Math.abs(dz) + Math.max(0, dy - 1) <= 4 && baseBlockAt(x, y, z, seed) === BLOCK.AIR) {
        return BLOCK.LEAVES;
      }
    }
  }
  return BLOCK.AIR;
}

export function generatedBlockAt(x, y, z, seed) {
  const base = baseBlockAt(x, y, z, seed);
  if (base !== BLOCK.AIR) return base;
  return treeBlockAt(x, y, z, seed);
}
