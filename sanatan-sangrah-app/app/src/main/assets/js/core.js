const KEY = "sangrah.v1";

const defaults = {
  theme: "auto",
  textScale: 1,
  place: { name: "नई दिल्ली", lat: 28.6139, lon: 77.209 },
  gitaTrans: "d",
  favorites: [],
  jaap: { mantra: "ram", counts: {}, days: {} },
  lastGita: null,
  lastManas: null,
  routine: {},
  reminders: { festivals: true, ekadashi: true, purnima: true, pradosh: false, brahma: false, morning: false, morningTime: "07:00", evening: false, eveningTime: "19:00" },
  jaapSound: true,
  jaapVibrate: true,
  calendar: "purnimanta"
};

let state = load();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    return { ...defaults, ...saved, reminders: { ...defaults.reminders, ...(saved.reminders || {}) }, jaap: { ...defaults.jaap, ...(saved.jaap || {}) } };
  } catch (err) {
    return { ...defaults };
  }
}

export const store = {
  get: (k) => state[k],
  set(k, v) {
    state[k] = v;
    localStorage.setItem(KEY, JSON.stringify(state));
  },
  update(k, fn) {
    store.set(k, fn(state[k]));
  }
};

export const native = {
  has: (name) => !!(window.Android && window.Android[name]),
  call(name, ...args) {
    if (window.Android && window.Android[name]) return window.Android[name](...args);
    return null;
  }
};

export function vibrate(ms) {
  if (native.has("vibrate")) native.call("vibrate", ms);
  else if (navigator.vibrate) navigator.vibrate(ms);
}

export function keepAwake(on) {
  native.call("keepAwake", !!on);
}

export function share(text) {
  if (native.has("share")) native.call("share", text);
  else if (navigator.share) navigator.share({ text }).catch(() => {});
  else navigator.clipboard?.writeText(text).then(() => toast("कॉपी हो गया"));
}

export function h(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

let toastTimer = 0;
export function toast(text, ms = 2000) {
  let el = document.querySelector(".toast");
  if (!el) {
    el = h('<div class="toast"></div>');
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("on"), ms);
}

export function sheet(title, content) {
  const back = h('<div class="sheet-back"></div>');
  const box = h(`<div class="sheet"><div class="grab"></div>${title ? `<h4>${esc(title)}</h4>` : ""}</div>`);
  if (typeof content === "string") box.insertAdjacentHTML("beforeend", content);
  else box.appendChild(content);
  document.body.append(back, box);
  requestAnimationFrame(() => {
    back.classList.add("on");
    box.classList.add("on");
  });
  const close = () => {
    back.classList.remove("on");
    box.classList.remove("on");
    setTimeout(() => {
      back.remove();
      box.remove();
    }, 260);
    sheetStack.pop();
  };
  back.addEventListener("click", close);
  sheetStack.push(close);
  return { box, close };
}

export const sheetStack = [];

const HINDI_MONTHS = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितम्बर", "अक्टूबर", "नवम्बर", "दिसम्बर"];
export const WEEKDAYS = ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"];
export const WD_SHORT = ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"];

export const monthName = (m) => HINDI_MONTHS[m];
export const fmtDate = (d) => `${d.getDate()} ${HINDI_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const fmtShort = (d) => `${d.getDate()} ${HINDI_MONTHS[d.getMonth()]}`;

export function fmtTime(t) {
  if (t == null) return "—";
  const d = new Date(t);
  let hh = d.getHours();
  const mm = String(d.getMinutes()).padStart(2, "0");
  const part = hh < 4 ? "रात" : hh < 12 ? "सुबह" : hh < 16 ? "दोपहर" : hh < 19 ? "शाम" : "रात";
  hh = hh % 12 || 12;
  return `${part} ${hh}:${mm}`;
}

export function fmtClock(t) {
  if (t == null) return "—";
  const d = new Date(t);
  const hh = d.getHours() % 12 || 12;
  return `${hh}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "AM" : "PM"}`;
}

export const fmtRange = (r) => `${fmtClock(r.start)} – ${fmtClock(r.end)}`;

export const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseKey = (k) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export function applyTheme() {
  const pref = store.get("theme");
  const hour = new Date().getHours();
  const dark = pref === "dark" || (pref === "auto" && (hour >= 20 || hour < 6));
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.setProperty("--text-scale", store.get("textScale"));
  native.call("setDarkBars", dark);
}

export function cached(key, compute) {
  try {
    const hit = localStorage.getItem(key);
    if (hit) return JSON.parse(hit);
  } catch (err) {
    localStorage.removeItem(key);
  }
  const value = compute();
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    Object.keys(localStorage).filter((k) => k.startsWith("cache.")).forEach((k) => localStorage.removeItem(k));
  }
  return value;
}

const jsonCache = new Map();
export async function loadJSON(path) {
  if (!jsonCache.has(path)) jsonCache.set(path, fetch(path).then((r) => r.json()));
  return jsonCache.get(path);
}

export const idle = () => new Promise((r) => setTimeout(r, 30));
