import { icon, omMark } from "../icons.js";
import { WEEKDAYS, esc, fmtClock, fmtDate, loadJSON, parseKey, fmtShort, store } from "../core.js";
import { dayPanchang, eventsOn, moonPhaseSvg, upcoming } from "../calc.js";
import { DAY_LORD, deityOf } from "../data.js";

const TOOLS = [
  ["panchang", "calendar", "पंचांग"],
  ["festivals", "festival", "त्योहार व्रत"],
  ["muhurat", "ring", "विवाह मुहूर्त"],
  ["gita/1", "book", "श्रीमद्भगवद्गीता"],
  ["manas/5", "scroll", "रामचरितमानस"],
  ["jaap", "mala", "जाप माला"],
  ["vastu", "compass", "वास्तु दिशा"],
  ["palm", "hand", "हस्तरेखा"],
  ["dincharya", "routine", "दिनचर्या"],
  ["path", "diya", "आरती संग्रह"],
  ["settings", "bell", "रिमाइंडर"],
  ["settings", "settings", "सेटिंग्स"]
];

function greeting(hour) {
  if (hour >= 3 && hour < 6) return "ब्रह्म मुहूर्त · जय श्री राम";
  if (hour < 12) return "सुप्रभातम् · राम राम";
  if (hour < 17) return "जय श्री कृष्ण";
  return "शुभ संध्या · हर हर महादेव";
}

function dayOfYear(d) {
  return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
}

export async function render(page) {
  const now = new Date();
  const p = dayPanchang(now);
  const place = store.get("place");
  const t0 = p.tithis[0];
  const n0 = p.nakshatras[0];
  const todays = eventsOn(now);
  const lord = DAY_LORD[now.getDay()];
  const nowMs = Date.now();
  const inRange = (r) => nowMs >= r.start && nowMs < r.end;
  const rahuNow = inRange(p.rahu);

  page.innerHTML = `
    <header class="hero">
      <div class="om-mark">${omMark}</div>
      <div class="greet"><span>${greeting(now.getHours())}</span>
        <button class="icon-btn" data-go="settings" aria-label="सेटिंग्स">${icon.settings}</button></div>
      <h2>सनातन संग्रह</h2>
      <div class="date">${WEEKDAYS[now.getDay()]}, ${fmtDate(now)}</div>
      <div class="spacer"></div>
      <button class="place" data-go="settings">${icon.pin}${esc(place.name)}</button>
    </header>
    <div class="wrap lift">
      <section class="card" data-go="panchang">
        <h3>${icon.sun}आज का पंचांग<span class="more">पूरा देखें ›</span></h3>
        <div class="today-main">
          ${moonPhaseSvg(t0.index)}
          <div>
            <div class="tithi">${t0.paksha} ${t0.name}</div>
            <div class="meta">${p.adhik ? "अधिक " : ""}${p.purnimanta} मास · विक्रम संवत ${p.vikram}</div>
            <div class="meta">${t0.end ? `${fmtClock(t0.end)} तक, फिर ${p.tithis[1] ? p.tithis[1].name : ""}` : ""}</div>
          </div>
        </div>
        <div class="pill-row">
          <span class="pill">नक्षत्र <b>${n0.name}</b></span>
          <span class="pill">योग <b>${p.yogas[0].name}</b></span>
          <span class="pill">करण <b>${p.karanas[0].name}</b></span>
          <span class="pill">चंद्र <b>${p.moonRashi}</b></span>
          <span class="pill ${rahuNow ? "warn" : ""}">राहुकाल <b>${fmtClock(p.rahu.start)}–${fmtClock(p.rahu.end)}</b></span>
          <span class="pill ok">अभिजित <b>${fmtClock(p.abhijit.start)}–${fmtClock(p.abhijit.end)}</b></span>
        </div>
        <div class="sun-row">
          <div><small>सूर्योदय</small><b>${fmtClock(p.sunrise)}</b></div>
          <div><small>सूर्यास्त</small><b>${fmtClock(p.sunset)}</b></div>
          <div><small>चंद्रोदय</small><b>${fmtClock(p.moonrise)}</b></div>
          <div><small>ब्रह्म मुहूर्त</small><b>${fmtClock(p.brahma.start)}</b></div>
        </div>
      </section>
      ${todays.length ? `<section class="card"><h3>${icon.festival}आज</h3>${todays.map((e) => `<div class="ev ${e.type === "major" ? "major" : ""}"><div class="n">${esc(e.name)}</div></div>`).join("")}</section>` : ""}
      <section class="card" id="next-fest"></section>
      <section class="card">
        <h3>${icon.diya}आज ${deityOf(lord.deity).name} की उपासना</h3>
        <p class="note" style="margin:0 0 10px">${lord.text}</p>
        <div class="deity-strip" id="day-texts"></div>
      </section>
      <section class="card">
        <div class="grid-tools">
          ${TOOLS.map(([r, ic, label]) => `<button class="tool" data-go="${r}"><span class="ic">${icon[ic]}</span>${label}</button>`).join("")}
        </div>
      </section>
      <section class="card" id="gita-day"><div class="loader"></div></section>
      <p class="note center">Made By Ansh</p>
    </div>`;

  page.addEventListener("click", (e) => {
    const go = e.target.closest("[data-go]");
    if (go) location.hash = `#/${go.dataset.go}`;
  });

  const next = upcoming(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), 3, (e) => e.type === "major");
  const box = page.querySelector("#next-fest");
  if (next.length) {
    const first = next[0];
    const date = parseKey(first.key);
    const days = Math.round((date - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
    box.innerHTML = `<h3>${icon.festival}आगामी त्योहार<span class="more" data-go="festivals">सभी ›</span></h3>
      <div class="fest-next">
        <div class="count"><div><b>${days}</b><small>${days === 1 ? "कल" : "दिन"}</small></div></div>
        <div><div class="name">${first.list.map((e) => esc(e.name)).join(", ")}</div>
        <div class="when">${WEEKDAYS[date.getDay()]}, ${fmtDate(date)}</div></div>
      </div>
      ${next.slice(1).map((n) => `<div class="src">${fmtShort(parseKey(n.key))} · ${n.list.map((e) => esc(e.name)).join(", ")}</div>`).join("")}`;
  } else box.remove();

  const texts = await loadJSON("data/texts.json");
  const wd = now.getDay();
  const picks = texts.filter((t) => (t.days || []).includes(wd)).concat(texts.filter((t) => t.id === "om-jai-jagdish-hare"));
  const seen = new Set();
  page.querySelector("#day-texts").innerHTML = picks
    .filter((t) => !seen.has(t.id) && seen.add(t.id))
    .slice(0, 8)
    .map((t) => `<button class="text-chip" data-go="text/${t.id}"><span class="k">${({ aarti: "आरती", chalisa: "चालीसा", stotra: "स्तोत्र", mantra: "मंत्र", bhajan: "भजन" })[t.kind]}</span><span class="t">${esc(t.title)}</span></button>`)
    .join("");

  const index = await loadJSON("data/gita/index.json");
  let n = dayOfYear(now) * 7 % 700;
  let ch = 0;
  while (n >= index[ch].count) {
    n -= index[ch].count;
    ch++;
  }
  const verses = await loadJSON(`data/gita/${ch + 1}.json`);
  const v = verses[n];
  const gita = page.querySelector("#gita-day");
  const trans = store.get("gitaTrans");
  gita.innerHTML = `<h3>${icon.book}आज का गीता श्लोक<span class="more" data-go="gita/${ch + 1}/${v.v}">अध्याय ${ch + 1} ›</span></h3>
    <div class="shloka">${esc(v.s)}</div>
    <div class="meaning">${esc(v[trans] || v.d)}</div>
    <div class="src"><button class="btn ghost" id="gplay">${icon.play}सुनें</button><span>अध्याय ${ch + 1}, श्लोक ${v.v}</span></div>`;
  const audio = new Audio(`audio/gita/${ch + 1}/${v.v}.ogg`);
  const btn = gita.querySelector("#gplay");
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (audio.paused) audio.play();
    else audio.pause();
  });
  audio.addEventListener("play", () => (btn.innerHTML = `${icon.pause}रोकें`));
  audio.addEventListener("pause", () => (btn.innerHTML = `${icon.play}सुनें`));
  audio.addEventListener("ended", () => (btn.innerHTML = `${icon.play}सुनें`));
  return () => audio.pause();
}
