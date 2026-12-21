import {
  dayInfo, tithiList, lunarMonth, localMidnight, sankranti, moonriseAfter, sunSid,
  nakshatraList, yogaList, karanaList, planetElongation, NAKSHATRA, tithiName, MONTH
} from "./panchang.js";

const DAY = 86400000;
const S = (n) => n - 1;
const K = (n) => 14 + n;
const PURNIMA = 14;
const AMAVASYA = 29;

const MAJOR = [
  { name: "वसन्त पंचमी", month: 10, tithi: S(5), kaal: "purvahna", deity: "saraswati" },
  { name: "महाशिवरात्रि", month: 10, tithi: K(14), kaal: "nishita", deity: "shiv" },
  { name: "होलिका दहन", month: 11, tithi: PURNIMA, kaal: "pradosh", deity: "vishnu", next: "होली", bhadra: true },
  { name: "चैत्र नवरात्रि आरम्भ · हिन्दू नववर्ष", month: 0, tithi: S(1), kaal: "sunrise", deity: "durga" },
  { name: "राम नवमी", month: 0, tithi: S(9), kaal: "madhyahna", deity: "ram" },
  { name: "हनुमान जयन्ती", month: 0, tithi: PURNIMA, kaal: "sunrise", deity: "hanuman" },
  { name: "अक्षय तृतीया", month: 1, tithi: S(3), kaal: "purvahna", deity: "lakshmi" },
  { name: "बुद्ध पूर्णिमा", month: 1, tithi: PURNIMA, kaal: "sunrise", deity: "vishnu" },
  { name: "वट सावित्री व्रत", month: 1, tithi: AMAVASYA, kaal: "madhyahna", deity: "vishnu" },
  { name: "गंगा दशहरा", month: 2, tithi: S(10), kaal: "sunrise", deity: "ganga" },
  { name: "जगन्नाथ रथ यात्रा", month: 3, tithi: S(2), kaal: "sunrise", deity: "krishna" },
  { name: "गुरु पूर्णिमा", month: 3, tithi: PURNIMA, kaal: "sunrise", deity: "vishnu" },
  { name: "हरियाली तीज", month: 4, tithi: S(3), kaal: "sunrise", deity: "parvati" },
  { name: "नाग पंचमी", month: 4, tithi: S(5), kaal: "sunrise", deity: "shiv" },
  { name: "रक्षा बन्धन", month: 4, tithi: PURNIMA, kaal: "sunrise", deity: "vishnu" },
  { name: "श्री कृष्ण जन्माष्टमी", month: 4, tithi: K(8), kaal: "sunrise", deity: "krishna" },
  { name: "हरतालिका तीज", month: 5, tithi: S(3), kaal: "sunrise", deity: "parvati" },
  { name: "गणेश चतुर्थी", month: 5, tithi: S(4), kaal: "madhyahna", deity: "ganesh" },
  { name: "अनन्त चतुर्दशी", month: 5, tithi: S(14), kaal: "sunrise", deity: "vishnu" },
  { name: "सर्व पितृ अमावस्या", month: 5, tithi: AMAVASYA, kaal: "sunrise", deity: "vishnu" },
  { name: "शारदीय नवरात्रि आरम्भ", month: 6, tithi: S(1), kaal: "sunrise", deity: "durga" },
  { name: "दुर्गा अष्टमी", month: 6, tithi: S(8), kaal: "sunrise", deity: "durga" },
  { name: "महानवमी", month: 6, tithi: S(9), kaal: "sunrise", deity: "durga" },
  { name: "विजयादशमी (दशहरा)", month: 6, tithi: S(10), kaal: "aparahna", deity: "ram" },
  { name: "शरद पूर्णिमा", month: 6, tithi: PURNIMA, kaal: "pradosh", deity: "lakshmi" },
  { name: "करवा चौथ", month: 6, tithi: K(4), kaal: "sunrise", deity: "parvati" },
  { name: "अहोई अष्टमी", month: 6, tithi: K(8), kaal: "pradosh", deity: "parvati" },
  { name: "धनतेरस", month: 6, tithi: K(13), kaal: "pradosh", deity: "lakshmi" },
  { name: "नरक चतुर्दशी (छोटी दीवाली)", month: 6, tithi: K(14), kaal: "arunodaya", deity: "krishna" },
  { name: "दीपावली · लक्ष्मी पूजन", month: 6, tithi: AMAVASYA, kaal: "pradosh", deity: "lakshmi" },
  { name: "गोवर्धन पूजा", month: 7, tithi: S(1), kaal: "sunrise", deity: "krishna" },
  { name: "भाई दूज", month: 7, tithi: S(2), kaal: "aparahna", deity: "vishnu" },
  { name: "छठ पूजा (संध्या अर्घ्य)", month: 7, tithi: S(6), kaal: "sunset", deity: "surya" },
  { name: "कार्तिक पूर्णिमा · देव दीपावली", month: 7, tithi: PURNIMA, kaal: "sunrise", deity: "shiv" },
  { name: "विवाह पंचमी", month: 8, tithi: S(5), kaal: "sunrise", deity: "ram" },
  { name: "गीता जयन्ती", month: 8, tithi: S(11), kaal: "sunrise", deity: "krishna" }
];

const EKADASHI = {
  shukla: ["कामदा", "मोहिनी", "निर्जला", "देवशयनी", "श्रावण पुत्रदा", "परिवर्तिनी", "पापांकुशा", "देवउठनी (प्रबोधिनी)", "मोक्षदा", "पौष पुत्रदा", "जया", "आमलकी"],
  krishna: ["वरूथिनी", "अपरा", "योगिनी", "कामिका", "अजा", "इन्दिरा", "रमा", "उत्पन्ना", "सफला", "षटतिला", "विजया", "पापमोचनी"]
};

const MONTHLY = [
  { kind: "ekadashi", tithi: S(11), kaal: "sunrise" },
  { kind: "ekadashi", tithi: K(11), kaal: "sunrise" },
  { kind: "purnima", tithi: PURNIMA, kaal: "sunrise", name: "पूर्णिमा व्रत" },
  { kind: "amavasya", tithi: AMAVASYA, kaal: "sunrise", name: "अमावस्या" },
  { kind: "pradosh", tithi: S(13), kaal: "pradosh", name: "प्रदोष व्रत" },
  { kind: "pradosh", tithi: K(13), kaal: "pradosh", name: "प्रदोष व्रत" },
  { kind: "sankashti", tithi: K(4), kaal: "moonrise", name: "संकष्टी चतुर्थी" },
  { kind: "vinayak", tithi: S(4), kaal: "madhyahna", name: "विनायक चतुर्थी" },
  { kind: "shivratri", tithi: K(14), kaal: "nishita", name: "मासिक शिवरात्रि" }
];

const key = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function buildDays(place, from, to) {
  const days = [];
  for (let t = from; t <= to; t += DAY) {
    const d = new Date(t + 3600000 * 3);
    const info = dayInfo(place, d.getFullYear(), d.getMonth(), d.getDate());
    days.push({ ...info, key: key(info.midnight), y: d.getFullYear(), m: d.getMonth(), d: d.getDate() });
  }
  return days;
}

function windowFor(day, kaal, place) {
  const { sunrise: sr, sunset: ss, nextRise: nr } = day;
  const len = ss - sr;
  const night = nr - ss;
  switch (kaal) {
    case "sunrise": return [sr, sr + 60000];
    case "sunset": return [ss - 60000, ss];
    case "purvahna": return [sr, sr + len * 0.4];
    case "madhyahna": return [sr + len * 0.4, sr + len * 0.6];
    case "aparahna": return [sr + len * 0.6, sr + len * 0.8];
    case "pradosh": return [ss, ss + night / 5];
    case "nishita": return [ss + (night * 7) / 15, ss + (night * 8) / 15];
    case "arunodaya": return [sr - 5760000, sr];
    case "moonrise": {
      if (day.mr === undefined) day.mr = moonriseAfter(place, ss - 3 * 3600000);
      return day.mr ? [day.mr, day.mr + 60000] : [ss, ss + 60000];
    }
    default: return [sr, sr + 60000];
  }
}

function pickDay(days, seg, kaal, place) {
  let best = null;
  let bestOverlap = 0;
  for (const day of days) {
    if (day.nextRise < seg.start - DAY || day.sunrise > seg.end + DAY) continue;
    const [a, b] = windowFor(day, kaal, place);
    const overlap = Math.min(b, seg.end) - Math.max(a, seg.start);
    if (overlap > bestOverlap + 1000) {
      bestOverlap = overlap;
      best = day;
    }
  }
  if (best) return best;
  return days.find((day) => seg.start >= day.sunrise && seg.start < day.nextRise) || null;
}

function avoidBhadra(days, day, seg) {
  const bhadraEnd = seg.start + (seg.end - seg.start) / 2;
  const midnight = day.sunset + (day.nextRise - day.sunset) / 2;
  if (bhadraEnd <= midnight) return day;
  const next = days[days.indexOf(day) + 1];
  return next && seg.end > next.sunrise ? next : day;
}

function annotate(tithis) {
  let month = null;
  tithis.forEach((t) => {
    if (!month || t.index === 0 || t.start >= month.end) month = lunarMonth((t.start + t.end) / 2);
    t.month = month.month;
    t.adhik = month.adhik;
  });
  return tithis;
}

export function computeYear(place, year) {
  const from = localMidnight(year, 0, 1) - 40 * DAY;
  const to = localMidnight(year, 11, 31) + 40 * DAY;
  const days = buildDays(place, from, to);
  const tithis = annotate(tithiList(days[0].sunrise, days[days.length - 1].nextRise));
  const events = [];
  const inYear = (day) => day && day.y === year;

  MAJOR.forEach((rule) => {
    tithis
      .filter((t) => t.index === rule.tithi && t.month === rule.month && !t.adhik)
      .forEach((t) => {
        let day = pickDay(days, t, rule.kaal, place);
        if (day && rule.bhadra) day = avoidBhadra(days, day, t);
        if (inYear(day)) events.push({ key: day.key, name: rule.name, type: "major", deity: rule.deity });
        if (day && rule.next) {
          const next = days[days.indexOf(day) + 1];
          if (inYear(next)) events.push({ key: next.key, name: rule.next, type: "major", deity: rule.deity });
        }
      });
  });

  MONTHLY.forEach((rule) => {
    tithis
      .filter((t) => t.index === rule.tithi)
      .forEach((t) => {
        const day = pickDay(days, t, rule.kaal, place);
        if (!inYear(day)) return;
        let name = rule.name;
        if (rule.kind === "ekadashi") {
          const list = rule.tithi < 15 ? EKADASHI.shukla : EKADASHI.krishna;
          name = t.adhik ? (rule.tithi < 15 ? "पद्मिनी" : "परमा") + " एकादशी" : `${list[t.month]} एकादशी`;
        }
        if (rule.kind === "pradosh") {
          const wd = new Date(day.midnight).getDay();
          name = wd === 1 ? "सोम प्रदोष व्रत" : wd === 6 ? "शनि प्रदोष व्रत" : wd === 2 ? "भौम प्रदोष व्रत" : name;
        }
        if (rule.kind === "purnima" || rule.kind === "amavasya") name = `${MONTH[t.month]} ${name}`;
        events.push({ key: day.key, name, type: rule.kind });
      });
  });

  const solar = [
    { rashi: 9, name: "मकर संक्रान्ति", deity: "surya", before: "लोहड़ी" },
    { rashi: 0, name: "मेष संक्रान्ति · बैसाखी", deity: "surya" }
  ];
  solar.forEach((s) => {
    const guess = localMidnight(year, s.rashi === 9 ? 0 : 3, 14);
    const t = sankranti(s.rashi, guess);
    let day = days.find((d) => t >= d.sunrise && t < d.nextRise);
    if (day && t > day.sunset) day = days[days.indexOf(day) + 1];
    if (inYear(day)) events.push({ key: day.key, name: s.name, type: "major", deity: s.deity });
    if (day && s.before) {
      const prev = days[days.indexOf(day) - 1];
      if (inYear(prev)) events.push({ key: prev.key, name: s.before, type: "major", deity: s.deity });
    }
  });

  const byKey = new Map();
  events.forEach((e) => {
    if (!byKey.has(e.key)) byKey.set(e.key, []);
    const list = byKey.get(e.key);
    if (!list.some((x) => x.name === e.name)) list.push(e);
  });
  byKey.forEach((list) => list.sort((a, b) => (a.type === "major" ? -1 : 0) - (b.type === "major" ? -1 : 0)));
  return { year, events: [...byKey.entries()].sort((a, b) => a[0].localeCompare(b[0])) };
}

const VIVAH_NAK = new Set([3, 4, 9, 11, 12, 14, 16, 18, 20, 25, 26]);
const BAD_TITHI = new Set([3, 8, 13, 18, 23, 28, 29]);
const BAD_YOGA = new Set([16, 26]);

function intersect(a, b) {
  const out = [];
  a.forEach((x) => b.forEach((y) => {
    const s = Math.max(x.start, y.start);
    const e = Math.min(x.end, y.end);
    if (e - s > 0) out.push({ start: s, end: e });
  }));
  return out;
}

export function vivahMuhurat(place, year) {
  const from = localMidnight(year, 0, 1);
  const to = localMidnight(year, 11, 31);
  const days = buildDays(place, from, to);
  const start = days[0].sunrise - DAY;
  const end = days[days.length - 1].nextRise + DAY;
  const tithis = annotate(tithiList(start, end));
  const devShayani = tithis.filter((t) => t.month === 3 && t.index === S(11) && !t.adhik);
  const devUthani = tithis.filter((t) => t.month === 7 && t.index === S(11) && !t.adhik);
  const chaturmas = devShayani.map((s) => ({ start: s.start, end: (devUthani.find((u) => u.start > s.start) || { end: s.start + 130 * DAY }).end }));
  const holashtak = tithis
    .filter((t) => t.month === 11 && t.index === S(8) && !t.adhik)
    .map((t) => ({ start: t.start, end: t.start + 8 * DAY }));
  const blocked = (t) => chaturmas.concat(holashtak).some((r) => t >= r.start && t <= r.end);

  const good = (list, test) => list.filter(test).map((s) => ({ start: s.start, end: s.end }));
  const naks = good(nakshatraList(start, end), (s) => VIVAH_NAK.has(s.index));
  const tithiOk = good(tithis, (s) => !BAD_TITHI.has(s.index) && !s.adhik);
  const yogaOk = good(yogaList(start, end), (s) => !BAD_YOGA.has(s.index));
  const bhadra = karanaList(start, end).filter((s) => s.index >= 1 && s.index <= 56 && (s.index - 1) % 7 === 6);
  let windows = intersect(intersect(naks, tithiOk), yogaOk);
  windows = windows.flatMap((w) => {
    let parts = [w];
    bhadra.forEach((b) => {
      parts = parts.flatMap((p) => {
        if (b.end <= p.start || b.start >= p.end) return [p];
        const out = [];
        if (b.start > p.start) out.push({ start: p.start, end: b.start });
        if (b.end < p.end) out.push({ start: b.end, end: p.end });
        return out;
      });
    });
    return parts;
  });

  const result = [];
  days.forEach((day) => {
    const mid = (day.sunrise + day.nextRise) / 2;
    const rashi = Math.floor(sunSid(mid) / 30);
    if (rashi === 8 || rashi === 11) return;
    if (blocked(mid)) return;
    if (planetElongation("jupiter", mid) < 11 || planetElongation("venus", mid) < 6) return;
    const own = windows
      .map((w) => ({ start: Math.max(w.start, day.sunrise), end: Math.min(w.end, day.nextRise) }))
      .filter((w) => w.end - w.start >= 45 * 60000);
    if (!own.length) return;
    const longest = own.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a));
    const nak = nakshatraList(longest.start, longest.start + 60000)[0];
    const ti = tithiList(longest.start, longest.start + 60000)[0];
    result.push({ key: day.key, windows: own, nakshatra: NAKSHATRA[nak.index], tithi: `${ti.index < 15 ? "शुक्ल" : "कृष्ण"} ${tithiName(ti.index)}` });
  });
  return result;
}
