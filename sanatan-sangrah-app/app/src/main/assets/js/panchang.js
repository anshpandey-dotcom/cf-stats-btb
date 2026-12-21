import * as A from "./lib/astronomy.js";

const DAY = 86400000;
const NAK_SPAN = 360 / 27;

export const TITHI = [
  "प्रतिपदा", "द्वितीया", "तृतीया", "चतुर्थी", "पंचमी", "षष्ठी", "सप्तमी", "अष्टमी",
  "नवमी", "दशमी", "एकादशी", "द्वादशी", "त्रयोदशी", "चतुर्दशी", "पूर्णिमा"
];
export const NAKSHATRA = [
  "अश्विनी", "भरणी", "कृत्तिका", "रोहिणी", "मृगशिरा", "आर्द्रा", "पुनर्वसु", "पुष्य", "आश्लेषा",
  "मघा", "पूर्वा फाल्गुनी", "उत्तरा फाल्गुनी", "हस्त", "चित्रा", "स्वाती", "विशाखा", "अनुराधा", "ज्येष्ठा",
  "मूल", "पूर्वाषाढ़ा", "उत्तराषाढ़ा", "श्रवण", "धनिष्ठा", "शतभिषा", "पूर्वा भाद्रपद", "उत्तरा भाद्रपद", "रेवती"
];
export const YOGA = [
  "विष्कुम्भ", "प्रीति", "आयुष्मान", "सौभाग्य", "शोभन", "अतिगण्ड", "सुकर्मा", "धृति", "शूल",
  "गण्ड", "वृद्धि", "ध्रुव", "व्याघात", "हर्षण", "वज्र", "सिद्धि", "व्यतीपात", "वरीयान",
  "परिघ", "शिव", "सिद्ध", "साध्य", "शुभ", "शुक्ल", "ब्रह्म", "इन्द्र", "वैधृति"
];
const KARANA_MOVING = ["बव", "बालव", "कौलव", "तैतिल", "गर", "वणिज", "विष्टि (भद्रा)"];
export const MONTH = [
  "चैत्र", "वैशाख", "ज्येष्ठ", "आषाढ़", "श्रावण", "भाद्रपद",
  "आश्विन", "कार्तिक", "मार्गशीर्ष", "पौष", "माघ", "फाल्गुन"
];
export const RASHI = ["मेष", "वृषभ", "मिथुन", "कर्क", "सिंह", "कन्या", "तुला", "वृश्चिक", "धनु", "मकर", "कुम्भ", "मीन"];
export const VAAR = ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"];
const RITU = ["वसन्त", "ग्रीष्म", "वर्षा", "शरद", "हेमन्त", "शिशिर"];
const CHOGHADIYA = {
  0: { name: "उद्वेग", good: false },
  1: { name: "अमृत", good: true },
  2: { name: "रोग", good: false },
  3: { name: "लाभ", good: true },
  4: { name: "शुभ", good: true },
  5: { name: "चर", good: true },
  6: { name: "काल", good: false }
};

const norm = (x) => ((x % 360) + 360) % 360;
const wrap = (x) => ((((x + 180) % 360) + 360) % 360) - 180;
const jd = (t) => t / DAY + 2440587.5;

export function ayanamsa(t) {
  const T = (jd(t) - 2451545) / 36525;
  return 23.857092 + 1.396042 * T + 0.000308 * T * T;
}

export const sunLon = (t) => A.SunPosition(new Date(t)).elon;
export const moonLon = (t) => A.EclipticGeoMoon(new Date(t)).lon;
const elong = (t) => norm(moonLon(t) - sunLon(t));
const moonSid = (t) => norm(moonLon(t) - ayanamsa(t));
export const sunSid = (t) => norm(sunLon(t) - ayanamsa(t));
const yogaSum = (t) => norm(sunLon(t) + moonLon(t) - 2 * ayanamsa(t));

const SPEED = { elong: 12.19, moon: 13.18, yoga: 14.17, sun: 0.9856 };

function solve(fn, target, t0, speed) {
  let t = t0 + (wrap(target - fn(t0)) / speed) * DAY;
  for (let i = 0; i < 8; i++) {
    const d = wrap(target - fn(t));
    if (Math.abs(d) < 1e-6) break;
    const h = 600000;
    const rate = (wrap(fn(t + h) - fn(t)) / h) * DAY;
    t += (d / (rate || speed)) * DAY;
  }
  return t;
}

function nextBoundary(fn, span, t, speed) {
  const v = fn(t);
  const target = (Math.floor(v / span) + 1) * span;
  let end = solve(fn, norm(target), t + ((target - v) / speed) * DAY, speed);
  if (end <= t) end = solve(fn, norm(target), t + (span / speed) * DAY, speed);
  return end;
}

function segments(fn, span, from, to, speed, count) {
  const out = [];
  let t = from;
  let idx = Math.floor(fn(from) / span) % count;
  while (t < to) {
    const end = nextBoundary(fn, span, t + 1000, speed);
    out.push({ index: idx, start: t, end });
    t = end;
    idx = (idx + 1) % count;
  }
  return out;
}

export function tithiAt(t) {
  return Math.floor(elong(t) / 12) % 30;
}

export function tithiName(index) {
  if (index === 14) return "पूर्णिमा";
  if (index === 29) return "अमावस्या";
  return TITHI[index % 15];
}

export function karanaName(n) {
  if (n === 0) return "किंस्तुघ्न";
  if (n === 57) return "शकुनि";
  if (n === 58) return "चतुष्पद";
  if (n === 59) return "नाग";
  return KARANA_MOVING[(n - 1) % 7];
}

function observer(place) {
  return new A.Observer(place.lat, place.lon, 0);
}

function riseSet(body, place, dir, from, limit = 1.2) {
  const r = A.SearchRiseSet(body, observer(place), dir, new Date(from), limit);
  return r ? r.date.getTime() : null;
}

export function localMidnight(y, m, d) {
  return new Date(y, m, d).getTime();
}

function prevNewMoon(t) {
  const back = elong(t) / SPEED.elong;
  const r = A.SearchMoonPhase(0, new Date(t - (back + 2) * DAY), 4);
  return r.date.getTime();
}

function nextNewMoon(t) {
  const ahead = (360 - elong(t)) / SPEED.elong;
  const r = A.SearchMoonPhase(0, new Date(t + (ahead - 2) * DAY), 4);
  return r.date.getTime();
}

export function lunarMonth(t) {
  const start = prevNewMoon(t);
  const end = nextNewMoon(t + 3600000);
  const r1 = Math.floor(sunSid(start) / 30);
  const r2 = Math.floor(sunSid(end) / 30);
  const month = (r1 + 1) % 12;
  return { month, adhik: r1 === r2, start, end };
}

function samvat(t, month) {
  const back = month * 29.53 + elong(t) / SPEED.elong + 2;
  const year = new Date(t - back * DAY).getFullYear();
  return { vikram: year + 57, shaka: year - 78 };
}

function dayParts(sunrise, sunset, nextRise) {
  const day = sunset - sunrise;
  const night = nextRise - sunset;
  return { day, night, dm: day / 15, nm: night / 15 };
}

function kaalSlots(sunrise, sunset, weekday) {
  const part = (sunset - sunrise) / 8;
  const slot = (n) => ({ start: sunrise + (n - 1) * part, end: sunrise + n * part });
  const rahu = [8, 2, 7, 5, 6, 4, 3][weekday];
  const gulik = [7, 6, 5, 4, 3, 2, 1][weekday];
  const yama = [5, 4, 3, 2, 1, 7, 6][weekday];
  return { rahu: slot(rahu), gulik: slot(gulik), yamaganda: slot(yama) };
}

function choghadiya(sunrise, sunset, nextRise, weekday) {
  const day = [];
  const night = [];
  const dp = (sunset - sunrise) / 8;
  const np = (nextRise - sunset) / 8;
  let lord = weekday;
  for (let i = 0; i < 8; i++) {
    day.push({ ...CHOGHADIYA[lord], start: sunrise + i * dp, end: sunrise + (i + 1) * dp });
    lord = (lord + 5) % 7;
  }
  lord = (weekday + 4) % 7;
  for (let i = 0; i < 8; i++) {
    night.push({ ...CHOGHADIYA[lord], start: sunset + i * np, end: sunset + (i + 1) * np });
    lord = (lord + 4) % 7;
  }
  return { day, night };
}

export function dayInfo(place, y, m, d) {
  const midnight = localMidnight(y, m, d);
  const sunrise = riseSet(A.Body.Sun, place, +1, midnight);
  const sunset = riseSet(A.Body.Sun, place, -1, sunrise);
  const nextRise = riseSet(A.Body.Sun, place, +1, sunset);
  const weekday = new Date(midnight).getDay();
  return { midnight, sunrise, sunset, nextRise, weekday };
}

export function panchang(place, y, m, d) {
  const base = dayInfo(place, y, m, d);
  const { sunrise, sunset, nextRise, weekday, midnight } = base;
  const moonrise = riseSet(A.Body.Moon, place, +1, midnight, 1);
  const moonset = riseSet(A.Body.Moon, place, -1, midnight, 1);
  const tithis = segments(elong, 12, sunrise, nextRise, SPEED.elong, 30);
  const naks = segments(moonSid, NAK_SPAN, sunrise, nextRise, SPEED.moon, 27);
  const yogas = segments(yogaSum, NAK_SPAN, sunrise, nextRise, SPEED.yoga, 27);
  const karanas = segments(elong, 6, sunrise, nextRise, SPEED.elong, 60);
  const lm = lunarMonth(sunrise);
  const t0 = tithis[0].index;
  const paksha = t0 < 15 ? "शुक्ल" : "कृष्ण";
  const purnimanta = t0 < 15 ? lm.month : (lm.month + 1) % 12;
  const sv = samvat(sunrise, lm.month);
  const parts = dayParts(sunrise, sunset, nextRise);
  const noon = sunrise + parts.day / 2;
  const sunRashi = Math.floor(sunSid(sunrise) / 30);
  const moonRashi = Math.floor(moonSid(sunrise) / 30);
  const tropical = sunLon(sunrise);
  return {
    ...base,
    moonrise,
    moonset,
    tithis: tithis.map((s) => ({ ...s, name: tithiName(s.index), paksha: s.index < 15 ? "शुक्ल" : "कृष्ण" })),
    nakshatras: naks.map((s) => ({ ...s, name: NAKSHATRA[s.index] })),
    yogas: yogas.map((s) => ({ ...s, name: YOGA[s.index] })),
    karanas: karanas.map((s) => ({ ...s, name: karanaName(s.index) })),
    tithiIndex: t0,
    paksha,
    amanta: MONTH[lm.month],
    purnimanta: MONTH[purnimanta],
    monthIndex: lm.month,
    adhik: lm.adhik,
    vikram: sv.vikram,
    shaka: sv.shaka,
    ritu: RITU[Math.floor(lm.month / 2)],
    ayana: tropical >= 270 || tropical < 90 ? "उत्तरायण" : "दक्षिणायन",
    sunRashi: RASHI[sunRashi],
    moonRashi: RASHI[moonRashi],
    vaar: VAAR[weekday],
    brahma: { start: sunrise - 2 * parts.nm, end: sunrise - parts.nm },
    abhijit: { start: noon - parts.dm / 2, end: noon + parts.dm / 2 },
    godhuli: { start: sunset - parts.dm / 2, end: sunset + parts.dm / 2 },
    pratahSandhya: { start: sunrise - parts.nm, end: sunrise + parts.dm },
    madhyahna: { start: sunrise + parts.day * 0.4, end: sunrise + parts.day * 0.6 },
    ...kaalSlots(sunrise, sunset, weekday),
    choghadiya: choghadiya(sunrise, sunset, nextRise, weekday)
  };
}

export function monthGrid(place, y, m) {
  const days = new Date(y, m + 1, 0).getDate();
  const out = [];
  for (let d = 1; d <= days; d++) {
    const info = dayInfo(place, y, m, d);
    const ti = tithiAt(info.sunrise);
    out.push({ d, weekday: info.weekday, tithi: ti, name: tithiName(ti), paksha: ti < 15 ? "शु" : "कृ" });
  }
  return out;
}

export function tithiList(from, to) {
  return segments(elong, 12, from, to, SPEED.elong, 30);
}

export function nakshatraList(from, to) {
  return segments(moonSid, NAK_SPAN, from, to, SPEED.moon, 27);
}

export function yogaList(from, to) {
  return segments(yogaSum, NAK_SPAN, from, to, SPEED.yoga, 27);
}

export function karanaList(from, to) {
  return segments(elong, 6, from, to, SPEED.elong, 60);
}

export function sankranti(rashi, near) {
  return solve(sunSid, rashi * 30, near, SPEED.sun);
}

export function moonriseAfter(place, t) {
  return riseSet(A.Body.Moon, place, +1, t, 1.5);
}

export function planetElongation(body, t) {
  const name = body === "jupiter" ? A.Body.Jupiter : A.Body.Venus;
  return A.AngleFromSun(name, new Date(t));
}

export const formatTime = (t) =>
  t == null ? "—" : new Date(t).toLocaleTimeString("hi-IN", { hour: "numeric", minute: "2-digit", hour12: true });
