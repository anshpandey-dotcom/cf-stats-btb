import { icon } from "../icons.js";
import { WEEKDAYS, dayKey, esc, fmtClock, monthName, parseKey, store } from "../core.js";
import { muhuratYear } from "../calc.js";

let year = null;

function merge(list) {
  const out = [];
  list.slice().sort((a, b) => a.start - b.start).forEach((w) => {
    const last = out[out.length - 1];
    if (last && w.start - last.end < 120000) last.end = Math.max(last.end, w.end);
    else out.push({ ...w });
  });
  return out;
}

export async function render(page) {
  const now = new Date();
  if (!year) year = now.getFullYear();
  page.innerHTML = `
    <header class="topbar">
      <button class="icon-btn" data-act="back">${icon.back}</button>
      <h1>विवाह मुहूर्त<span class="sub">${esc(store.get("place").name)} · शास्त्रीय नियम अनुसार</span></h1>
    </header>
    <div class="wrap" style="padding-top:12px">
      <div class="seg">${[year, year + 1].map((y) => `<button data-y="${y}" class="${y === year ? "on" : ""}">${y}</button>`).join("")}</div>
      <div class="spacer"></div>
      <details class="card"><summary style="font-weight:700">ये तिथियाँ कैसे निकाली गईं?</summary>
        <p class="note">शुभ नक्षत्र: रोहिणी, मृगशिरा, मघा, उत्तरा फाल्गुनी, हस्त, स्वाती, अनुराधा, मूल, उत्तराषाढ़ा, उत्तरा भाद्रपद, रेवती।<br>
        वर्जित: रिक्ता तिथियाँ (4, 9, 14), अमावस्या, अधिक मास, खरमास (सूर्य धनु/मीन में), चातुर्मास (देवशयनी से देवउठनी एकादशी), होलाष्टक, गुरु या शुक्र अस्त, व्यतीपात और वैधृति योग, भद्रा।<br>
        दिखाया गया समय वह खिड़की है जिसमें ये सभी शर्तें एक साथ पूरी होती हैं।</p></details>
      <div class="card" style="background:#fff4e0;border-color:#f3d39b"><p class="note" style="margin:0;color:#7a4a0c"><b>ज़रूरी:</b> विवाह का अंतिम मुहूर्त वर-वधू की कुंडली (गुण मिलान, लग्न शुद्धि) देखकर ही तय होता है। यह सूची सामान्य जानकारी के लिए है, अपने पंडित जी से पुष्टि अवश्य करें।</p></div>
      <div id="mlist"><div class="loader"></div></div>
    </div>`;
  const box = page.querySelector("#mlist");

  const draw = () => {
    box.innerHTML = '<div class="loader"></div>';
    setTimeout(() => {
      const list = muhuratYear(year);
      const todayKey = dayKey(now);
      if (!list.length) {
        box.innerHTML = '<div class="empty">इस वर्ष कोई मुहूर्त नहीं मिला</div>';
        return;
      }
      const byMonth = new Map();
      list.forEach((m) => {
        const mm = Number(m.key.slice(5, 7)) - 1;
        if (!byMonth.has(mm)) byMonth.set(mm, []);
        byMonth.get(mm).push(m);
      });
      const months = [...Array(12).keys()];
      box.innerHTML = months.map((mm) => {
        const rows = byMonth.get(mm);
        if (!rows) return `<div class="section-title" style="padding-left:2px">${monthName(mm)} — कोई मुहूर्त नहीं</div>`;
        return `<div class="section-title" style="padding-left:2px">${monthName(mm)} ${year} · ${rows.length} दिन</div>
          <section class="card" style="padding:4px 14px">${rows.map((r) => {
            const d = parseKey(r.key);
            return `<div class="ev major" style="${r.key < todayKey ? "opacity:.5" : ""}">
              <div class="d"><b>${d.getDate()}</b><small>${WEEKDAYS[d.getDay()].slice(0, 4)}</small></div>
              <div class="n">${merge(r.windows).map((w) => `${fmtClock(w.start)} – ${fmtClock(w.end)}${new Date(w.end).getDate() !== d.getDate() ? " (अगली सुबह)" : ""}`).join("<br>")}
              <small>${esc(r.nakshatra)} नक्षत्र · ${esc(r.tithi)}</small></div>
            </div>`;
          }).join("")}</section>`;
      }).join("");
    }, 20);
  };

  page.addEventListener("click", (e) => {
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
