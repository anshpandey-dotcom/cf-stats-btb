import { native, store } from "./core.js";
import { dayPanchang, yearEvents } from "./calc.js";
import { dayKey } from "./core.js";

const DAYS = 30;

function at(date, hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m).getTime();
}

export function buildSchedule() {
  const r = store.get("reminders");
  const out = [];
  const now = Date.now();
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  for (let i = 0; i < DAYS; i++) {
    const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    const events = yearEvents(date.getFullYear()).get(dayKey(date)) || [];
    const wants = events.filter((e) =>
      (r.festivals && e.type === "major") ||
      (r.ekadashi && e.type === "ekadashi") ||
      (r.purnima && (e.type === "purnima" || e.type === "amavasya")) ||
      (r.pradosh && e.type === "pradosh"));
    if (wants.length) {
      out.push({ id: 1000 + i, at: at(date, "06:00"), title: wants.map((e) => e.name).join(", "), body: "आज का पर्व / व्रत। पंचांग और पूजा-पाठ देखने के लिए खोलें।" });
      const eve = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
      out.push({ id: 2000 + i, at: at(eve, "19:30"), title: `कल: ${wants.map((e) => e.name).join(", ")}`, body: "तैयारी के लिए याद दिलाया जा रहा है।" });
    }
    if (r.brahma && i < 14) {
      const p = dayPanchang(date);
      out.push({ id: 3000 + i, at: p.brahma.start, title: "ब्रह्म मुहूर्त", body: "उठने, ध्यान और जप का श्रेष्ठ समय।" });
    }
    if (r.morning && i < 14) out.push({ id: 4000 + i, at: at(date, r.morningTime), title: "प्रातः पूजा", body: "दीपक जलाएँ, आरती करें और एक माला जाप करें।" });
    if (r.evening && i < 14) out.push({ id: 5000 + i, at: at(date, r.eveningTime), title: "संध्या आरती", body: "संध्या दीप और आरती का समय।" });
  }
  return out.filter((x) => x.at > now + 60000);
}

export function scheduleAll() {
  if (!native.has("scheduleAll")) return 0;
  const list = buildSchedule();
  native.call("scheduleAll", JSON.stringify(list));
  return list.length;
}
