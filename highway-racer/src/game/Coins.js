import * as THREE from 'three';
import { LANES, VIEW_AHEAD, VIEW_BEHIND } from './constants.js';

const POOL_SIZE = 48;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const matrix = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler();
const pos = new THREE.Vector3();
const scale = new THREE.Vector3(1, 1, 1);

export class Coins {
  constructor(scene) {
    const geometry = new THREE.CylinderGeometry(0.55, 0.55, 0.12, 20);
    geometry.rotateX(Math.PI / 2);
    this.material = new THREE.MeshStandardMaterial({ color: 0xffc928, emissive: 0xb37400, emissiveIntensity: 0.6, metalness: 0.8, roughness: 0.25 });
    this.mesh = new THREE.InstancedMesh(geometry, this.material, POOL_SIZE);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.items = Array.from({ length: POOL_SIZE }, () => ({ active: false, x: 0, z: 0, spin: 0 }));
    for (let i = 0; i < POOL_SIZE; i++) this.mesh.setMatrixAt(i, HIDDEN);
    this.nextPatternAt = 0;
    this.time = 0;
  }

  clear(distance = 0) {
    for (const it of this.items) it.active = false;
    this.nextPatternAt = distance + 120;
  }

  free() {
    return this.items.filter((it) => !it.active);
  }

  spawnPattern(traffic) {
    const free = this.free();
    if (free.length < 8) return;
    const kind = Math.random();
    const count = 5 + Math.floor(Math.random() * 4);
    let lane = Math.floor(Math.random() * LANES.length);
    const startZ = -VIEW_AHEAD + 20;
    for (let i = 0; i < count; i++) {
      const z = startZ - i * 7;
      let x = LANES[lane];
      if (kind > 0.66) {
        const t = i / (count - 1);
        const from = LANES[lane];
        const to = LANES[Math.min(LANES.length - 1, Math.max(0, lane + (lane < 2 ? 1 : -1)))];
        x = from + (to - from) * t;
      } else if (kind > 0.4 && i === Math.floor(count / 2)) {
        lane = Math.min(LANES.length - 1, Math.max(0, lane + (Math.random() < 0.5 ? -1 : 1)));
        x = LANES[lane];
      }
      if (traffic && traffic.active.some((c) => Math.abs(c.x - x) < 2 && Math.abs(c.z - z) < c.length / 2 + 2)) continue;
      const it = free[i];
      it.active = true;
      it.x = x;
      it.z = z;
      it.spin = i * 0.4;
    }
  }

  update(dt, playerSpeed, distance, traffic, playerX, collectRadius = 1.5) {
    this.time += dt;
    if (distance >= this.nextPatternAt) {
      this.spawnPattern(traffic);
      this.nextPatternAt = distance + 90 + Math.random() * 110;
    }
    let collected = 0;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (!it.active) continue;
      it.z += playerSpeed * dt;
      it.spin += dt * 4;
      if (Math.abs(it.x - playerX) < collectRadius && Math.abs(it.z) < 2.4) {
        it.active = false;
        collected++;
      } else if (it.z > VIEW_BEHIND) {
        it.active = false;
      }
      if (!it.active) {
        this.mesh.setMatrixAt(i, HIDDEN);
        continue;
      }
      euler.set(0, it.spin, 0);
      quat.setFromEuler(euler);
      pos.set(it.x, 1.0 + Math.sin(it.spin * 0.8) * 0.12, it.z);
      matrix.compose(pos, quat, scale);
      this.mesh.setMatrixAt(i, matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    return collected;
  }

  sync() {
    for (let i = 0; i < this.items.length; i++) if (!this.items[i].active) this.mesh.setMatrixAt(i, HIDDEN);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
