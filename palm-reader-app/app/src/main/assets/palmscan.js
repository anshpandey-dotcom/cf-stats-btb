const U0 = -0.15;
const U1 = 1.08;
const V0 = -0.2;
const V1 = 1.04;

const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const mul = (a, k) => ({ x: a.x * k, y: a.y * k });
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function palmFrame(lm) {
  const width = sub(lm[17], lm[5]);
  const topL = lm[5];
  const topR = lm[17];
  const botL = add(lm[0], mul(width, -0.4));
  const botR = add(lm[0], mul(width, 0.55));
  return (u, v) => lerp(lerp(topL, topR, u), lerp(botL, botR, u), v);
}

export function palmOutline(lm) {
  const width = sub(lm[17], lm[5]);
  const base = (a, b) => lerp(lm[a], lm[b], 0.22);
  return [lm[0], lm[1], lm[2], base(5, 6), base(9, 10), base(13, 14), base(17, 18), add(lm[17], mul(sub(lm[0], lm[17]), 0.3)), add(lm[0], mul(width, 0.55))];
}

export function checkFraming(lm, vw, vh) {
  const px = lm.map((p) => ({ x: p.x * vw, y: p.y * vh }));
  const core = [1, 2, 5, 9, 13, 17].map((k) => px[k]);
  const m = 0.01;
  const inside = core.every((p) => p.x > vw * m && p.x < vw * (1 - m) && p.y > vh * m && p.y < vh * (1 - m));
  if (!inside) return "frame";
  if (dist(px[0], px[9]) < Math.min(vw, vh) * 0.2) return "far";
  return "ok";
}

function insidePolygon(p, poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

function gaussianKernel(sigma) {
  const r = Math.max(1, Math.ceil(sigma * 3));
  const k = new Float32Array(r * 2 + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) {
    k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
    s += k[i + r];
  }
  for (let i = 0; i < k.length; i++) k[i] /= s;
  return { k, r };
}

function blur(src, W, H, sigma) {
  const { k, r } = gaussianKernel(sigma);
  const tmp = new Float32Array(W * H);
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) {
        const xx = x + i < 0 ? 0 : x + i >= W ? W - 1 : x + i;
        s += src[row + xx] * k[i + r];
      }
      tmp[row + x] = s;
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) {
        const yy = y + i < 0 ? 0 : y + i >= H ? H - 1 : y + i;
        s += tmp[yy * W + x] * k[i + r];
      }
      out[y * W + x] = s;
    }
  }
  return out;
}

function distanceToEdge(mask, W, H) {
  const d = new Float32Array(W * H);
  const big = 1e6;
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? big : 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!d[i]) continue;
      const up = y > 0 ? d[i - W] : 0;
      const left = x > 0 ? d[i - 1] : 0;
      d[i] = Math.min(d[i], up + 1, left + 1);
    }
  }
  for (let y = H - 1; y >= 0; y--) {
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      if (!d[i]) continue;
      const down = y < H - 1 ? d[i + W] : 0;
      const right = x < W - 1 ? d[i + 1] : 0;
      d[i] = Math.min(d[i], down + 1, right + 1);
    }
  }
  return d;
}

function percentile(values, p) {
  if (!values.length) return 1;
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

function extend(values, mask, W, H, passes) {
  const out = values.slice();
  let known = mask.slice();
  for (let k = 0; k < passes; k++) {
    const next = known.slice();
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (known[i]) continue;
        let s = 0;
        let c = 0;
        if (x > 0 && known[i - 1]) { s += out[i - 1]; c++; }
        if (x < W - 1 && known[i + 1]) { s += out[i + 1]; c++; }
        if (y > 0 && known[i - W]) { s += out[i - W]; c++; }
        if (y < H - 1 && known[i + W]) { s += out[i + W]; c++; }
        if (c) {
          out[i] = s / c;
          next[i] = 1;
        }
      }
    }
    known = next;
  }
  return out;
}

export function ridgeMap(gray, mask, W, H) {
  const logged = new Float32Array(W * H);
  for (let i = 0; i < logged.length; i++) logged[i] = Math.log(gray[i] + 10) * 40;
  const filled = extend(logged, mask, W, H, 14);
  const bg = blur(filled, W, H, 8);
  const local = blur(Float32Array.from(mask), W, H, 8);
  let varSum = 0;
  let n = 0;
  for (let i = 0; i < filled.length; i++) {
    if (!mask[i] || local[i] < 0.9) continue;
    const d = filled[i] - bg[i];
    varSum += d * d;
    n++;
  }
  const sd = Math.sqrt(varSum / Math.max(1, n)) + 0.5;
  const norm = new Float32Array(W * H);
  for (let i = 0; i < norm.length; i++) norm[i] = filled[i] / sd;

  const resp = new Float32Array(W * H);
  [1.6, 2.3, 3.2].forEach((sigma) => {
    const g = blur(norm, W, H, sigma);
    const s2 = sigma * sigma;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        const dxx = g[i + 1] - 2 * g[i] + g[i - 1];
        const dyy = g[i + W] - 2 * g[i] + g[i - W];
        const dxy = (g[i + W + 1] - g[i + W - 1] - g[i - W + 1] + g[i - W - 1]) / 4;
        const half = (dxx + dyy) / 2;
        const root = Math.sqrt(((dxx - dyy) * (dxx - dyy)) / 4 + dxy * dxy);
        const l1 = half + root;
        const l2 = half - root;
        if (l1 <= 0) continue;
        const gx = (g[i + 1] - g[i - 1]) / 2;
        const gy = (g[i + W] - g[i - W]) / 2;
        const edge = Math.hypot(gx, gy) / (sigma * l1);
        const rb = Math.abs(l2) / l1;
        const r = s2 * l1 * Math.exp(-(rb * rb) / 0.5) * Math.exp(-(edge * edge) / 0.25);
        if (r > resp[i]) resp[i] = r;
      }
    }
  });

  const edge = distanceToEdge(mask, W, H);
  const inside = [];
  for (let i = 0; i < resp.length; i++) {
    const w = Math.max(0, Math.min(1, (edge[i] - 3) / 5));
    resp[i] *= w;
    if (w > 0) inside.push(resp[i]);
  }
  const top = Math.max(0.75, percentile(inside, 0.985));
  for (let i = 0; i < resp.length; i++) resp[i] = Math.min(1, resp[i] / top);
  return resp;
}

function tracePath(R, W, H, opts) {
  const { axis, from, to, band } = opts;
  const reach = opts.reach || 2;
  const along = axis === "u" ? W : H;
  const across = axis === "u" ? H : W;
  const a0 = Math.max(0, Math.round(from * (along - 1)));
  const a1 = Math.min(along - 1, Math.round(to * (along - 1)));
  const n = a1 - a0 + 1;
  if (n < 5) return null;
  const score = new Float32Array(n * across).fill(-1e9);
  const back = new Int16Array(n * across).fill(-1);
  const at = (a, c) => (axis === "u" ? R[c * W + a] : R[a * W + c]);
  const limits = [];
  for (let k = 0; k < n; k++) {
    const [lo, hi] = band(k / (n - 1), a0 + k);
    limits.push([Math.max(0, Math.round(lo * (across - 1))), Math.min(across - 1, Math.round(hi * (across - 1)))]);
  }
  const bias = 0.3;
  let bestScore = 0;
  let endK = -1;
  let endC = -1;
  for (let k = 0; k < n; k++) {
    const [lo, hi] = limits[k];
    for (let c = lo; c <= hi; c++) {
      let best = 0;
      let arg = -1;
      if (k > 0) {
        for (let d = -reach; d <= reach; d++) {
          const pc = c + d;
          if (pc < 0 || pc >= across) continue;
          const s = score[(k - 1) * across + pc] - Math.abs(d) * 0.08 - (Math.abs(d) > 1 ? 0.12 : 0);
          if (s > best) {
            best = s;
            arg = pc;
          }
        }
      }
      const value = best + at(a0 + k, c) - bias;
      score[k * across + c] = value;
      back[k * across + c] = arg;
      if (value > bestScore) {
        bestScore = value;
        endK = k;
        endC = c;
      }
    }
  }
  if (endK < 0) return null;
  const cells = [];
  let c = endC;
  for (let k = endK; k >= 0 && c >= 0; k--) {
    cells.push(axis === "u" ? { x: a0 + k, y: c } : { x: c, y: a0 + k });
    c = back[k * across + c];
  }
  cells.reverse();
  if (cells.length < n * 0.15) return null;
  const trimmed = trimPath(cells, R, W);
  if (trimmed) trimmed.coverage = trimmed.cells.length / n;
  return trimmed;
}

function trimPath(cells, R, W) {
  const vals = cells.map((p) => R[p.y * W + p.x]);
  const win = 4;
  const smooth = vals.map((_, i) => {
    let s = 0;
    let c = 0;
    for (let j = i - win; j <= i + win; j++) {
      if (j < 0 || j >= vals.length) continue;
      s += vals[j];
      c++;
    }
    return s / c;
  });
  const thr = 0.25;
  let bestStart = -1;
  let bestEnd = -1;
  let start = -1;
  let gap = 0;
  for (let i = 0; i <= smooth.length; i++) {
    const on = i < smooth.length && smooth[i] >= thr;
    if (on) {
      if (start < 0) start = i;
      gap = 0;
    } else if (start >= 0) {
      gap++;
      if (gap > 6 || i === smooth.length) {
        const e = i - gap;
        if (e - start > bestEnd - bestStart) {
          bestStart = start;
          bestEnd = e;
        }
        start = -1;
        gap = 0;
      }
    }
  }
  if (bestStart < 0) return null;
  const seg = cells.slice(bestStart, bestEnd + 1);
  const strength = vals.slice(bestStart, bestEnd + 1).reduce((a, b) => a + b, 0) / seg.length;
  return { cells: seg, strength, coverage: seg.length / cells.length };
}

function suppress(R, W, H, cells, radius) {
  cells.forEach((p) => {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = p.x + dx;
        const y = p.y + dy;
        if (x >= 0 && y >= 0 && x < W && y < H) R[y * W + x] = 0;
      }
    }
  });
}

function thin(bin, W, H) {
  let changed = true;
  const idx = (x, y) => y * W + x;
  while (changed) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      const remove = [];
      for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
          if (!bin[idx(x, y)]) continue;
          const p = [
            bin[idx(x, y - 1)], bin[idx(x + 1, y - 1)], bin[idx(x + 1, y)], bin[idx(x + 1, y + 1)],
            bin[idx(x, y + 1)], bin[idx(x - 1, y + 1)], bin[idx(x - 1, y)], bin[idx(x - 1, y - 1)]
          ];
          const b = p.reduce((a, v) => a + v, 0);
          if (b < 2 || b > 6) continue;
          let a = 0;
          for (let i = 0; i < 8; i++) if (!p[i] && p[(i + 1) % 8]) a++;
          if (a !== 1) continue;
          if (pass === 0 && (p[0] * p[2] * p[4] || p[2] * p[4] * p[6])) continue;
          if (pass === 1 && (p[0] * p[2] * p[6] || p[0] * p[4] * p[6])) continue;
          remove.push(idx(x, y));
        }
      }
      remove.forEach((i) => (bin[i] = 0));
      if (remove.length) changed = true;
    }
  }
  return bin;
}

function minorLines(R, W, H) {
  const bin = new Uint8Array(W * H);
  for (let i = 0; i < R.length; i++) bin[i] = R[i] > 0.34 ? 1 : 0;
  thin(bin, W, H);
  const seen = new Uint8Array(W * H);
  const nbrs = (x, y) => {
    const out = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && bin[yy * W + xx]) out.push({ x: xx, y: yy });
      }
    }
    return out;
  };
  const lines = [];
  const walk = (sx, sy) => {
    const cells = [];
    let cur = { x: sx, y: sy };
    while (cur) {
      seen[cur.y * W + cur.x] = 1;
      cells.push(cur);
      cur = nbrs(cur.x, cur.y).find((n) => !seen[n.y * W + n.x]);
    }
    return cells;
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!bin[i] || seen[i]) continue;
        if (pass === 0 && nbrs(x, y).length !== 1) continue;
        const cells = walk(x, y);
        if (cells.length < 6) continue;
        const strength = cells.reduce((a, p) => a + R[p.y * W + p.x], 0) / cells.length;
        if (strength > 0.46) lines.push({ cells, strength });
      }
    }
  }
  return lines.sort((a, b) => b.cells.length * b.strength - a.cells.length * a.strength).slice(0, 40);
}

function toUV(cells, W, H, win = 2) {
  const pts = cells.map((p) => ({ u: U0 + ((U1 - U0) * p.x) / (W - 1), v: V0 + ((V1 - V0) * p.y) / (H - 1) }));
  const smooth = pts.map((_, i) => {
    let su = 0;
    let sv = 0;
    let c = 0;
    for (let j = i - win; j <= i + win; j++) {
      if (j < 0 || j >= pts.length) continue;
      su += pts[j].u;
      sv += pts[j].v;
      c++;
    }
    return { u: su / c, v: sv / c };
  });
  const step = Math.max(1, Math.floor(smooth.length / 60));
  const out = smooth.filter((_, i) => i % step === 0);
  if (out[out.length - 1] !== smooth[smooth.length - 1]) out.push(smooth[smooth.length - 1]);
  return out;
}

const ok = (line, min) => line && line.coverage > 0.2 && line.strength > min;
const weight = (line) => (line ? line.cells.length * line.strength : 0);

function rowsOf(line) {
  const rows = new Map();
  if (line) line.cells.forEach((p) => rows.set(p.x, p.y));
  return rows;
}

function traceHeartHead(R, W, H, vOf, uOf) {
  const gap = vOf(0.05) - vOf(0);
  const heartOpts = (limit) => ({
    axis: "u",
    from: uOf(0.1),
    to: uOf(1.08),
    band: (t, x) => {
      const hi = limit.has(x) ? limit.get(x) / (H - 1) - gap : vOf(0.22);
      return [vOf(-0.15), Math.min(vOf(0.22), hi)];
    }
  });
  const headOpts = (limit) => ({
    axis: "u",
    from: uOf(-0.1),
    to: uOf(0.96),
    band: (t, x) => {
      const lo = limit.has(x) ? limit.get(x) / (H - 1) + gap : vOf(0.04);
      return [Math.max(vOf(0.03), lo), vOf(0.62)];
    }
  });
  const run = (firstOpts, secondOpts, firstMin, secondMin) => {
    const work = R.slice();
    const first = tracePath(work, W, H, firstOpts(new Map()));
    const a = ok(first, firstMin) ? first : null;
    if (a) suppress(work, W, H, a.cells, 2);
    const second = tracePath(work, W, H, secondOpts(rowsOf(a)));
    const b = ok(second, secondMin) ? second : null;
    if (b) suppress(work, W, H, b.cells, 2);
    return { a, b, work, total: weight(a) + weight(b) };
  };
  const heartFirst = run(heartOpts, headOpts, 0.5, 0.5);
  const headFirst = run(headOpts, heartOpts, 0.5, 0.5);
  if (heartFirst.total >= headFirst.total) return { heart: heartFirst.a, head: heartFirst.b, work: heartFirst.work };
  return { heart: headFirst.b, head: headFirst.a, work: headFirst.work };
}

const GRID_W = 176;
const GRID_H = 200;

function normalizeTop(values, floor, q) {
  const sorted = Array.from(values).filter((v) => v > 0).sort((a, b) => a - b);
  const top = Math.max(floor, sorted.length ? sorted[Math.floor((sorted.length - 1) * q)] : floor);
  return values.map((v) => Math.min(1, v / top));
}

function lineScore(prob, R, W, H) {
  const sharp = normalizeTop(blur(prob, W, H, 1.1), 0.35, 0.995);
  const wide = normalizeTop(blur(prob, W, H, 6), 0.12, 0.999);
  const out = new Float32Array(W * H);
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.min(1, 0.55 * sharp[i] + 0.65 * R[i] * Math.min(1, wide[i] * 2.2));
  }
  return out;
}

function runsOff(cells, mask, W, H) {
  const last = cells.reduce((a, p) => (p.y > a.y ? p : a));
  const below = Math.min(H - 1, last.y + 8);
  return !mask[below * W + last.x];
}

const uOf = (t) => (t - U0) / (U1 - U0);
const vOf = (t) => (t - V0) / (V1 - V0);

function ridgeMajors(work, W, H) {
  const lines = {};
  const life = tracePath(work, W, H, {
    axis: "v",
    from: vOf(0.06),
    to: vOf(1.02),
    band: (t) => [uOf(-0.15 + 0.25 * t), uOf(0.22 + 0.38 * t)]
  });
  if (life && life.coverage > 0.2 && life.strength > 0.5) {
    lines.life = life;
    suppress(work, W, H, life.cells, 2);
  }
  const pair = traceHeartHead(work, W, H, vOf, uOf);
  if (pair.heart) lines.heart = pair.heart;
  if (pair.head) lines.head = pair.head;
  work.set(pair.work);
  return lines;
}

function grow(cells, R, mask, blocked, W, H) {
  const out = cells.slice();
  const seen = new Set(out.map((p) => p.y * W + p.x));
  let tail = [];
  for (let step = 0; step < 90 && out.length > 6; step++) {
    const end = out[out.length - 1];
    const ref = out[out.length - 7];
    const len = Math.hypot(end.x - ref.x, end.y - ref.y) || 1;
    const dx = (end.x - ref.x) / len;
    const dy = (end.y - ref.y) / len;
    let best = null;
    let bestScore = -1;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const dot = (ox * dx + oy * dy) / Math.hypot(ox, oy);
        if (dot < 0.55) continue;
        const x = end.x + ox;
        const y = end.y + oy;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const i = y * W + x;
        if (!mask[i] || seen.has(i) || blocked[i]) continue;
        const score = R[i] + dot * 0.12;
        if (score > bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
    }
    if (!best) break;
    tail.push(R[best.y * W + best.x]);
    if (tail.length > 5) tail.shift();
    if (tail.reduce((a, b) => a + b, 0) / tail.length < 0.3) break;
    out.push(best);
    seen.add(best.y * W + best.x);
  }
  while (out.length > cells.length && R[out[out.length - 1].y * W + out[out.length - 1].x] < 0.3) out.pop();
  return out;
}

function growBoth(line, R, mask, blocked, W, H) {
  const forward = grow(line.cells, R, mask, blocked, W, H);
  const both = grow(forward.slice().reverse(), R, mask, blocked, W, H).reverse();
  line.cells = both;
  return line;
}

function netMajors(work, net, mask, W, H) {
  const N = W * H;
  const plans = [
    ["life", 2, { axis: "v", from: vOf(-0.05), to: vOf(1.04), band: () => [uOf(-0.15), uOf(0.75)] }],
    ["heart", 0, { axis: "u", from: uOf(-0.15), to: uOf(1.08), band: () => [vOf(-0.2), vOf(0.5)] }],
    ["head", 1, { axis: "u", from: uOf(-0.15), to: uOf(1.08), band: () => [vOf(-0.1), vOf(0.8)] }]
  ];
  const lines = {};
  plans.forEach(([key, k, opts]) => {
    const prob = net.subarray(k * N, (k + 1) * N);
    let mass = 0;
    for (let i = 0; i < N; i++) mass += prob[i];
    if (mass < 25) return;
    const S = lineScore(prob, work, W, H);
    const line = tracePath(S, W, H, opts);
    if (!line || line.cells.length < 12 || line.strength < 0.42) return;
    line.strength = line.cells.reduce((a, p) => a + Math.max(work[p.y * W + p.x], S[p.y * W + p.x]), 0) / line.cells.length;
    lines[key] = line;
  });
  const blocked = new Uint8Array(W * H);
  const mark = (l, r) => l.cells.forEach((p) => {
    for (let oy = -r; oy <= r; oy++) {
      for (let ox = -r; ox <= r; ox++) {
        const x = p.x + ox;
        const y = p.y + oy;
        if (x >= 0 && y >= 0 && x < W && y < H) blocked[y * W + x] = 1;
      }
    }
  });
  Object.values(lines).forEach((l) => mark(l, 1));
  Object.values(lines).forEach((l) => {
    const own = new Set(l.cells.map((p) => p.y * W + p.x));
    const others = blocked.map((b, i) => (b && !own.has(i) ? 1 : 0));
    l.cells.forEach((p) => {
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const x = p.x + ox;
        const y = p.y + oy;
        if (x >= 0 && y >= 0 && x < W && y < H) others[y * W + x] = 0;
      }
    });
    growBoth(l, work, mask, others, W, H);
    mark(l, 1);
  });
  Object.values(lines).forEach((l) => suppress(work, W, H, l.cells, 2));
  return lines;
}

export function extractLines(maps) {
  const { R, net, mask, W, H } = maps;
  const work = R.slice();
  const lines = net ? netMajors(work, net, mask, W, H) : ridgeMajors(work, W, H);
  if (net && Object.keys(lines).length < 3) {
    const taken = new Uint8Array(W * H);
    Object.values(lines).forEach((l) => l.cells.forEach((p) => (taken[p.y * W + p.x] = 1)));
    const near = blur(Float32Array.from(taken), W, H, 2.5);
    const backup = ridgeMajors(work.slice(), W, H);
    ["life", "heart", "head"].forEach((key) => {
      const l = backup[key];
      if (lines[key] || !l) return;
      const shared = l.cells.filter((p) => near[p.y * W + p.x] > 0.05).length / l.cells.length;
      if (shared > 0.25) return;
      lines[key] = l;
      suppress(work, W, H, l.cells, 2);
      l.cells.forEach((p) => (taken[p.y * W + p.x] = 1));
    });
  }

  const fate = tracePath(work, W, H, {
    axis: "v",
    reach: 1,
    from: vOf(0.1),
    to: vOf(1.02),
    band: () => [uOf(0.3), uOf(0.68)]
  });
  if (fate && fate.coverage > 0.22 && fate.strength > 0.45) {
    lines.fate = fate;
    suppress(work, W, H, fate.cells, 2);
  }

  const sun = tracePath(work, W, H, {
    axis: "v",
    reach: 1,
    from: vOf(0.08),
    to: vOf(0.8),
    band: () => [uOf(0.62), uOf(0.86)]
  });
  if (sun && sun.coverage > 0.25 && sun.strength > 0.56) {
    lines.sun = sun;
    suppress(work, W, H, sun.cells, 2);
  }

  Object.values(lines).forEach((l) => suppress(work, W, H, l.cells, 2));
  const minor = minorLines(work, W, H).map((l) => ({ points: toUV(l.cells, W, H, 1), strength: l.strength }));

  const major = {};
  Object.entries(lines).forEach(([k, l]) => {
    major[k] = { points: toUV(l.cells, W, H, 1), strength: l.strength, coverage: l.coverage, toEdge: runsOff(l.cells, mask, W, H) };
  });
  return { lines: major, minor };
}

export function blendMaps(current, prior, weight) {
  if (!prior || prior.W !== current.W || prior.H !== current.H) return current;
  const N = current.W * current.H;
  const mix = (a, b, i) => (prior.mask[i] && current.mask[i] ? (a * weight + b) / (weight + 1) : b);
  const R = current.R.map((v, i) => mix(prior.R[i], v, i));
  let net = current.net;
  if (net && prior.net) net = net.map((v, j) => mix(prior.net[j], v, j % N));
  else if (!net && prior.net) net = prior.net.map((v, j) => (current.mask[j % N] ? v : 0));
  return { ...current, R, net };
}

export class PalmScanner {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    this.W = GRID_W;
    this.H = GRID_H;
    this.reset();
  }

  reset() {
    this.sum = new Float32Array(this.W * this.H);
    this.mask = new Uint8Array(this.W * this.H);
    this.net = new Float32Array(3 * this.W * this.H);
    this.count = 0;
    this.netCount = 0;
    this.brightness = 0;
  }

  addFrame(video, landmarks) {
    const vw = video.videoWidth || video.naturalWidth;
    const vh = video.videoHeight || video.naturalHeight;
    const lm = landmarks.map((p) => ({ x: p.x * vw, y: p.y * vh }));
    const P = palmFrame(lm);
    const corners = [P(U0, V0), P(U1, V0), P(U0, V1), P(U1, V1)];
    const x0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.x))) - 2);
    const y0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.y))) - 2);
    const x1 = Math.min(vw, Math.ceil(Math.max(...corners.map((c) => c.x))) + 2);
    const y1 = Math.min(vh, Math.ceil(Math.max(...corners.map((c) => c.y))) + 2);
    const bw = Math.max(1, x1 - x0);
    const bh = Math.max(1, y1 - y0);
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
    }
    this.ctx.drawImage(video, x0, y0, bw, bh, 0, 0, bw, bh);
    const data = this.ctx.getImageData(0, 0, bw, bh).data;
    const { W, H } = this;
    const poly = palmOutline(lm);
    let lit = 0;
    let litCount = 0;
    for (let y = 0; y < H; y++) {
      const v = V0 + ((V1 - V0) * y) / (H - 1);
      for (let x = 0; x < W; x++) {
        const u = U0 + ((U1 - U0) * x) / (W - 1);
        const p = P(u, v);
        const g = sample(data, bw, bh, p.x - x0, p.y - y0);
        const i = y * W + x;
        this.sum[i] += g;
        if (this.count === 0) this.mask[i] = p.x > 2 && p.y > 2 && p.x < vw - 3 && p.y < vh - 3 && insidePolygon(p, poly) ? 1 : 0;
        if (this.mask[i]) {
          lit += g;
          litCount++;
        }
      }
    }
    this.count++;
    this.brightness = litCount ? lit / litCount : 0;
  }

  addNetFrame(out) {
    const { W, H } = this;
    const N = W * H;
    const P = palmFrame(out.lm);
    const S = out.size;
    for (let y = 0; y < H; y++) {
      const v = V0 + ((V1 - V0) * y) / (H - 1);
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!this.mask[i]) continue;
        const u = U0 + ((U1 - U0) * x) / (W - 1);
        const q = out.map(P(u, v));
        if (q.x < 0 || q.y < 0 || q.x >= S - 1 || q.y >= S - 1) continue;
        const qx = q.x | 0;
        const qy = q.y | 0;
        const fx = q.x - qx;
        const fy = q.y - qy;
        const j = qy * S + qx;
        for (let k = 0; k < 3; k++) {
          const b = out.probs.subarray(k * S * S, (k + 1) * S * S);
          const top = b[j] * (1 - fx) + b[j + 1] * fx;
          const bot = b[j + S] * (1 - fx) + b[j + S + 1] * fx;
          this.net[k * N + i] += top * (1 - fy) + bot * fy;
        }
      }
    }
    this.netCount++;
  }

  maps() {
    const { W, H } = this;
    const gray = this.sum.map((s) => s / this.count);
    const R = ridgeMap(gray, this.mask, W, H);
    const net = this.netCount ? this.net.map((v) => v / this.netCount) : null;
    return { R, net, mask: this.mask.slice(), W, H };
  }

  creasePoints(limit = 900) {
    if (!this.count) return [];
    const { W, H } = this;
    const gray = this.sum.map((s) => s / this.count);
    const R = ridgeMap(gray, this.mask, W, H);
    const pts = [];
    for (let y = 0; y < H; y += 2) {
      for (let x = 0; x < W; x += 2) {
        if (R[y * W + x] > 0.45) pts.push({ u: U0 + ((U1 - U0) * x) / (W - 1), v: V0 + ((V1 - V0) * y) / (H - 1), s: R[y * W + x] });
      }
    }
    return pts.sort((a, b) => b.s - a.s).slice(0, limit);
  }

  analyze(prior, weight = 1) {
    if (!this.count) return null;
    const current = this.maps();
    const maps = blendMaps(current, prior, weight);
    const res = extractLines(maps);
    return { ...res, maps, brightness: this.brightness, frames: this.count, netFrames: this.netCount };
  }
}

function sample(data, w, h, x, y) {
  if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) return 0;
  const x0 = x | 0;
  const y0 = y | 0;
  const fx = x - x0;
  const fy = y - y0;
  const i = (y0 * w + x0) * 4;
  const j = i + w * 4;
  const lum = (k) => data[k] * 0.3 + data[k + 1] * 0.59 + data[k + 2] * 0.11;
  const top = lum(i) * (1 - fx) + lum(i + 4) * fx;
  const bot = lum(j) * (1 - fx) + lum(j + 4) * fx;
  return top * (1 - fy) + bot * fy;
}
