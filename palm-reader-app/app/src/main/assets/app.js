import { FilesetResolver, HandLandmarker } from "./lib/vision_bundle.js";
import { PalmScanner, palmFrame, palmOutline, checkFraming } from "./palmscan.js";
import { PalmNet } from "./palmnet.js";

const $ = (id) => document.getElementById(id);
const video = $("video");
const stage = $("stage");
const ctx = stage.getContext("2d");
const statusEl = $("status");
const guide = $("guide");
const sheet = $("sheet");
const shutter = $("shutter");
const thumb = $("thumb");

const LINE_STYLE = {
  heart: { color: "#ff7a9a", name: "हृदय रेखा", at: 0.45 },
  head: { color: "#7ad7ff", name: "मस्तिष्क रेखा", at: 0.8 },
  life: { color: "#ffd27a", name: "जीवन रेखा", at: 0.75 },
  fate: { color: "#b7ff8a", name: "भाग्य रेखा", at: 0.3 },
  sun: { color: "#ffb347", name: "सूर्य रेखा", at: 0.5 }
};

const SCAN_MS = 4200;
const SAMPLE_EVERY = 280;
const NET_AT = [0.1, 0.45, 0.8];
const PROFILE_KEY = "palm.profiles.v1";

const scanner = new PalmScanner();

const state = {
  facing: "environment",
  stream: null,
  torch: false,
  torchUserOff: false,
  light: 255,
  lightAt: 0,
  darkSince: 0,
  landmarker: null,
  net: null,
  netJobs: [],
  netBusy: false,
  finishing: false,
  elementKey: "",
  sig: null,
  sigFrames: 0,
  filters: null,
  mode: "scan",
  raw: null,
  smooth: null,
  handLabel: "",
  lostAt: 0,
  scanning: false,
  scanStart: 0,
  lastSample: 0,
  previewAt: 0,
  creases: [],
  result: null,
  resultAt: 0,
  reading: null,
  lastVideoTime: -1,
  lastShot: null,
  width: 0,
  height: 0,
  dpr: 1
};

function resize() {
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.width = window.innerWidth;
  state.height = window.innerHeight;
  stage.width = Math.round(state.width * state.dpr);
  stage.height = Math.round(state.height * state.dpr);
}

function setStatus(text) {
  if (statusEl.textContent !== text) statusEl.textContent = text;
}

let toastTimer = 0;
function toast(text, ms = 1800) {
  const el = $("toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), ms);
}

const lightCanvas = document.createElement("canvas");
lightCanvas.width = 48;
lightCanvas.height = 36;
const lightCtx = lightCanvas.getContext("2d", { willReadFrequently: true });

function torchTrack() {
  const track = state.stream && state.stream.getVideoTracks()[0];
  if (!track || track.readyState !== "live") return null;
  const caps = track.getCapabilities ? track.getCapabilities() : {};
  return caps.torch ? track : null;
}

async function setTorch(on) {
  const track = torchTrack();
  if (!track) return false;
  await track.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {});
  state.torch = on;
  $("flashBtn").classList.toggle("on", on);
  return true;
}

function measureLight() {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  let x0 = vw * 0.25;
  let y0 = vh * 0.25;
  let x1 = vw * 0.75;
  let y1 = vh * 0.75;
  if (state.raw) {
    const pts = [0, 1, 5, 9, 13, 17].map((k) => state.raw[k]);
    x0 = Math.max(0, Math.min(...pts.map((p) => p.x)) * vw);
    x1 = Math.min(vw, Math.max(...pts.map((p) => p.x)) * vw);
    y0 = Math.max(0, Math.min(...pts.map((p) => p.y)) * vh);
    y1 = Math.min(vh, Math.max(...pts.map((p) => p.y)) * vh);
  }
  if (x1 - x0 < 4 || y1 - y0 < 4) return state.light;
  lightCtx.drawImage(video, x0, y0, x1 - x0, y1 - y0, 0, 0, 48, 36);
  const d = lightCtx.getImageData(0, 0, 48, 36).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  return sum / (d.length / 4);
}

function autoTorch(now) {
  if (now - state.lightAt < 600) return;
  state.lightAt = now;
  state.light = measureLight();
  if (state.torch || state.torchUserOff || state.light >= 75 || !torchTrack()) {
    state.darkSince = 0;
    return;
  }
  if (!state.darkSince) state.darkSince = now;
  if (now - state.darkSince > 1200) {
    state.darkSince = 0;
    setTorch(true).then((done) => done && toast("रोशनी कम है — फ़्लैश अपने आप चालू किया"));
  }
}

function stopCamera() {
  const stream = state.stream;
  if (!stream) return;
  const track = stream.getVideoTracks()[0];
  if (state.torch && track) track.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
  stream.getTracks().forEach((t) => t.stop());
  state.stream = null;
  state.torch = false;
  $("flashBtn").classList.remove("on");
  if (state.scanning) {
    state.scanning = false;
    state.finishing = false;
    state.creases = [];
    shutter.classList.remove("busy");
  }
}

async function startCamera() {
  if (state.stream) state.stream.getTracks().forEach((t) => t.stop());
  state.torch = false;
  $("flashBtn").classList.remove("on");
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: state.facing, width: { ideal: 1920 }, height: { ideal: 1080 } }
    });
  } catch (err) {
    setStatus("कैमरा अनुमति आवश्यक है");
    return;
  }
  video.srcObject = state.stream;
  await video.play().catch(() => {});
  state.lastVideoTime = -1;
}

async function loadModel() {
  const files = await FilesetResolver.forVisionTasks(new URL("lib", location.href).href);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: new URL("models/hand_landmarker.task", location.href).href, delegate },
    runningMode: "VIDEO",
    numHands: 1,
    minHandDetectionConfidence: 0.55,
    minHandPresenceConfidence: 0.55,
    minTrackingConfidence: 0.5
  });
  try {
    state.landmarker = await HandLandmarker.createFromOptions(files, options("GPU"));
  } catch (err) {
    state.landmarker = await HandLandmarker.createFromOptions(files, options("CPU"));
  }
}

function coverRect() {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const scale = Math.max(state.width / vw, state.height / vh);
  return { scale, dx: (state.width - vw * scale) / 2, dy: (state.height - vh * scale) / 2, vw, vh };
}

function toScreen(points) {
  const r = coverRect();
  const mirror = state.facing === "user";
  return points.map((p) => {
    let x = p.x * r.vw * r.scale + r.dx;
    const y = p.y * r.vh * r.scale + r.dy;
    if (mirror) x = state.width - x;
    return { x, y };
  });
}

class OneEuro {
  constructor(minCutoff, beta) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.x = null;
    this.dx = 0;
    this.t = 0;
  }

  alpha(cutoff, dt) {
    const r = 2 * Math.PI * cutoff * dt;
    return r / (r + 1);
  }

  filter(value, t) {
    if (this.x === null) {
      this.x = value;
      this.t = t;
      return value;
    }
    const dt = Math.max(1e-3, (t - this.t) / 1000);
    this.t = t;
    const d = (value - this.x) / dt;
    this.dx += (d - this.dx) * this.alpha(1, dt);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += (value - this.x) * this.alpha(cutoff, dt);
    return this.x;
  }
}

function smoothPoints(points) {
  const now = performance.now();
  if (!state.smooth || !state.filters || state.filters.length !== points.length) {
    state.filters = points.map(() => [new OneEuro(1.2, 0.012), new OneEuro(1.2, 0.012)]);
  }
  state.smooth = points.map((p, i) => ({
    x: state.filters[i][0].filter(p.x, now),
    y: state.filters[i][1].filter(p.y, now)
  }));
  return state.smooth;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function catmull(points, t) {
  const n = points.length - 1;
  const f = Math.min(t * n, n - 0.0001);
  const i = Math.floor(f);
  const u = f - i;
  const p0 = points[Math.max(i - 1, 0)];
  const p1 = points[i];
  const p2 = points[i + 1];
  const p3 = points[Math.min(i + 2, n)];
  const u2 = u * u;
  const u3 = u2 * u;
  const c = (a, b, cc, d) =>
    0.5 * (2 * b + (-a + cc) * u + (2 * a - 5 * b + 4 * cc - d) * u2 + (-a + 3 * b - 3 * cc + d) * u3);
  return { x: c(p0.x, p1.x, p2.x, p3.x), y: c(p0.y, p1.y, p2.y, p3.y) };
}

function strokeCurve(points, progress) {
  if (points.length < 2) return;
  const steps = points.length * 4;
  const total = Math.max(1, Math.floor(steps * progress));
  ctx.beginPath();
  for (let i = 0; i <= total; i++) {
    const p = catmull(points, i / steps);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

function layoutLabels(items, size) {
  ctx.font = `${size}px Tiro`;
  const h = size * 1.6;
  const boxes = items.map((it) => {
    const w = ctx.measureText(it.text).width + size;
    return {
      ...it,
      w,
      h,
      x: Math.max(w / 2 + 6, Math.min(state.width - w / 2 - 6, it.at.x)),
      y: Math.max(130, Math.min(state.height - 230, it.at.y))
    };
  });
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const ox = (a.w + b.w) / 2 + 4 - Math.abs(a.x - b.x);
        const oy = (a.h + b.h) / 2 + 3 - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        const dir = a.y <= b.y ? 1 : -1;
        a.y -= (oy / 2) * dir;
        b.y += (oy / 2) * dir;
      }
    }
  }
  return boxes;
}

function drawLabel(box, size) {
  ctx.font = `${size}px Tiro`;
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.strokeStyle = box.color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(box.x - box.w / 2, box.y - box.h / 2, box.w, box.h, box.h / 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = box.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(box.text, box.x, box.y + 1);
}

function drawSkeleton(lm, alpha) {
  ctx.save();
  ctx.strokeStyle = `rgba(255,210,122,${alpha * 0.35})`;
  ctx.lineWidth = 1;
  [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]].forEach((chain) => {
    ctx.beginPath();
    chain.forEach((k, i) => (i ? ctx.lineTo(lm[k].x, lm[k].y) : ctx.moveTo(lm[k].x, lm[k].y)));
    ctx.stroke();
  });
  ctx.fillStyle = `rgba(255,210,122,${alpha})`;
  lm.forEach((p) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
    ctx.fill();
  });

  const outline = palmOutline(lm);
  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = -performance.now() / 40;
  ctx.strokeStyle = `rgba(255,153,51,${alpha * 0.8})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  outline.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawResult(lm, now) {
  const P = palmFrame(lm);
  const palmSize = dist(lm[0], lm[9]);
  const thick = Math.max(1.6, palmSize * 0.011);
  const progress = Math.min(1, (now - state.resultAt) / 1400);
  const map = (pts) => pts.map((p) => P(p.u, p.v));

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  state.result.minor.forEach((m) => {
    const pts = map(m.points);
    ctx.strokeStyle = "rgba(40,16,6,0.45)";
    ctx.lineWidth = Math.max(1, thick * 0.55) + 1.5;
    strokeCurve(pts, progress);
    ctx.strokeStyle = `rgba(255,250,240,${0.6 + Math.min(1, m.strength) * 0.35})`;
    ctx.lineWidth = Math.max(1, thick * 0.55);
    strokeCurve(pts, progress);
  });

  const entries = Object.entries(state.result.lines);
  entries.forEach(([key, line], idx) => {
    const style = LINE_STYLE[key];
    const pts = map(line.points);
    const local = Math.max(0, Math.min(1, progress * 1.5 - idx * 0.12));
    if (local <= 0) return;
    const w = thick * (0.85 + Math.min(1, line.strength) * 0.4);
    ctx.strokeStyle = "rgba(40,16,6,0.55)";
    ctx.lineWidth = w + 2;
    strokeCurve(pts, local);
    ctx.strokeStyle = style.color;
    ctx.lineWidth = w;
    strokeCurve(pts, local);
    if (local >= 1) {
      const spark = catmull(pts, (now / 2400 + idx * 0.21) % 1);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, w * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  if (progress >= 1) {
    const size = Math.max(11, Math.min(15, palmSize * 0.07));
    const items = entries.map(([key, line]) => {
      const style = LINE_STYLE[key];
      const p = catmull(map(line.points), style.at);
      return { text: style.name, color: style.color, at: { x: p.x, y: p.y - size * 1.4 } };
    });
    layoutLabels(items, size).forEach((box) => drawLabel(box, size));
  }
  ctx.restore();
}

function drawScan(lm, now) {
  const xs = lm.map((p) => p.x);
  const ys = lm.map((p) => p.y);
  const pad = 20;
  const x0 = Math.min(...xs) - pad;
  const x1 = Math.max(...xs) + pad;
  const y0 = Math.min(...ys) - pad;
  const y1 = Math.max(...ys) + pad;
  const t = Math.max(0, Math.min(1, (now - state.scanStart) / SCAN_MS));
  const sweep = (Math.sin(t * Math.PI * 4 - Math.PI / 2) + 1) / 2;
  const y = y0 + (y1 - y0) * sweep;

  ctx.save();
  if (state.creases.length) {
    const P = palmFrame(lm);
    state.creases.forEach((c) => {
      const p = P(c.u, c.v);
      ctx.fillStyle = `rgba(255,170,60,${0.25 + c.s * 0.6})`;
      ctx.fillRect(p.x - 1.2, p.y - 1.2, 2.4, 2.4);
    });
  }
  ctx.strokeStyle = "rgba(255,153,51,0.9)";
  ctx.lineWidth = 3;
  const c = 22;
  [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach(([x, yy, sx, sy]) => {
    ctx.beginPath();
    ctx.moveTo(x, yy + c * sy);
    ctx.lineTo(x, yy);
    ctx.lineTo(x + c * sx, yy);
    ctx.stroke();
  });
  const grad = ctx.createLinearGradient(0, y - 60, 0, y + 4);
  grad.addColorStop(0, "rgba(255,153,51,0)");
  grad.addColorStop(1, "rgba(255,153,51,0.35)");
  ctx.fillStyle = grad;
  ctx.fillRect(x0, y - 60, x1 - x0, 64);
  ctx.shadowColor = "#ff9933";
  ctx.shadowBlur = 20;
  ctx.fillStyle = "#ffd27a";
  ctx.fillRect(x0, y - 1.5, x1 - x0, 3);
  ctx.restore();

  if (state.finishing) return;
  const phase = t < 0.35 ? "हथेली पढ़ी जा रही है" : t < 0.75 ? "रेखाएँ खोजी जा रही हैं" : "विश्लेषण हो रहा है";
  setStatus(`${phase}… ${Math.round(t * 100)}%`);
}

function scanTick(now) {
  if (now < state.scanStart) return;
  if (now - state.lastSample >= SAMPLE_EVERY && state.raw) {
    const fit = checkFraming(state.raw, video.videoWidth, video.videoHeight);
    if (fit === "ok") {
      scanner.addFrame(video, state.raw);
      addSignature(state.raw);
      state.lastSample = now;
    }
  }
  const t = (now - state.scanStart) / SCAN_MS;
  const due = NET_AT[state.netJobs.length];
  if (state.net && !state.netBusy && due !== undefined && t >= due && scanner.count > 0 && state.raw) {
    const shot = state.net.capture(video, state.raw);
    state.netBusy = true;
    const job = state.net
      .infer(shot)
      .then((out) => scanner.addNetFrame(out))
      .catch(() => {})
      .finally(() => (state.netBusy = false));
    state.netJobs.push(job);
  }
  if (scanner.count >= 3 && ((t > 0.5 && state.previewAt === 0) || (t > 0.8 && state.previewAt === 1))) {
    state.creases = scanner.creasePoints();
    state.previewAt++;
  }
  if (t >= 1 && !state.finishing) finishScan();
}

function frame(now) {
  requestAnimationFrame(frame);
  const W = state.width;
  const H = state.height;
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  if (video.readyState < 2 || !video.videoWidth) return;

  const r = coverRect();
  ctx.save();
  if (state.facing === "user") {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, r.dx, r.dy, r.vw * r.scale, r.vh * r.scale);
  ctx.restore();

  autoTorch(now);

  if (!state.landmarker) {
    setStatus("मॉडल लोड हो रहा है…");
    return;
  }

  if (video.currentTime !== state.lastVideoTime) {
    state.lastVideoTime = video.currentTime;
    const res = state.landmarker.detectForVideo(video, performance.now());
    if (res.landmarks && res.landmarks.length) {
      state.raw = res.landmarks[0];
      const label = res.handedness?.[0]?.[0]?.categoryName || "";
      state.handLabel = state.facing === "user" ? label : label === "Left" ? "Right" : "Left";
      state.lostAt = 0;
    } else if (state.raw) {
      if (!state.lostAt) state.lostAt = now;
      if (now - state.lostAt > 400) {
        state.raw = null;
        state.smooth = null;
      }
    }
  }

  guide.classList.toggle("hidden", !!state.raw);

  if (state.scanning && !state.finishing && !state.raw && state.lostAt && now - state.lostAt > 900) {
    abortScan("हाथ फ्रेम से हट गया — फिर से स्कैन करें");
  }

  if (state.finishing) setStatus("बारीकी से विश्लेषण हो रहा है…");

  if (!state.raw) {
    if (state.finishing) return;
    setStatus(state.result ? "हथेली फिर से दिखाएँ" : "हथेली कैमरे के सामने रखें");
    return;
  }

  const lm = smoothPoints(toScreen(state.raw));

  if (state.scanning) {
    drawSkeleton(lm, 0.5);
    drawScan(lm, now);
    if (state.finishing) setStatus("बारीकी से विश्लेषण हो रहा है…");
    else scanTick(now);
    return;
  }

  if (state.result) {
    drawSkeleton(lm, 0.25);
    drawResult(lm, now);
    setStatus(state.mode === "photo" ? "फोटो लेने के लिए बटन दबाएँ" : "दोबारा पढ़ने के लिए स्कैन दबाएँ");
    return;
  }

  drawSkeleton(lm, 0.8);
  const fit = checkFraming(state.raw, video.videoWidth, video.videoHeight);
  if (fit === "frame") setStatus("पूरी हथेली फ्रेम में लाएँ");
  else if (fit === "far") setStatus("हाथ थोड़ा पास लाएँ");
  else setStatus("हथेली स्थिर रखें और स्कैन दबाएँ");
}

function startScan() {
  if (!state.raw) {
    toast("पहले हथेली कैमरे के सामने लाएँ");
    return;
  }
  const fit = checkFraming(state.raw, video.videoWidth, video.videoHeight);
  if (fit !== "ok") {
    toast(fit === "far" ? "हाथ थोड़ा पास लाएँ" : "पूरी हथेली फ्रेम में लाएँ");
    return;
  }
  let delay = 0;
  if (!state.torch && !state.torchUserOff && state.light < 85 && torchTrack()) {
    setTorch(true);
    toast("रोशनी कम है — फ़्लैश अपने आप चालू किया");
    delay = 800;
  }
  scanner.reset();
  state.netJobs = [];
  state.finishing = false;
  state.sig = null;
  state.sigFrames = 0;
  state.result = null;
  state.reading = null;
  state.creases = [];
  state.previewAt = 0;
  state.lastSample = 0;
  state.scanning = true;
  state.scanStart = performance.now() + delay;
  shutter.classList.add("busy");
  setMode("scan");
  closeSheet();
}

function abortScan(message) {
  state.scanning = false;
  state.finishing = false;
  state.creases = [];
  shutter.classList.remove("busy");
  toast(message, 2400);
}

async function finishScan() {
  if (scanner.count < 4) {
    abortScan("हाथ स्थिर नहीं रहा — फिर से स्कैन करें");
    return;
  }
  state.finishing = true;
  const wait = new Promise((resolve) => setTimeout(resolve, 15000));
  await Promise.race([Promise.all(state.netJobs), wait]);
  await new Promise((resolve) => setTimeout(resolve, 30));
  if (!state.scanning) return;
  const profile = findProfile();
  const px = state.raw.map((q) => ({ x: q.x * video.videoWidth, y: q.y * video.videoHeight }));
  state.elementKey = (profile && profile.element) || handElement(px);
  const result = scanner.analyze(profile && profile.maps, profile ? Math.min(profile.count, 4) : 0);
  saveProfile(profile, result.maps);
  state.scanning = false;
  state.finishing = false;
  shutter.classList.remove("busy");
  state.creases = [];
  state.result = result;
  state.resultAt = performance.now();
  state.reading = buildReading(result, state.raw);
  renderReading(state.reading);
  if (navigator.vibrate) navigator.vibrate(60);
  setTimeout(openSheet, 1500);
  setMode("photo");
  if (result.brightness < 70) toast("रोशनी कम है — फ़्लैश चालू करके फिर स्कैन करें", 2600);
  else if (profile) toast("आपकी पिछली स्कैन से मिलाकर स्थिर परिणाम ✓", 2200);
}

const SIG_PAIRS = [[0, 5], [0, 9], [0, 13], [0, 17], [1, 5], [2, 5], [5, 9], [9, 13], [13, 17], [5, 6], [9, 10], [13, 14], [17, 18]];

function addSignature(raw) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const p = raw.map((q) => ({ x: q.x * vw, y: q.y * vh }));
  const base = dist(p[5], p[17]) || 1;
  const values = SIG_PAIRS.map(([a, b]) => dist(p[a], p[b]) / base);
  const cross = (p[5].x - p[0].x) * (p[17].y - p[0].y) - (p[5].y - p[0].y) * (p[17].x - p[0].x);
  const side = (cross > 0) !== (state.facing === "user") ? 1 : -1;
  if (!state.sig) state.sig = { side, values: values.map(() => 0) };
  state.sig.values = state.sig.values.map((v, i) => v + values[i]);
  state.sigFrames++;
}

function currentSignature() {
  if (!state.sig || !state.sigFrames) return null;
  return { side: state.sig.side, values: state.sig.values.map((v) => v / state.sigFrames) };
}

function toB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromB64(text) {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function packMaps(maps) {
  const q = (arr) => toB64(Uint8Array.from(arr, (v) => Math.round(Math.max(0, Math.min(1, v)) * 255)));
  return { W: maps.W, H: maps.H, R: q(maps.R), mask: toB64(maps.mask), net: maps.net ? q(maps.net) : null };
}

function unpackMaps(packed) {
  const f = (text) => Float32Array.from(fromB64(text), (v) => v / 255);
  return { W: packed.W, H: packed.H, R: f(packed.R), mask: fromB64(packed.mask), net: packed.net ? f(packed.net) : null };
}

function loadProfiles() {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY)) || [];
  } catch (err) {
    return [];
  }
}

function sigDistance(a, b) {
  if (a.side !== b.side || a.values.length !== b.values.length) return Infinity;
  return a.values.reduce((sum, v, i) => sum + Math.abs(v - b.values[i]) / Math.max(0.05, b.values[i]), 0) / a.values.length;
}

function findProfile() {
  const sig = currentSignature();
  if (!sig) return null;
  let best = null;
  let bestD = 0.075;
  loadProfiles().forEach((p) => {
    const d = sigDistance(sig, p.sig);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  });
  if (!best) return null;
  try {
    return { ...best, maps: unpackMaps(best.maps) };
  } catch (err) {
    return null;
  }
}

function saveProfile(profile, maps) {
  const sig = currentSignature();
  if (!sig || !maps) return;
  const list = loadProfiles().filter((p) => !profile || p.id !== profile.id);
  const count = profile ? profile.count + 1 : 1;
  const mixed = profile
    ? { side: sig.side, values: sig.values.map((v, i) => (profile.sig.values[i] * Math.min(profile.count, 4) + v) / (Math.min(profile.count, 4) + 1)) }
    : sig;
  list.unshift({ id: profile ? profile.id : `h${Date.now()}`, sig: mixed, element: state.elementKey, count, at: Date.now(), maps: packMaps(maps) });
  for (let keep = Math.min(list.length, 6); keep > 0; keep--) {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(list.slice(0, keep)));
      return;
    } catch (err) {
      continue;
    }
  }
}

const ELEMENTS = {
  earth: {
    name: "पृथ्वी हस्त",
    nature: "चौकोर हथेली और छोटी उँगलियाँ — आप भरोसेमंद, मेहनती और ज़मीन से जुड़े व्यक्ति हैं।",
    dir: "दक्षिण-पश्चिम (नैऋत्य कोण)",
    tip: "तिजोरी और भारी सामान नैऋत्य कोण में रखें, स्थिरता और धन-संचय बढ़ेगा।",
    color: "पीला व भूरा",
    day: "शनिवार"
  },
  water: {
    name: "जल हस्त",
    nature: "लंबी हथेली और लंबी उँगलियाँ — आप भावुक, संवेदनशील और कल्पनाशील हैं।",
    dir: "उत्तर दिशा",
    tip: "उत्तर दिशा में कांच के पात्र में साफ़ जल या छोटा फव्वारा रखें, धन-प्रवाह बना रहेगा।",
    color: "नीला व सफ़ेद",
    day: "सोमवार"
  },
  fire: {
    name: "अग्नि हस्त",
    nature: "लंबी हथेली और छोटी उँगलियाँ — आप ऊर्जावान, साहसी और नेतृत्व करने वाले हैं।",
    dir: "दक्षिण-पूर्व (आग्नेय कोण)",
    tip: "आग्नेय कोण में रोज़ शाम दीपक जलाएँ, आत्मविश्वास और यश बढ़ेगा।",
    color: "लाल व केसरिया",
    day: "मंगलवार"
  },
  air: {
    name: "वायु हस्त",
    nature: "चौकोर हथेली और लंबी उँगलियाँ — आप बुद्धिमान, जिज्ञासु और बातचीत में कुशल हैं।",
    dir: "उत्तर-पश्चिम (वायव्य कोण)",
    tip: "वायव्य कोण में धातु की विंड-चाइम लगाएँ, नए अवसर और अच्छे मित्र मिलेंगे।",
    color: "सफ़ेद व हल्का स्लेटी",
    day: "बुधवार"
  }
};

function handElement(lm) {
  const palmLen = dist(lm[0], lm[9]);
  const wide = dist(lm[5], lm[17]) / palmLen;
  const finger = (dist(lm[9], lm[10]) + dist(lm[10], lm[11]) + dist(lm[11], lm[12])) / palmLen;
  const square = wide > 0.78;
  const longFingers = finger > 0.98;
  return square ? (longFingers ? "air" : "earth") : longFingers ? "water" : "fire";
}

function extent(points, key) {
  const vals = points.map((p) => p[key]);
  return { min: Math.min(...vals), max: Math.max(...vals), span: Math.max(...vals) - Math.min(...vals) };
}

function buildReading(result, rawLm) {
  const L = result.lines;
  const el = ELEMENTS[state.elementKey || handElement(rawLm)];
  const rows = [];
  const remedies = [];
  const sunRemedy = "पूर्व दिशा की खिड़की खुली रखें और सुबह सूर्य को जल अर्पित करें।";
  const familyRemedy = "दक्षिण-पश्चिम दीवार पर परिवार की हँसती तस्वीर लगाएँ, रिश्ते मधुर होंगे।";

  if (L.life) {
    const len = extent(L.life.points, "v").span / 0.76;
    const start = L.life.points.reduce((a, p) => (p.v < a.v ? p : a));
    const wide = extent(L.life.points, "u").max - start.u > 0.28;
    const long = len > 0.72 || (L.life.toEdge && len > 0.45);
    let text = long
      ? L.life.strength > 0.55
        ? "लंबी और गहरी — अच्छा स्वास्थ्य, भरपूर ऊर्जा और दीर्घायु के संकेत।"
        : "लंबी है — जीवन में स्थिरता और अच्छी सहनशक्ति।"
      : "छोटी दिखती है — इसका अर्थ कम आयु नहीं, बल्कि जीवन में तेज़ बदलाव और स्वतंत्र सोच है।";
    if (wide) text += " अंगूठे के चारों ओर चौड़ा घेरा — उत्साही और जोशीला स्वभाव।";
    rows.push(["जीवन रेखा", text]);
    if (!long || L.life.strength < 0.45) remedies.push(sunRemedy);
  } else {
    rows.push(["जीवन रेखा", "साफ़ नहीं दिखी — अच्छी रोशनी में दोबारा स्कैन करें। सेहत और दिनचर्या का ध्यान रखें।"]);
    remedies.push(sunRemedy);
  }

  if (L.head) {
    const pts = [...L.head.points].sort((a, b) => a.u - b.u);
    const s = pts[0];
    const e = pts[pts.length - 1];
    const slope = (e.v - s.v) / Math.max(0.05, e.u - s.u);
    let text = slope < 0.18
      ? "सीधी है — व्यावहारिक, तर्कशील और योजनाबद्ध सोच।"
      : "नीचे की ओर झुकी है — रचनात्मक, कल्पनाशील और कलात्मक मन।";
    if (e.u - s.u > 0.7) text += " लंबी रेखा — गहराई से सोचने की क्षमता।";
    if (L.life) {
      const ls = L.life.points.reduce((a, p) => (p.v < a.v ? p : a));
      text += Math.hypot(ls.u - s.u, ls.v - s.v) < 0.09
        ? " जीवन रेखा से जुड़ी शुरुआत — सोच-समझकर कदम उठाने वाले।"
        : " जीवन रेखा से अलग शुरुआत — आत्मनिर्भर और साहसी।";
    }
    rows.push(["मस्तिष्क रेखा", text]);
    if (slope >= 0.18) remedies.push("काम या पढ़ाई करते समय ईशान कोण (उत्तर-पूर्व) की ओर मुख करके बैठें।");
  } else {
    rows.push(["मस्तिष्क रेखा", "साफ़ नहीं दिखी — अधिक रोशनी में दोबारा स्कैन करें।"]);
  }

  if (L.heart) {
    const end = L.heart.points.reduce((a, p) => (p.u < a.u ? p : a));
    let text = end.u < 0.18
      ? "तर्जनी तक जाती है — आदर्शवादी और सच्चे प्रेम वाले।"
      : end.u < 0.42
        ? "तर्जनी-मध्यमा के बीच समाप्त — संतुलित और समझदार प्रेम।"
        : "मध्यमा के नीचे समाप्त — व्यावहारिक, भावनाएँ कम जताने वाले।";
    if (extent(L.heart.points, "v").span > 0.12) text += " घुमावदार रेखा — खुले दिल वाले और स्नेही।";
    rows.push(["हृदय रेखा", text]);
    if (end.u >= 0.42) remedies.push(familyRemedy);
  } else {
    rows.push(["हृदय रेखा", "हल्की है — भावनाएँ मन में रखने वाले।"]);
    remedies.push(familyRemedy);
  }

  if (L.fate) {
    const fromWrist = extent(L.fate.points, "v").max > 0.85;
    let text = fromWrist ? "कलाई के पास से शुरू — कम उम्र से ही करियर की दिशा तय।" : "हथेली के बीच से शुरू — उम्र के साथ बढ़ती सफलता।";
    if (L.fate.strength > 0.55) text += " गहरी रेखा — मज़बूत करियर।";
    rows.push(["भाग्य रेखा", text]);
  } else {
    rows.push(["भाग्य रेखा", "स्पष्ट नहीं — आप अपना भाग्य खुद बनाने वाले हैं।"]);
    remedies.push("उत्तर दिशा (कुबेर स्थान) साफ़ और खुली रखें, करियर में उन्नति होगी।");
  }

  if (L.sun) rows.push(["सूर्य रेखा", "मौजूद है — नाम, यश और रचनात्मक सफलता के योग।"]);

  const minorCount = result.minor.length;
  if (minorCount >= 7) rows.push(["छोटी रेखाएँ", `${minorCount} रेखाएँ — संवेदनशील और गहराई से सोचने वाले।`]);
  else if (minorCount > 0) rows.push(["छोटी रेखाएँ", `${minorCount} रेखाएँ — संतुलित और शांत स्वभाव।`]);

  const majorCount = Object.keys(L).length;
  return {
    hand: state.handLabel === "Left" ? "बायाँ हाथ" : "दायाँ हाथ",
    element: el,
    rows,
    remedies: remedies.slice(0, 2),
    majorCount,
    minorCount,
    weak: majorCount < 2,
    number: ((majorCount * 3 + Object.keys(ELEMENTS).indexOf(state.elementKey) * 2 + 1) % 9) + 1
  };
}

function renderReading(r) {
  const el = r.element;
  const rows = r.rows.map(([title, text]) => `<div class="row"><b>${title}:</b> ${text}</div>`).join("");
  const remedies = r.remedies.map((t) => `<div>• ${t}</div>`).join("");
  $("reading").innerHTML = `
    <div class="row">
      <span class="tag">${r.hand}</span>
      <span class="tag">${el.name}</span>
      <span class="tag">${r.majorCount} मुख्य + ${r.minorCount} छोटी रेखाएँ</span>
    </div>
    ${r.weak ? `<div class="row warn">रेखाएँ पूरी तरह साफ़ नहीं दिखीं। अच्छी रोशनी में हथेली को कैमरे से 15–20 सेमी दूर रखकर फिर स्कैन करें।</div>` : ""}
    <div class="row">${el.nature}</div>
    ${rows}
    <div class="vastu">
      <div><b>वास्तु अनुसार शुभ दिशा:</b> ${el.dir}</div>
      <div>• ${el.tip}</div>
      ${remedies}
      <div><b>शुभ रंग:</b> ${el.color} &nbsp;·&nbsp; <b>शुभ अंक:</b> ${r.number} &nbsp;·&nbsp; <b>शुभ दिन:</b> ${el.day}</div>
    </div>
    <div class="note">केवल मनोरंजन हेतु · Made By Ansh</div>`;
}

function openSheet() {
  if (state.reading) sheet.classList.add("open");
}

function closeSheet() {
  sheet.classList.remove("open");
}

function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll(".mode").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
  shutter.classList.toggle("photo", mode === "photo");
}

function wrapText(g, text, maxWidth) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  words.forEach((w) => {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  return lines;
}

function composePhoto() {
  const out = document.createElement("canvas");
  const g = out.getContext("2d");
  const W = stage.width;
  const H = stage.height;
  const d = state.dpr;
  const r = state.reading;
  const pad = 18 * d;
  const lineH = 21 * d;
  const font = `${15 * d}px Tiro`;
  const maxW = W - pad * 4;

  const body = r
    ? [
        [`${r.hand} · ${r.element.name} · ${r.majorCount} मुख्य + ${r.minorCount} छोटी रेखाएँ`, "#7a1f1f"],
        [r.element.nature, "#3b2414"],
        ...r.rows.map(([t, x]) => [`${t}: ${x}`, "#3b2414"]),
        [`वास्तु शुभ दिशा: ${r.element.dir}`, "#b35400"],
        [r.element.tip, "#b35400"],
        ...r.remedies.map((t) => [t, "#b35400"]),
        [`शुभ रंग: ${r.element.color} · शुभ अंक: ${r.number} · शुभ दिन: ${r.element.day}`, "#7a1f1f"]
      ]
    : [];
  g.font = font;
  const wrapped = body.flatMap(([t, c]) => wrapText(g, t, maxW).map((l) => [l, c]));
  const panelH = wrapped.length ? wrapped.length * lineH + pad * 4.2 : 0;

  out.width = W;
  out.height = H + panelH;
  g.fillStyle = "#000";
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(stage, 0, 0);

  g.fillStyle = "rgba(0,0,0,0.45)";
  g.fillRect(0, 0, W, 64 * d);
  g.fillStyle = "#ffd27a";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `${24 * d}px Tiro`;
  g.fillText("हस्तरेखा · वास्तु पाम रीडर", W / 2, 32 * d);

  if (panelH) {
    const y0 = H;
    g.fillStyle = "#fff8ec";
    g.fillRect(0, y0, W, panelH);
    g.fillStyle = "#ff9933";
    g.fillRect(0, y0, W, 5 * d);
    g.textAlign = "left";
    g.textBaseline = "top";
    g.fillStyle = "#7a1f1f";
    g.font = `${20 * d}px Tiro`;
    g.fillText("ॐ  आपकी हस्तरेखा", pad * 2, y0 + pad);
    g.font = font;
    wrapped.forEach(([text, color], i) => {
      g.fillStyle = color;
      g.fillText(text, pad * 2, y0 + pad * 2.8 + i * lineH);
    });
  }

  g.textAlign = "right";
  g.textBaseline = "bottom";
  g.font = `bold ${17 * d}px Kalam`;
  g.fillStyle = panelH ? "#ff9933" : "#ffd27a";
  g.fillText("Made By Ansh", W - pad, out.height - pad * 0.6);
  return out;
}

function capture() {
  const flash = $("flash");
  flash.classList.add("on");
  requestAnimationFrame(() => requestAnimationFrame(() => flash.classList.remove("on")));
  const data = composePhoto().toDataURL("image/jpeg", 0.92);
  state.lastShot = data;
  thumb.style.backgroundImage = `url(${data})`;
  const name = `PalmReader_${Date.now()}.jpg`;
  if (window.Android && window.Android.savePhoto) {
    const ok = window.Android.savePhoto(data.split(",")[1], name);
    toast(ok ? "फोटो गैलरी में सहेजी गई ✓" : "फोटो सहेजने में समस्या");
  } else {
    const a = document.createElement("a");
    a.href = data;
    a.download = name;
    a.click();
    toast("फोटो डाउनलोड हो गई ✓");
  }
}

function bindUi() {
  shutter.addEventListener("click", () => {
    if (state.scanning) return;
    if (state.mode === "photo") capture();
    else startScan();
  });

  document.querySelectorAll(".mode").forEach((b) =>
    b.addEventListener("click", () => {
      if (state.scanning) return;
      setMode(b.dataset.mode);
      if (b.dataset.mode === "scan") closeSheet();
      else openSheet();
    })
  );

  $("flipBtn").addEventListener("click", async () => {
    if (state.scanning) return;
    state.facing = state.facing === "user" ? "environment" : "user";
    state.raw = null;
    state.smooth = null;
    await startCamera();
  });

  $("flashBtn").addEventListener("click", async () => {
    if (!torchTrack()) {
      toast("इस कैमरे में फ़्लैश उपलब्ध नहीं");
      return;
    }
    const on = !state.torch;
    state.torchUserOff = !on;
    await setTorch(on);
  });

  $("closeSheet").addEventListener("click", closeSheet);
  $("rescan").addEventListener("click", () => {
    closeSheet();
    setMode("scan");
    startScan();
  });
  $("saveReading").addEventListener("click", () => {
    closeSheet();
    requestAnimationFrame(() => requestAnimationFrame(capture));
  });

  thumb.addEventListener("click", () => {
    if (!state.lastShot) {
      toast("अभी कोई फोटो नहीं");
      return;
    }
    $("previewImg").src = state.lastShot;
    $("preview").classList.add("open");
  });
  $("closePreview").addEventListener("click", () => $("preview").classList.remove("open"));
  $("infoBtn").addEventListener("click", () => $("info").classList.add("open"));
  $("closeInfo").addEventListener("click", () => $("info").classList.remove("open"));
}

async function main() {
  resize();
  window.addEventListener("resize", resize);
  bindUi();
  await Promise.all([document.fonts.load("16px Tiro"), document.fonts.load("bold 16px Kalam")]).catch(() => {});
  requestAnimationFrame(frame);
  await startCamera();
  try {
    await loadModel();
  } catch (err) {
    setStatus("मॉडल लोड नहीं हो पाया");
  }
  try {
    state.net = await PalmNet.create(new URL("models/palmlines.onnx", location.href).href);
  } catch (err) {
    state.net = null;
  }
}

window.onCameraReady = () => {
  const track = state.stream && state.stream.getVideoTracks()[0];
  if (!track || track.readyState === "ended" || track.muted) startCamera();
};

window.onAppPause = stopCamera;

document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopCamera();
  else window.onCameraReady();
});

main();
