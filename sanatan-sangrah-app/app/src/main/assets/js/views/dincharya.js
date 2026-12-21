import { icon } from "../icons.js";
import { dayKey, esc, fmtClock, store } from "../core.js";
import { dayPanchang } from "../calc.js";
import { DOSHA_TIMES, ROUTINE } from "../data.js";

function slotTime(p, at) {
  const day = p.sunset - p.sunrise;
  return {
    brahma: p.brahma.start,
    pratah: p.brahma.end,
    sunrise: p.sunrise,
    morning: p.sunrise + day * 0.15,
    noon: p.abhijit.start,
    sunset: p.sunset - 20 * 60000,
    evening: p.sunset + 60 * 60000,
    night: p.sunset + 3 * 3600000
  }[at];
}

export async function render(page) {
  const now = new Date();
  const key = dayKey(now);
  const p = dayPanchang(now);
  const hour = now.getHours() + now.getMinutes() / 60;
  const dosha = DOSHA_TIMES.find((d) => (d.from < d.to ? hour >= d.from && hour < d.to : hour >= d.from || hour < d.to));
  const done = () => (store.get("routine")[key] || []);

  page.innerHTML = `
    <header class="topbar">
      <button class="icon-btn" data-act="back">${icon.back}</button>
      <h1>दिनचर्या<span class="sub">आयुर्वेद और शास्त्र अनुसार · आज के सूर्योदय से</span></h1>
    </header>
    <div class="wrap" style="padding-top:14px">
      <section class="card">
        <h3>${icon.clock}अभी: ${dosha.name}</h3>
        <p class="note" style="margin:0">${dosha.tip}</p>
        <div class="spacer"></div>
        <div class="progress"><i id="dp" style="width:0"></i></div>
        <div class="src" id="dcount"></div>
      </section>
      <section class="card">
        <h3>${icon.routine}आज की दिनचर्या</h3>
        <div id="checks"></div>
      </section>
      <section class="card">
        <h3>${icon.sun}दिन के दोष-काल</h3>
        <div class="timeline">
          ${DOSHA_TIMES.map((d) => `<div class="tl ${d === dosha ? "now" : ""}"><div class="time">${d.from}:00 – ${d.to}:00</div><div class="what">${d.name}</div><div class="tip">${d.tip}</div></div>`).join("")}
        </div>
      </section>
      <p class="note">यह सामान्य मार्गदर्शन है। किसी रोग या विशेष स्थिति में चिकित्सक की सलाह लें।</p>
    </div>`;

  const checks = page.querySelector("#checks");
  const draw = () => {
    const d = done();
    checks.innerHTML = ROUTINE.map((r) => {
      const t = slotTime(p, r.at);
      return `<button class="check ${d.includes(r.id) ? "done" : ""}" data-id="${r.id}" style="width:100%;text-align:left">
        <span class="box">${d.includes(r.id) ? icon.check : ""}</span>
        <span style="flex:1"><span class="what" style="display:block">${esc(r.what)}</span><span class="when">${fmtClock(t)} के आसपास · ${esc(r.tip)}</span></span>
      </button>`;
    }).join("");
    const pct = Math.round((d.length / ROUTINE.length) * 100);
    page.querySelector("#dp").style.width = `${pct}%`;
    page.querySelector("#dcount").textContent = `आज ${d.length} / ${ROUTINE.length} पूर्ण`;
  };

  page.addEventListener("click", (e) => {
    const c = e.target.closest(".check");
    if (c) {
      store.update("routine", (r) => {
        const list = r[key] || [];
        const next = list.includes(c.dataset.id) ? list.filter((x) => x !== c.dataset.id) : [...list, c.dataset.id];
        const keep = Object.keys(r).sort().slice(-14);
        const out = {};
        keep.forEach((k) => (out[k] = r[k]));
        out[key] = next;
        return out;
      });
      draw();
    }
    if (e.target.closest('[data-act="back"]')) history.back();
  });
  draw();
}
