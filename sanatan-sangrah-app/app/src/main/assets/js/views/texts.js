import { icon } from "../icons.js";
import { esc, loadJSON, store } from "../core.js";
import { KIND, deityOf } from "../data.js";

let lastKind = "all";
let lastQuery = "";

function row(t, favs) {
  const d = deityOf(t.deity);
  return `<button class="row" data-id="${t.id}">
    <span class="badge" style="background:${d.color}">${d.glyph}</span>
    <span class="body"><span class="title">${esc(t.title)}</span><span class="desc" style="display:block">${KIND[t.kind]} · ${esc(d.name)}</span></span>
    <span class="end ${favs.includes(t.id) ? "fav" : ""}">${favs.includes(t.id) ? icon.starFill : icon.next}</span>
  </button>`;
}

export async function render(page) {
  const texts = await loadJSON("data/texts.json");
  page.innerHTML = `
    <header class="topbar"><h1>पाठ संग्रह<span class="sub">आरती · चालीसा · स्तोत्र · मंत्र · भजन</span></h1></header>
    <label class="search">${icon.search}<input type="search" placeholder="खोजें: हनुमान, शिव, aarti…" value="${esc(lastQuery)}"></label>
    <div class="chips">${Object.entries(KIND).map(([k, v]) => `<button class="chip ${k === lastKind ? "on" : ""}" data-k="${k}">${v}</button>`).join("")}</div>
    <div class="list"></div>`;
  const list = page.querySelector(".list");
  const input = page.querySelector("input");

  const draw = () => {
    const favs = store.get("favorites");
    const q = lastQuery.trim().toLowerCase();
    let items = texts;
    if (lastKind === "fav") items = items.filter((t) => favs.includes(t.id));
    else if (lastKind !== "all") items = items.filter((t) => t.kind === lastKind);
    if (q) items = items.filter((t) => `${t.title} ${t.tags || ""} ${t.id} ${deityOf(t.deity).name}`.toLowerCase().includes(q));
    if (!items.length) {
      list.innerHTML = `<div class="empty">${lastKind === "fav" ? "अभी कोई पसंदीदा नहीं। पाठ खोलकर ☆ दबाएँ।" : "कुछ नहीं मिला"}</div>`;
      return;
    }
    if (lastKind === "all" && !q) {
      const daily = items.filter((t) => t.daily);
      const rest = items.filter((t) => !t.daily);
      const groups = ["aarti", "chalisa", "stotra", "mantra", "bhajan"];
      list.innerHTML = groups.map((k) => {
        const g = rest.filter((t) => t.kind === k);
        return g.length ? `<div class="section-title">${KIND[k]}</div>${g.map((t) => row(t, favs)).join("")}` : "";
      }).join("") + `<div class="section-title">नित्य स्मरण मंत्र</div>${daily.map((t) => row(t, favs)).join("")}`;
      return;
    }
    list.innerHTML = items.map((t) => row(t, favs)).join("");
  };

  page.querySelector(".chips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    lastKind = b.dataset.k;
    page.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === b));
    draw();
  });
  input.addEventListener("input", () => {
    lastQuery = input.value;
    draw();
  });
  list.addEventListener("click", (e) => {
    const r = e.target.closest(".row");
    if (r) location.hash = `#/text/${r.dataset.id}`;
  });
  draw();
}
