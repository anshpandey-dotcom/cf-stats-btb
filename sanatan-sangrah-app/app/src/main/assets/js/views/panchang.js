import { icon } from "../icons.js";
import { WD_SHORT, WEEKDAYS, dayKey, esc, fmtClock, fmtDate, fmtRange, monthName, share, store } from "../core.js";
import { dayPanchang, eventsOn, moonPhaseSvg, yearEvents } from "../calc.js";
import { monthGrid } from "../panchang.js";

let selected = null;
let chogTab = "day";

function segText(list, day, extra = () => "") {
  const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
  return list.map((s) => {
    const when = s.end ? `${fmtClock(s.end)} तक${s.end >= next ? " (अगले दिन)" : ""}` : "";
    return `${esc(s.name)}${extra(s)} <small>${when}</small>`;
  }).join("<br>");
}

export async function render(page) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (!selected) selected = new Date(today);
  let view = new Date(selected.getFullYear(), selected.getMonth(), 1);

  page.innerHTML = `
    <header class="topbar">
      <h1>पंचांग<span class="sub">${esc(store.get("place").name)} · स्थानीय समय</span></h1>
      <button class="icon-btn" data-act="today" aria-label="आज">${icon.calendar}</button>
      <button class="icon-btn" data-act="share" aria-label="भेजें">${icon.share}</button>
    </header>
    <div class="wrap" style="padding-top:14px">
      <section class="card" id="cal"></section>
      <div id="detail"></div>
      <p class="note">गणना: खगोलीय सूत्रों (astronomy-engine) से, लाहिड़ी अयनांश, अमान्त/पूर्णिमान्त मास। सूर्योदय-सूर्यास्त ऊपरी किनारे पर, अपवर्तन सहित। स्थान बदलने के लिए सेटिंग्स देखें।</p>
    </div>`;

  const cal = page.querySelector("#cal");
  const detail = page.querySelector("#detail");

  const drawCal = () => {
    const y = view.getFullYear();
    const m = view.getMonth();
    const grid = monthGrid(store.get("place"), y, m);
    const events = yearEvents(y);
    const lead = new Date(y, m, 1).getDay();
    cal.innerHTML = `
      <h3><button class="icon-btn" style="background:var(--bg-2);color:var(--saffron)" data-act="prev">${icon.back}</button>
        <span style="flex:1;text-align:center">${monthName(m)} ${y}</span>
        <button class="icon-btn" style="background:var(--bg-2);color:var(--saffron)" data-act="next">${icon.next}</button></h3>
      <div class="cal">
        ${WD_SHORT.map((w) => `<div class="wd">${w}</div>`).join("")}
        ${"<div class='c blank'></div>".repeat(lead)}
        ${grid.map((g) => {
          const date = new Date(y, m, g.d);
          const ev = events.get(dayKey(date)) || [];
          const major = ev.some((e) => e.type === "major");
          const cls = [
            "c",
            dayKey(date) === dayKey(today) ? "today" : "",
            dayKey(date) === dayKey(selected) ? "sel" : "",
            major ? "fest" : ""
          ].join(" ");
          const label = g.tithi === 14 ? "पूर्णिमा" : g.tithi === 29 ? "अमावस्या" : `${g.paksha} ${(g.tithi % 15) + 1}`;
          return `<button class="${cls}" data-d="${g.d}"><b>${g.d}</b><small>${label}</small>${ev.length ? '<i class="dot"></i>' : ""}</button>`;
        }).join("")}
      </div>`;
  };

  const drawDetail = () => {
    const p = dayPanchang(selected);
    const ev = eventsOn(selected);
    const now = Date.now();
    const isToday = dayKey(selected) === dayKey(today);
    const chog = p.choghadiya[chogTab];
    detail.innerHTML = `
      <section class="card">
        <div class="today-main">
          ${moonPhaseSvg(p.tithiIndex)}
          <div>
            <div class="tithi">${p.tithis[0].paksha} ${p.tithis[0].name}</div>
            <div class="meta">${WEEKDAYS[selected.getDay()]}, ${fmtDate(selected)}</div>
            <div class="meta">${p.adhik ? "अधिक " : ""}${p.purnimanta} (पूर्णिमान्त) · ${p.adhik ? "अधिक " : ""}${p.amanta} (अमान्त)</div>
          </div>
        </div>
        ${ev.length ? `<div class="pill-row">${ev.map((e) => `<span class="pill ${e.type === "major" ? "warn" : ""}"><b>${esc(e.name)}</b></span>`).join("")}</div>` : ""}
      </section>
      <section class="card">
        <h3>${icon.moon}पंचांग के पाँच अंग</h3>
        <dl class="kv">
          <dt>तिथि</dt><dd>${segText(p.tithis, selected, (s) => ` (${s.paksha})`)}</dd>
          <dt>नक्षत्र</dt><dd>${segText(p.nakshatras, selected)}</dd>
          <dt>योग</dt><dd>${segText(p.yogas, selected)}</dd>
          <dt>करण</dt><dd>${segText(p.karanas, selected)}</dd>
          <dt>वार</dt><dd>${p.vaar}</dd>
        </dl>
      </section>
      <section class="card">
        <h3>${icon.sun}सूर्य-चन्द्र</h3>
        <div class="sun-row" style="margin-top:0">
          <div><small>सूर्योदय</small><b>${fmtClock(p.sunrise)}</b></div>
          <div><small>सूर्यास्त</small><b>${fmtClock(p.sunset)}</b></div>
          <div><small>चंद्रोदय</small><b>${fmtClock(p.moonrise)}</b></div>
          <div><small>चंद्रास्त</small><b>${fmtClock(p.moonset)}</b></div>
        </div>
        <div class="spacer"></div>
        <dl class="kv">
          <dt>सूर्य राशि</dt><dd>${p.sunRashi}</dd>
          <dt>चन्द्र राशि</dt><dd>${p.moonRashi}</dd>
          <dt>संवत</dt><dd>विक्रम ${p.vikram} · शक ${p.shaka}</dd>
          <dt>ऋतु</dt><dd>${p.ritu} <small>(वैदिक)</small></dd>
          <dt>अयन</dt><dd>${p.ayana}</dd>
        </dl>
      </section>
      <section class="card">
        <h3>${icon.clock}शुभ-अशुभ समय</h3>
        <div class="timeline">
          ${[
            ["good", "ब्रह्म मुहूर्त", p.brahma, "ध्यान, जप, अध्ययन के लिए श्रेष्ठ"],
            ["good", "प्रातः संध्या", p.pratahSandhya, "संध्या-वंदन, सूर्य अर्घ्य"],
            ["good", "अभिजित मुहूर्त", p.abhijit, selected.getDay() === 3 ? "बुधवार को अभिजित शुभ नहीं माना जाता" : "अधिकांश शुभ कार्यों के लिए"],
            ["good", "गोधूलि", p.godhuli, "संध्या दीप, विवाह में शुभ"],
            ["bad", "राहुकाल", p.rahu, "नया कार्य आरम्भ न करें"],
            ["bad", "यमगण्ड", p.yamaganda, "यात्रा व शुभ कार्य टालें"],
            ["bad", "गुलिक काल", p.gulik, "इस समय किया कार्य दोहराया जाता है"]
          ].sort((a, b) => a[2].start - b[2].start).map(([k, name, r, tip]) => `
            <div class="tl ${k} ${isToday && now >= r.start && now < r.end ? "now" : ""}">
              <div class="time">${fmtRange(r)}</div><div class="what">${name}</div><div class="tip">${tip}</div>
            </div>`).join("")}
        </div>
      </section>
      <section class="card">
        <h3>${icon.list}चौघड़िया</h3>
        <div class="seg" id="chog"><button data-c="day" class="${chogTab === "day" ? "on" : ""}">दिन</button><button data-c="night" class="${chogTab === "night" ? "on" : ""}">रात</button></div>
        <div class="spacer"></div>
        <div class="timeline">
          ${chog.map((c) => `<div class="tl ${c.good ? "good" : "bad"} ${isToday && now >= c.start && now < c.end ? "now" : ""}">
            <div class="time">${fmtRange(c)}</div><div class="what">${c.name} <small class="muted">${c.good ? "शुभ" : "अशुभ"}</small></div></div>`).join("")}
        </div>
      </section>`;
  };

  page.addEventListener("click", (e) => {
    const d = e.target.closest("[data-d]");
    if (d) {
      selected = new Date(view.getFullYear(), view.getMonth(), Number(d.dataset.d));
      drawCal();
      drawDetail();
      detail.scrollIntoView({ behavior: "smooth" });
      return;
    }
    const c = e.target.closest("[data-c]");
    if (c) {
      chogTab = c.dataset.c;
      drawDetail();
      return;
    }
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "prev" || act === "next") {
      view = new Date(view.getFullYear(), view.getMonth() + (act === "prev" ? -1 : 1), 1);
      cal.innerHTML = '<div class="loader"></div>';
      setTimeout(drawCal, 10);
    }
    if (act === "today") {
      selected = new Date(today);
      view = new Date(today.getFullYear(), today.getMonth(), 1);
      drawCal();
      drawDetail();
    }
    if (act === "share") {
      const p = dayPanchang(selected);
      share(`${WEEKDAYS[selected.getDay()]}, ${fmtDate(selected)} का पंचांग (${store.get("place").name})\nतिथि: ${p.tithis[0].paksha} ${p.tithis[0].name}\nनक्षत्र: ${p.nakshatras[0].name}\nयोग: ${p.yogas[0].name}\nमास: ${p.purnimanta} · विक्रम संवत ${p.vikram}\nसूर्योदय ${fmtClock(p.sunrise)} · सूर्यास्त ${fmtClock(p.sunset)}\nराहुकाल ${fmtRange(p.rahu)}\nअभिजित ${fmtRange(p.abhijit)}\n\n— सनातन संग्रह`);
    }
  });

  drawCal();
  drawDetail();
}
