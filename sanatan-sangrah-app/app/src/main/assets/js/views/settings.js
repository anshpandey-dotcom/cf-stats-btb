import { icon } from "../icons.js";
import { applyTheme, esc, h, native, sheet, store, toast } from "../core.js";
import { PLACES } from "../data.js";
import { scheduleAll } from "../reminders.js";

const sw = (key, on) => `<label class="switch"><input type="checkbox" data-r="${key}" ${on ? "checked" : ""}><span></span></label>`;

function nearest(lat, lon) {
  let best = PLACES[0];
  let bd = Infinity;
  PLACES.forEach((p) => {
    const d = (p.lat - lat) ** 2 + ((p.lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
    if (d < bd) {
      bd = d;
      best = p;
    }
  });
  return { best, km: Math.sqrt(bd) * 111 };
}

export async function render(page) {
  const draw = () => {
    const r = store.get("reminders");
    const place = store.get("place");
    page.innerHTML = `
      <header class="topbar"><button class="icon-btn" data-act="back">${icon.back}</button><h1>सेटिंग्स<span class="sub">स्थान · रिमाइंडर · रूप</span></h1></header>
      <div class="wrap" style="padding-top:14px">
        <section class="card">
          <h3>${icon.pin}स्थान</h3>
          <p class="note" style="margin-top:0">पंचांग, सूर्योदय और मुहूर्त आपके स्थान के अनुसार बदलते हैं।</p>
          <div class="setting"><div class="body"><div class="title">${esc(place.name)}</div><div class="desc">${place.lat.toFixed(3)}°, ${place.lon.toFixed(3)}°</div></div></div>
          <div style="display:flex;gap:10px;margin-top:8px">
            <button class="btn block" data-act="gps">${icon.gps}मेरा स्थान</button>
            <button class="btn ghost block" data-act="city">${icon.list}शहर चुनें</button>
          </div>
        </section>
        <section class="card">
          <h3>${icon.bell}रिमाइंडर</h3>
          <div class="setting"><div class="body"><div class="title">मुख्य त्योहार</div><div class="desc">एक दिन पहले शाम और उसी दिन सुबह</div></div>${sw("festivals", r.festivals)}</div>
          <div class="setting"><div class="body"><div class="title">एकादशी</div></div>${sw("ekadashi", r.ekadashi)}</div>
          <div class="setting"><div class="body"><div class="title">पूर्णिमा / अमावस्या</div></div>${sw("purnima", r.purnima)}</div>
          <div class="setting"><div class="body"><div class="title">प्रदोष व्रत</div></div>${sw("pradosh", r.pradosh)}</div>
          <div class="setting"><div class="body"><div class="title">ब्रह्म मुहूर्त अलार्म</div><div class="desc">रोज़ सूर्योदय के अनुसार</div></div>${sw("brahma", r.brahma)}</div>
          <div class="setting"><div class="body"><div class="title">प्रातः पूजा</div></div><input type="time" data-t="morningTime" value="${r.morningTime}">${sw("morning", r.morning)}</div>
          <div class="setting"><div class="body"><div class="title">संध्या आरती</div></div><input type="time" data-t="eveningTime" value="${r.eveningTime}">${sw("evening", r.evening)}</div>
          <p class="note">सूचनाएँ बैटरी बचत के साथ भेजी जाती हैं, इसलिए कुछ मिनट आगे-पीछे आ सकती हैं।</p>
        </section>
        <section class="card">
          <h3>${icon.sun}रूप</h3>
          <div class="setting"><div class="body"><div class="title">थीम</div></div>
            <select data-s="theme"><option value="auto">अपने-आप (रात में गहरा)</option><option value="light">हल्का</option><option value="dark">गहरा</option></select></div>
          <div class="setting"><div class="body"><div class="title">पाठ का अक्षर आकार</div></div>
            <select data-s="textScale">${[0.9, 1, 1.15, 1.3, 1.5].map((v) => `<option value="${v}">${Math.round(v * 100)}%</option>`).join("")}</select></div>
          <div class="setting"><div class="body"><div class="title">गीता अनुवाद</div></div>
            <select data-s="gitaTrans"><option value="d">स्वामी रामसुखदास</option><option value="h">स्वामी तेजोमयानन्द</option><option value="none">केवल श्लोक</option></select></div>
        </section>
        <section class="card">
          <h3>${icon.info}ऐप के बारे में</h3>
          <div class="setting" data-act="credits"><div class="body"><div class="title">स्रोत और लाइसेंस</div><div class="desc">गीता, मानस, पंचांग गणना, फ़ॉन्ट</div></div>${icon.next}</div>
          <div class="setting" data-act="privacy"><div class="body"><div class="title">गोपनीयता</div><div class="desc">आपका कोई डेटा बाहर नहीं जाता</div></div>${icon.next}</div>
          <div class="setting"><div class="body"><div class="title">सनातन संग्रह</div><div class="desc">संस्करण 1.0 · Made By Ansh</div></div></div>
        </section>
      </div>`;
    page.querySelector('[data-s="theme"]').value = store.get("theme");
    page.querySelector('[data-s="textScale"]').value = String(store.get("textScale"));
    page.querySelector('[data-s="gitaTrans"]').value = store.get("gitaTrans");
  };

  const setPlace = (p) => {
    store.set("place", p);
    toast(`स्थान: ${p.name}`);
    draw();
    setTimeout(scheduleAll, 50);
  };

  window.onLocation = (lat, lon) => {
    if (lat == null) {
      toast("स्थान नहीं मिल सका। शहर सूची से चुनें।");
      return;
    }
    const { best, km } = nearest(lat, lon);
    setPlace({ name: km < 40 ? best.name : `मेरा स्थान (${best.name} के पास)`, lat: Number(lat), lon: Number(lon) });
  };

  page.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.r) {
      if (t.checked) native.call("requestNotifications");
      store.update("reminders", (r) => ({ ...r, [t.dataset.r]: t.checked }));
      setTimeout(scheduleAll, 50);
    }
    if (t.dataset.t) {
      store.update("reminders", (r) => ({ ...r, [t.dataset.t]: t.value }));
      setTimeout(scheduleAll, 50);
    }
    if (t.dataset.s) {
      const v = t.dataset.s === "textScale" ? Number(t.value) : t.value;
      store.set(t.dataset.s, v);
      applyTheme();
    }
  });

  page.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "back") history.length > 1 ? history.back() : location.replace("#/home");
    if (act === "gps") {
      toast("स्थान खोजा जा रहा है…");
      if (native.has("getLocation")) native.call("getLocation");
      else if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition((p) => window.onLocation(p.coords.latitude, p.coords.longitude), () => window.onLocation(null), { timeout: 15000 });
      }
    }
    if (act === "city") {
      const el = h(`<div><label class="search" style="margin:0 0 10px">${icon.search}<input placeholder="शहर खोजें"></label><div class="cities"></div></div>`);
      const list = el.querySelector(".cities");
      const fill = (q) => {
        list.innerHTML = PLACES.filter((p) => p.name.includes(q)).map((p) => `<button class="row" data-name="${esc(p.name)}"><span class="body"><span class="title">${esc(p.name)}</span></span></button>`).join("");
      };
      fill("");
      el.querySelector("input").addEventListener("input", (ev) => fill(ev.target.value.trim()));
      const s = sheet("शहर चुनें", el);
      list.addEventListener("click", (ev) => {
        const r = ev.target.closest("[data-name]");
        if (!r) return;
        setPlace(PLACES.find((p) => p.name === r.dataset.name));
        s.close();
      });
    }
    if (act === "credits") {
      sheet("स्रोत और लाइसेंस", `<div class="note" style="font-size:14px">
        <p><b>श्रीमद्भगवद्गीता</b>: श्लोक, अनुवाद और ऑडियो — gita/gita परियोजना (Unlicense, सार्वजनिक डोमेन)।</p>
        <p><b>श्रीरामचरितमानस</b>: DharmicData (bhavykhatri) से, Open Database License (ODbL) के अंतर्गत; मूल स्रोत IIT कानपुर का गीता-सुपरसाइट।</p>
        <p><b>आरती, चालीसा, स्तोत्र</b>: पारम्परिक रचनाएँ (सार्वजनिक डोमेन)। भाव-विवरण इस ऐप के लिए लिखे गए।</p>
        <p><b>पंचांग गणना</b>: astronomy-engine (MIT लाइसेंस), Don Cross।</p>
        <p><b>हस्तरेखा</b>: MediaPipe Hands (Apache-2.0), ONNX Runtime Web (MIT), palm-line-reader मॉडल (MIT)।</p>
        <p><b>फ़ॉन्ट</b>: Mukta और Tiro Devanagari Hindi — SIL Open Font License 1.1।</p>
      </div>`);
    }
    if (act === "privacy") {
      sheet("गोपनीयता", `<div class="note" style="font-size:14px">
        <p>सनातन संग्रह पूरी तरह ऑफ़लाइन चलता है। कोई खाता, विज्ञापन या ट्रैकिंग नहीं है और कोई डेटा किसी सर्वर पर नहीं भेजा जाता।</p>
        <p><b>स्थान</b>: केवल "मेरा स्थान" दबाने पर, सूर्योदय और पंचांग गणना के लिए; फ़ोन में ही सहेजा जाता है।</p>
        <p><b>कैमरा</b>: केवल हस्तरेखा स्क्रीन में, हथेली देखने के लिए। फ़ोटो तभी सहेजी जाती है जब आप स्वयं सहेजें।</p>
        <p><b>सूचनाएँ</b>: त्योहार और पूजा रिमाइंडर के लिए।</p>
      </div>`);
    }
  });

  draw();
  return () => {
    window.onLocation = null;
  };
}
