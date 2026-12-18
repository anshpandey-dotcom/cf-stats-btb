import { EngineSound } from './EngineSound.js';
import { Sfx } from './Sfx.js';

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.ready = false;
    this.bass = 0;
    this.listeners = new Set();
    this.peak = 0.2;
    this.unlockHandler = () => this.unlock();
    for (const type of ['pointerdown', 'keydown', 'touchend', 'click']) {
      window.addEventListener(type, this.unlockHandler, { capture: true, passive: true });
    }
  }

  onReady(fn) {
    if (this.ready) fn(this);
    else this.listeners.add(fn);
  }

  unlock() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!this.ctx) {
      try {
        this.ctx = new Ctx({ latencyHint: 'interactive' });
      } catch {
        return;
      }
      this.build();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => this.markReady(), () => {});
    } else {
      this.markReady();
    }
  }

  markReady() {
    if (this.ready || this.ctx.state !== 'running') return;
    this.ready = true;
    for (const type of ['pointerdown', 'keydown', 'touchend', 'click']) {
      window.removeEventListener(type, this.unlockHandler, { capture: true });
    }
    for (const fn of this.listeners) fn(this);
    this.listeners.clear();
  }

  build() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -6;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = 8;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.2;
    this.master.connect(this.limiter).connect(ctx.destination);

    this.musicIn = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.55;
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    this.musicBus = ctx.createGain();
    this.musicIn.connect(this.analyser);
    this.musicIn.connect(this.musicBus).connect(this.master);

    this.engineBus = ctx.createGain();
    this.engineBus.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);

    this.noise = this.makeNoise(2);
    this.engine = new EngineSound(ctx, this.engineBus, this.noise);
    this.sfx = new Sfx(ctx, this.sfxBus, this.noise);
    this.applyVolumes();
  }

  makeNoise(seconds) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  applyVolumes() {
    if (!this.ctx) return;
    const v = this.settings.volume;
    const t = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : v.master;
    this.master.gain.setTargetAtTime(master, t, 0.03);
    this.musicBus.gain.setTargetAtTime(v.music * v.music, t, 0.03);
    this.engineBus.gain.setTargetAtTime(v.engine * v.engine * 0.9, t, 0.03);
    this.sfxBus.gain.setTargetAtTime(v.effects * v.effects, t, 0.03);
  }

  toggleMute() {
    this.settings.muted = !this.settings.muted;
    this.applyVolumes();
    return this.settings.muted;
  }

  updateEngine(dt, params) {
    if (this.ready) this.engine.update(dt, params);
  }

  play(name, ...args) {
    if (this.ready && this.sfx[name]) this.sfx[name](...args);
  }

  update(dt) {
    if (!this.ready) {
      this.bass = Math.max(0, this.bass - dt * 2);
      return;
    }
    this.analyser.getByteFrequencyData(this.freq);
    let sum = 0;
    for (let i = 1; i <= 6; i++) sum += this.freq[i];
    const level = sum / (6 * 255);
    this.peak = Math.max(level, this.peak - dt * 0.05, 0.12);
    const norm = Math.max(0, Math.min(1, (level - this.peak * 0.55) / (this.peak * 0.45)));
    const target = norm * norm;
    this.bass = target > this.bass ? target : Math.max(target, this.bass - dt * 2.8);
  }
}
