import * as THREE from "three";
import { BLOCK, CHUNK_SIZE, generatedBlockAt, WORLD_HEIGHT } from "./chunk.js";
import { seedFromString } from "./noise.js";
import { animateWater } from "./shaders/water.js";
export { BLOCK, HOTBAR_BLOCKS } from "./chunk.js";

const DB_NAME = "pocketcraft-worlds";
const EDIT_STORE = "world-edits";

function chunkKey(cx, cz) {
  return `${cx},${cz}`;
}

function blockKey(x, y, z) {
  return `${x},${y},${z}`;
}

function parseBlockKey(key) {
  return key.split(",").map(Number);
}

export class World {
  constructor(scene, atlas, seedText, settings, onStatus) {
    this.scene = scene;
    this.atlas = atlas;
    this.seedText = seedText;
    this.seed = seedFromString(seedText);
    this.settings = settings;
    this.onStatus = onStatus;
    this.chunks = new Map();
    this.edits = new Map();
    this.queue = [];
    this.inFlight = false;
    this.lastChunkUpdate = 0;
    this.db = null;
    this.worker = new Worker(new URL("./mesher.worker.js", import.meta.url), { type: "module" });
    this.worker.onmessage = (event) => this.receiveChunk(event.data);
    this.worker.onerror = (event) => {
      this.onStatus(`Chunk worker failed: ${event.message || "unknown error"}`);
    };
    this.blockMaterial = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true });
    this.waterMaterial = new THREE.MeshLambertMaterial({
      map: atlas, vertexColors: true, transparent: false, opacity: 1,
      depthWrite: true, side: THREE.DoubleSide
    });
    animateWater(this.waterMaterial);
    this.ready = this.loadEdits();
  }

  async loadEdits() {
    if (!("indexedDB" in window)) {
      this.onStatus("Browser storage is unavailable; changes will not persist.");
      return;
    }
    this.db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(EDIT_STORE)) {
          request.result.createObjectStore(EDIT_STORE, { keyPath: "seed" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch((error) => {
      this.onStatus(`Could not open saved worlds: ${error.message}`);
      return null;
    });
    if (!this.db) return;
    const saved = await new Promise((resolve, reject) => {
      const request = this.db.transaction(EDIT_STORE, "readonly").objectStore(EDIT_STORE).get(this.seedText);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch((error) => {
      this.onStatus(`Could not load this world: ${error.message}`);
      return null;
    });
    if (saved && saved.edits) {
      const loadedEdits = new Map(saved.edits);
      for (const [key, id] of this.edits) loadedEdits.set(key, id);
      this.edits = loadedEdits;
      for (const entry of this.chunks.values()) this.dirtyChunk(entry.cx, entry.cz);
      this.onStatus("Saved changes loaded.");
    }
  }

  save() {
    if (!this.db) {
      this.onStatus("World storage is not ready yet.");
      return Promise.resolve(false);
    }
    const edits = Array.from(this.edits.entries());
    return new Promise((resolve) => {
      const transaction = this.db.transaction(EDIT_STORE, "readwrite");
      transaction.objectStore(EDIT_STORE).put({ seed: this.seedText, edits });
      transaction.oncomplete = () => {
        this.onStatus("World saved in this browser.");
        resolve(true);
      };
      transaction.onerror = () => {
        this.onStatus(`Save failed: ${transaction.error?.message || "storage error"}`);
        resolve(false);
      };
    });
  }

  update(playerPosition, now) {
    if (now - this.lastChunkUpdate > 350) {
      this.lastChunkUpdate = now;
      this.updateChunkSet(playerPosition);
    }
    this.queue = this.queue.filter((entry) => this.chunks.get(chunkKey(entry.cx, entry.cz)) === entry);
    this.queue.sort((a, b) => distanceToChunk(a, playerPosition) - distanceToChunk(b, playerPosition));
    if (!this.inFlight && this.queue.length > 0) {
      const entry = this.queue.shift();
      if (!entry || !entry.dirty) return;
      entry.dirty = false;
      entry.buildRevision = entry.revision;
      this.inFlight = true;
      const originX = entry.cx * CHUNK_SIZE;
      const originZ = entry.cz * CHUNK_SIZE;
      const edits = [];
      for (const [key, id] of this.edits) {
        const [x, y, z] = parseBlockKey(key);
        if (y >= 0 && y < WORLD_HEIGHT && x >= originX - 2 && x <= originX + CHUNK_SIZE + 1 &&
            z >= originZ - 2 && z <= originZ + CHUNK_SIZE + 1) edits.push([x, y, z, id]);
      }
      this.worker.postMessage({
        cx: entry.cx, cz: entry.cz, seed: this.seed, edits, revision: entry.buildRevision
      });
    }
  }

  updateChunkSet(position) {
    const centerX = Math.floor(position.x / CHUNK_SIZE);
    const centerZ = Math.floor(position.z / CHUNK_SIZE);
    const radius = Number(this.settings.renderDistance);
    const keep = new Set();
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dz * dz > radius * radius + 1) continue;
        const cx = centerX + dx;
        const cz = centerZ + dz;
        const key = chunkKey(cx, cz);
        keep.add(key);
        if (!this.chunks.has(key)) {
          const entry = { cx, cz, revision: 1, dirty: true, meshes: [], blocks: null };
          this.chunks.set(key, entry);
          this.queue.push(entry);
        }
      }
    }
    for (const [key, entry] of this.chunks) {
      if (!keep.has(key)) {
        for (const mesh of entry.meshes) {
          this.scene.remove(mesh);
          mesh.geometry.dispose();
        }
        this.chunks.delete(key);
        this.queue = this.queue.filter((queued) => queued !== entry);
      }
    }
  }

  receiveChunk(data) {
    this.inFlight = false;
    if (data.error) {
      this.onStatus(`Chunk generation failed: ${data.error}`);
      return;
    }
    const entry = this.chunks.get(chunkKey(data.cx, data.cz));
    if (!entry) {
      this.update(this.lastPlayerPosition || new THREE.Vector3(), performance.now());
      return;
    }
    if (data.revision !== entry.revision) {
      entry.dirty = true;
      this.queue.push(entry);
      return;
    }
    for (const mesh of entry.meshes) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    entry.meshes = [];
    entry.blocks = data.blocks;
    const x = data.cx * CHUNK_SIZE;
    const z = data.cz * CHUNK_SIZE;
    if (data.solid.indices.length) {
      const mesh = new THREE.Mesh(geometryFrom(data.solid), this.blockMaterial);
      mesh.position.set(x, 0, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      entry.meshes.push(mesh);
    }
    if (data.water.indices.length) {
      const mesh = new THREE.Mesh(geometryFrom(data.water), this.waterMaterial);
      mesh.position.set(x, 0, z);
      this.scene.add(mesh);
      entry.meshes.push(mesh);
    }
  }

  getBlock(x, y, z) {
    x = Math.floor(x);
    y = Math.floor(y);
    z = Math.floor(z);
    if (y < 0 || y >= WORLD_HEIGHT) return BLOCK.AIR;
    const key = blockKey(x, y, z);
    if (this.edits.has(key)) return this.edits.get(key);
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const entry = this.chunks.get(chunkKey(cx, cz));
    if (entry && entry.blocks) {
      const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      return entry.blocks[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx];
    }
    return generatedBlockAt(x, y, z, this.seed);
  }

  setBlock(x, y, z, id) {
    x = Math.floor(x);
    y = Math.floor(y);
    z = Math.floor(z);
    if (y <= 0 || y >= WORLD_HEIGHT) return false;
    const key = blockKey(x, y, z);
    const base = generatedBlockAt(x, y, z, this.seed);
    if (id === base) this.edits.delete(key);
    else this.edits.set(key, id);
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.save(), 1000);

    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    this.dirtyChunk(cx, cz);
    const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    if (lx === 0) this.dirtyChunk(cx - 1, cz);
    if (lx === CHUNK_SIZE - 1) this.dirtyChunk(cx + 1, cz);
    if (lz === 0) this.dirtyChunk(cx, cz - 1);
    if (lz === CHUNK_SIZE - 1) this.dirtyChunk(cx, cz + 1);
    return true;
  }

  dirtyChunk(cx, cz) {
    const entry = this.chunks.get(chunkKey(cx, cz));
    if (!entry) return;
    entry.revision++;
    entry.dirty = true;
    if (!this.queue.includes(entry)) this.queue.push(entry);
  }

  dispose() {
    clearTimeout(this.saveTimer);
    this.worker.terminate();
    for (const entry of this.chunks.values()) {
      for (const mesh of entry.meshes) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
      }
    }
    this.blockMaterial.dispose();
    this.waterMaterial.dispose();
    this.atlas.dispose();
    if (this.db) this.db.close();
  }
}

function geometryFrom(data) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(data.normals, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(data.uvs, 2));
  geometry.setAttribute("color", new THREE.BufferAttribute(data.colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

function distanceToChunk(entry, position) {
  const centerX = entry.cx * CHUNK_SIZE + CHUNK_SIZE / 2;
  const centerZ = entry.cz * CHUNK_SIZE + CHUNK_SIZE / 2;
  return (centerX - position.x) ** 2 + (centerZ - position.z) ** 2;
}

