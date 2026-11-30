import * as THREE from "three";
import { BLOCK } from "./chunk.js";

const PLAYER_RADIUS = 0.3;
const PLAYER_HEIGHT = 1.8;

export class Player {
  constructor(camera, world, startPosition) {
    this.camera = camera;
    this.world = world;
    this.position = startPosition.clone();
    this.velocity = new THREE.Vector3();
    this.keys = new Set();
    this.touchMove = { forward: 0, side: 0 };
    this.touchJump = false;
    this.touchSprint = false;
    this.yaw = 0;
    this.pitch = 0;
    this.grounded = false;
    this.enabled = false;
    this.mouseLookFallback = false;
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");

    this.onKeyDown = (event) => {
      this.keys.add(event.code);
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
    };
    this.onKeyUp = (event) => this.keys.delete(event.code);
    this.onMouseMove = (event) => {
      if (!this.enabled || (!this.mouseLookFallback && !document.pointerLockElement)) return;
      this.rotate(event.movementX, event.movementY);
    };
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    document.addEventListener("mousemove", this.onMouseMove);
    this.syncCamera();
  }

  rotate(deltaX, deltaY, sensitivity = 0.0022) {
    this.yaw -= deltaX * sensitivity;
    this.pitch -= deltaY * sensitivity;
    this.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.pitch));
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }

  resetTouchInput() {
    this.touchMove.forward = 0;
    this.touchMove.side = 0;
    this.touchJump = false;
    this.touchSprint = false;
  }

  update(delta) {
    const dt = Math.min(delta, 0.05);
    const forwardInput = Number(this.keys.has("KeyW")) - Number(this.keys.has("KeyS")) + this.touchMove.forward;
    const sideInput = Number(this.keys.has("KeyD")) - Number(this.keys.has("KeyA")) + this.touchMove.side;
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const movement = forward.multiplyScalar(forwardInput).add(side.multiplyScalar(sideInput));
    if (movement.lengthSq() > 0) movement.normalize();
    const speed = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.touchSprint ? 8.5 : 5.2;
    this.position.x += movement.x * speed * dt;
    if (this.collides()) this.position.x -= movement.x * speed * dt;
    this.position.z += movement.z * speed * dt;
    if (this.collides()) this.position.z -= movement.z * speed * dt;

    if ((this.keys.has("Space") || this.touchJump) && this.grounded) {
      this.velocity.y = 8.2;
      this.grounded = false;
    }
    this.velocity.y -= 24 * dt;
    const moveY = this.velocity.y * dt;
    this.position.y += moveY;
    if (this.collides()) {
      this.position.y -= moveY;
      if (this.velocity.y < 0) this.grounded = true;
      this.velocity.y = 0;
    } else {
      this.grounded = false;
    }
    if (this.position.y < -10) {
      this.position.y = 45;
      this.velocity.y = 0;
    }
    this.syncCamera();
  }

  collides() {
    const minX = Math.floor(this.position.x - PLAYER_RADIUS);
    const maxX = Math.floor(this.position.x + PLAYER_RADIUS);
    const minY = Math.floor(this.position.y);
    const maxY = Math.floor(this.position.y + PLAYER_HEIGHT - 0.001);
    const minZ = Math.floor(this.position.z - PLAYER_RADIUS);
    const maxZ = Math.floor(this.position.z + PLAYER_RADIUS);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          const id = this.world.getBlock(x, y, z);
          if (id !== BLOCK.AIR && id !== BLOCK.WATER) return true;
        }
      }
    }
    return false;
  }

  syncCamera() {
    this.camera.position.set(this.position.x, this.position.y + 1.62, this.position.z);
  }

  dispose() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    document.removeEventListener("mousemove", this.onMouseMove);
  }
}
