import { icon } from "../icons.js";
import { esc, loadJSON, store } from "../core.js";

let tab = "gita";

export async function render(page) {
  const [gita, manas] = await Promise.all([loadJSON("data/gita/index.json"), loadJSON("data/manas/index.json")]);
  page.innerHTML = `
    <header class="topbar"><h1>पावन ग्रंथ<span class="sub">श्रीमद्भगवद्गीता · श्रीरामचरितमानस</span></h1></header>
    <div class="wrap" style="padding-top:12px">
      <div class="seg"><button data-t="gita">भगवद्गीता</button><button data-t="manas">रामचरितमानस</button></div>
    </div>
    <div class="list" id="glist"></div>`;
  const list = page.querySelector("#glist");

  const draw = () => {
    page.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("on", b.dataset.t === tab));
    if (tab === "gita") {
      const last = store.get("lastGita");
      list.innerHTML = `
        ${last ? `<button class="row" data-go="gita/${last.ch}/${last.v}"><span class="badge" style="background:var(--maroon)">${icon.book}</span><span class="body"><span class="title">जहाँ छोड़ा था वहीं से पढ़ें</span><span class="desc" style="display:block">अध्याय ${last.ch}, श्लोक ${last.v}</span></span><span class="end">${icon.next}</span></button>` : ""}
        <div class="card"><p class="note" style="margin:0">700 श्लोक, संस्कृत मूल, हिन्दी अनुवाद (स्वामी रामसुखदास जी व स्वामी तेजोमयानन्द जी) और हर श्लोक का ऑडियो पाठ। ऑफ़लाइन चलता है।</p></div>
        ${gita.map((c) => `<button class="row" data-go="gita/${c.n}">
          <span class="badge" style="background:linear-gradient(145deg,#f28c28,#c2410c)">${c.n}</span>
          <span class="body"><span class="title">${esc(c.name)}</span><span class="desc" style="display:block">अध्याय ${c.n} · ${c.count} श्लोक · ${esc(c.en)}</span></span>
          <span class="end">${icon.next}</span></button>`).join("")}`;
    } else {
      const last = store.get("lastManas");
      list.innerHTML = `
        ${last ? `<button class="row" data-go="manas/${last.k}/${last.i}"><span class="badge" style="background:var(--maroon)">${icon.scroll}</span><span class="body"><span class="title">जहाँ छोड़ा था वहीं से पढ़ें</span><span class="desc" style="display:block">${esc(manas[last.k - 1].name)}</span></span><span class="end">${icon.next}</span></button>` : ""}
        <div class="card"><p class="note" style="margin:0">गोस्वामी तुलसीदास कृत सम्पूर्ण श्रीरामचरितमानस: सातों काण्ड, दोहा, चौपाई, सोरठा, छंद सहित।</p></div>
        ${manas.map((k) => `<button class="row" data-go="manas/${k.n}">
          <span class="badge" style="background:${k.n === 5 ? "linear-gradient(145deg,#e2541a,#a3270e)" : "linear-gradient(145deg,#5a7bbf,#2f4f8f)"}">${k.n}</span>
          <span class="body"><span class="title">${esc(k.name)}${k.n === 5 ? " ★" : ""}</span><span class="desc" style="display:block">${k.count} खण्ड${k.n === 5 ? " · मंगल और शनिवार को विशेष पाठ" : ""}</span></span>
          <span class="end">${icon.next}</span></button>`).join("")}`;
    }
  };

  page.addEventListener("click", (e) => {
    const s = e.target.closest(".seg button");
    if (s) {
      tab = s.dataset.t;
      draw();
      return;
    }
    const go = e.target.closest("[data-go]");
    if (go) location.hash = `#/${go.dataset.go}`;
  });
  draw();
}
