import { icon } from "../icons.js";
import { esc, keepAwake, loadJSON, store, toast } from "../core.js";

const PAGE = 40;

export async function render(page, [kArg, iArg]) {
  const index = await loadJSON("data/manas/index.json");
  const k = Math.min(7, Math.max(1, Number(kArg) || 1));
  const items = await loadJSON(`data/manas/${k}.json`);
  const start = Math.max(0, Number(iArg) || 0);
  page.innerHTML = `
    <header class="topbar">
      <button class="icon-btn" data-act="back">${icon.back}</button>
      <h1>${esc(index[k - 1].name)}<span class="sub">श्रीरामचरितमानस · गोस्वामी तुलसीदास</span></h1>
      <button class="icon-btn" data-act="size">${icon.textSize}</button>
    </header>
    <article class="reader" style="padding-bottom:110px">
      <div class="progress"><i style="width:0"></i></div>
      <div id="items"></div>
      <div id="more"></div>
    </article>
    <div class="reader-bar">
      ${k > 1 ? `<button data-go="${k - 1}">${icon.back}पिछला काण्ड</button>` : ""}
      <button data-act="awake">${icon.awake}जगा रहे</button>
      ${k < 7 ? `<button data-go="${k + 1}">${icon.next}अगला काण्ड</button>` : ""}
    </div>`;

  const box = page.querySelector("#items");
  const bar = page.querySelector(".progress i");
  let shown = start > 0 ? Math.max(0, start - 5) : 0;
  const first = shown;

  const add = () => {
    const end = Math.min(items.length, shown + PAGE);
    const html = items.slice(shown, end).map((it, j) => {
      const isDoha = /दोहा|सोरठा/.test(it.t);
      return `<div class="manas-item ${isDoha ? "doha" : ""}" data-i="${shown + j}"><div class="type">${esc(it.t)}</div><div class="c">${esc(it.c.replace(/[ \t]{2,}/g, " "))}</div></div>`;
    }).join("");
    box.insertAdjacentHTML("beforeend", html);
    box.querySelectorAll(".manas-item:not([data-o])").forEach((el) => {
      el.dataset.o = 1;
      seen.observe(el);
    });
    shown = end;
    if (shown >= items.length) {
      io.disconnect();
      page.querySelector("#more").innerHTML = `<p class="center note" style="margin-top:20px">॥ ${esc(index[k - 1].name)} सम्पूर्ण ॥<br>सियावर रामचन्द्र की जय</p>`;
    }
  };

  const seen = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const i = Number(en.target.dataset.i);
      store.set("lastManas", { k, i });
      bar.style.width = `${((i + 1) / items.length) * 100}%`;
    });
  }, { rootMargin: "-45% 0px -45% 0px" });

  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) add();
  }, { rootMargin: "800px 0px" });

  if (first > 0) {
    const prev = document.createElement("button");
    prev.className = "btn ghost block";
    prev.textContent = "शुरुआत से पढ़ें";
    prev.addEventListener("click", () => location.replace(`#/manas/${k}`));
    box.before(prev);
  }
  add();
  io.observe(page.querySelector("#more"));
  if (start > 0) setTimeout(() => box.querySelector(`[data-i="${start}"]`)?.scrollIntoView({ block: "center" }), 60);

  let awake = false;
  page.addEventListener("click", (e) => {
    const go = e.target.closest("[data-go]");
    if (go) {
      location.replace(`#/manas/${go.dataset.go}`);
      return;
    }
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "back") history.back();
    if (b.dataset.act === "awake") {
      awake = !awake;
      keepAwake(awake);
      b.classList.toggle("on", awake);
    }
    if (b.dataset.act === "size") {
      const s = [0.9, 1, 1.15, 1.3, 1.5];
      const next = s[(s.indexOf(store.get("textScale")) + 1) % s.length] || 1;
      store.set("textScale", next);
      document.documentElement.style.setProperty("--text-scale", next);
      toast(`अक्षर आकार ${Math.round(next * 100)}%`);
    }
  });

  return () => {
    io.disconnect();
    seen.disconnect();
    keepAwake(false);
  };
}
