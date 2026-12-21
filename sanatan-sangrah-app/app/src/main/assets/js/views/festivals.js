import { icon } from "../icons.js";
import { WD_SHORT, dayKey, esc, monthName, parseKey, store } from "../core.js";
import { yearEvents } from "../calc.js";

const FILTERS = {
  major: ["त्योहार", (e) => e.type === "major"],
  vrat: ["सभी व्रत", (e) => e.type !== "major"],
  ekadashi: ["एकादशी", (e) => e.type === "ekadashi"],
  moon: ["पूर्णिमा / अमावस्या", (e) => e.type === "purnima" || e.type === "amavasya"],
  pradosh: ["प्रदोष", (e) => e.type === "pradosh"],
  chaturthi: ["चतुर्थी", (e) => e.type === "sankashti" || e.type === "vinayak"],
  shivratri: ["मासिक शिवरात्रि", (e) => e.type === "shivratri"],
  all: ["सब", () => true]
};

let filter = "major";
let year = null;

export async function render(page) {
  const now = new Date();
  if (!year) year = now.getFullYear();
  page.innerHTML = `
    <header class="topbar">
      <button class="icon-btn" data-act="back">${icon.back}</button>
      <h1>त्योहार और व्रत<span class="sub">${esc(store.get("place").name)} के सूर्योदय अनुसार</span></h1>
    </header>
    <div class="wrap" style="padding-top:12px">
      <div class="seg" id="years">${[year - 1, year, year + 1].map((y) => `<button data-y="${y}" class="${y === year ? "on" : ""}">${y}</button>`).join("")}</div>
    </div>
    <div class="chips">${Object.entries(FILTERS).map(([k, [label]]) => `<button class="chip ${k === filter ? "on" : ""}" data-f="${k}">${label}</button>`).join("")}</div>
    <div class="wrap" id="evs"><div class="loader"></div></div>
    <div class="wrap"><p class="note">तिथि-आधारित पर्व उदया तिथि और कर्मकाल (प्रदोष, निशीथ, मध्याह्न आदि) के नियम से निकाले गए हैं। स्मार्त और वैष्णव परम्परा या क्षेत्र के अनुसार कुछ पर्व एक दिन आगे-पीछे हो सकते हैं।</p></div>`;
  const box = page.querySelector("#evs");

  const draw = () => {
    box.innerHTML = '<div class="loader"></div>';
    setTimeout(() => {
      const events = yearEvents(year);
      const test = FILTERS[filter][1];
      const todayKey = dayKey(now);
      const byMonth = new Map();
      for (const [k, list] of events) {
        const picked = list.filter(test);
        if (!picked.length) continue;
        const m = Number(k.slice(5, 7)) - 1;
        if (!byMonth.has(m)) byMonth.set(m, []);
        byMonth.get(m).push([k, picked]);
      }
      if (!byMonth.size) {
        box.innerHTML = '<div class="empty">कुछ नहीं मिला</div>';
        return;
      }
      box.innerHTML = [...byMonth.entries()].map(([m, rows]) => `
        <div class="section-title" style="padding-left:2px">${monthName(m)} ${year}</div>
        <section class="card" style="padding:4px 14px">
          ${rows.map(([k, list]) => {
            const d = parseKey(k);
            const past = k < todayKey;
            return `<div class="ev ${list.some((e) => e.type === "major") ? "major" : ""}" ${k === todayKey ? 'id="today-ev"' : ""} style="${past ? "opacity:.55" : ""}">
              <div class="d"><b>${d.getDate()}</b><small>${WD_SHORT[d.getDay()]}</small></div>
              <div class="n">${list.map((e) => esc(e.name)).join("<br>")}${k === todayKey ? "<small>आज</small>" : ""}</div>
            </div>`;
          }).join("")}
        </section>`).join("");
    }, 20);
  };

  page.addEventListener("click", (e) => {
    const f = e.target.closest("[data-f]");
    if (f) {
      filter = f.dataset.f;
      page.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === f));
      draw();
    }
    const y = e.target.closest("[data-y]");
    if (y) {
      year = Number(y.dataset.y);
      page.querySelectorAll("[data-y]").forEach((c) => c.classList.toggle("on", c === y));
      draw();
    }
    if (e.target.closest('[data-act="back"]')) history.back();
  });
  draw();
}
