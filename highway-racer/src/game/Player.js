import * as THREE from 'three';
import { createCar, setCarShadows, PLAYER_MODELS, PLAYER_COLORS } from './CarFactory.js';
import { DRIVE_LIMIT, NITRO, SPEED } from './constants.js';

export class Player {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.headlights = [];
    this.headlightIntensity = 0;
    this.shadows = false;
    this.lightCount = 2;
    this.setLook('sedan', 'crimson');
    this.reset();
  }

  setLook(modelId, colorId) {
    this.model = PLAYER_MODELS.find((m) => m.id === modelId) || PLAYER_MODELS[0];
    this.color = PLAYER_COLORS.find((c) => c.id === colorId) || PLAYER_COLORS[0];
    if (this.car) this.root.remove(this.car);
    this.car = createCar(this.model.id, this.color.hex, this.color.accent, this.shadows);
    this.root.add(this.car);
    this.size = this.car.userData.size;
    this.buildHeadlights();
  }

  buildHeadlights() {
    for (const l of this.headlights) {
      l.parent.remove(l.target);
      l.parent.remove(l);
      l.dispose();
    }
    this.headlights = [];
    const offsets = this.lightCount === 1 ? [0] : [-0.6, 0.6];
    for (const x of offsets) {
      const light = new THREE.SpotLight(0xfff1d0, 0, 110, 0.45, 0.5, 1);
      light.position.set(x, 0.8, -this.size.length / 2);
      light.target.position.set(x * 1.5, 0, -40);
      this.car.add(light, light.target);
      this.headlights.push(light);
    }
  }

  applyQuality(q) {
    this.shadows = q.shadows;
    setCarShadows(this.car, q.shadows);
    if (this.lightCount !== q.headlights) {
      this.lightCount = q.headlights;
      this.buildHeadlights();
    }
  }

  reset() {
    this.x = 0;
    this.lateral = 0;
    this.speed = SPEED.start;
    this.nitro = NITRO.max;
    this.nitroActive = false;
    this.throttle = 0;
    this.braking = 0;
    this.crashed = false;
    this.spin = 0;
    this.spinRate = 0;
    this.pitch = 0;
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.car.rotation.set(0, 0, 0);
    this.car.position.set(0, 0, 0);
  }

  cruiseSpeed(distance) {
    return Math.min(SPEED.cruiseMax, SPEED.start + distance * SPEED.rampPerMeter) * this.model.top;
  }

  update(dt, controls, distance) {
    if (this.crashed) {
      this.speed = Math.max(0, this.speed - 38 * dt);
      this.spin += this.spinRate * dt;
      this.spinRate *= 1 - Math.min(1, dt * 1.8);
      this.car.rotation.y = this.spin;
      this.x += this.lateral * dt;
      this.lateral *= 1 - Math.min(1, dt * 2.5);
      this.x = Math.max(-DRIVE_LIMIT - 0.6, Math.min(DRIVE_LIMIT + 0.6, this.x));
      this.root.position.x = this.x;
      return;
    }

    const cruise = this.cruiseSpeed(distance);
    const wantsNitro = controls.nitro && (this.nitroActive ? this.nitro > 0 : this.nitro > NITRO.minToStart);
    this.nitroActive = wantsNitro;
    this.throttle = controls.throttle;
    this.braking = controls.brake;

    let target = cruise;
    let rate = SPEED.drift;
    if (this.nitroActive) {
      target = cruise * SPEED.nitroFactor;
      rate = SPEED.accel * 1.8;
      this.nitro = Math.max(0, this.nitro - (NITRO.drain / this.model.nitro) * dt);
    } else {
      this.nitro = Math.min(NITRO.max, this.nitro + NITRO.recharge * this.model.nitro * dt);
      if (controls.brake > 0.05) {
        target = SPEED.min;
        rate = SPEED.brake * controls.brake;
      } else if (controls.throttle > 0.05) {
        target = cruise * (1 + (SPEED.boostFactor - 1) * controls.throttle);
        rate = SPEED.accel * controls.throttle;
      }
    }
    const diff = target - this.speed;
    const step = (diff > 0 ? rate : Math.max(rate, SPEED.drift * 1.5)) * dt;
    this.speed += Math.max(-step, Math.min(step, diff));

    const maxLateral = (8 + this.speed * 0.06) * this.model.handling;
    let desired;
    if (controls.steerTarget !== null && controls.steerTarget !== undefined) {
      const tx = controls.steerTarget * DRIVE_LIMIT;
      desired = Math.max(-maxLateral, Math.min(maxLateral, (tx - this.x) * 4.5));
    } else {
      desired = controls.steer * maxLateral;
    }
    const response = 1 - Math.exp(-dt * 9 * this.model.handling);
    this.lateral += (desired - this.lateral) * response;
    this.x += this.lateral * dt;
    if (this.x > DRIVE_LIMIT || this.x < -DRIVE_LIMIT) {
      this.x = Math.sign(this.x) * DRIVE_LIMIT;
      this.lateral *= -0.2;
      this.speed = Math.max(SPEED.min, this.speed - 6 * dt);
      this.scraping = true;
    } else {
      this.scraping = false;
    }

    const pitchTarget = (controls.brake > 0.05 ? 0.025 : 0) - (this.nitroActive ? 0.03 : controls.throttle * 0.012);
    this.pitch += (pitchTarget - this.pitch) * Math.min(1, dt * 6);
    this.root.position.x = this.x;
    this.car.rotation.set(this.pitch, -this.lateral * 0.018, this.lateral * 0.01);
  }

  crash(impactSide) {
    if (this.crashed) return;
    this.crashed = true;
    this.nitroActive = false;
    this.spinRate = (impactSide || (Math.random() < 0.5 ? -1 : 1)) * (3 + Math.random() * 3);
    this.lateral = (impactSide || 0) * 6;
  }

  setHeadlights(level) {
    this.headlightIntensity = level;
    for (const l of this.headlights) {
      l.intensity = level * (this.headlights.length === 1 ? 600 : 360);
      l.visible = level > 0.01;
    }
  }
}
