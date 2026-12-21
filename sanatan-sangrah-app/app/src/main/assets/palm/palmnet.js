import * as ort from "./lib/ort.wasm.min.mjs";

const SIZE = 512;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

ort.env.wasm.wasmPaths = new URL("lib/", location.href).href;
ort.env.wasm.proxy = true;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;

function cropMapping(lm) {
  const wrist = lm[0];
  const mid = lm[9];
  const len = Math.hypot(mid.x - wrist.x, mid.y - wrist.y) || 1;
  const up = { x: (mid.x - wrist.x) / len, y: (mid.y - wrist.y) / len };
  const right = { x: -up.y, y: up.x };
  const c = lm.reduce((a, p) => ({ x: a.x + p.x / lm.length, y: a.y + p.y / lm.length }), { x: 0, y: 0 });
  const local = (p) => ({ x: (p.x - c.x) * right.x + (p.y - c.y) * right.y, y: -((p.x - c.x) * up.x + (p.y - c.y) * up.y) });
  const pts = lm.map(local);
  const margin = len * 0.2;
  const x0 = Math.min(...pts.map((p) => p.x)) - margin;
  const x1 = Math.max(...pts.map((p) => p.x)) + margin;
  const y0 = Math.min(...pts.map((p) => p.y)) - margin;
  const y1 = Math.max(...pts.map((p) => p.y)) + margin;
  const flip = local(lm[2]).x > local(lm[17]).x;
  const map = (p) => {
    const q = local(p);
    const x = ((q.x - x0) / (x1 - x0)) * SIZE;
    return { x: flip ? SIZE - x : x, y: ((q.y - y0) / (y1 - y0)) * SIZE };
  };
  const o = map({ x: 0, y: 0 });
  const ax = map({ x: 1, y: 0 });
  const ay = map({ x: 0, y: 1 });
  return { map, matrix: [ax.x - o.x, ax.y - o.y, ay.x - o.x, ay.y - o.y, o.x, o.y] };
}

export class PalmNet {
  static async create(url) {
    const session = await ort.InferenceSession.create(url, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
    return new PalmNet(session);
  }

  constructor(session) {
    this.session = session;
    this.canvas = document.createElement("canvas");
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
  }

  capture(source, landmarks) {
    const vw = source.videoWidth || source.naturalWidth || source.width;
    const vh = source.videoHeight || source.naturalHeight || source.height;
    const lm = landmarks.map((p) => ({ x: p.x * vw, y: p.y * vh }));
    const { map, matrix } = cropMapping(lm);
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.setTransform(...matrix);
    ctx.drawImage(source, 0, 0, vw, vh);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const pixels = ctx.getImageData(0, 0, SIZE, SIZE).data;
    return { pixels, map, lm };
  }

  async infer(shot) {
    const plane = SIZE * SIZE;
    const chw = new Float32Array(3 * plane);
    const d = shot.pixels;
    for (let i = 0, p = 0; i < plane; i++, p += 4) {
      chw[i] = (d[p] / 255 - MEAN[0]) / STD[0];
      chw[plane + i] = (d[p + 1] / 255 - MEAN[1]) / STD[1];
      chw[2 * plane + i] = (d[p + 2] / 255 - MEAN[2]) / STD[2];
    }
    const input = new ort.Tensor("float32", chw, [1, 3, SIZE, SIZE]);
    const out = await this.session.run({ [this.session.inputNames[0]]: input });
    const logits = out[this.session.outputNames[0]].data;
    const probs = new Float32Array(3 * plane);
    for (let i = 0; i < plane; i++) {
      const l0 = logits[i];
      const l1 = logits[plane + i];
      const l2 = logits[2 * plane + i];
      const l3 = logits[3 * plane + i];
      const m = Math.max(l0, l1, l2, l3);
      const e0 = Math.exp(l0 - m);
      const e1 = Math.exp(l1 - m);
      const e2 = Math.exp(l2 - m);
      const e3 = Math.exp(l3 - m);
      const s = e0 + e1 + e2 + e3;
      probs[i] = e1 / s;
      probs[plane + i] = e2 / s;
      probs[2 * plane + i] = e3 / s;
    }
    return { probs, map: shot.map, lm: shot.lm, size: SIZE };
  }
}
