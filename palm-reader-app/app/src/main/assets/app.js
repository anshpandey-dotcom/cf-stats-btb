import { FilesetResolver, HandLandmarker } from "./lib/vision_bundle.js";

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
  heart: { color: "#ff7a9a", name: "हृदय रेखा" },
  head: { color: "#7ad7ff", name: "मस्तिष्क रेखा" },
  life: { color: "#ffd27a", name: "जीवन रेखा" },
  fate: { color: "#b7ff8a", name: "भाग्य रेखा" }
};

const state = {
  facing: "environment",
  stream: null,
  torch: false,
  landmarker: null,
  mode: "scan",
  hand: null,
  smooth: null,
  handLabel: "",
  seenAt: 0,
  lostAt: 0,
  steadySince: 0,
  lastCenter: null,
  scanning: false,
  scanStart: 0,
  reading: null,
  lastVideoTime: -1,
  lastShot: null,
  width: 0,
  height: 0,
  dpr: 1
};

const SCAN_MS = 2600;

function resize() {
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.width = window.innerWidth;
  state.height = window.innerHeight;
  stage.width = Math.round(state.width * state.dpr);
  stage.height = Math.round(state.height * state.dpr);
}

function setStatus(text) {
  statusEl.textContent = text;
}

let toastTimer = 0;
function toast(text) {
  const el = $("toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 1800);
}

async function startCamera() {
  if (state.stream) state.stream.getTracks().forEach((t) => t.stop());
  state.torch = false;
  $("flashBtn").classList.remove("on");
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: state.facing, width: { ideal: 1280 }, height: { ideal: 720 } }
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
  setStatus("मॉडल लोड हो रहा है…");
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
  setStatus("हथेली कैमरे के सामने रखें");
}

function coverRect() {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const scale = Math.max(state.width / vw, state.height / vh);
  return {
    scale,
    dx: (state.width - vw * scale) / 2,
    dy: (state.height - vh * scale) / 2,
    vw,
    vh
  };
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

function smoothPoints(points) {
  if (!state.smooth || state.smooth.length !== points.length) {
    state.smooth = points.map((p) => ({ ...p }));
    return state.smooth;
  }
  const a = 0.45;
  state.smooth = state.smooth.map((s, i) => ({
    x: s.x + (points[i].x - s.x) * a,
    y: s.y + (points[i].y - s.y) * a
  }));
  return state.smooth;
}

const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const mul = (a, k) => ({ x: a.x * k, y: a.y * k });
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function palmFrame(lm) {
  const width = sub(lm[17], lm[5]);
  const topL = lm[5];
  const topR = lm[17];
  const botL = add(lm[0], mul(width, -0.4));
  const botR = add(lm[0], mul(width, 0.55));
  return (u, v) => lerp(lerp(topL, topR, u), lerp(botL, botR, u), v);
}

function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

function handSeed(lm) {
  const palm = dist(lm[0], lm[9]);
  const ratios = [8, 12, 16, 20, 4].map((tip, i) => dist(lm[tip], lm[[5, 9, 13, 17, 2][i]]) / palm);
  return ratios.reduce((acc, r) => (acc * 31 + Math.round(r * 12)) >>> 0, 7);
}

function linePaths(lm, seed) {
  const rnd = seededRandom(seed);
  const j = (k = 0.035) => (rnd() - 0.5) * 2 * k;
  const P = palmFrame(lm);
  const headDip = 0.08 + rnd() * 0.12;
  return {
    heart: [
      P(0.97, 0.21 + j()),
      P(0.72, 0.21 + j()),
      P(0.45, 0.17 + j()),
      P(0.2 + j(0.05), 0.04)
    ],
    head: [
      P(-0.03, 0.3),
      P(0.3, 0.36 + j()),
      P(0.62, 0.42 + headDip * 0.6),
      P(0.82 + j(0.04), 0.44 + headDip)
    ],
    life: [
      P(-0.03, 0.31),
      P(0.16 + j(), 0.5),
      P(0.27 + j(), 0.72),
      P(0.3 + j(), 0.97)
    ],
    fate: [
      P(0.5 + j(), 0.98),
      P(0.48 + j(), 0.7),
      P(0.45 + j(), 0.42),
      P(0.4, 0.14 + j())
    ]
  };
}

function strokeCurve(points, progress) {
  const steps = 40;
  const total = Math.max(2, Math.floor(steps * progress));
  ctx.beginPath();
  for (let i = 0; i <= total; i++) {
    const p = catmull(points, i / steps);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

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

function drawLabel(text, at, color, size) {
  ctx.font = `${size}px Tiro`;
  const w = ctx.measureText(text).width + size;
  const h = size * 1.6;
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(at.x - w / 2, at.y - h / 2, w, h, h / 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, at.x, at.y + 1);
}

function drawHand(lm, now) {
  const palmSize = dist(lm[0], lm[9]);
  const progress = Math.min(1, (now - state.seenAt) / 900);
  const paths = linePaths(lm, state.reading ? state.reading.seed : handSeed(lm));
  const thick = Math.max(2.5, palmSize * 0.022);

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.strokeStyle = "rgba(255,210,122,0.18)";
  ctx.lineWidth = 1;
  [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]].forEach((chain) => {
    ctx.beginPath();
    chain.forEach((k, i) => (i ? ctx.lineTo(lm[k].x, lm[k].y) : ctx.moveTo(lm[k].x, lm[k].y)));
    ctx.stroke();
  });
  ctx.fillStyle = "rgba(255,210,122,0.55)";
  lm.forEach((p) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  });

  Object.entries(paths).forEach(([key, pts], idx) => {
    const style = LINE_STYLE[key];
    const local = Math.max(0, Math.min(1, progress * 1.6 - idx * 0.18));
    if (local <= 0) return;
    ctx.shadowColor = style.color;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = style.color;
    ctx.lineWidth = thick;
    strokeCurve(pts, local);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = thick * 0.35;
    strokeCurve(pts, local);

    if (local >= 1) {
      const t = ((now / 1400 + idx * 0.25) % 1);
      const spark = catmull(pts, t);
      ctx.fillStyle = "#fff";
      ctx.shadowColor = style.color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, thick * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  });

  if (progress >= 1) {
    const size = Math.max(11, Math.min(15, palmSize * 0.075));
    const anchors = {
      heart: lerp(paths.heart[0], paths.heart[1], 0.4),
      head: paths.head[3],
      life: paths.life[3],
      fate: lerp(paths.fate[1], paths.fate[2], 0.5)
    };
    const offsets = { heart: { x: 0, y: -size * 1.6 }, head: { x: 0, y: size * 1.6 }, life: { x: 0, y: size * 1.6 }, fate: { x: 0, y: 0 } };
    Object.entries(anchors).forEach(([key, p]) => {
      drawLabel(LINE_STYLE[key].name, add(p, offsets[key]), LINE_STYLE[key].color, size);
    });
  }
  ctx.restore();
}

function handBounds(lm) {
  const xs = lm.map((p) => p.x);
  const ys = lm.map((p) => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

function drawScan(lm, now) {
  const b = handBounds(lm);
  const pad = 24;
  const x0 = b.x0 - pad;
  const x1 = b.x1 + pad;
  const y0 = b.y0 - pad;
  const y1 = b.y1 + pad;
  const t = Math.min(1, (now - state.scanStart) / SCAN_MS);
  const sweep = (Math.sin(t * Math.PI * 3 - Math.PI / 2) + 1) / 2;
  const y = y0 + (y1 - y0) * sweep;

  ctx.save();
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

  setStatus(`स्कैन हो रहा है… ${Math.round(t * 100)}%`);
  if (t >= 1) finishScan(lm);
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

  if (state.landmarker && video.currentTime !== state.lastVideoTime) {
    state.lastVideoTime = video.currentTime;
    const res = state.landmarker.detectForVideo(video, performance.now());
    if (res.landmarks && res.landmarks.length) {
      if (!state.hand) state.seenAt = now;
      state.hand = res.landmarks[0];
      const label = res.handedness?.[0]?.[0]?.categoryName || "";
      state.handLabel = state.facing === "user" ? label : label === "Left" ? "Right" : "Left";
      state.lostAt = 0;
    } else if (state.hand) {
      if (!state.lostAt) state.lostAt = now;
      if (now - state.lostAt > 350) {
        state.hand = null;
        state.smooth = null;
      }
    }
  }

  guide.classList.toggle("hidden", !!state.hand);

  if (!state.hand) {
    if (state.scanning) {
      state.scanning = false;
      shutter.classList.remove("busy");
    }
    if (state.landmarker) setStatus("हथेली कैमरे के सामने रखें");
    return;
  }

  const lm = smoothPoints(toScreen(state.hand));
  drawHand(lm, now);

  if (state.scanning) {
    drawScan(lm, now);
    return;
  }

  const center = lerp(lm[0], lm[9], 0.5);
  const moved = state.lastCenter ? dist(center, state.lastCenter) : 999;
  state.lastCenter = center;
  if (moved > 6) state.steadySince = now;

  if (state.mode === "scan" && !state.reading) {
    const held = now - state.steadySince;
    if (held > 1300 && now - state.seenAt > 1000) startScan();
    else setStatus("हाथ स्थिर रखें…");
  } else if (state.reading) {
    setStatus(state.mode === "photo" ? "फोटो लेने के लिए बटन दबाएँ" : "रीडिंग तैयार है ✓");
  } else {
    setStatus("रेखाएँ बन गईं ✓");
  }
}

function startScan() {
  if (!state.hand || state.scanning) return;
  state.scanning = true;
  state.scanStart = performance.now();
  shutter.classList.add("busy");
  closeSheet();
}

function finishScan(lm) {
  state.scanning = false;
  shutter.classList.remove("busy");
  state.reading = buildReading(lm);
  renderReading(state.reading);
  openSheet();
  if (navigator.vibrate) navigator.vibrate(60);
  setMode("photo");
}

const ELEMENTS = {
  earth: {
    name: "पृथ्वी हस्त",
    nature: "आप भरोसेमंद, मेहनती और ज़मीन से जुड़े व्यक्ति हैं। धैर्य आपकी सबसे बड़ी ताकत है।",
    dir: "दक्षिण-पश्चिम (नैऋत्य कोण)",
    tip: "तिजोरी और भारी सामान नैऋत्य कोण में रखें, इससे स्थिरता और धन-संचय बढ़ेगा।",
    color: "पीला व भूरा",
    day: "शनिवार"
  },
  water: {
    name: "जल हस्त",
    nature: "आप भावुक, संवेदनशील और कल्पनाशील हैं। दूसरों का मन आप जल्दी समझ लेते हैं।",
    dir: "उत्तर दिशा",
    tip: "उत्तर दिशा में कांच के पात्र में साफ़ जल या छोटा फव्वारा रखें, धन-प्रवाह बना रहेगा।",
    color: "नीला व सफ़ेद",
    day: "सोमवार"
  },
  fire: {
    name: "अग्नि हस्त",
    nature: "आप ऊर्जावान, साहसी और नेतृत्व करने वाले हैं। नई शुरुआत करने से नहीं डरते।",
    dir: "दक्षिण-पूर्व (आग्नेय कोण)",
    tip: "आग्नेय कोण में रोज़ शाम दीपक जलाएँ, आत्मविश्वास और यश में वृद्धि होगी।",
    color: "लाल व केसरिया",
    day: "मंगलवार"
  },
  air: {
    name: "वायु हस्त",
    nature: "आप बुद्धिमान, जिज्ञासु और बातचीत में कुशल हैं। नए विचार आपको उत्साहित करते हैं।",
    dir: "उत्तर-पश्चिम (वायव्य कोण)",
    tip: "वायव्य कोण में धातु की विंड-चाइम लगाएँ, नए अवसर और अच्छे मित्र मिलेंगे।",
    color: "सफ़ेद व हल्का स्लेटी",
    day: "बुधवार"
  }
};

const LINE_TEXT = {
  life: [
    "जीवन रेखा गहरी और लंबी है — अच्छा स्वास्थ्य और भरपूर ऊर्जा।",
    "जीवन रेखा अंगूठे के चारों ओर चौड़ी घूमती है — उत्साह से भरा जीवन।",
    "जीवन रेखा स्थिर और साफ़ है — जीवन में संतुलन और सुरक्षा।"
  ],
  head: [
    "मस्तिष्क रेखा सीधी है — व्यावहारिक और तर्कशील सोच।",
    "मस्तिष्क रेखा हल्की ढलान वाली है — रचनात्मक और कल्पनाशील मन।",
    "मस्तिष्क रेखा लंबी है — गहराई से सोचने की क्षमता।"
  ],
  heart: [
    "हृदय रेखा तर्जनी व मध्यमा के बीच समाप्त होती है — संतुलित और सच्चा प्रेम।",
    "हृदय रेखा लंबी और घुमावदार है — खुले दिल वाले और स्नेही।",
    "हृदय रेखा साफ़ है — रिश्तों में वफ़ादारी और भरोसा।"
  ],
  fate: [
    "भाग्य रेखा स्पष्ट है — मेहनत से करियर में ऊँचाई मिलेगी।",
    "भाग्य रेखा मध्यमा की ओर जाती है — सही दिशा में बढ़ता भाग्य।",
    "भाग्य रेखा देर से गहरी होती है — उम्र के साथ बढ़ती सफलता।"
  ]
};

function buildReading(lm) {
  const seed = handSeed(lm);
  const rnd = seededRandom(seed ^ 0x9e3779b9);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const palmLen = dist(lm[0], lm[9]);
  const palmWide = dist(lm[5], lm[17]) / palmLen;
  const fingers = (dist(lm[9], lm[10]) + dist(lm[10], lm[11]) + dist(lm[11], lm[12])) / palmLen;
  const square = palmWide > 0.78;
  const longFingers = fingers > 0.98;
  const key = square ? (longFingers ? "air" : "earth") : longFingers ? "water" : "fire";
  const el = ELEMENTS[key];
  return {
    seed,
    hand: state.handLabel === "Left" ? "बायाँ हाथ" : "दायाँ हाथ",
    element: el,
    lines: {
      life: pick(LINE_TEXT.life),
      head: pick(LINE_TEXT.head),
      heart: pick(LINE_TEXT.heart),
      fate: pick(LINE_TEXT.fate)
    },
    number: 1 + Math.floor(rnd() * 9),
    energy: 72 + Math.floor(rnd() * 26)
  };
}

function renderReading(r) {
  const el = r.element;
  $("reading").innerHTML = `
    <div class="row">
      <span class="tag">${r.hand}</span>
      <span class="tag">${el.name}</span>
      <span class="tag">ऊर्जा ${r.energy}%</span>
    </div>
    <div class="row">${el.nature}</div>
    <div class="row"><b>जीवन रेखा:</b> ${r.lines.life}</div>
    <div class="row"><b>मस्तिष्क रेखा:</b> ${r.lines.head}</div>
    <div class="row"><b>हृदय रेखा:</b> ${r.lines.heart}</div>
    <div class="row"><b>भाग्य रेखा:</b> ${r.lines.fate}</div>
    <div class="vastu">
      <div><b>वास्तु अनुसार शुभ दिशा:</b> ${el.dir}</div>
      <div>${el.tip}</div>
      <div><b>शुभ रंग:</b> ${el.color} &nbsp;·&nbsp; <b>शुभ अंक:</b> ${r.number} &nbsp;·&nbsp; <b>शुभ दिन:</b> ${el.day}</div>
    </div>
    <div class="note">केवल मनोरंजन हेतु · Made By Ansh</div>`;
}

function openSheet() {
  sheet.classList.add("open");
}

function closeSheet() {
  sheet.classList.remove("open");
}

function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll(".mode").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
  shutter.classList.toggle("photo", mode === "photo");
}

function wrapText(text, maxWidth) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  words.forEach((w) => {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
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
  const W = stage.width;
  const H = stage.height;
  const d = state.dpr;
  const r = state.reading;
  const pad = 18 * d;
  const lineH = 21 * d;
  const g = out.getContext("2d");

  const measure = (font, text, max) => {
    g.font = font;
    const saved = ctx.font;
    ctx.font = font;
    const lines = wrapText(text, max);
    ctx.font = saved;
    return lines;
  };

  const body = r
    ? [
        [`${r.hand} · ${r.element.name} · ऊर्जा ${r.energy}%`, "#7a1f1f"],
        [r.element.nature, "#3b2414"],
        [`जीवन रेखा: ${r.lines.life}`, "#3b2414"],
        [`मस्तिष्क रेखा: ${r.lines.head}`, "#3b2414"],
        [`हृदय रेखा: ${r.lines.heart}`, "#3b2414"],
        [`भाग्य रेखा: ${r.lines.fate}`, "#3b2414"],
        [`वास्तु शुभ दिशा: ${r.element.dir}`, "#b35400"],
        [r.element.tip, "#b35400"],
        [`शुभ रंग: ${r.element.color} · शुभ अंक: ${r.number} · शुभ दिन: ${r.element.day}`, "#7a1f1f"]
      ]
    : [];
  const font = `${15 * d}px Tiro`;
  const maxW = W - pad * 4;
  const wrapped = body.flatMap(([t, c]) => measure(font, t, maxW).map((l) => [l, c]));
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
  const canvas = composePhoto();
  const data = canvas.toDataURL("image/jpeg", 0.92);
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
    if (state.mode === "photo") {
      capture();
      return;
    }
    if (!state.hand) {
      toast("पहले हथेली दिखाएँ");
      return;
    }
    state.reading = null;
    startScan();
  });

  document.querySelectorAll(".mode").forEach((b) =>
    b.addEventListener("click", () => {
      setMode(b.dataset.mode);
      if (b.dataset.mode === "scan") closeSheet();
      else if (state.reading) openSheet();
    })
  );

  $("flipBtn").addEventListener("click", async () => {
    state.facing = state.facing === "user" ? "environment" : "user";
    state.hand = null;
    state.smooth = null;
    await startCamera();
  });

  $("flashBtn").addEventListener("click", async () => {
    const track = state.stream && state.stream.getVideoTracks()[0];
    if (!track) return;
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    if (!caps.torch) {
      toast("इस कैमरे में फ़्लैश उपलब्ध नहीं");
      return;
    }
    state.torch = !state.torch;
    await track.applyConstraints({ advanced: [{ torch: state.torch }] }).catch(() => {});
    $("flashBtn").classList.toggle("on", state.torch);
  });

  $("closeSheet").addEventListener("click", closeSheet);
  $("rescan").addEventListener("click", () => {
    state.reading = null;
    setMode("scan");
    closeSheet();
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
}

window.onCameraReady = () => {
  const track = state.stream && state.stream.getVideoTracks()[0];
  if (!track || track.readyState === "ended" || track.muted) startCamera();
};
main();
