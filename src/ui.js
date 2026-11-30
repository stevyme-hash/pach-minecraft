import { BLOCK_NAMES, HOTBAR_BLOCKS } from "./chunk.js";

export class GameUI {
  constructor() {
    this.menu = document.querySelector("#menu");
    this.panel = document.querySelector(".panel");
    this.seedInput = document.querySelector("#seed-input");
    this.playButton = document.querySelector("#play-button");
    this.newWorldButton = document.querySelector("#new-world-button");
    this.saveButton = document.querySelector("#save-button");
    this.settingsButton = document.querySelector("#settings-button");
    this.settings = document.querySelector("#settings");
    this.closeSettingsButton = document.querySelector("#close-settings-button");
    this.distanceInput = document.querySelector("#distance-input");
    this.scaleInput = document.querySelector("#scale-input");
    this.timeModeInput = document.querySelector("#time-mode-input");
    this.shadowsInput = document.querySelector("#shadows-input");
    this.shadersInput = document.querySelector("#shaders-input");
    this.status = document.querySelector("#menu-status");
    this.fps = document.querySelector("#fps");
    this.selectedName = document.querySelector("#selected-name");
    this.hotbar = document.querySelector("#hotbar");
    this.touchControls = document.querySelector("#touch-controls");
    this.isTouchDevice = navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches;
    this.onStart = () => {};
    this.onNewWorld = () => {};
    this.onSave = () => {};
    this.onSettings = () => {};
    this.onResume = () => {};
    this.paused = true;
    this.hasPlayed = false;
    this.selectedSlot = 0;
    this.makeHotbar();
    this.readSettings();

    this.playButton.addEventListener("click", () => this.onStart(this.seedInput.value.trim() || "pocket-world"));
    this.newWorldButton.addEventListener("click", () => this.onNewWorld(this.seedInput.value.trim() || randomSeed()));
    this.saveButton.addEventListener("click", () => this.onSave());
    this.settingsButton.addEventListener("click", () => this.toggleSettings(true));
    this.closeSettingsButton.addEventListener("click", () => this.toggleSettings(false));
    for (const input of [this.distanceInput, this.scaleInput, this.timeModeInput, this.shadowsInput, this.shadersInput]) {
      input.addEventListener("input", () => this.updateSettings());
      input.addEventListener("change", () => this.updateSettings());
    }
    window.addEventListener("keydown", (event) => {
      if (event.code.startsWith("Digit")) {
        const slot = Number(event.code.slice(5)) - 1;
        if (slot >= 0 && slot < HOTBAR_BLOCKS.length) this.select(slot);
      }
    });
    this.hotbar.addEventListener("wheel", (event) => {
      event.preventDefault();
      this.select((this.selectedSlot + (event.deltaY > 0 ? 1 : HOTBAR_BLOCKS.length - 1)) % HOTBAR_BLOCKS.length);
    }, { passive: false });
  }

  makeHotbar() {
    this.hotbar.replaceChildren();
    HOTBAR_BLOCKS.forEach((id, index) => {
      const slot = document.createElement("div");
      slot.className = "slot";
      slot.innerHTML = `<span class="slot-number">${index + 1}</span><span class="swatch swatch-${id}"></span>`;
      slot.title = BLOCK_NAMES[id];
      slot.addEventListener("click", () => this.select(index));
      this.hotbar.append(slot);
    });
    this.select(0);
  }

  select(index) {
    this.selectedSlot = index;
    [...this.hotbar.children].forEach((slot, i) => slot.classList.toggle("selected", i === index));
    this.selectedName.textContent = BLOCK_NAMES[HOTBAR_BLOCKS[index]];
  }

  selectedBlock() {
    return HOTBAR_BLOCKS[this.selectedSlot];
  }

  setPaused(paused) {
    this.paused = paused;
    this.menu.classList.toggle("hidden", !paused);
    this.touchControls.classList.toggle("hidden", paused || !this.isTouchDevice);
    if (paused) this.playButton.textContent = this.hasPlayed ? "Resume" : "Click to play";
    else this.hasPlayed = true;
    if (!paused) this.settings.classList.add("hidden");
  }

  toggleSettings(show) {
    this.settings.classList.toggle("hidden", !show);
  }

  setStatus(message) {
    this.status.textContent = message || "";
  }

  setFPS(value) {
    this.fps.textContent = `${value} FPS`;
  }

  readSettings() {
    let settings = {};
    try {
      settings = JSON.parse(localStorage.getItem("pocketcraft-settings") || "{}");
    } catch (error) {
      console.warn("Could not read settings:", error);
    }
    this.distanceInput.value = String(settings.renderDistance || 4);
    this.scaleInput.value = String(settings.resolutionScale || 100);
    this.timeModeInput.value = ["cycle", "day", "night"].includes(settings.timeMode) ? settings.timeMode : "cycle";
    this.shadowsInput.checked = Boolean(settings.shadows);
    this.shadersInput.checked = settings.shaders !== false;
    this.updateSettings(false);
  }

  updateSettings(persist = true) {
    const settings = {
      renderDistance: Number(this.distanceInput.value),
      resolutionScale: Number(this.scaleInput.value),
      timeMode: this.timeModeInput.value,
      shadows: this.shadowsInput.checked,
      shaders: this.shadersInput.checked
    };
    document.querySelector("#distance-value").textContent = `${settings.renderDistance} chunks`;
    document.querySelector("#scale-value").textContent = `${settings.resolutionScale}%`;
    if (persist) localStorage.setItem("pocketcraft-settings", JSON.stringify(settings));
    this.onSettings(settings);
    return settings;
  }

  settingsValue() {
    return this.updateSettings(false);
  }
}

function randomSeed() {
  return `world-${Math.random().toString(36).slice(2, 9)}`;
}
