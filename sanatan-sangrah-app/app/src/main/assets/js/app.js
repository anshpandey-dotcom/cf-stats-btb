import { icon } from "./icons.js";
import { applyTheme, h, sheetStack, native, store } from "./core.js";

const TABS = [
  { route: "home", label: "होम", icon: "home" },
  { route: "path", label: "पाठ", icon: "diya" },
  { route: "granth", label: "ग्रंथ", icon: "book" },
  { route: "panchang", label: "पंचांग", icon: "calendar" },
  { route: "jaap", label: "जाप", icon: "mala" }
];

const ROUTES = {
  home: () => import("./views/home.js"),
  path: () => import("./views/texts.js"),
  text: () => import("./views/reader.js"),
  granth: () => import("./views/granth.js"),
  gita: () => import("./views/gita.js"),
  manas: () => import("./views/manas.js"),
  panchang: () => import("./views/panchang.js"),
  festivals: () => import("./views/festivals.js"),
  muhurat: () => import("./views/muhurat.js"),
  jaap: () => import("./views/jaap.js"),
  vastu: () => import("./views/vastu.js"),
  dincharya: () => import("./views/dincharya.js"),
  settings: () => import("./views/settings.js")
};

const root = document.getElementById("app");
const nav = h(`<nav class="nav">${TABS.map((t) => `<button data-r="${t.route}"><span class="ic-wrap">${icon[t.icon]}</span>${t.label}</button>`).join("")}</nav>`);
document.body.appendChild(nav);
nav.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const target = `#/${b.dataset.r}`;
  if (location.hash === target) window.scrollTo({ top: 0, behavior: "smooth" });
  else location.replace(target);
});

let cleanup = null;
let seq = 0;
const scrolls = new Map();

async function route() {
  const hash = location.hash.replace(/^#\/?/, "") || "home";
  const [name, ...params] = hash.split("/").map(decodeURIComponent);
  if (name === "palm") {
    location.href = "palm/index.html";
    return;
  }
  const loader = ROUTES[name] || ROUTES.home;
  const id = ++seq;
  if (cleanup) {
    try {
      cleanup();
    } catch (err) {}
    cleanup = null;
  }
  while (sheetStack.length) sheetStack[sheetStack.length - 1]();
  const tab = TABS.find((t) => t.route === name);
  const withNav = !!tab || name === "settings";
  nav.style.display = withNav ? "" : "none";
  root.classList.toggle("no-nav", !withNav);
  nav.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.r === name));
  const mod = await loader();
  if (id !== seq) return;
  root.innerHTML = "";
  const page = document.createElement("div");
  page.className = "fade-in";
  root.appendChild(page);
  try {
    cleanup = (await mod.render(page, params)) || null;
  } catch (err) {
    page.innerHTML = `<div class="empty">कुछ गड़बड़ हुई: ${String(err.message || err)}</div>`;
    console.error(err);
  }
  window.scrollTo(0, scrolls.get(hash) || 0);
}

window.addEventListener("scroll", () => {
  scrolls.set(location.hash.replace(/^#\/?/, "") || "home", window.scrollY);
}, { passive: true });

window.addEventListener("hashchange", route);

window.onBack = () => {
  if (sheetStack.length) {
    sheetStack[sheetStack.length - 1]();
    return true;
  }
  const hash = location.hash.replace(/^#\/?/, "") || "home";
  const name = hash.split("/")[0];
  if (name === "home") return false;
  if (TABS.some((t) => t.route === name)) {
    location.replace("#/home");
    return true;
  }
  history.back();
  return true;
};

window.onInsets = (top, bottom) => {
  document.documentElement.style.setProperty("--safe-top", `${top}px`);
  document.documentElement.style.setProperty("--safe-bottom", `${bottom}px`);
};

window.onAppResume = () => {
  applyTheme();
  window.dispatchEvent(new Event("app-resume"));
};

applyTheme();
if (native.has("insets")) {
  const [t, b] = String(native.call("insets")).split(",").map(Number);
  window.onInsets(t, b);
}
if (!location.hash) location.replace("#/home");
route();

import("./reminders.js").then((m) => setTimeout(() => m.scheduleAll(store.get("place")), 1500));
