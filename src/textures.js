import * as THREE from "three";

const COLORS = [
  "#6eaa46", "#805632", "#777d80", "#d4bd78", "#2f7894",
  "#8b6038", "#bd9058", "#4d8c44", "#bb8650", "#b8d9d5",
  "#393b3b", "#4c8d38"
];

export function createAtlas() {
  const size = 64;
  const tile = 16;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d", { alpha: false });
  context.imageSmoothingEnabled = false;

  for (let id = 0; id < 12; id++) {
    const ox = (id % 4) * tile;
    const oy = Math.floor(id / 4) * tile;
    context.fillStyle = COLORS[id];
    context.fillRect(ox, oy, tile, tile);
    if (id !== 4) {
      let seed = (id + 17) * 1103515245;
      for (let i = 0; i < 78; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const x = ox + (seed >>> 16) % tile;
        const y = oy + (seed & 255) % tile;
        const shade = seed & 1 ? 34 : -28;
        context.fillStyle = `rgba(${shade > 0 ? "255,255,255" : "0,0,0"},${Math.abs(shade) / 255})`;
        context.fillRect(x, y, 1, 1);
      }
    }

    if (id === 5 || id === 6) {
      context.fillStyle = "#5f4029";
      for (let y = oy; y < oy + tile; y += 4) context.fillRect(ox, y, tile, 1);
      for (let x = ox; x < ox + tile; x += 4) context.fillRect(x, oy, 1, tile);
      if (id === 6) {
        context.fillStyle = "#d1a96b";
        context.fillRect(ox + 3, oy + 3, 10, 10);
        context.fillStyle = "#875a35";
        context.fillRect(ox + 5, oy + 5, 6, 6);
      }
    } else if (id === 9) {
      context.clearRect(ox, oy, tile, tile);
      context.fillStyle = "rgba(196,228,228,0.42)";
      context.fillRect(ox, oy, tile, tile);
      context.fillStyle = "rgba(255,255,255,0.8)";
      context.fillRect(ox + 2, oy + 2, 2, 12);
      context.fillRect(ox + 2, oy + 2, 12, 2);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.anisotropy = 1;
  return texture;
}
