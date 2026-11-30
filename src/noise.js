export function seedFromString(value) {
  const text = String(value || "pocket-world");
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function hash(x, y, z, seed) {
  let value = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  if (z !== undefined) value ^= Math.imul(z, 1442695041);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return (value ^ (value >>> 16)) >>> 0;
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

const GRADIENTS_2D = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [Math.SQRT1_2, Math.SQRT1_2], [-Math.SQRT1_2, Math.SQRT1_2],
  [Math.SQRT1_2, -Math.SQRT1_2], [-Math.SQRT1_2, -Math.SQRT1_2]
];
const GRADIENTS_3D = [
  [Math.SQRT1_2, Math.SQRT1_2, 0], [-Math.SQRT1_2, Math.SQRT1_2, 0],
  [Math.SQRT1_2, -Math.SQRT1_2, 0], [-Math.SQRT1_2, -Math.SQRT1_2, 0],
  [Math.SQRT1_2, 0, Math.SQRT1_2], [-Math.SQRT1_2, 0, Math.SQRT1_2],
  [Math.SQRT1_2, 0, -Math.SQRT1_2], [-Math.SQRT1_2, 0, -Math.SQRT1_2],
  [0, Math.SQRT1_2, Math.SQRT1_2], [0, -Math.SQRT1_2, Math.SQRT1_2],
  [0, Math.SQRT1_2, -Math.SQRT1_2], [0, -Math.SQRT1_2, -Math.SQRT1_2]
];

export function noise2(x, z, seed) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = fade(x - x0);
  const tz = fade(z - z0);
  const dot = (gx, gz, dx, dz) => {
    const gradient = GRADIENTS_2D[hash(gx, gz, undefined, seed) & 7];
    return gradient[0] * dx + gradient[1] * dz;
  };
  const a = mix(dot(x0, z0, x - x0, z - z0), dot(x0 + 1, z0, x - x0 - 1, z - z0), tx);
  const b = mix(dot(x0, z0 + 1, x - x0, z - z0 - 1), dot(x0 + 1, z0 + 1, x - x0 - 1, z - z0 - 1), tx);
  return mix(a, b, tz) * 1.55;
}

export function noise3(x, y, z, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const tx = fade(x - x0);
  const ty = fade(y - y0);
  const tz = fade(z - z0);
  const dot = (gx, gy, gz, dx, dy, dz) => {
    const gradient = GRADIENTS_3D[hash(gx, gy, gz, seed) % GRADIENTS_3D.length];
    return gradient[0] * dx + gradient[1] * dy + gradient[2] * dz;
  };
  const c000 = dot(x0, y0, z0, x - x0, y - y0, z - z0);
  const c100 = dot(x0 + 1, y0, z0, x - x0 - 1, y - y0, z - z0);
  const c010 = dot(x0, y0 + 1, z0, x - x0, y - y0 - 1, z - z0);
  const c110 = dot(x0 + 1, y0 + 1, z0, x - x0 - 1, y - y0 - 1, z - z0);
  const c001 = dot(x0, y0, z0 + 1, x - x0, y - y0, z - z0 - 1);
  const c101 = dot(x0 + 1, y0, z0 + 1, x - x0 - 1, y - y0, z - z0 - 1);
  const c011 = dot(x0, y0 + 1, z0 + 1, x - x0, y - y0 - 1, z - z0 - 1);
  const c111 = dot(x0 + 1, y0 + 1, z0 + 1, x - x0 - 1, y - y0 - 1, z - z0 - 1);
  const low = mix(mix(c000, c100, tx), mix(c010, c110, tx), ty);
  const high = mix(mix(c001, c101, tx), mix(c011, c111, tx), ty);
  return mix(low, high, tz) * 1.35;
}

export function fbm2(x, z, seed, octaves = 4) {
  let value = 0;
  let amplitude = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    value += noise2(x, z, seed + i * 1013) * amplitude;
    total += amplitude;
    x *= 2;
    z *= 2;
    amplitude *= 0.5;
  }
  return value / total;
}
