import { panchang } from "./panchang.js";
import { computeYear, vivahMuhurat } from "./festivals.js";
import { cached, dayKey, store } from "./core.js";

const VERSION = 3;

export const place = () => store.get("place");
const pkey = (p) => `${p.lat.toFixed(1)},${p.lon.toFixed(1)}`;

const memo = new Map();

export function dayPanchang(date, p = place()) {
  const k = `${pkey(p)}|${dayKey(date)}`;
  if (!memo.has(k)) memo.set(k, panchang(p, date.getFullYear(), date.getMonth(), date.getDate()));
  return memo.get(k);
}

export function yearEvents(year, p = place()) {
  const k = `cache.fest.${VERSION}.${year}.${pkey(p)}`;
  if (!memo.has(k)) {
    const data = cached(k, () => computeYear(p, year));
    memo.set(k, new Map(data.events));
  }
  return memo.get(k);
}

export function muhuratYear(year, p = place()) {
  const k = `cache.vivah.${VERSION}.${year}.${pkey(p)}`;
  if (!memo.has(k)) memo.set(k, cached(k, () => vivahMuhurat(p, year)));
  return memo.get(k);
}

export function eventsOn(date) {
  return yearEvents(date.getFullYear()).get(dayKey(date)) || [];
}

export function upcoming(from, count, filter = () => true) {
  const out = [];
  const startKey = dayKey(from);
  for (let y = from.getFullYear(); y <= from.getFullYear() + 1 && out.length < count; y++) {
    for (const [k, list] of yearEvents(y)) {
      if (k < startKey) continue;
      const picked = list.filter(filter);
      if (picked.length) out.push({ key: k, list: picked });
      if (out.length >= count) break;
    }
  }
  return out;
}

export function moonPhaseSvg(tithiIndex, size = 58) {
  const phase = (tithiIndex + 0.5) / 30;
  const r = size / 2 - 3;
  const c = size / 2;
  const lit = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
  const k = Math.cos(lit * Math.PI);
  const rx = Math.abs(k) * r;
  const waxing = phase < 0.5;
  const outer = `M ${c} ${c - r} A ${r} ${r} 0 0 ${waxing ? 1 : 0} ${c} ${c + r}`;
  const inner = `A ${rx} ${r} 0 0 ${(k > 0) === waxing ? 0 : 1} ${c} ${c - r}`;
  return `<svg class="moon-disc" viewBox="0 0 ${size} ${size}">
    <defs><radialGradient id="mg" cx="40%" cy="35%"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#f3d9a4"/></radialGradient></defs>
    <circle cx="${c}" cy="${c}" r="${r}" fill="#3b2a20" opacity="0.85"/>
    <path d="${outer} ${inner} Z" fill="url(#mg)"/>
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#f3b33d" stroke-width="2"/>
  </svg>`;
}

export function tithiAtSunrise(p) {
  const t = p.tithis[0];
  return `${t.paksha} ${t.name}`;
}
