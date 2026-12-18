export class Sfx {
  constructor(ctx, out, noiseBuffer) {
    this.ctx = ctx;
    this.out = out;
    this.noiseBuffer = noiseBuffer;
  }

  envGain(t, peak, attack, release, dest = this.out) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
    g.connect(dest);
    return g;
  }

  noise(t, duration, offset = Math.random() * 0.5) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.start(t, offset, duration);
    return src;
  }

  tone(t, type, freq, duration, dest, endFreq) {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + duration);
    osc.connect(dest);
    osc.start(t);
    osc.stop(t + duration + 0.05);
    return osc;
  }

  coin() {
    const t = this.ctx.currentTime;
    const g1 = this.envGain(t, 0.18, 0.005, 0.09);
    this.tone(t, 'square', 988, 0.09, g1);
    const g2 = this.envGain(t + 0.07, 0.16, 0.005, 0.22);
    this.tone(t + 0.07, 'square', 1319, 0.22, g2);
  }

  nearMiss(side = 0) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(side * 0.8, t);
    pan.pan.linearRampToValueAtTime(-side * 0.3, t + 0.35);
    pan.connect(this.out);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.exponentialRampToValueAtTime(3200, t + 0.12);
    filter.frequency.exponentialRampToValueAtTime(500, t + 0.4);
    const g = this.envGain(t, 0.9, 0.06, 0.34, pan);
    this.noise(t, 0.45).connect(filter).connect(g);
    const chime = this.envGain(t + 0.05, 0.08, 0.01, 0.25);
    this.tone(t + 0.05, 'triangle', 1760, 0.25, chime, 2349);
  }

  nitro() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3;
    filter.frequency.setValueAtTime(250, t);
    filter.frequency.exponentialRampToValueAtTime(5000, t + 0.35);
    filter.frequency.exponentialRampToValueAtTime(900, t + 1.1);
    const g = this.envGain(t, 0.8, 0.08, 1.0);
    this.noise(t, 1.2).connect(filter).connect(g);
    const boom = this.envGain(t, 0.5, 0.02, 0.5);
    this.tone(t, 'sine', 110, 0.5, boom, 40);
  }

  crash() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(5000, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + 1.2);
    const g = this.envGain(t, 1.0, 0.004, 1.3);
    this.noise(t, 1.4).connect(filter).connect(g);
    const thud = this.envGain(t, 1.0, 0.004, 0.6);
    this.tone(t, 'sine', 140, 0.6, thud, 35);
    const metal = ctx.createBiquadFilter();
    metal.type = 'bandpass';
    metal.frequency.value = 2400;
    metal.Q.value = 6;
    const mg = this.envGain(t + 0.02, 0.35, 0.003, 0.7);
    metal.connect(mg);
    for (const f of [523, 829, 1187, 1663]) this.tone(t + 0.02, 'square', f, 0.7, metal, f * 0.92);
    for (let i = 0; i < 4; i++) {
      const tt = t + 0.18 + i * 0.09 + Math.random() * 0.05;
      const bit = this.envGain(tt, 0.25, 0.002, 0.08);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3000;
      this.noise(tt, 0.1).connect(hp).connect(bit);
    }
  }

  click() {
    const t = this.ctx.currentTime;
    const g = this.envGain(t, 0.08, 0.002, 0.05);
    this.tone(t, 'triangle', 1400, 0.05, g, 900);
  }

  purchase() {
    const t = this.ctx.currentTime;
    [784, 988, 1175, 1568].forEach((f, i) => {
      const g = this.envGain(t + i * 0.07, 0.12, 0.005, 0.2);
      this.tone(t + i * 0.07, 'square', f, 0.2, g);
    });
  }
}
