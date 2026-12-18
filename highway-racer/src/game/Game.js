import * as THREE from 'three';
import { World } from './World.js';
import { Player } from './Player.js';
import { Traffic } from './Traffic.js';
import { Coins } from './Coins.js';
import { Autopilot } from './Autopilot.js';
import { Effects } from './Effects.js';
import { QUALITY, NEAR_MISS, SPEED } from './constants.js';
import { store } from './Storage.js';

const MAX_STEP = 1 / 60;
const camTarget = new THREE.Vector3();
const camLook = new THREE.Vector3();

export class Game {
  constructor(canvas, input) {
    this.canvas = canvas;
    this.input = input;
    this.listeners = new Map();
    this.audio = null;
    this.state = 'menu';
    this.autopilot = false;
    this.demoResetTimer = 0;
    this.crashTimer = 0;
    this.garageAngle = 0;
    this.time = 0;

    const quality = QUALITY[store.settings.quality] || QUALITY.medium;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.world = new World(this.renderer);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1400);
    this.camera.position.set(0, 3.4, 8.5);
    this.world.scene.add(this.camera);
    this.player = new Player(this.world.scene);
    this.player.setLook(store.data.selected.model, store.data.selected.color);
    this.traffic = new Traffic(this.world.scene);
    this.coins = new Coins(this.world.scene);
    this.pilot = new Autopilot();
    this.effects = new Effects(this.camera);
    this.applyQuality(store.settings.quality);

    this.run = this.freshRun();
    this.resetWorld(true);

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.last = performance.now();
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  on(name, fn) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(fn);
  }

  emit(name, payload) {
    const set = this.listeners.get(name);
    if (set) for (const fn of set) fn(payload);
  }

  freshRun() {
    return { distance: 0, distanceScore: 0, bonus: 0, score: 0, combo: 0, comboTimer: 0, coins: 0, nearMisses: 0, bestCombo: 0, topSpeed: 0, autopilotUsed: false };
  }

  applyQuality(level) {
    const q = QUALITY[level] || QUALITY.medium;
    this.quality = q;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    this.renderer.shadowMap.enabled = q.shadows;
    this.world.applyQuality(q);
    this.player.applyQuality(q);
    this.traffic.applyQuality(q);
    this.world.scene.traverse((o) => {
      if (o.material && o.isMesh) o.material.needsUpdate = true;
    });
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.baseFov = w / h < 0.8 ? 78 : 62;
    this.camera.updateProjectionMatrix();
  }

  resetWorld(populate) {
    this.player.reset();
    this.traffic.clear();
    this.coins.clear(0);
    this.coins.sync();
    this.pilot.reset(0);
    if (populate) this.traffic.populate(0);
  }

  setState(state) {
    const prev = this.state;
    this.state = state;
    this.emit('state', { state, prev });
  }

  startRun() {
    this.run = this.freshRun();
    this.autopilot = false;
    this.resetWorld(false);
    this.traffic.populate(0);
    this.emit('autopilot', false);
    this.setState('playing');
  }

  toMenu() {
    this.run = this.freshRun();
    this.resetWorld(true);
    this.setState('menu');
  }

  openGarage() {
    this.traffic.clear();
    this.coins.clear(0);
    this.coins.sync();
    this.player.reset();
    this.garageAngle = 0.6;
    this.setState('garage');
  }

  closeGarage() {
    this.toMenu();
  }

  pause() {
    if (this.state !== 'playing') return false;
    this.setState('paused');
    return true;
  }

  resume() {
    if (this.state !== 'paused') return;
    this.last = performance.now();
    this.setState('playing');
  }

  togglePause() {
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused') this.resume();
  }

  toggleAutopilot() {
    if (this.state !== 'playing') return;
    this.autopilot = !this.autopilot;
    if (this.autopilot) {
      this.run.autopilotUsed = true;
      this.pilot.reset(this.player.x);
      this.run.combo = 0;
      this.run.comboTimer = 0;
    }
    this.emit('autopilot', this.autopilot);
  }

  setLook(model, color) {
    this.player.setLook(model, color);
    this.player.applyQuality(this.quality);
  }

  get score() {
    return Math.floor(this.run.distanceScore + this.run.bonus);
  }

  frame(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const controls = this.input.update(dt);
    const sim = this.state === 'paused' || this.state === 'gameover' ? 0 : dt;
    let remaining = sim;
    while (remaining > 1e-6) {
      const step = Math.min(MAX_STEP, remaining);
      this.step(step, controls);
      remaining -= step;
    }
    this.updateCamera(dt);
    this.updateAudio(dt, controls);
    this.renderer.render(this.world.scene, this.camera);
    this.emit('frame', dt);
  }

  step(dt, controls) {
    this.time += dt;
    const state = this.state;
    const run = this.run;
    const demo = state === 'menu';
    const garage = state === 'garage';
    const driving = state === 'playing' || demo;
    const player = this.player;

    if (driving || state === 'crashing') {
      let c = controls;
      if (demo || this.autopilot) c = this.pilot.update(dt, player, this.traffic, this.coins);
      const wasNitro = player.nitroActive;
      player.update(dt, state === 'crashing' ? { steer: 0, throttle: 0, brake: 0, nitro: false } : c, run.distance);
      if (!wasNitro && player.nitroActive) this.emit('nitro', true);
      if (wasNitro && !player.nitroActive) this.emit('nitro', false);
    } else if (garage) {
      player.speed += (14 - player.speed) * Math.min(1, dt * 2);
      player.x = 0;
      player.root.position.x = 0;
      player.car.rotation.set(0, 0, 0);
    }

    const speed = player.speed;
    run.distance += speed * dt;
    if (state === 'playing') {
      run.topSpeed = Math.max(run.topSpeed, speed);
      run.distanceScore += speed * dt * this.scoreRate;
    }

    if (!garage) {
      this.traffic.update(dt, speed, run.distance, player.crashed ? null : player);
      const collected = this.coins.update(dt, speed, run.distance, this.traffic, player.x, player.crashed ? 0 : 1.5);
      if (collected && state === 'playing') {
        run.coins += collected;
        run.bonus += collected * 10;
        this.emit('coin', { count: collected, total: run.coins });
      }
    }

    if (driving && !player.crashed) {
      const { hit, misses } = this.traffic.checkPlayer(player);
      if (hit) {
        player.crash(hit.side);
        hit.car.speed *= 0.6;
        this.effects.addTrauma(0.9);
        if (demo) {
          this.demoResetTimer = 1.6;
        } else {
          this.crashTimer = 1.4;
          this.setState('crashing');
          this.emit('crash', { speed });
        }
      } else if (state === 'playing') {
        for (const m of misses) this.registerNearMiss(m);
      }
    }

    if (state === 'playing' && run.comboTimer > 0) {
      run.comboTimer -= dt;
      if (run.comboTimer <= 0) {
        run.combo = 0;
        this.emit('combo', 0);
      }
    }

    if (demo && player.crashed) {
      this.demoResetTimer -= dt;
      if (this.demoResetTimer <= 0) {
        run.distance = 0;
        this.resetWorld(true);
      }
    }

    if (state === 'crashing') {
      this.crashTimer -= dt;
      if (this.crashTimer <= 0) this.finishRun();
    }

    if (player.scraping && state === 'playing') this.effects.addTrauma(dt * 0.6);
    this.effects.update(dt, speed, player.nitroActive, driving);
    this.world.update(dt, {
      distance: run.distance,
      speed,
      camera: this.camera,
      focusX: player.x,
      bass: this.audio ? this.audio.bass : 0,
    });
    player.setHeadlights(Math.min(1, this.world.night * 1.4 + this.world.rain * 0.6));
  }

  get scoreRate() {
    return this.autopilot ? 0.25 : 1;
  }

  registerNearMiss(miss) {
    const run = this.run;
    if (this.autopilot) return;
    run.combo = Math.min(NEAR_MISS.maxCombo, run.combo + 1);
    run.comboTimer = NEAR_MISS.comboWindow;
    run.nearMisses++;
    run.bestCombo = Math.max(run.bestCombo, run.combo);
    const closeness = 1 + Math.max(0, (NEAR_MISS.gap - miss.gap) / NEAR_MISS.gap);
    const points = Math.round(NEAR_MISS.basePoints * run.combo * closeness);
    run.bonus += points;
    this.effects.addTrauma(0.12);
    this.emit('nearmiss', { points, combo: run.combo, side: miss.side });
  }

  finishRun() {
    const run = this.run;
    const score = this.score;
    const previousBest = store.bestScore;
    store.data.coins += run.coins;
    store.data.stats.runs++;
    store.data.stats.totalDistance += Math.floor(run.distance);
    store.data.stats.bestCombo = Math.max(store.data.stats.bestCombo, run.bestCombo);
    let rank = -1;
    if (score > 0) {
      rank = store.addScore({
        score,
        distance: Math.floor(run.distance),
        coins: run.coins,
        combo: run.bestCombo,
        topSpeed: Math.round(run.topSpeed * 3.6),
        car: this.player.model.name,
        auto: run.autopilotUsed,
        date: Date.now(),
      });
    }
    store.save();
    this.setState('gameover');
    this.emit('gameover', { score, best: Math.max(previousBest, score), isBest: score > previousBest, rank, run });
  }

  updateCamera(dt) {
    const p = this.player;
    const speed = p.speed;
    const k = 1 - Math.exp(-dt * 6);
    if (this.state === 'garage') {
      this.garageAngle += dt * 0.35;
      const r = 7.2;
      camTarget.set(Math.sin(this.garageAngle) * r, 2.4, Math.cos(this.garageAngle) * r);
      camLook.set(0, 0.7, 0);
      this.camera.position.lerp(camTarget, k);
      this.camera.lookAt(camLook);
      this.camera.fov += (50 - this.camera.fov) * k;
      this.camera.updateProjectionMatrix();
      return;
    }
    const speedFactor = Math.min(1, Math.max(0, (speed - SPEED.start) / (SPEED.cruiseMax * SPEED.nitroFactor - SPEED.start)));
    if (this.state === 'menu') {
      const sway = Math.sin(this.time * 0.15);
      camTarget.set(p.x * 0.6 + sway * 4.5, 4.2 + Math.sin(this.time * 0.23) * 0.8, 9.5 - Math.abs(sway) * 1.5);
    } else {
      camTarget.set(p.x * 0.85, 3.3 - speedFactor * 0.4, 8.2 - speedFactor * 1.2);
    }
    this.camera.position.lerp(camTarget, k);
    this.camera.position.add(this.effects.offset);
    camLook.set(p.x * 0.9, 1.1, -14);
    this.camera.lookAt(camLook);
    this.camera.rotateZ(this.effects.roll - p.lateral * 0.004);
    const fovTarget = this.baseFov + speedFactor * 14 + (p.nitroActive ? 7 : 0);
    this.camera.fov += (fovTarget - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();
    this.camera.position.sub(this.effects.offset);
  }

  updateAudio(dt, controls) {
    if (!this.audio) return;
    const p = this.player;
    const active = this.state === 'playing' || this.state === 'crashing';
    const throttle = this.state === 'menu' || this.autopilot ? 0.4 : controls.throttle;
    this.audio.updateEngine(dt, {
      speed: p.speed,
      throttle: p.nitroActive ? 1 : throttle,
      level: active ? 1 : this.state === 'menu' ? 0.35 : this.state === 'garage' ? 0.5 : 0,
      crashed: p.crashed,
    });
  }
}
