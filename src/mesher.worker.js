import { baseBlockAt, BLOCK, CHUNK_SIZE, SEA_LEVEL, treeAt, WORLD_HEIGHT } from "./chunk.js";
import { noise3 } from "./noise.js";

const PAD = 1;
const WIDTH = CHUNK_SIZE + PAD * 2;
const HEIGHT = WORLD_HEIGHT + 2;
const DEPTH = WIDTH;
const FACES = [
  { n: [1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], p: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], side: 0 },
  { n: [-1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], p: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], side: 1 },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], p: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], side: 2 },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], p: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], side: 3 },
  { n: [0, 0, 1], u: [-1, 0, 0], v: [0, 1, 0], p: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]], side: 4 },
  { n: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0], p: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], side: 5 }
];
const TILE = {
  [BLOCK.GRASS]: [11, 11, 0, 1, 11, 11],
  [BLOCK.DIRT]: [1, 1, 1, 1, 1, 1],
  [BLOCK.STONE]: [2, 2, 2, 2, 2, 2],
  [BLOCK.SAND]: [3, 3, 3, 3, 3, 3],
  [BLOCK.WATER]: [4, 4, 4, 4, 4, 4],
  [BLOCK.LOG]: [5, 5, 6, 6, 5, 5],
  [BLOCK.LEAVES]: [7, 7, 7, 7, 7, 7],
  [BLOCK.PLANKS]: [8, 8, 8, 8, 8, 8],
  [BLOCK.GLASS]: [9, 9, 9, 9, 9, 9],
  [BLOCK.BEDROCK]: [10, 10, 10, 10, 10, 10]
};

function index(x, y, z) {
  return (y * DEPTH + z) * WIDTH + x;
}

function isOpaque(id) {
  return id !== BLOCK.AIR && id !== BLOCK.WATER && id !== BLOCK.GLASS;
}

function hashKey(x, y, z) {
  return `${x},${y},${z}`;
}

function build(event) {
  const { cx, cz, seed, edits = [] } = event.data;
  const originX = cx * CHUNK_SIZE;
  const originZ = cz * CHUNK_SIZE;
  const blocks = new Uint8Array(WIDTH * HEIGHT * DEPTH);
  const editMap = new Map(edits.map(([x, y, z, id]) => [hashKey(x, y, z), id]));

  for (let z = -PAD; z < CHUNK_SIZE + PAD; z++) {
    for (let x = -PAD; x < CHUNK_SIZE + PAD; x++) {
      const wx = originX + x;
      const wz = originZ + z;
      for (let y = 0; y < WORLD_HEIGHT; y++) {
        let id = baseBlockAt(wx, y, wz, seed);
        if (id === BLOCK.AIR && y > SEA_LEVEL) {
          const cave = noise3(wx / 17, y / 13, wz / 17, seed + 2609);
          if (cave > 0.48 && y < 35) id = BLOCK.AIR;
        }
        const changed = editMap.get(hashKey(wx, y, wz));
        if (changed !== undefined) id = changed;
        blocks[index(x + PAD, y + PAD, z + PAD)] = id;
      }
    }
  }

  for (let z = -2; z < CHUNK_SIZE + 2; z++) {
    for (let x = -2; x < CHUNK_SIZE + 2; x++) {
      const wx = originX + x;
      const wz = originZ + z;
      const tree = treeAt(wx, wz, seed);
      if (!tree) continue;
      const top = tree.ground + tree.trunk;
      for (let y = tree.ground + 1; y <= top; y++) {
        putTreeBlock(blocks, editMap, originX, originZ, wx, y, wz, BLOCK.LOG);
      }
      for (let dy = -1; dy <= 2; dy++) {
        for (let dz = -2; dz <= 2; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (Math.abs(dx) + Math.abs(dz) + Math.max(0, dy - 1) > 4) continue;
            const lx = wx + dx;
            const ly = top + dy;
            const lz = wz + dz;
            if (ly < 0 || ly >= WORLD_HEIGHT) continue;
            const gx = lx - originX + PAD;
            const gz = lz - originZ + PAD;
            if (gx < 0 || gx >= WIDTH || gz < 0 || gz >= DEPTH) continue;
            const current = blocks[index(gx, ly + PAD, gz)];
            if (current === BLOCK.AIR) putTreeBlock(blocks, editMap, originX, originZ, lx, ly, lz, BLOCK.LEAVES);
          }
        }
      }
    }
  }

  const solid = makeGeometry(blocks, false);
  const water = makeGeometry(blocks, true);
  const visibleBlocks = new Uint8Array(CHUNK_SIZE * WORLD_HEIGHT * CHUNK_SIZE);
  for (let y = 0; y < WORLD_HEIGHT; y++) {
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let x = 0; x < CHUNK_SIZE; x++) {
        visibleBlocks[(y * CHUNK_SIZE + z) * CHUNK_SIZE + x] = blocks[index(x + PAD, y + PAD, z + PAD)];
      }
    }
  }
  const arrays = [
    solid.positions.buffer, solid.normals.buffer, solid.uvs.buffer, solid.colors.buffer, solid.indices.buffer,
    water.positions.buffer, water.normals.buffer, water.uvs.buffer, water.colors.buffer, water.indices.buffer,
    visibleBlocks.buffer
  ];
  postMessage({
    cx, cz, revision: event.data.revision,
    solid: { positions: solid.positions, normals: solid.normals, uvs: solid.uvs, colors: solid.colors, indices: solid.indices },
    water: { positions: water.positions, normals: water.normals, uvs: water.uvs, colors: water.colors, indices: water.indices },
    blocks: visibleBlocks
  }, arrays);
}

function putTreeBlock(blocks, edits, originX, originZ, wx, y, wz, id) {
  const changed = edits.get(hashKey(wx, y, wz));
  if (changed !== undefined) id = changed;
  const gx = wx - originX + PAD;
  const gz = wz - originZ + PAD;
  if (gx >= 0 && gx < WIDTH && gz >= 0 && gz < DEPTH && y >= 0 && y < WORLD_HEIGHT) {
    blocks[index(gx, y + PAD, gz)] = id;
  }
}

function makeGeometry(blocks, waterOnly) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  const tileSize = 1 / 4;
  const uvInset = 0.001;

  for (let y = 0; y < WORLD_HEIGHT; y++) {
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let x = 0; x < CHUNK_SIZE; x++) {
        const gx = x + PAD;
        const gy = y + PAD;
        const gz = z + PAD;
        const id = blocks[index(gx, gy, gz)];
        if (id === BLOCK.AIR || (id === BLOCK.WATER) !== waterOnly) continue;

        for (const face of FACES) {
          const nx = gx + face.n[0];
          const ny = gy + face.n[1];
          const nz = gz + face.n[2];
          const neighbour = blocks[index(nx, ny, nz)];
          if (id === BLOCK.WATER) {
            if (neighbour === BLOCK.WATER || isOpaque(neighbour)) continue;
          } else if (isOpaque(neighbour) || neighbour === BLOCK.WATER) {
            continue;
          }

          const tile = TILE[id][face.side];
          const u0 = (tile % 4) * tileSize + uvInset;
          const v0 = (3 - Math.floor(tile / 4)) * tileSize + uvInset;
          const u1 = (tile % 4 + 1) * tileSize - uvInset;
          const v1 = (4 - Math.floor(tile / 4)) * tileSize - uvInset;
          const faceIndex = positions.length / 3;
          const normalLight = face.n[1] > 0 ? 1 : face.n[1] < 0 ? 0.68 : face.n[0] !== 0 ? 0.82 : 0.9;

          for (let i = 0; i < 4; i++) {
            const p = face.p[i];
            positions.push(x + p[0], y + p[1], z + p[2]);
            normals.push(face.n[0], face.n[1], face.n[2]);
            const corners = [[u0, v1], [u0, v0], [u1, v0], [u1, v1]];
            uvs.push(corners[i][0], corners[i][1]);
            const su = (p[0] - 0.5) * face.u[0] + (p[1] - 0.5) * face.u[1] + (p[2] - 0.5) * face.u[2] > 0 ? 1 : -1;
            const sv = (p[0] - 0.5) * face.v[0] + (p[1] - 0.5) * face.v[1] + (p[2] - 0.5) * face.v[2] > 0 ? 1 : -1;
            const ao = ambientOcclusion(blocks, gx, gy, gz, face, su, sv);
            const light = waterOnly ? normalLight : normalLight * ao;
            colors.push(light, light, light);
          }
          indices.push(faceIndex, faceIndex + 1, faceIndex + 2, faceIndex, faceIndex + 2, faceIndex + 3);
        }
      }
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices)
  };
}

function ambientOcclusion(blocks, x, y, z, face, su, sv) {
  const ax = face.n[0] + face.u[0] * su;
  const ay = face.n[1] + face.u[1] * su;
  const az = face.n[2] + face.u[2] * su;
  const bx = face.n[0] + face.v[0] * sv;
  const by = face.n[1] + face.v[1] * sv;
  const bz = face.n[2] + face.v[2] * sv;
  const corner = isOpaque(blocks[index(x + ax + face.v[0] * sv, y + ay + face.v[1] * sv, z + az + face.v[2] * sv)]);
  const sideA = isOpaque(blocks[index(x + ax, y + ay, z + az)]);
  const sideB = isOpaque(blocks[index(x + bx, y + by, z + bz)]);
  return sideA && sideB ? 0.62 : 1 - (Number(sideA) + Number(sideB) + Number(corner)) * 0.105;
}

self.onmessage = (event) => {
  try {
    build(event);
  } catch (error) {
    postMessage({ error: error instanceof Error ? error.message : String(error), cx: event.data.cx, cz: event.data.cz });
  }
};
