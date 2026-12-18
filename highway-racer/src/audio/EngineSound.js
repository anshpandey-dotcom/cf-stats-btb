const GEARS = [0, 14, 24, 34, 45, 57, 72, 100];

export class EngineSound {
  constructor(ctx, out, noiseBuffer) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(out);

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 600;
    this.filter.Q.value = 2;

    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * 2 - 1;
      curve[i] = Math.tanh(x * 2.2);
    }
    shaper.curve = curve;

    this.tone = ctx.createGain();
    this.tone.gain.value = 0.5;
    this.tone.connect(shaper).connect(this.filter).connect(this.out);

    this.oscs = [
      { node: ctx.createOscillator(), type: 'sawtooth', ratio: 1, gain: 0.35 },
      { node: ctx.createOscillator(), type: 'square', ratio: 0.5, gain: 0.3 },
      { node: ctx.createOscillator(), type: 'sine', ratio: 0.25, gain: 0.6 },
      { node: ctx.createOscillator(), type: 'sawtooth', ratio: 1.503, gain: 0.08 },
    ];
    for (const o of this.oscs) {
      o.node.type = o.type;
      o.node.frequency.value = 60 * o.ratio;
      const g = ctx.createGain();
      g.gain.value = o.gain;
      o.node.connect(g).connect(this.tone);
      o.node.start();
    }

    this.road = ctx.createBufferSource();
    this.road.buffer = noiseBuffer;
    this.road.loop = true;
    this.roadFilter = ctx.createBiquadFilter();
    this.roadFilter.type = 'bandpass';
    this.roadFilter.frequency.value = 300;
    this.roadFilter.Q.value = 0.7;
    this.roadGain = ctx.createGain();
    this.roadGain.gain.value = 0;
    this.road.connect(this.roadFilter).connect(this.roadGain).connect(this.out);
    this.road.start();

    this.gear = 1;
    this.rpm = 0.2;
    this.level = 0;
  }

  update(dt, { speed, throttle, level, crashed }) {
    let gear = this.gear;
    while (gear < GEARS.length - 2 && speed > GEARS[gear + 1]) gear++;
    while (gear > 1 && speed < GEARS[gear] - 2) gear--;
    this.gear = gear;
    const lo = GEARS[gear];
    const hi = GEARS[gear + 1];
    const targetRpm = Math.min(1.05, Math.max(0, (speed - lo) / (hi - lo))) * 0.75 + 0.2 + throttle * 0.08;
    this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 8);
    const base = crashed ? 32 : 42 + this.rpm * 95 + gear * 6;
    const t = this.ctx.currentTime;
    for (const o of this.oscs) o.node.frequency.setTargetAtTime(base * o.ratio, t, 0.04);
    this.filter.frequency.setTargetAtTime(380 + this.rpm * 900 + throttle * 1300, t, 0.05);
    const targetLevel = crashed ? level * 0.15 : level;
    this.level += (targetLevel - this.level) * Math.min(1, dt * 4);
    this.out.gain.setTargetAtTime(this.level * (0.22 + throttle * 0.12), t, 0.05);
    this.roadGain.gain.setTargetAtTime(Math.min(1, speed / 60) * 0.5, t, 0.1);
    this.roadFilter.frequency.setTargetAtTime(220 + speed * 14, t, 0.1);
  }
}
