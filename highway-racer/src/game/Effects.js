import * as THREE from 'three';

const LINE_COUNT = 90;

export class Effects {
  constructor(camera) {
    this.camera = camera;
    this.trauma = 0;
    this.time = 0;
    this.offset = new THREE.Vector3();
    this.roll = 0;

    const positions = new Float32Array(LINE_COUNT * 6);
    this.lines = Array.from({ length: LINE_COUNT }, () => this.spawnLine({}, true));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.material = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.speedLines = new THREE.LineSegments(geometry, this.material);
    this.speedLines.frustumCulled = false;
    this.speedLines.renderOrder = 10;
    camera.add(this.speedLines);
  }

  spawnLine(line, anywhere) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 1.6 + Math.random() * 3.2;
    line.x = Math.cos(angle) * radius * 1.4;
    line.y = Math.sin(angle) * radius * 0.85;
    line.z = anywhere ? -2 - Math.random() * 40 : -36 - Math.random() * 8;
    line.v = 0.7 + Math.random() * 0.6;
    return line;
  }

  addTrauma(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt, speed, nitro, enabled = true) {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.1);
    const speedShake = Math.max(0, (speed - 42) / 40) * 0.05 + (nitro ? 0.07 : 0);
    const amp = this.trauma * this.trauma * 0.9 + (enabled ? speedShake : 0);
    const t = this.time * 38;
    this.offset.set(
      (Math.sin(t * 1.13) + Math.sin(t * 2.71) * 0.5) * amp * 0.5,
      (Math.sin(t * 1.71 + 1.3) + Math.sin(t * 3.17) * 0.5) * amp * 0.35,
      0,
    );
    this.roll = Math.sin(t * 0.9 + 2.1) * amp * 0.04;

    const intensity = enabled ? Math.min(1, Math.max(0, (speed - 38) / 30) + (nitro ? 0.45 : 0)) : 0;
    this.material.opacity += (intensity * 0.55 - this.material.opacity) * Math.min(1, dt * 5);
    this.speedLines.visible = this.material.opacity > 0.01;
    if (!this.speedLines.visible) return;

    const pos = this.speedLines.geometry.attributes.position.array;
    const travel = speed * dt * 1.4;
    const len = 0.8 + speed * 0.05 + (nitro ? 2 : 0);
    for (let i = 0; i < LINE_COUNT; i++) {
      const l = this.lines[i];
      l.z += travel * l.v;
      if (l.z > -1.5) this.spawnLine(l, false);
      const j = i * 6;
      pos[j] = l.x;
      pos[j + 1] = l.y;
      pos[j + 2] = l.z;
      pos[j + 3] = l.x;
      pos[j + 4] = l.y;
      pos[j + 5] = l.z - len;
    }
    this.speedLines.geometry.attributes.position.needsUpdate = true;
  }
}
