import * as THREE from "three";
import { createAtlas } from "./textures.js";
import { World, BLOCK, HOTBAR_BLOCKS } from "./world.js";
import { Player } from "./player.js";
import { GameUI } from "./ui.js";
import { generatedBlockAt, SEA_LEVEL, terrainHeight } from "./chunk.js";
import { seedFromString } from "./noise.js";
import { updateWater } from "./shaders/water.js";
import { createSkyMaterial, updateSky as updateSkyShader } from "./shaders/sky.js";
import "./style.css";

const gameRoot = document.querySelector("#game");
const ui = new GameUI();
let settings = ui.settingsValue();
const scene = new THREE.Scene();
scene.background = new THREE.Color("#9ccdeb");
scene.fog = new THREE.Fog(scene.background, 24, 132);
const textureLoader = new THREE.TextureLoader();
function loadSkyTexture(filename) {
  const texture = textureLoader.load(
    `${import.meta.env.BASE_URL}assets/${filename}`,
    undefined,
    undefined,
    () => ui.setStatus(`Could not load sky image: ${filename}`)
  );
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  return texture;
}
const skyMaterial = createSkyMaterial({
  day: loadSkyTexture("sky-day.png"),
  moon: loadSkyTexture("moon.png"),
  sun: loadSkyTexture("sun.png")
});
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(160, 96, 48), skyMaterial);
skyDome.frustumCulled = false;
skyDome.renderOrder = -10;
scene.add(skyDome);
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 170);
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "low-power" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
gameRoot.append(renderer.domElement);
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute("aria-label", "Game view. Click to capture the mouse.");
renderer.domElement.style.touchAction = "none";
renderer.domElement.addEventListener("contextmenu", (event) => event.preventDefault());

const ambient = new THREE.HemisphereLight(0xd2eaff, 0x554b38, 1.2);
scene.add(ambient);
const sunLight = new THREE.DirectionalLight(0xfff0cc, 1.2);
sunLight.position.set(45, 80, 25);
sunLight.castShadow = false;
sunLight.shadow.mapSize.set(512, 512);
sunLight.shadow.bias = -0.00015;
sunLight.shadow.normalBias = 0.025;
sunLight.shadow.camera.left = -48;
sunLight.shadow.camera.right = 48;
sunLight.shadow.camera.top = 48;
sunLight.shadow.camera.bottom = -48;
sunLight.shadow.camera.far = 150;
scene.add(sunLight);
scene.add(sunLight.target);

let atlas = createAtlas();
let activeSeed = ui.seedInput.value;
let world = new World(scene, atlas, activeSeed, settings, (message) => ui.setStatus(message));
let player = new Player(camera, world, spawnFor(activeSeed));
let pointerLockUnavailable = false;
let selectedTarget = null;
let lastAutosave = 0;
let fpsElapsed = 0;
let fpsFrames = 0;
let previousTime = performance.now();
let dayTime = 0.22;
let skyClock = 0;
const raycaster = new THREE.Raycaster();
raycaster.far = 6;

const outline = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006)),
  new THREE.LineBasicMaterial({ color: 0x111111, depthTest: false })
);
outline.visible = false;
outline.renderOrder = 10;
scene.add(outline);

function spawnFor(seedText) {
  const seed = seedFromString(seedText);
  const candidates = [];
  for (let z = -32; z <= 32; z += 4) {
    for (let x = -32; x <= 32; x += 4) candidates.push({ x, z, distance: x * x + z * z });
  }
  candidates.sort((a, b) => a.distance - b.distance);
  for (const candidate of candidates) {
    const height = terrainHeight(candidate.x, candidate.z, seed);
    if (height <= SEA_LEVEL + 2) continue;
    const blocked = [height + 1, height + 2].some((y) =>
      generatedBlockAt(candidate.x, y, candidate.z, seed) !== BLOCK.AIR
    );
    if (!blocked) return new THREE.Vector3(candidate.x + 0.5, height + 1.01, candidate.z + 0.5);
  }
  return new THREE.Vector3(0.5, terrainHeight(0, 0, seed) + 3, 0.5);
}

async function startWorld(seedText) {
  requestMouseLock();
  const previousWorld = world;
  await previousWorld.ready;
  await previousWorld.save();
  previousWorld.dispose();
  activeSeed = seedText || "pocket-world";
  ui.seedInput.value = activeSeed;
  atlas = createAtlas();
  world = new World(scene, atlas, activeSeed, settings, (message) => ui.setStatus(message));
  player.dispose();
  player = new Player(camera, world, spawnFor(activeSeed));
  player.enabled = ui.isTouchDevice || document.pointerLockElement === renderer.domElement || pointerLockUnavailable;
  player.mouseLookFallback = pointerLockUnavailable;
  ui.setPaused(!player.enabled);
  selectedTarget = null;
  ui.setStatus(ui.isTouchDevice
    ? "Touch controls: move with the pad and drag the right side to look."
    : pointerLockUnavailable
    ? "Pointer lock unavailable; move the mouse to look. Press Esc to pause."
    : `Seed: ${activeSeed}`);
}

ui.onStart = (seedText) => {
  if (activeSeed !== seedText) startWorld(seedText);
  else requestMouseLock();
};
ui.onNewWorld = (seedText) => {
  const nextSeed = seedText === activeSeed
    ? `world-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`
    : seedText;
  startWorld(nextSeed);
};
ui.onSave = () => world.save();
ui.onResume = requestMouseLock;
ui.onSettings = (nextSettings) => {
  settings = nextSettings;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1) * settings.resolutionScale / 100);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = settings.shadows;
  sunLight.castShadow = settings.shadows;
  if (world) world.settings = settings;
};

function requestMouseLock() {
  if (ui.isTouchDevice) {
    player.enabled = true;
    ui.setPaused(false);
    ui.setStatus("Touch controls: move with the pad and drag the right side to look.");
    return;
  }
  try {
    renderer.domElement.focus({ preventScroll: true });
    const request = renderer.domElement.requestPointerLock();
    if (request && typeof request.catch === "function") {
      request.catch(() => enableMouseFallback());
    }
  } catch (error) {
    enableMouseFallback();
  }
}

function enableMouseFallback() {
  pointerLockUnavailable = true;
  player.enabled = true;
  player.mouseLookFallback = true;
  ui.setPaused(false);
  ui.setStatus("Pointer lock unavailable; move the mouse to look. Press Esc to pause.");
}

document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (locked) {
    pointerLockUnavailable = false;
    player.mouseLookFallback = false;
  }
  player.enabled = locked || (pointerLockUnavailable && player.enabled);
  ui.setPaused(!player.enabled);
});
document.addEventListener("pointerlockerror", enableMouseFallback);
window.addEventListener("keydown", (event) => {
  if (event.code === "Escape" && pointerLockUnavailable && player.enabled) {
    player.enabled = false;
    ui.setPaused(true);
  }
});

function performBlockAction(button) {
  if (!player.enabled || !selectedTarget) return;
  if (button === 0) {
    if (world.getBlock(...selectedTarget.position) !== BLOCK.BEDROCK) {
      world.setBlock(...selectedTarget.position, BLOCK.AIR);
    }
  } else if (button === 2) {
    const position = selectedTarget.previous;
    if (!position) return;
    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    const overlapsPlayer = px + 0.3 > position[0] && px - 0.3 < position[0] + 1 &&
      py + 1.8 > position[1] && py < position[1] + 1 &&
      pz + 0.3 > position[2] && pz - 0.3 < position[2] + 1;
    if (!overlapsPlayer) world.setBlock(...position, ui.selectedBlock());
  }
}

document.addEventListener("mousedown", (event) => {
  if (event.target.closest("#hotbar, #touch-controls") ||
    (event.sourceCapabilities && event.sourceCapabilities.firesTouchEvents)) return;
  performBlockAction(event.button);
});

window.addEventListener("wheel", (event) => {
  if (player.enabled) {
    event.preventDefault();
    ui.select((ui.selectedSlot + (event.deltaY > 0 ? 1 : HOTBAR_BLOCKS.length - 1)) % HOTBAR_BLOCKS.length);
  }
}, { passive: false });

if (ui.isTouchDevice) {
  const movePad = document.querySelector("#move-pad");
  const moveStick = document.querySelector("#move-stick");
  const lookPad = document.querySelector("#look-pad");
  let movePointer = null;
  let lookPointer = null;
  let lastLook = null;

  const updateMove = (event) => {
    const bounds = movePad.getBoundingClientRect();
    const maxDistance = bounds.width * 0.34;
    const dx = event.clientX - (bounds.left + bounds.width / 2);
    const dy = event.clientY - (bounds.top + bounds.height / 2);
    const distance = Math.hypot(dx, dy);
    const scale = distance > maxDistance ? maxDistance / distance : 1;
    const limitedX = dx * scale;
    const limitedY = dy * scale;
    moveStick.style.transform = `translate(calc(-50% + ${limitedX}px), calc(-50% + ${limitedY}px))`;
    player.touchMove.side = limitedX / maxDistance;
    player.touchMove.forward = -limitedY / maxDistance;
  };
  const resetMove = (event) => {
    if (event.pointerId !== movePointer) return;
    movePointer = null;
    player.touchMove.side = 0;
    player.touchMove.forward = 0;
    moveStick.style.transform = "translate(-50%, -50%)";
  };

  movePad.addEventListener("pointerdown", (event) => {
    if (!player.enabled || movePointer !== null) return;
    event.preventDefault();
    movePointer = event.pointerId;
    movePad.setPointerCapture(movePointer);
    updateMove(event);
  });
  movePad.addEventListener("pointermove", (event) => {
    if (event.pointerId === movePointer) updateMove(event);
  });
  movePad.addEventListener("pointerup", resetMove);
  movePad.addEventListener("pointercancel", resetMove);
  movePad.addEventListener("lostpointercapture", resetMove);

  lookPad.addEventListener("pointerdown", (event) => {
    if (!player.enabled || lookPointer !== null) return;
    event.preventDefault();
    lookPointer = event.pointerId;
    lastLook = { x: event.clientX, y: event.clientY };
    lookPad.setPointerCapture(lookPointer);
  });
  lookPad.addEventListener("pointermove", (event) => {
    if (event.pointerId !== lookPointer || !lastLook) return;
    player.rotate(event.clientX - lastLook.x, event.clientY - lastLook.y, 0.004);
    lastLook = { x: event.clientX, y: event.clientY };
  });
  const resetLook = (event) => {
    if (event.pointerId !== lookPointer) return;
    lookPointer = null;
    lastLook = null;
  };
  lookPad.addEventListener("pointerup", resetLook);
  lookPad.addEventListener("pointercancel", resetLook);
  lookPad.addEventListener("lostpointercapture", resetLook);

  const bindTap = (selector, action) => {
    document.querySelector(selector).addEventListener("pointerdown", (event) => {
      event.preventDefault();
      if (player.enabled) action();
    });
  };
  const bindHold = (selector, start, stop) => {
    const button = document.querySelector(selector);
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      if (!player.enabled) return;
      button.setPointerCapture(event.pointerId);
      start();
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      button.addEventListener(type, stop);
    }
  };
  bindTap("#touch-break", () => performBlockAction(0));
  bindTap("#touch-place", () => performBlockAction(2));
  bindHold("#touch-jump", () => { player.touchJump = true; }, () => { player.touchJump = false; });
  bindHold("#touch-sprint", () => { player.touchSprint = true; }, () => { player.touchSprint = false; });
  bindTap("#touch-menu", () => {
    player.enabled = false;
    player.resetTouchInput();
    movePointer = null;
    lookPointer = null;
    lastLook = null;
    moveStick.style.transform = "translate(-50%, -50%)";
    ui.setPaused(true);
    ui.setStatus("Paused");
  });
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function updateTarget() {
  camera.updateMatrixWorld();
  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  raycaster.set(camera.position, direction);
  let previous = null;
  let target = null;
  const position = camera.position.clone();
  const step = direction.clone().multiplyScalar(0.04);
  for (let distance = 0; distance <= raycaster.far; distance += 0.04) {
    position.add(step);
    const voxel = [Math.floor(position.x), Math.floor(position.y), Math.floor(position.z)];
    if (previous && voxel.every((value, i) => value === previous[i])) continue;
    const id = world.getBlock(...voxel);
    if (id !== BLOCK.AIR && id !== BLOCK.WATER) {
      target = { position: voxel, previous };
      break;
    }
    previous = voxel;
  }
  selectedTarget = target;
  outline.visible = Boolean(target);
  if (target) outline.position.set(target.position[0] + 0.5, target.position[1] + 0.5, target.position[2] + 0.5);
}

function updateSky(delta) {
  skyClock += delta;
  if (settings.timeMode === "day") dayTime = 0.25;
  else if (settings.timeMode === "night") dayTime = 0.75;
  else dayTime = (dayTime + delta / 240) % 1;
  const angle = dayTime * Math.PI * 2;
  const daylight = Math.max(0, Math.sin(angle));
  const skyDay = new THREE.Color("#83c7ed");
  const skyNight = new THREE.Color("#101a36");
  const sky = skyNight.clone().lerp(skyDay, Math.max(0.08, daylight));
  scene.background.copy(sky);
  scene.fog.color.copy(sky);
  scene.fog.near = 28;
  scene.fog.far = settings.renderDistance * 16 + 28;
  ambient.intensity = 0.28 + daylight * 1.05;
  sunLight.intensity = 0.12 + daylight * 1.25;
  const orbit = new THREE.Vector3(Math.cos(angle) * 60, Math.sin(angle) * 60, 25);
  const moonOrbit = orbit.clone().negate();
  if (daylight > 0.02) moonOrbit.y = Math.max(15, Math.abs(orbit.y) * 0.55 + 12);
  sunLight.position.copy(player.position).addScaledVector(orbit, 1.5);
  sunLight.target.position.copy(player.position);
  skyDome.position.copy(camera.position);
  updateSkyShader(skyMaterial, orbit, moonOrbit, daylight, settings.shaders, skyClock);
}

function frame(now) {
  requestAnimationFrame(frame);
  const delta = Math.min((now - previousTime) / 1000, 0.05);
  previousTime = now;
  if (player.enabled) {
    player.update(delta);
    updateTarget();
  }
  world.lastPlayerPosition = player.position;
  world.update(player.position, now);
  updateSky(delta);
  updateWater(world.waterMaterial, now / 1000, settings.shaders);
  renderer.render(scene, camera);

  fpsElapsed += delta;
  fpsFrames++;
  if (fpsElapsed >= 0.5) {
    ui.setFPS(Math.round(fpsFrames / fpsElapsed));
    fpsElapsed = 0;
    fpsFrames = 0;
  }
  if (now - lastAutosave > 15000) {
    lastAutosave = now;
    world.save();
  }
}
requestAnimationFrame(frame);
