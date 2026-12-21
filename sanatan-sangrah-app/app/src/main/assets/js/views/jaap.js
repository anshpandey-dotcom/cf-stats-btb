import { icon } from "../icons.js";
import { dayKey, esc, h, sheet, store, toast, vibrate } from "../core.js";
import { JAAP } from "../data.js";
import { bell, tick } from "../sound.js";

const BEADS = 108;

function malaSvg(count) {
  const cx = 200;
  const cy = 200;
  const r = 178;
  let beads = "";
  for (let i = 0; i < BEADS; i++) {
    const a = (i / BEADS) * Math.PI * 2 - Math.PI / 2 + Math.PI / BEADS;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    beads += `<circle class="bead" data-b="${i}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6.3" fill="${i < count ? "url(#bd)" : "url(#bl)"}"/>`;
  }
  return `<svg viewBox="0 0 400 400">
    <defs>
      <radialGradient id="bl" cx="35%" cy="30%"><stop offset="0" stop-color="#e9c08a"/><stop offset="1" stop-color="#9a5b26"/></radialGradient>
      <radialGradient id="bd" cx="35%" cy="30%"><stop offset="0" stop-color="#ffd27a"/><stop offset="1" stop-color="#d9480f"/></radialGradient>
      <radialGradient id="mr" cx="35%" cy="30%"><stop offset="0" stop-color="#ff8f6b"/><stop offset="1" stop-color="#8e1f12"/></radialGradient>
    </defs>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#c99a5f" stroke-width="1.4" opacity="0.6"/>
    ${beads}
    <circle cx="${cx}" cy="${cy - r}" r="10" fill="url(#mr)"/>
  </svg>`;
}

export async function render(page) {
  const state = () => store.get("jaap");
  const mantra = () => JAAP.find((m) => m.id === state().mantra) || JAAP[0];
  const today = dayKey(new Date());

  page.innerHTML = `
    <header class="topbar">
      <h1>जाप माला<span class="sub">108 मनकों की माला · स्क्रीन पर कहीं भी टैप करें</span></h1>
      <button class="icon-btn" data-act="sound">${store.get("jaapSound") ? icon.sound : icon.mute}</button>
      <button class="icon-btn" data-act="vib" style="${store.get("jaapVibrate") ? "" : "opacity:.45"}">${icon.vibrate}</button>
    </header>
    <div class="wrap" style="padding-top:12px">
      <button class="row" data-act="pick" style="margin-bottom:6px">
        <span class="badge" style="background:var(--maroon)">ॐ</span>
        <span class="body"><span class="title" id="mshort"></span><span class="desc" style="display:block">मंत्र बदलने के लिए दबाएँ</span></span>
        <span class="end">${icon.next}</span>
      </button>
      <div class="mala-stage"><div class="mala" id="mala"></div></div>
      <div class="spacer"></div>
      <div class="stat3">
        <div><b id="s-mala">0</b><small>आज की मालाएँ</small></div>
        <div><b id="s-today">0</b><small>आज का जाप</small></div>
        <div><b id="s-total">0</b><small>कुल जाप</small></div>
      </div>
      <div class="spacer"></div>
      <div style="display:flex;gap:10px">
        <button class="btn ghost block" data-act="undo">${icon.back}एक कम</button>
        <button class="btn ghost block" data-act="reset">${icon.reset}माला रीसेट</button>
      </div>
      <p class="note center" style="margin-top:14px">हर 108 जाप पर घंटी बजती है और फ़ोन कंपन करता है। आँखें बंद कर के भी जाप कर सकते हैं।</p>
    </div>`;

  const mala = page.querySelector("#mala");
  mala.innerHTML = `${malaSvg(0)}<div class="center"><div><b id="cnt">0</b><small>/ 108</small><div class="mname" id="mtext"></div></div></div>`;
  const cnt = mala.querySelector("#cnt");

  const counts = () => {
    const s = state();
    const c = s.counts[s.mantra] || { bead: 0, total: 0 };
    const d = (s.days[today] || {})[s.mantra] || 0;
    return { c, d };
  };

  const paintBeads = (n) => {
    mala.querySelectorAll(".bead").forEach((b, i) => b.setAttribute("fill", i < n ? "url(#bd)" : "url(#bl)"));
  };

  const draw = () => {
    const m = mantra();
    const { c, d } = counts();
    page.querySelector("#mshort").textContent = m.short;
    mala.querySelector("#mtext").textContent = m.text.split("\n")[0];
    cnt.textContent = c.bead;
    paintBeads(c.bead);
    page.querySelector("#s-mala").textContent = Math.floor(d / BEADS);
    page.querySelector("#s-today").textContent = d;
    page.querySelector("#s-total").textContent = c.total;
  };

  const change = (delta) => {
    store.update("jaap", (s) => {
      const c = { bead: 0, total: 0, ...(s.counts[s.mantra] || {}) };
      const day = { ...(s.days[today] || {}) };
      c.bead = Math.max(0, c.bead + delta);
      c.total = Math.max(0, c.total + delta);
      day[s.mantra] = Math.max(0, (day[s.mantra] || 0) + delta);
      const keys = Object.keys(s.days).sort().slice(-60);
      const days = {};
      keys.forEach((k) => (days[k] = s.days[k]));
      days[today] = day;
      if (c.bead >= BEADS) c.bead = 0;
      return { ...s, counts: { ...s.counts, [s.mantra]: c }, days };
    });
  };

  const count = () => {
    change(1);
    const { c } = counts();
    const done = c.bead === 0;
    if (done) {
      if (store.get("jaapSound")) bell();
      if (store.get("jaapVibrate")) vibrate(400);
      toast("एक माला पूर्ण 🙏");
    } else {
      if (store.get("jaapSound")) tick();
      if (store.get("jaapVibrate")) vibrate(18);
    }
    draw();
    cnt.parentElement.animate([{ transform: "scale(1.08)" }, { transform: "scale(1)" }], { duration: 160 });
  };

  mala.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    count();
  });

  page.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "undo") {
      const { c } = counts();
      if (c.bead > 0) {
        change(-1);
        draw();
      }
    }
    if (act === "reset") {
      store.update("jaap", (s) => ({ ...s, counts: { ...s.counts, [s.mantra]: { ...(s.counts[s.mantra] || { total: 0 }), bead: 0 } } }));
      draw();
    }
    if (act === "sound") {
      store.set("jaapSound", !store.get("jaapSound"));
      b.innerHTML = store.get("jaapSound") ? icon.sound : icon.mute;
    }
    if (act === "vib") {
      store.set("jaapVibrate", !store.get("jaapVibrate"));
      b.style.opacity = store.get("jaapVibrate") ? "" : ".45";
    }
    if (act === "pick") {
      const listEl = h(`<div>${JAAP.map((m) => `<button class="row" data-m="${m.id}" style="${m.id === state().mantra ? "border-color:var(--saffron)" : ""}">
        <span class="body"><span class="title">${esc(m.short)}</span><span class="desc" style="display:block;white-space:pre-line">${esc(m.text)}</span></span></button>`).join("")}</div>`);
      const s = sheet("मंत्र चुनें", listEl);
      listEl.addEventListener("click", (ev) => {
        const r = ev.target.closest("[data-m]");
        if (!r) return;
        store.update("jaap", (st) => ({ ...st, mantra: r.dataset.m }));
        s.close();
        draw();
      });
    }
  });

  draw();
}
