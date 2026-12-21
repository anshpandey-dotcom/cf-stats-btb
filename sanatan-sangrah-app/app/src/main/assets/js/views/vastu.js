import { icon } from "../icons.js";
import { esc, native } from "../core.js";
import { DIRECTIONS, ROOM_TIPS } from "../data.js";

const LABELS16 = ["उ", "", "ईशान", "", "पू", "", "आग्नेय", "", "द", "", "नैऋत्य", "", "प", "", "वायव्य", ""];

function dial() {
  let ticks = "";
  for (let i = 0; i < 72; i++) {
    const a = (i * 5 * Math.PI) / 180;
    const len = i % 18 === 0 ? 16 : i % 2 === 0 ? 9 : 5;
    const r1 = 186;
    const r2 = r1 - len;
    ticks += `<line x1="${200 + r1 * Math.sin(a)}" y1="${200 - r1 * Math.cos(a)}" x2="${200 + r2 * Math.sin(a)}" y2="${200 - r2 * Math.cos(a)}" stroke="currentColor" stroke-width="${i % 18 === 0 ? 3 : 1.4}" opacity="${i % 2 ? 0.45 : 0.8}"/>`;
  }
  const labels = LABELS16.map((t, i) => {
    if (!t) return "";
    const a = (i * 22.5 * Math.PI) / 180;
    const r = t.length > 2 ? 132 : 146;
    const main = t.length <= 2;
    return `<text x="${200 + r * Math.sin(a)}" y="${200 - r * Math.cos(a) + (main ? 10 : 6)}" text-anchor="middle" font-family="Mukta" font-weight="700" font-size="${main ? 30 : 17}" fill="${i === 0 ? "#c0392b" : "currentColor"}">${t}</text>`;
  }).join("");
  const degs = [30, 60, 120, 150, 210, 240, 300, 330].map((d) => {
    const a = (d * Math.PI) / 180;
    return `<text x="${200 + 160 * Math.sin(a)}" y="${200 - 160 * Math.cos(a) + 4}" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.6">${d}</text>`;
  }).join("");
  return `<svg class="dial" viewBox="0 0 400 400" style="color:var(--ink)">
    <defs><radialGradient id="cg" cx="50%" cy="45%"><stop offset="0" stop-color="var(--card)"/><stop offset="1" stop-color="var(--bg-2)"/></radialGradient></defs>
    <circle cx="200" cy="200" r="196" fill="url(#cg)" stroke="var(--gold)" stroke-width="5"/>
    ${ticks}${labels}${degs}
    <circle cx="200" cy="200" r="78" fill="none" stroke="var(--line)" stroke-width="2"/>
    <path d="M200 92 L214 200 L200 186 L186 200Z" fill="#c0392b"/>
    <path d="M200 308 L214 200 L200 214 L186 200Z" fill="var(--muted)"/>
    <text x="200" y="215" text-anchor="middle" font-family="Tiro" font-size="34" fill="var(--saffron)">ॐ</text>
  </svg>`;
}

const dirOf = (deg) => DIRECTIONS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];

export async function render(page) {
  let selected = DIRECTIONS[1];
  page.innerHTML = `
    <header class="topbar">
      <button class="icon-btn" data-act="back">${icon.back}</button>
      <h1>वास्तु दिशा<span class="sub">कम्पास · दिशा अनुसार उपयोग</span></h1>
    </header>
    <div class="wrap" style="padding-top:14px">
      <section class="card">
        <div class="compass-wrap"><div class="compass"><div class="needle"></div>${dial()}</div></div>
        <div class="heading-read"><b id="deg">--°</b><div id="dname">फ़ोन को समतल रखें</div></div>
        <p class="note center" id="calib">सटीकता के लिए फ़ोन को हवा में 8 (∞) के आकार में घुमाएँ। लोहे और चुम्बक से दूर रखें।</p>
      </section>
      <section class="card">
        <h3>${icon.compass}दिशा चुनें</h3>
        <div class="dir-grid" id="grid"></div>
        <div class="spacer"></div>
        <div id="dinfo"></div>
      </section>
      <section class="card">
        <h3>${icon.home}कक्ष अनुसार वास्तु</h3>
        ${ROOM_TIPS.map((r) => `<div class="setting"><div class="body"><div class="title">${esc(r.room)} <small class="muted">· ${esc(r.dir)}</small></div><div class="desc">${esc(r.tip)}</div></div></div>`).join("")}
      </section>
      <p class="note">वास्तु सुझाव परम्परागत मान्यताओं पर आधारित हैं। निर्माण से जुड़े बड़े निर्णय विशेषज्ञ की सलाह से लें।</p>
    </div>`;

  const order = ["NW", "N", "NE", "W", "", "E", "SW", "S", "SE"];
  const grid = page.querySelector("#grid");
  const info = page.querySelector("#dinfo");
  const drawGrid = () => {
    grid.innerHTML = order.map((k) => {
      if (!k) return `<div class="mid">ब्रह्म स्थान</div>`;
      const d = DIRECTIONS.find((x) => x.key === k);
      return `<button data-k="${k}" class="${d === selected ? "on" : ""}">${d.name.split(" ")[0]}<small>${d.lord}</small></button>`;
    }).join("");
    info.innerHTML = `<dl class="kv"><dt>दिशा</dt><dd>${esc(selected.name)}</dd><dt>स्वामी</dt><dd>${esc(selected.lord)}</dd><dt>तत्व</dt><dd>${esc(selected.element)}</dd>
      <dt>शुभ</dt><dd style="font-weight:400">${esc(selected.good)}</dd><dt>टालें</dt><dd style="font-weight:400">${esc(selected.avoid)}</dd></dl>`;
  };
  drawGrid();

  const dialEl = page.querySelector(".dial");
  const degEl = page.querySelector("#deg");
  const nameEl = page.querySelector("#dname");
  let shown = null;
  let last = -1;
  let manual = 0;
  window.onHeading = (deg, accuracy) => {
    if (shown == null) shown = deg;
    let diff = ((deg - shown + 540) % 360) - 180;
    shown += diff * 0.35;
    const h = ((shown % 360) + 360) % 360;
    dialEl.style.transform = `rotate(${-shown}deg)`;
    degEl.textContent = `${Math.round(h)}°`;
    const d = dirOf(h);
    nameEl.textContent = `फ़ोन का ऊपरी हिस्सा ${d.name} की ओर`;
    if (accuracy != null && accuracy < 2) page.querySelector("#calib").style.color = "var(--bad)";
    if (Date.now() > manual && d !== selected && Math.round(h / 45) !== last) {
      last = Math.round(h / 45);
      selected = d;
      drawGrid();
    }
  };

  let webHandler = null;
  if (native.has("startCompass")) native.call("startCompass");
  else {
    webHandler = (e) => {
      const deg = e.webkitCompassHeading != null ? e.webkitCompassHeading : e.alpha != null ? 360 - e.alpha : null;
      if (deg != null) window.onHeading(deg);
    };
    window.addEventListener("deviceorientationabsolute", webHandler);
    window.addEventListener("deviceorientation", webHandler);
    setTimeout(() => {
      if (shown == null) nameEl.textContent = "इस डिवाइस में कम्पास सेंसर नहीं मिला";
    }, 2500);
  }

  page.addEventListener("click", (e) => {
    const b = e.target.closest("[data-k]");
    if (b) {
      selected = DIRECTIONS.find((x) => x.key === b.dataset.k);
      manual = Date.now() + 10000;
      drawGrid();
    }
    if (e.target.closest('[data-act="back"]')) history.back();
  });

  return () => {
    native.call("stopCompass");
    window.onHeading = null;
    if (webHandler) {
      window.removeEventListener("deviceorientationabsolute", webHandler);
      window.removeEventListener("deviceorientation", webHandler);
    }
  };
}
