import { icon } from "../icons.js";
import { esc, keepAwake, loadJSON, share, store, toast } from "../core.js";

const clean = (s) => String(s || "").replace(/\?+/g, "").replace(/\s{2,}/g, " ").trim();

export async function render(page, [chArg, vArg]) {
  const index = await loadJSON("data/gita/index.json");
  const ch = Math.min(18, Math.max(1, Number(chArg) || 1));
  const info = index[ch - 1];
  const verses = await loadJSON(`data/gita/${ch}.json`);
  const audio = new Audio();
  audio.preload = "none";
  let playing = -1;
  let chain = false;

  page.innerHTML = `
    <header class="topbar">
      <button class="icon-btn" data-act="back">${icon.back}</button>
      <h1>अध्याय ${ch}: ${esc(info.name)}<span class="sub">श्रीमद्भगवद्गीता · ${info.count} श्लोक</span></h1>
      <button class="icon-btn" data-act="size">${icon.textSize}</button>
    </header>
    <div class="wrap" style="padding-top:12px">
      <div class="seg" id="trans">
        <button data-tr="d">रामसुखदास</button><button data-tr="h">तेजोमयानन्द</button><button data-tr="none">केवल श्लोक</button>
      </div>
      <div class="spacer"></div>
      <details class="card"><summary style="font-weight:700">अध्याय सार</summary><p class="meaning">${esc(info.summary)}</p></details>
      <div id="verses"></div>
      <div style="display:flex;gap:10px;margin:8px 0 100px">
        ${ch > 1 ? `<button class="btn ghost block" data-go="${ch - 1}">${icon.back}अध्याय ${ch - 1}</button>` : ""}
        ${ch < 18 ? `<button class="btn block" data-go="${ch + 1}">अध्याय ${ch + 1}${icon.next}</button>` : ""}
      </div>
    </div>
    <div class="reader-bar">
      <button data-act="all">${icon.play}<span>सब सुनें</span></button>
      <button data-act="awake">${icon.awake}जगा रहे</button>
      <button data-act="top">${icon.list}सूची</button>
    </div>`;

  const box = page.querySelector("#verses");
  const draw = () => {
    const tr = store.get("gitaTrans");
    page.querySelectorAll("#trans button").forEach((b) => b.classList.toggle("on", b.dataset.tr === tr));
    box.innerHTML = verses.map((v, i) => `
      <div class="verse-card" data-i="${i}" id="v${v.v}">
        <div class="vh"><span class="vn">${ch}.${v.v}</span>
          <span class="acts"><button data-act="play" aria-label="सुनें">${icon.play}</button><button data-act="share" aria-label="भेजें">${icon.share}</button></span></div>
        <div class="shloka">${esc(v.s)}</div>
        ${tr === "none" ? "" : `<div class="meaning">${esc(clean(v[tr]) || clean(v.d))}</div>`}
      </div>`).join("");
  };
  draw();

  const cardOf = (i) => box.querySelector(`[data-i="${i}"]`);
  const setPlaying = (i) => {
    box.querySelectorAll(".verse-card.playing").forEach((c) => {
      c.classList.remove("playing");
      c.querySelector('[data-act="play"]').innerHTML = icon.play;
    });
    playing = i;
    if (i >= 0) {
      const c = cardOf(i);
      c.classList.add("playing");
      c.querySelector('[data-act="play"]').innerHTML = icon.pause;
      c.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    page.querySelector('[data-act="all"]').innerHTML = chain && i >= 0 ? `${icon.pause}<span>रोकें</span>` : `${icon.play}<span>सब सुनें</span>`;
  };
  const play = (i) => {
    audio.src = `audio/gita/${ch}/${verses[i].v}.ogg`;
    audio.play().catch(() => toast("ऑडियो नहीं चल सका"));
    setPlaying(i);
    store.set("lastGita", { ch, v: verses[i].v });
  };
  audio.addEventListener("ended", () => {
    if (chain && playing + 1 < verses.length) play(playing + 1);
    else {
      chain = false;
      setPlaying(-1);
    }
  });

  let awake = false;
  page.addEventListener("click", (e) => {
    const tr = e.target.closest("[data-tr]");
    if (tr) {
      store.set("gitaTrans", tr.dataset.tr);
      draw();
      if (playing >= 0) setPlaying(playing);
      return;
    }
    const go = e.target.closest("[data-go]");
    if (go) {
      location.replace(`#/gita/${go.dataset.go}`);
      return;
    }
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    const card = b.closest(".verse-card");
    const i = card ? Number(card.dataset.i) : -1;
    if (act === "back") history.back();
    if (act === "play") {
      if (playing === i && !audio.paused) {
        audio.pause();
        chain = false;
        setPlaying(-1);
      } else {
        chain = false;
        play(i);
      }
    }
    if (act === "share") {
      const v = verses[i];
      share(`श्रीमद्भगवद्गीता ${ch}.${v.v}\n\n${v.s}\n\n${clean(v.d)}\n\n— सनातन संग्रह`);
    }
    if (act === "all") {
      if (chain && !audio.paused) {
        chain = false;
        audio.pause();
        setPlaying(-1);
      } else {
        chain = true;
        play(playing >= 0 ? playing : 0);
      }
    }
    if (act === "awake") {
      awake = !awake;
      keepAwake(awake);
      b.classList.toggle("on", awake);
    }
    if (act === "top") location.replace("#/granth");
    if (act === "size") {
      const s = [0.9, 1, 1.15, 1.3, 1.5];
      const next = s[(s.indexOf(store.get("textScale")) + 1) % s.length] || 1;
      store.set("textScale", next);
      document.documentElement.style.setProperty("--text-scale", next);
      toast(`अक्षर आकार ${Math.round(next * 100)}%`);
    }
  });

  const seen = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting && playing < 0) store.set("lastGita", { ch, v: verses[Number(en.target.dataset.i)].v });
    });
  }, { rootMargin: "-45% 0px -45% 0px" });
  box.querySelectorAll(".verse-card").forEach((c) => seen.observe(c));

  if (vArg) setTimeout(() => page.querySelector(`#v${Number(vArg)}`)?.scrollIntoView({ block: "center" }), 60);
  else store.set("lastGita", { ch, v: 1 });

  return () => {
    audio.pause();
    audio.src = "";
    seen.disconnect();
    keepAwake(false);
  };
}
