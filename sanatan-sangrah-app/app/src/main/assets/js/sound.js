let ctx = null;

function audio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function out(ac, gain) {
  const g = ac.createGain();
  g.gain.value = gain;
  const comp = ac.createDynamicsCompressor();
  g.connect(comp).connect(ac.destination);
  return g;
}

export function bell(strength = 1) {
  const ac = audio();
  const now = ac.currentTime;
  const master = out(ac, 0.5 * strength);
  const base = 620;
  const partials = [
    [0.5, 0.35, 5.5],
    [1, 1, 4.2],
    [1.183, 0.45, 3.4],
    [1.506, 0.5, 2.6],
    [2, 0.42, 2.0],
    [2.514, 0.28, 1.5],
    [2.662, 0.22, 1.2],
    [3.011, 0.16, 0.9],
    [4.166, 0.1, 0.6]
  ];
  partials.forEach(([ratio, amp, decay]) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sine";
    o.frequency.value = base * ratio * (1 + (Math.random() - 0.5) * 0.002);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
    o.connect(g).connect(master);
    o.start(now);
    o.stop(now + decay + 0.1);
  });
  const lfo = ac.createOscillator();
  const lg = ac.createGain();
  lfo.frequency.value = 3.2;
  lg.gain.value = 0.18 * strength;
  lfo.connect(lg).connect(master.gain);
  lfo.start(now);
  lfo.stop(now + 5.6);
}

export function tick() {
  const ac = audio();
  const now = ac.currentTime;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(1500, now);
  o.frequency.exponentialRampToValueAtTime(700, now + 0.05);
  g.gain.setValueAtTime(0.12, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
  o.connect(g).connect(ac.destination);
  o.start(now);
  o.stop(now + 0.1);
}

export function shankh() {
  const ac = audio();
  const now = ac.currentTime;
  const dur = 3.6;
  const master = out(ac, 0.32);
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 900;
  filter.Q.value = 0.8;
  filter.connect(master);
  const env = ac.createGain();
  env.gain.setValueAtTime(0, now);
  env.gain.linearRampToValueAtTime(0.7, now + 0.5);
  env.gain.linearRampToValueAtTime(1, now + 1.4);
  env.gain.setValueAtTime(1, now + dur - 0.9);
  env.gain.linearRampToValueAtTime(0, now + dur);
  env.connect(filter);
  const f0 = 233;
  [1, 2, 3, 4, 5, 6].forEach((h, i) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = i === 0 ? "sawtooth" : "sine";
    o.frequency.setValueAtTime(f0 * h * 0.97, now);
    o.frequency.linearRampToValueAtTime(f0 * h, now + 0.6);
    o.frequency.setValueAtTime(f0 * h, now + dur - 0.8);
    o.frequency.linearRampToValueAtTime(f0 * h * 0.985, now + dur);
    g.gain.value = [0.35, 0.5, 0.32, 0.2, 0.12, 0.06][i];
    const vib = ac.createOscillator();
    const vg = ac.createGain();
    vib.frequency.value = 5.2;
    vg.gain.value = 1.6 * h;
    vib.connect(vg).connect(o.frequency);
    vib.start(now);
    vib.stop(now + dur);
    o.connect(g).connect(env);
    o.start(now);
    o.stop(now + dur + 0.05);
  });
  const noise = ac.createBufferSource();
  const buf = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.08;
  noise.buffer = buf;
  const ng = ac.createGain();
  ng.gain.value = 0.5;
  noise.connect(ng).connect(env);
  noise.start(now);
}
