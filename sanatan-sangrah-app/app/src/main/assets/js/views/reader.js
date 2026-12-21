import { icon, diyaArt, petalArt } from "../icons.js";
import { esc, h, keepAwake, loadJSON, share, store, toast } from "../core.js";
import { KIND, deityOf } from "../data.js";
import { bell, shankh } from "../sound.js";

const SCALES = [0.9, 1, 1.15, 1.3, 1.5];

export async function render(page, [id]) {
  const texts = await loadJSON("data/texts.json");
  const t = texts.find((x) => x.id === id);
  if (!t) {
    page.innerHTML = `<div class="empty">पाठ नहीं मिला</div>`;
    return;
  }
  const d = deityOf(t.deity);
  const fav = () => store.get("favorites").includes(t.id);
  const isAarti = t.kind === "aarti";
  const refrain = t.refrain ? `<div class="verse refrain">${esc(t.refrain)}</div>` : "";
  const body = t.blocks.map((b) => `<div class="verse">${b.l ? `<span class="label">${esc(b.l)}</span>` : ""}${esc(b.t)}</div>${isAarti ? refrain : ""}`).join("");

  page.innerHTML = `
    <header class="topbar">
      <button class="icon-btn" data-act="back">${icon.back}</button>
      <h1>${esc(t.title)}<span class="sub">${KIND[t.kind]} · ${esc(d.name)}</span></h1>
      <button class="icon-btn" data-act="fav">${fav() ? icon.starFill : icon.star}</button>
    </header>
    <article class="reader">
      <div class="intro">${t.bhav ? `<b>भाव:</b> ${esc(t.bhav)}<br>` : ""}${t.when ? `<b>कब:</b> ${esc(t.when)}<br>` : ""}${t.author ? `<b>रचना:</b> ${esc(t.author)}` : ""}</div>
      ${refrain}${body}
      <p class="note center" style="margin-top:18px">॥ इति ॥</p>
    </article>
    <div class="reader-bar">
      ${isAarti ? `<button data-act="aarti">${icon.flame}आरती</button>` : ""}
      <button data-act="bell">${icon.bell}घंटी</button>
      <button data-act="shankh">${icon.conch}शंख</button>
      <button data-act="size">${icon.textSize}अक्षर</button>
      <button data-act="awake">${icon.awake}जगा रहे</button>
      <button data-act="share">${icon.share}भेजें</button>
    </div>
    <div class="diya-overlay">${diyaArt}</div>`;

  const overlay = page.querySelector(".diya-overlay");
  let petalTimer = 0;
  let bellTimer = 0;
  let awake = false;

  const stopAarti = () => {
    overlay.classList.remove("on");
    clearInterval(petalTimer);
    clearInterval(bellTimer);
    page.querySelector('[data-act="aarti"]')?.classList.remove("on");
  };

  const petals = () => {
    for (let i = 0; i < 3; i++) {
      const p = h(petalArt(10 + Math.random() * 40));
      p.style.left = `${Math.random() * 100}vw`;
      p.style.animationDuration = `${4 + Math.random() * 4}s`;
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 9000);
    }
  };

  page.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "back") history.back();
    if (act === "fav") {
      store.update("favorites", (f) => (f.includes(t.id) ? f.filter((x) => x !== t.id) : [...f, t.id]));
      b.innerHTML = fav() ? icon.starFill : icon.star;
      toast(fav() ? "पसंदीदा में जोड़ा" : "पसंदीदा से हटाया");
    }
    if (act === "bell") bell();
    if (act === "shankh") shankh();
    if (act === "size") {
      const cur = store.get("textScale");
      const next = SCALES[(SCALES.indexOf(cur) + 1) % SCALES.length] || 1;
      store.set("textScale", next);
      document.documentElement.style.setProperty("--text-scale", next);
      toast(`अक्षर आकार ${Math.round(next * 100)}%`);
    }
    if (act === "awake") {
      awake = !awake;
      keepAwake(awake);
      b.classList.toggle("on", awake);
      toast(awake ? "स्क्रीन बंद नहीं होगी" : "सामान्य स्क्रीन");
    }
    if (act === "share") {
      share(`${t.title}\n\n${t.refrain ? t.refrain + "\n\n" : ""}${t.blocks.map((x) => x.t).join("\n\n")}\n\n— सनातन संग्रह`);
    }
    if (act === "aarti") {
      if (overlay.classList.contains("on")) {
        stopAarti();
        return;
      }
      overlay.classList.add("on");
      b.classList.add("on");
      shankh();
      petals();
      petalTimer = setInterval(petals, 1800);
      bellTimer = setInterval(() => bell(0.6), 2400);
      if (!awake) {
        awake = true;
        keepAwake(true);
        page.querySelector('[data-act="awake"]').classList.add("on");
      }
    }
  });

  return () => {
    stopAarti();
    keepAwake(false);
    document.querySelectorAll(".petal").forEach((p) => p.remove());
  };
}
