const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

class Kit {
  constructor(ctx, out, noise) {
    this.ctx = ctx;
    this.out = out;
    this.noiseBuffer = noise;

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.2, 2.6);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.35;
    this.reverbSend.connect(this.reverb).connect(out);

    this.delay = ctx.createDelay(1.5);
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.35;
    this.delayTone = ctx.createBiquadFilter();
    this.delayTone.type = 'lowpass';
    this.delayTone.frequency.value = 2800;
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 0.3;
    this.delaySend.connect(this.delay);
    this.delay.connect(this.delayTone).connect(this.delayFeedback).connect(this.delay);
    this.delayTone.connect(out);

    this.drive = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      curve[i] = ((3 + 18) * x * 20 * (Math.PI / 180)) / (Math.PI + 18 * Math.abs(x));
    }
    this.drive.curve = curve;
    this.drive.oversample = '2x';
    this.driveTone = ctx.createBiquadFilter();
    this.driveTone.type = 'lowpass';
    this.driveTone.frequency.value = 2600;
    this.driveOut = ctx.createGain();
    this.driveOut.gain.value = 0.22;
    this.drive.connect(this.driveTone).connect(this.driveOut).connect(out);
  }

  impulse(seconds, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = this.ctx.createBuffer(2, length, rate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
    return buffer;
  }

  setDelayTime(seconds) {
    this.delay.delayTime.value = seconds;
  }

  env(t, peak, attack, release, dest = this.out) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
    g.connect(dest);
    return g;
  }

  osc(t, type, freq, duration, dest, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = detune;
    o.connect(dest);
    o.start(t);
    o.stop(t + duration + 0.05);
    return o;
  }

  noise(t, duration, dest) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.connect(dest);
    src.start(t, Math.random() * 0.8, duration);
    return src;
  }

  filter(type, freq, q = 0.7, dest) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    if (dest) f.connect(dest);
    return f;
  }

  kick(t, vol = 1, punch = 1) {
    const g = this.env(t, vol, 0.002, 0.38);
    const o = this.osc(t, 'sine', 160 * punch, 0.4, g);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    const click = this.env(t, vol * 0.25, 0.001, 0.02);
    this.noise(t, 0.03, this.filter('highpass', 3000, 0.7, click));
  }

  snare(t, vol = 1, verb = 0.5) {
    const g = this.env(t, vol * 0.7, 0.002, 0.2);
    const f = this.filter('highpass', 1400, 0.8, g);
    this.noise(t, 0.25, f);
    const send = this.env(t, vol * verb, 0.002, 0.25, this.reverbSend);
    this.noise(t, 0.25, this.filter('bandpass', 2000, 0.8, send));
    const body = this.env(t, vol * 0.35, 0.002, 0.09);
    this.osc(t, 'triangle', 190, 0.1, body).frequency.exponentialRampToValueAtTime(140, t + 0.08);
  }

  clap(t, vol = 1) {
    const f = this.filter('bandpass', 1500, 1.2);
    f.connect(this.out);
    f.connect(this.reverbSend);
    for (let i = 0; i < 3; i++) {
      const g = this.env(t + i * 0.012, vol * 0.5, 0.001, i === 2 ? 0.16 : 0.01, f);
      this.noise(t + i * 0.012, 0.18, g);
    }
  }

  hat(t, vol = 0.3, open = false) {
    const g = this.env(t, vol, 0.001, open ? 0.22 : 0.045);
    this.noise(t, open ? 0.3 : 0.08, this.filter('highpass', 7500, 0.9, g));
  }

  crash(t, vol = 0.35) {
    const g = this.env(t, vol, 0.002, 1.6);
    this.noise(t, 1.7, this.filter('highpass', 5000, 0.5, g));
  }

  crackle(t, duration) {
    const g = this.ctx.createGain();
    g.gain.value = 0.03;
    g.connect(this.out);
    this.noise(t, duration, this.filter('bandpass', 3000, 0.4, g));
  }

  bass(t, note, duration, { type = 'sawtooth', vol = 0.5, cutoff = 500, env = 1200 } = {}) {
    const g = this.env(t, vol, 0.005, duration);
    const f = this.filter('lowpass', cutoff, 6, g);
    f.frequency.setValueAtTime(cutoff + env, t);
    f.frequency.exponentialRampToValueAtTime(cutoff, t + duration * 0.8);
    this.osc(t, type, midi(note), duration, f);
    this.osc(t, 'sine', midi(note - 12), duration, g);
  }

  pad(t, notes, duration, { vol = 0.08, cutoff = 1400, attack = 0.4 } = {}) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, t + duration - 0.15);
    g.gain.linearRampToValueAtTime(0.0001, t + duration + 0.3);
    const f = this.filter('lowpass', cutoff, 0.7, g);
    g.connect(this.out);
    g.connect(this.reverbSend);
    for (const n of notes) {
      this.osc(t, 'sawtooth', midi(n), duration + 0.3, f, -8);
      this.osc(t, 'sawtooth', midi(n), duration + 0.3, f, 8);
    }
  }

  keys(t, notes, duration, vol = 0.09) {
    for (const n of notes) {
      const g = this.env(t, vol, 0.008, duration);
      g.connect(this.reverbSend);
      this.osc(t, 'sine', midi(n), duration, g);
      const h = this.env(t, vol * 0.3, 0.004, duration * 0.4);
      this.osc(t, 'triangle', midi(n + 12), duration, h);
    }
  }

  pluck(t, note, duration, { vol = 0.12, type = 'square', delay = true, cutoff = 2400 } = {}) {
    const g = this.env(t, vol, 0.003, duration);
    if (delay) g.connect(this.delaySend);
    const f = this.filter('lowpass', cutoff, 2, g);
    this.osc(t, type, midi(note), duration, f);
  }

  lead(t, note, duration, vol = 0.1) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.setValueAtTime(vol, t + duration * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    g.connect(this.out);
    g.connect(this.delaySend);
    const o = this.osc(t, 'sawtooth', midi(note), duration, this.filter('lowpass', 3000, 1, g));
    const lfo = this.ctx.createOscillator();
    const depth = this.ctx.createGain();
    lfo.frequency.value = 5.5;
    depth.gain.value = 12;
    lfo.connect(depth).connect(o.detune);
    lfo.start(t);
    lfo.stop(t + duration + 0.05);
  }

  power(t, root, duration, vol = 0.5) {
    const g = this.env(t, vol, 0.004, duration, this.drive);
    for (const n of [root, root + 7, root + 12]) {
      this.osc(t, 'sawtooth', midi(n), duration, g, -6);
      this.osc(t, 'sawtooth', midi(n), duration, g, 6);
    }
  }
}

const CHILL = {
  name: 'Chill FM · Late Night Lo-Fi',
  short: 'Chill FM',
  bpm: 82,
  swing: 0.14,
  setup(kit) {
    kit.reverbSend.gain.value = 0.45;
  },
  chords: [
    [53, 57, 60, 64, 67],
    [52, 55, 59, 62],
    [50, 53, 57, 60, 64],
    [48, 52, 55, 59, 62],
  ],
  roots: [41, 40, 38, 36],
  melody: [72, null, 69, null, 67, null, null, 64, null, null, 67, null, 69, null, null, null, 71, null, 67, null, 64, null, null, null, 62, null, 64, null, 67, null, null, null],
  step(kit, s, bar, t, len) {
    const chord = this.chords[bar % 4];
    if (s === 0) {
      kit.keys(t, chord, len * 10, 0.07);
      kit.crackle(t, len * 16);
    }
    if (s === 10 && bar % 2 === 1) kit.keys(t, chord.slice(1), len * 5, 0.05);
    if (s === 0 || s === 7 || (s === 10 && bar % 2 === 0)) kit.kick(t, 0.8, 0.85);
    if (s === 4 || s === 12) kit.snare(t, 0.4, 0.7);
    if (s % 2 === 0) kit.hat(t, s % 4 === 2 ? 0.12 : 0.07);
    if (s === 0) kit.bass(t, this.roots[bar % 4], len * 6, { type: 'triangle', vol: 0.45, cutoff: 400, env: 300 });
    if (s === 10) kit.bass(t, this.roots[bar % 4] + 7, len * 4, { type: 'triangle', vol: 0.35, cutoff: 400, env: 300 });
    if (bar % 4 >= 2) {
      const note = this.melody[((bar % 2) * 16 + s) % this.melody.length];
      if (note) kit.pluck(t, note, len * 3, { vol: 0.07, type: 'triangle', cutoff: 1800 });
    }
  },
};

const SYNTH = {
  name: 'Neon Highway · Synthwave',
  short: 'Neon Highway',
  bpm: 104,
  swing: 0,
  setup(kit, len) {
    kit.setDelayTime(len * 3);
    kit.delayFeedback.gain.value = 0.42;
  },
  chords: [
    [57, 60, 64],
    [53, 57, 60],
    [48, 52, 55],
    [55, 59, 62],
  ],
  roots: [33, 29, 36, 31],
  hook: [76, 74, 72, 71, 72, null, 69, null, 72, 74, 76, null, 79, null, 76, null],
  step(kit, s, bar, t, len) {
    const chord = this.chords[bar % 4];
    const root = this.roots[bar % 4];
    if (s === 0) kit.pad(t, [chord[0] - 12, ...chord], len * 16, { vol: 0.045, cutoff: 1600, attack: 0.5 });
    if (s % 4 === 0) kit.kick(t, 1, 1.05);
    if (s === 4 || s === 12) {
      kit.snare(t, 0.75, 1.1);
      kit.clap(t, 0.5);
    }
    if (s % 4 === 2) kit.hat(t, 0.16, s === 14);
    else if (s % 2 === 1) kit.hat(t, 0.06);
    if (s % 2 === 0) kit.bass(t, root + (s % 4 === 2 ? 12 : 0), len * 1.6, { vol: 0.42, cutoff: 300, env: 1500 });
    const arp = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[1] + 12];
    kit.pluck(t, arp[s % 4], len * 0.9, { vol: 0.05, type: 'square', cutoff: 2600 });
    if (bar % 8 >= 4) {
      const n = this.hook[s];
      if (n && (bar % 2 === 0 || s < 8)) kit.lead(t, n, len * 1.8, 0.06);
    }
    if (bar % 8 === 0 && s === 0) kit.crash(t, 0.25);
  },
};

const ROCK = {
  name: 'Redline Radio · Garage Rock',
  short: 'Redline Radio',
  bpm: 142,
  swing: 0,
  setup(kit) {
    kit.reverbSend.gain.value = 0.18;
  },
  roots: [40, 43, 45, 40, 40, 43, 38, 45],
  rhythm: [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 2, 2],
  step(kit, s, bar, t, len) {
    const root = this.roots[bar % 8];
    if (s === 0 || s === 6 || s === 8 || (s === 11 && bar % 2)) kit.kick(t, 1, 1.1);
    if (s === 4 || s === 12) kit.snare(t, 0.95, 0.4);
    if (s === 15 && bar % 4 === 3) kit.snare(t, 0.6, 0.2);
    if (s % 2 === 0) kit.hat(t, s % 4 === 0 ? 0.2 : 0.12, false);
    if (s === 0 && bar % 4 === 0) kit.crash(t, 0.32);
    const hit = this.rhythm[s];
    if (hit === 1) kit.power(t, root - 12, len * (s % 4 === 0 ? 1.8 : 0.9), 0.4);
    if (hit === 2) kit.power(t, root - 10, len * 0.9, 0.35);
    if (s % 2 === 0) kit.bass(t, root - 12, len * 1.7, { vol: 0.4, type: 'sawtooth', cutoff: 380, env: 700 });
  },
};

export const STATION_DEFS = [CHILL, SYNTH, ROCK];

export class Station {
  constructor(def) {
    this.def = def;
    this.name = def.name;
    this.short = def.short;
    this.running = false;
  }

  start(ctx, dest, noise) {
    if (this.running) return;
    this.ctx = ctx;
    this.running = true;
    this.bus = ctx.createGain();
    this.bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.bus.gain.exponentialRampToValueAtTime(0.9, ctx.currentTime + 0.6);
    this.bus.connect(dest);
    this.kit = new Kit(ctx, this.bus, noise);
    this.stepLength = 60 / this.def.bpm / 4;
    this.def.setup?.(this.kit, this.stepLength);
    this.step = 0;
    this.bar = 0;
    this.nextTime = ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }

  tick() {
    if (!this.running) return;
    const ahead = document.hidden ? 1.6 : 0.15;
    const now = this.ctx.currentTime;
    if (this.nextTime < now - 0.5) this.nextTime = now + 0.05;
    while (this.nextTime < now + ahead) {
      const swingOffset = this.step % 2 === 1 ? this.def.swing * this.stepLength : 0;
      this.def.step(this.kit, this.step, this.bar, this.nextTime + swingOffset, this.stepLength);
      this.nextTime += this.stepLength;
      this.step++;
      if (this.step === 16) {
        this.step = 0;
        this.bar = (this.bar + 1) % 64;
      }
    }
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    clearInterval(this.timer);
    const bus = this.bus;
    const t = this.ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(bus.gain.value, t);
    bus.gain.linearRampToValueAtTime(0, t + 0.25);
    setTimeout(() => bus.disconnect(), 2600);
  }
}
