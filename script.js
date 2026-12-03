const $ = id => document.getElementById(id);
const PRAYERS = [["Fajr","الفجر"],["Sunrise","الشروق"],["Dhuhr","الظهر"],["Asr","العصر"],["Maghrib","المغرب"],["Isha","العشاء"]];
const KAABA = { lat: 21.4225, lng: 39.8262 };
const state = { times: null, tz: null, qibla: 0, heading: null, hour12: false };
let insDays = 30;
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;

// Bearing from your location to the Kaaba, in degrees from north
function qiblaBearing(lat, lng) {
  const f1 = rad(lat), f2 = rad(KAABA.lat), dl = rad(KAABA.lng - lng);
  const y = Math.sin(dl);
  const x = Math.cos(f1) * Math.tan(f2) - Math.sin(f1) * Math.cos(dl);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

const toSec = t => { const [h, m] = t.slice(0, 5).split(":").map(Number); return h * 3600 + m * 60; };
function nowSec(tz) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(new Date());
  const g = t => +p.find(x => x.type === t).value;
  return g("hour") * 3600 + g("minute") * 60 + g("second");
}
function fmtTime(t) {
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  if (!state.hour12) return t.slice(0, 5);
  return (h % 12 || 12) + ":" + String(m).padStart(2, "0") + " " + (h < 12 ? "AM" : "PM");
}
const pad = n => String(n).padStart(2, "0");
const setStatus = (msg, err) => { $("status").textContent = msg; $("status").classList.toggle("err", !!err); };

async function load(url, label) {
  setStatus("Loading prayer times…");
  try {
    const r = await fetch(url);
    const j = await r.json();
    if (j.code !== 200) throw new Error("bad response");
    const d = j.data;
    state.times = d.timings;
    state.tz = d.meta.timezone;
    state.qibla = qiblaBearing(d.meta.latitude, d.meta.longitude);
    state.lat = d.meta.latitude; state.lng = d.meta.longitude;
    const h = d.date.hijri;
    state.hijriMonth = Number(h.month.number); state.hijriDay = h.day;
    const g = d.date.gregorian;
    $("dateG").textContent = g && g.weekday ? g.weekday.en + ", " + Number(g.day) + " " + g.month.en + " " + g.year : d.date.readable;
    $("dateH").textContent = h.day + " " + h.month.en + " " + h.year + " AH";
    $("place").textContent = label || state.tz.split("/").pop().replace(/_/g, " ");
    showFinder(false);
    setStatus("");
    renderList(); drawCompass(); renderChecks(); renderStats(); renderEvents(); renderRamadan(); tick();
  } catch (e) {
    setStatus("Could not load times. Check the city and country spelling, then try again.", true);
  }
}

function params() {
  const f = $("fiqh").value, c = saved().cc;
  const method = f === "shia" ? 0 : c ? (METHOD_BY_COUNTRY[c] || 3) : null;
  return (method === null ? "" : "method=" + method + "&") + "school=" + (f === "hanafi" ? 1 : 0);
}
const saved = () => { try { return JSON.parse(localStorage.getItem("pq") || "{}"); } catch (e) { return {}; } };
const savePq = o => { try { localStorage.setItem("pq", JSON.stringify(Object.assign(saved(), o))); } catch (e) {} };
const METHOD_BY_COUNTRY = { PK: 1, IN: 1, BD: 1, AF: 1, SA: 4, QA: 10, KW: 9, EG: 5, US: 2, CA: 2, TR: 13 };
const HANAFI = ["PK", "IN", "BD", "AF"];
function showFinder(on) { $("finder").hidden = !on; $("locBtn").setAttribute("aria-expanded", String(on)); }
function needCity(msg) { setStatus(msg, true); showFinder(true); }
function byCity() {
  const city = $("city").value.trim(), country = $("country").value.trim();
  if (!city || !country) return needCity("Type your city and country, or use your location.");
  savePq({ mode: "city", city, country });
  load("https://api.aladhan.com/v1/timingsByCity?city=" + encodeURIComponent(city) + "&country=" + encodeURIComponent(country) + "&" + params(), city + ", " + country);
}
function byCoords(lat, lng, label) {
  load("https://api.aladhan.com/v1/timings?latitude=" + lat + "&longitude=" + lng + "&" + params(), label);
}
async function placeName(lat, lng) {
  try {
    const j = await (await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=" + lat + "&longitude=" + lng + "&localityLanguage=en")).json();
    return { label: [j.city || j.locality, j.countryName].filter(Boolean).join(", "), cc: j.countryCode || "" };
  } catch (e) { return { label: "", cc: "" }; }
}
function autoLocate() {
  if (!navigator.geolocation) return needCity("Location is not supported here. Type your city.");
  setStatus("Finding your location…");
  navigator.geolocation.getCurrentPosition(async p => {
    const lat = p.coords.latitude, lng = p.coords.longitude, pl = await placeName(lat, lng);
    savePq({ mode: "auto", lat, lng, label: pl.label, cc: pl.cc });
    if (!saved().manual && pl.cc) $("fiqh").value = HANAFI.includes(pl.cc) ? "hanafi" : "shafi";
    byCoords(lat, lng, pl.label);
  }, () => {
    const s = saved();
    if (s.lat != null) byCoords(s.lat, s.lng, s.label);
    else needCity("Location is off. Type your city below, or allow location access in your browser.");
  }, { timeout: 10000, maximumAge: 3600000 });
}
function refresh() {
  const s = saved();
  if (s.mode === "auto" && s.lat != null) byCoords(s.lat, s.lng, s.label); else byCity();
}

function renderList() {
  $("list").innerHTML = PRAYERS.map(([n, ar]) =>
    '<li id="row-' + n + '" class="' + (n === "Sunrise" ? "sun" : "") + '"><span class="en">' + n + '</span><span class="arn">' + ar + '</span><span class="t">' + fmtTime(state.times[n]) + "</span></li>").join("");
}

function tick() {
  if (lastDay && dayKey() !== lastDay) { trackDay = null; renderChecks(); renderStats(); renderEvents(); }
  if (!state.times) return;
  const now = nowSec(state.tz);
  alertCheck(now); ramTick(now); renderAsk();
  const list = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
  let next = list.find(n => toSec(state.times[n]) > now), diff, prevAt;
  if (next) {
    diff = toSec(state.times[next]) - now;
    const pi = list.indexOf(next) - 1;
    prevAt = pi >= 0 ? toSec(state.times[list[pi]]) : toSec(state.times.Isha) - 86400;
  } else { next = "Fajr"; diff = 86400 - now + toSec(state.times.Fajr); prevAt = toSec(state.times.Isha); }
  const prog = Math.min(Math.max((now - prevAt) / (now + diff - prevAt), 0), 1);
  $("ringP").style.strokeDashoffset = 603.2 * (1 - prog);
  PRAYERS.forEach(([n]) => { const r = $("row-" + n); if (r) r.classList.toggle("past", toSec(state.times[n]) <= now); });
  document.querySelectorAll("li").forEach(li => li.classList.remove("next-row"));
  const row = $("row-" + next); if (row) row.classList.add("next-row");
  $("nextName").textContent = "Next: " + next + " at " + fmtTime(state.times[next]);
  $("nextAr").textContent = PRAYERS.find(p => p[0] === next)[1];
  $("count").textContent = pad(Math.floor(diff / 3600)) + ":" + pad(Math.floor(diff % 3600 / 60)) + ":" + pad(diff % 60);
}

// Compass
(function ticks() {
  let s = "";
  for (let i = 0; i < 72; i++) {
    const long = i % 9 === 0, a = rad(i * 5), r1 = 100, r2 = long ? 88 : 94;
    s += '<line x1="' + (120 + r1 * Math.sin(a)) + '" y1="' + (124 - r1 * Math.cos(a)) + '" x2="' + (120 + r2 * Math.sin(a)) + '" y2="' + (124 - r2 * Math.cos(a)) + '" class="ct" stroke-width="' + (long ? 2 : 1) + '"/>';
  }
  $("ticks").innerHTML = s;
})();
function drawCompass() {
  $("needle").style.transform = "rotate(" + state.qibla + "deg)";
  $("dial").style.transform = "rotate(" + (state.heading == null ? 0 : -state.heading) + "deg)";
  $("deg").textContent = Math.round(state.qibla);
  const a = ((state.qibla - (state.heading == null ? 0 : state.heading) + 540) % 360) - 180;
  const locked = state.heading != null && Math.abs(a) < 5;
  $("compass").classList.toggle("locked", locked);
  $("lock").textContent = locked ? "You are facing the Qibla" : "";
}
async function enableCompass() {
  try {
    if (typeof DeviceOrientationEvent !== "undefined" && DeviceOrientationEvent.requestPermission) {
      if (await DeviceOrientationEvent.requestPermission() !== "granted") return;
    }
    window.addEventListener("deviceorientationabsolute", onOri, true);
    window.addEventListener("deviceorientation", onOri, true);
    $("hint").textContent = "Compass on. Hold the phone flat and turn until the gold needle points straight up.";
  } catch (e) { $("hint").textContent = "This device does not allow compass access."; }
}
function onOri(e) {
  let h = e.webkitCompassHeading;
  if (h == null && e.absolute && e.alpha != null) h = 360 - e.alpha;
  if (h == null || isNaN(h)) return;
  state.heading = h; drawCompass();
}

// Events
$("search").addEventListener("submit", e => { e.preventDefault(); byCity(); });
$("fiqh").addEventListener("change", () => { savePq({ manual: true, f: $("fiqh").value }); refresh(); });
$("geo").addEventListener("click", autoLocate);
$("fmt").addEventListener("click", () => {
  state.hour12 = !state.hour12;
  $("fmt").textContent = state.hour12 ? "Switch to 24-hour clock" : "Switch to 12-hour clock";
  if (state.times) { renderList(); renderRamadan(); tick(); }
});
$("sensor").addEventListener("click", enableCompass);

// Prayer tracker (saved in this browser, can be downloaded as a file)
const FARD = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
const TKEY = "pq-track";
let lastDay = null, trackDay = null;
const curDay = () => trackDay || dayKey();
const loadLog = () => { try { return JSON.parse(localStorage.getItem(TKEY) || "{}"); } catch (e) { return {}; } };
const saveLog = l => { try { localStorage.setItem(TKEY, JSON.stringify(l)); } catch (e) { setStatus("Could not save progress. Allow site storage in your browser.", true); } };
function dayKey(offset) {
  const d = new Date(Date.now() + (offset || 0) * 86400000);
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: state.tz || undefined }).format(d); }
  catch (e) { return d.toISOString().slice(0, 10); }
}
function renderChecks() {
  const t = loadLog()[curDay()] || {};
  lastDay = dayKey();
  $("trackDate").max = lastDay; $("trackDate").value = curDay();
  $("checks").innerHTML = FARD.concat("Fast").map(n => '<label class="chk"><input type="checkbox" data-p="' + n + '"' + (t[n] ? " checked" : "") + "><span>" + (n === "Fast" ? "Fasting" : n) + "</span></label>").join("");
}
function renderStats() {
  const log = loadLog(), t = log[dayKey()] || {};
  const done = FARD.filter(n => t[n]).length;
  let streak = 0;
  for (let i = 0; i < 366; i++) {
    const day = log[dayKey(-i)] || {};
    if (FARD.every(n => day[n])) streak++; else if (i > 0) break;
  }
  $("trackSummary").textContent = "Today: " + done + " of 5 prayers" + (streak ? "  |  Streak: " + streak + (streak === 1 ? " day" : " days") : "");
  let html = '<div class="wk"><span class="d">Last 7 days</span>' + FARD.map(n => '<span class="cell">' + n[0] + "</span>").join("") + "</div>";
  for (let i = 6; i >= 0; i--) {
    const k = dayKey(-i), day = log[k] || {};
    html += '<div class="wk"><span class="d">' + k.slice(5) + "</span>" + FARD.map(n => '<span class="cell"><span class="dot' + (day[n] ? " on" : "") + '" title="' + n + '"></span></span>').join("") + "</div>";
  }
  $("week").innerHTML = html;
  renderReport(); renderInsights(); renderAsk();
}
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function sortedDays() { const log = loadLog(); return Object.keys(log).sort().map(k => [k, log[k]]); }
$("checks").addEventListener("change", e => {
  const p = e.target.dataset.p; if (!p) return;
  const log = loadLog(), k = curDay();
  log[k] = log[k] || {}; log[k][p] = e.target.checked;
  saveLog(log); stampDay(k); renderStats();
});


function renderReport() {
  const el = $("repMonth"); if (!el.value) el.value = dayKey().slice(0, 7);
  const [y, m] = el.value.split("-").map(Number), log = loadLog(), today = dayKey();
  const first = Object.keys(log).sort()[0] || "9999";
  const days = [];
  for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) { const k = y + "-" + pad(m) + "-" + pad(d); if (k <= today && k >= first) days.push(k); }
  if (!days.length) { $("repBody").innerHTML = '<p class="muted">No entries for this month yet. Tick your prayers to start your report.</p>'; return; }
  const per = {}; FARD.forEach(n => per[n] = 0);
  let total = 0, full = 0, run = 0, best = 0, fasts = 0;
  const rows = days.map(k => {
    const d = log[k] || {}, c = FARD.filter(n => d[n]).length;
    FARD.forEach(n => { if (d[n]) per[n]++; });
    if (d.Fast) fasts++;
    total += c;
    if (c === 5) { full++; run++; best = Math.max(best, run); } else run = 0;
    return "<tr><td>" + k.slice(5) + "</td>" + FARD.map(n => "<td>" + (d[n] ? "\u2713" : "-") + "</td>").join("") + "<td>" + c + "/5</td></tr>";
  }).join("");
  const pct = Math.round(total / (days.length * 5) * 100);
  const weakest = FARD.slice().sort((a, b) => per[a] - per[b])[0];
  const title = new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  $("repBody").innerHTML = "<h3>Prayer report: " + title + "</h3>" +
    '<p class="muted">Generated on ' + today + "</p>" +
    "<ul class=\"stats\"><li>Prayers completed: <strong>" + total + " of " + days.length * 5 + " (" + pct + "%)</strong></li>" +
    "<li>Days with all 5 prayers: <strong>" + full + " of " + days.length + "</strong></li>" +
    "<li>Best streak this month: <strong>" + best + (best === 1 ? " day" : " days") + "</strong></li>" +
    (fasts ? "<li>Fasts kept: <strong>" + fasts + "</strong></li>" : "") +
    (per[weakest] < days.length ? "<li>Most missed: <strong>" + weakest + " (" + per[weakest] + " of " + days.length + " prayed)</strong></li>" : "") + "</ul>" +
    "<p>" + FARD.map(n => n + " " + per[n] + "/" + days.length).join("  |  ") + "</p>" +
    '<div class="tablewrap"><table><thead><tr><th>Date</th>' + FARD.map(n => "<th>" + n[0] + "</th>").join("") + "<th>Total</th></tr></thead><tbody>" + rows + "</tbody></table></div>";
}
$("repMonth").addEventListener("change", renderReport);
$("printRep").addEventListener("click", () => window.print());
$("trackDate").addEventListener("change", e => { trackDay = e.target.value || null; renderChecks(); });

const s0 = saved();
if (s0.f) $("fiqh").value = s0.f;
renderChecks(); renderStats();
if (s0.mode === "city" && s0.city) { $("city").value = s0.city; $("country").value = s0.country || ""; byCity(); }
else autoLocate();
setInterval(tick, 1000);


// Menu: Home / Track / Insights / More
const VIEWS = ["home", "track", "insights", "more"];
function showView() {
  let v = location.hash.slice(1);
  if (v === "dashboard") v = "track";
  if (!VIEWS.includes(v)) v = "home";
  VIEWS.forEach(n => { $("view-" + n).hidden = n !== v; });
  document.querySelectorAll(".menu a").forEach(a => {
    if (a.dataset.v === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", showView);

// Upcoming Islamic events (Hijri month, day)
const EVENTS = [
  ["Islamic New Year", 1, 1],
  ["Day of Ashura", 1, 10],
  ["Mawlid, Eid Milad un Nabi (12 Rabi al-Awwal)", 3, 12],
  ["Isra and Mi'raj", 7, 27, "Observed on the night before this date."],
  ["Mid-Sha'ban, Shab-e-Barat", 8, 15, "Observed on the night before this date."],
  ["First day of Ramadan", 9, 1, "Taraweeh starts the evening before."],
  ["Laylat al-Qadr (27th night, traditional)", 9, 27, "Observed on the night before this date. It is also sought on the other odd nights of the last 10 days."],
  ["Eid al-Fitr", 10, 1],
  ["Day of Arafah", 12, 9],
  ["Eid al-Adha", 12, 10]
];
const HF = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "numeric", timeZone: "UTC" });
const hijri = ms => {
  const p = HF.formatToParts(new Date(ms));
  const g = t => parseInt(p.find(x => x.type === t).value, 10);
  return [g("month"), g("day")];
};
function upcomingEvents() {
  const adj = +$("hijriAdj").value;
  const [Y, M, D] = dayKey().split("-").map(Number);
  const t0 = Date.UTC(Y, M - 1, D), out = [];
  for (let i = -3; i <= 400; i++) {
    const [m, d] = hijri(t0 + i * 86400000 + 43200000);
    EVENTS.forEach(([name, em, ed, note]) => { if (m === em && d === ed) out.push({ name, note, ms: t0 + (i + adj) * 86400000 }); });
  }
  return out.filter(e => e.ms >= t0).sort((a, b) => a.ms - b.ms).slice(0, 8).map(e => Object.assign(e, { days: Math.round((e.ms - t0) / 86400000) }));
}
const whenText = n => n === 0 ? "Today" : n === 1 ? "Tomorrow" : "in " + n + " days";
const fmtDate = ms => new Date(ms).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
function renderEvents() {
  let evs;
  try {
    if (!/islamic/.test(HF.resolvedOptions().calendar)) throw new Error("no calendar");
    evs = upcomingEvents();
  } catch (e) { $("evBody").innerHTML = '<p class="muted">Event dates are not supported in this browser.</p>'; return; }
  const chip = (ms, big) => '<div class="chip' + (big ? " big" : "") + '"><b>' + new Date(ms).getUTCDate() + "</b><span>" + new Date(ms).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) + "</span></div>";
  const f = evs[0];
  $("evBody").innerHTML = '<div class="evnext">' + chip(f.ms, true) + '<div><div class="evname">' + f.name + '</div><div class="evdays">' + whenText(f.days) + '</div><div class="muted">' + fmtDate(f.ms) + "</div>" +
    (f.note ? '<p class="muted small-note">' + f.note + "</p>" : "") + "</div></div>" +
    '<ul class="evlist">' + evs.slice(1).map(e => "<li>" + chip(e.ms) + '<span class="en">' + e.name + '<small class="when">' + fmtDate(e.ms) + '</small></span><span class="t">' + whenText(e.days) + "</span></li>").join("") + "</ul>";
}
try { const a = localStorage.getItem("pq-adj"); if (a !== null) $("hijriAdj").value = a; } catch (e) {}
$("hijriAdj").addEventListener("change", () => { try { localStorage.setItem("pq-adj", $("hijriAdj").value); } catch (e) {} renderEvents(); });
showView(); renderEvents();

$("locBtn").addEventListener("click", () => showFinder($("finder").hidden));

// Prayer alerts (work while the app is open)
let audioCtx = null;
const alerted = {};
function audio() {
  if (!audioCtx) { const C = window.AudioContext || window.webkitAudioContext; if (C) audioCtx = new C(); }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}
function chime() {
  const ac = audio(); if (!ac) return;
  [523, 659, 784].forEach((f, i) => {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.35;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.65);
  });
}
function fireAlert(n) {
  const msg = n === "Test" ? "This is a test alert" : "It is time for " + n;
  const t = $("toast"); t.textContent = msg; t.hidden = false; setTimeout(() => { t.hidden = true; }, 8000);
  chime();
  try {
    if ("Notification" in window && Notification.permission === "granted") {
      const o = { body: msg, icon: "icon-192.png" };
      if (navigator.serviceWorker) navigator.serviceWorker.ready.then(r => r.showNotification("Prayer Times", o)).catch(() => new Notification("Prayer Times", o));
      else new Notification("Prayer Times", o);
    }
  } catch (e) {}
}
function alertCheck(now) {
  if (!$("alertOn").checked || !state.times) return;
  FARD.forEach(n => {
    const at = toSec(state.times[n]), key = dayKey() + n;
    if (now >= at && now < at + 90 && !alerted[key]) { alerted[key] = true; fireAlert(n); }
  });
}
$("alertOn").addEventListener("change", () => {
  try { localStorage.setItem("pq-alert", $("alertOn").checked ? "1" : "0"); } catch (e) {}
  if ($("alertOn").checked) { audio(); try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch (e) {} }
});
$("alertTest").addEventListener("click", () => { audio(); try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch (e) {} fireAlert("Test"); });
try { $("alertOn").checked = localStorage.getItem("pq-alert") === "1"; } catch (e) {}

// Ramadan mode (shown only in the Hijri month of Ramadan)
const hms = x => pad(Math.floor(x / 3600)) + ":" + pad(Math.floor(x % 3600 / 60)) + ":" + pad(x % 60);
function renderRamadan() {
  const on = !!state.times && state.hijriMonth === 9;
  $("ramadan").hidden = !on;
  if (!on) return;
  $("ramBody").innerHTML = '<p class="muted">Day ' + Number(state.hijriDay) + ' of Ramadan</p><div class="statrow"><div class="stat"><strong>' + fmtTime(state.times.Fajr) + "</strong><span>Sehri ends (Fajr)</span></div><div class=\"stat\"><strong>" + fmtTime(state.times.Maghrib) + '</strong><span>Iftar (Maghrib)</span></div></div><p id="ramCount" class="evdays"></p>';
}
function ramTick(now) {
  if ($("ramadan").hidden || !$("ramCount")) return;
  const f = toSec(state.times.Fajr), m = toSec(state.times.Maghrib);
  $("ramCount").textContent = now < f ? "Sehri ends in " + hms(f - now) : now < m ? "Iftar in " + hms(m - now) : "Sehri ends in " + hms(86400 - now + f);
}

// Qaza prayers
const QUEUE = FARD, QKEY = "pq-qaza";
const loadQ = () => { try { return JSON.parse(localStorage.getItem(QKEY) || "{}"); } catch (e) { return {}; } };
const saveQ = q => { try { localStorage.setItem(QKEY, JSON.stringify(q)); } catch (e) { setStatus("Could not save. Allow site storage in your browser.", true); }
  stampQ(); };
function renderQaza() {
  const q = loadQ(); let total = 0;
  $("qazaBody").innerHTML = QUEUE.map(n => {
    const c = Math.max(0, parseInt(q[n], 10) || 0); total += c;
    return '<div class="qrow"><span class="en">' + n + '</span><button type="button" class="ghost" data-q="' + n + '" data-d="-1" aria-label="Made up one ' + n + '">-</button><input type="number" min="0" inputmode="numeric" data-qi="' + n + '" value="' + c + '" aria-label="' + n + ' qaza count"><button type="button" class="ghost" data-q="' + n + '" data-d="1" aria-label="Add one missed ' + n + '">+</button></div>';
  }).join("") + '<p class="muted small-note">Total qaza remaining: <strong>' + total + "</strong>. Press - each time you make one up.</p>";
}
$("qazaBody").addEventListener("click", e => {
  const n = e.target.dataset.q; if (!n) return;
  const q = loadQ(); q[n] = Math.max(0, (parseInt(q[n], 10) || 0) + Number(e.target.dataset.d)); saveQ(q); renderQaza();
});
$("qazaBody").addEventListener("change", e => {
  const n = e.target.dataset.qi; if (!n) return;
  const q = loadQ(); q[n] = Math.max(0, parseInt(e.target.value, 10) || 0); saveQ(q); renderQaza();
});
renderQaza();

// Backup and restore
const BKEYS = ["pq-track", "pq-track-ts", "pq-qaza", "pq-qaza-ts", "pq", "pq-adj", "pq-alert"];
$("dlBackup").addEventListener("click", () => {
  const data = {};
  BKEYS.forEach(k => { try { const v = localStorage.getItem(k); if (v !== null) data[k] = v; } catch (e) {} });
  download("prayer-backup-" + dayKey() + ".json", JSON.stringify({ app: "prayer-qibla", version: 1, exported: new Date().toISOString(), data }, null, 2), "application/json");
});
$("restoreBtn").addEventListener("click", () => $("restoreFile").click());
$("restoreFile").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (j.app !== "prayer-qibla" || !j.data) throw new Error("bad file");
    if (!confirm("Replace the data on this device with this backup?")) { e.target.value = ""; return; }
    Object.keys(j.data).forEach(k => { if (BKEYS.includes(k)) localStorage.setItem(k, j.data[k]); });
    location.reload();
  } catch (err) { setStatus("That file is not a valid backup.", true); }
  e.target.value = "";
});

// Change stamps and sync hooks (used by sync.js)
function stampDay(k) {
  try { const t = JSON.parse(localStorage.getItem("pq-track-ts") || "{}"); t[k] = Date.now(); localStorage.setItem("pq-track-ts", JSON.stringify(t)); } catch (e) {}
  window.dispatchEvent(new Event("pq-changed"));
}
function stampQ() {
  try { localStorage.setItem("pq-qaza-ts", String(Date.now())); } catch (e) {}
  window.dispatchEvent(new Event("pq-changed"));
}
window.addEventListener("pq-synced", () => { renderChecks(); renderStats(); renderQaza(); });

// Install as an app (PWA): a button that is always visible until the app is installed
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
let installEvt = null;
const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
function installUi() {
  $("instBtn").hidden = standalone || !!window.__installed;
  $("instBtn2").hidden = standalone || !!window.__installed;
  $("instDone").hidden = !(standalone || window.__installed);
}
function openInstallHelp() {
  $("instSteps").innerHTML = isIos
    ? "<li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose Add to Home Screen, then tap Add.</li>"
    : "<li>Open the browser menu (the three dots).</li><li>Choose Install app or Add to Home screen.</li><li>Confirm. The icon appears on your home screen.</li>";
  const d = $("instHelp"); if (d.showModal) d.showModal(); else d.setAttribute("open", "");
}
async function installClick() {
  if (installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; return; }
  openInstallHelp();
}
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; });
window.addEventListener("appinstalled", () => { window.__installed = true; installUi(); });
$("instBtn").addEventListener("click", installClick);
$("instBtn2").addEventListener("click", installClick);
$("instClose").addEventListener("click", () => $("instHelp").close ? $("instHelp").close() : $("instHelp").removeAttribute("open"));
installUi();

// Insights: trends, streaks, year heatmap
function streaks(log) {
  let best = 0, run = 0, cur = 0;
  for (let i = 364; i >= 0; i--) { const d = log[dayKey(-i)] || {}; if (FARD.every(n => d[n])) { run++; best = Math.max(best, run); } else run = 0; }
  for (let i = 0; i < 366; i++) { const d = log[dayKey(-i)] || {}; if (FARD.every(n => d[n])) cur++; else if (i > 0) break; }
  return { best, cur };
}
function renderInsights() {
  const log = loadLog(), keys = [];
  for (let i = insDays - 1; i >= 0; i--) keys.push(dayKey(-i));
  const first = Object.keys(log).sort()[0] || "9999";
  const used = keys.filter(k => k >= first);
  const per = {}; FARD.forEach(n => per[n] = 0);
  let total = 0, perfect = 0, fasts = 0;
  used.forEach(k => { const d = log[k] || {}, c = FARD.filter(n => d[n]).length; total += c; if (c === 5) perfect++; if (d.Fast) fasts++; FARD.forEach(n => { if (d[n]) per[n]++; }); });
  const pct = used.length ? Math.round(total / (used.length * 5) * 100) : 0;
  const st = streaks(log), tile = (v, l) => '<div class="stat"><strong>' + v + "</strong><span>" + l + "</span></div>";
  const bw = 6, gap = 2, W = keys.length * (bw + gap);
  const bars = keys.map((k, i) => { const c = FARD.filter(n => (log[k] || {})[n]).length, h = k < first ? 3 : Math.max(3, c / 5 * 56); return '<rect class="tb' + (k < first || c === 0 ? " t0" : "") + '" x="' + i * (bw + gap) + '" y="' + (60 - h) + '" width="' + bw + '" height="' + h + '" rx="1.5"><title>' + k + ": " + c + "/5</title></rect>"; }).join("");
  const weakest = used.length ? FARD.slice().sort((a, b) => per[a] - per[b])[0] : null;
  const note = !used.length ? "Tick your prayers in Track to see your insights here."
    : per[weakest] < used.length ? weakest + " is your most missed prayer: " + per[weakest] + " of " + used.length + " days prayed." : "You prayed all five prayers on every day in this period.";
  $("insBody").innerHTML = '<div class="statrow">' + tile(pct + "%", "Prayers completed") + tile(perfect, "Perfect days") + tile(st.cur, "Current streak") + tile(st.best, "Best streak") + "</div>" +
    '<svg class="trend" viewBox="0 0 ' + W + ' 60" preserveAspectRatio="none" role="img" aria-label="Prayers per day">' + bars + "</svg>" +
    '<p class="muted small-note">Each bar is one day. A taller bar means more of the five prayers.</p>' +
    "<p>" + note + (fasts ? " You kept " + fasts + (fasts === 1 ? " fast" : " fasts") + " in this period." : "") + "</p>" +
    '<div class="bars">' + FARD.map(n => '<div class="bar"><span>' + n + '</span><div><i style="width:' + (used.length ? Math.round(per[n] / used.length * 100) : 0) + '%"></i></div><span>' + per[n] + "/" + used.length + "</span></div>").join("") + "</div>";
  // year heatmap: weeks as columns, Sunday first
  const days = []; for (let i = 363; i >= 0; i--) days.push(dayKey(-i));
  const lead = new Date(days[0] + "T12:00:00Z").getUTCDay();
  let cells = ""; for (let i = 0; i < lead; i++) cells += '<span class="yc pad"></span>';
  days.forEach(k => { const c = FARD.filter(n => (log[k] || {})[n]).length; cells += '<span class="yc y' + (k < first ? 0 : c) + '" title="' + k + ": " + c + '/5"></span>'; });
  $("yearBody").innerHTML = '<div class="yearwrap"><div class="year">' + cells + '</div></div><p class="muted small-note">Darker means more prayers that day. Scroll sideways to see the whole year.</p>';
}
document.querySelectorAll(".seg button").forEach(b => b.addEventListener("click", () => {
  insDays = Number(b.dataset.days);
  document.querySelectorAll(".seg button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  renderInsights();
}));
renderInsights();

// Share card (monthly report as an image)
function monthStats(ym) {
  const [y, m] = ym.split("-").map(Number), log = loadLog(), today = dayKey();
  const first = Object.keys(log).sort()[0] || "9999", per = {}; FARD.forEach(n => per[n] = 0);
  let days = 0, total = 0, full = 0, fasts = 0, run = 0, best = 0;
  for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) {
    const k = y + "-" + pad(m) + "-" + pad(d); if (k > today || k < first) continue;
    days++; const x = log[k] || {}, c = FARD.filter(n => x[n]).length; total += c; if (x.Fast) fasts++;
    FARD.forEach(n => { if (x[n]) per[n]++; });
    if (c === 5) { full++; run++; best = Math.max(best, run); } else run = 0;
  }
  return { title: new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" }), days, total, full, fasts, best, per, pct: days ? Math.round(total / (days * 5) * 100) : 0 };
}
function drawShare(ms) {
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1350;
  const g = c.getContext("2d"), serif = "Fraunces, Georgia, serif", sans = "'DM Sans', system-ui, sans-serif";
  g.fillStyle = "#f4efe6"; g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = "#1f6b52"; g.fillRect(0, 0, 1080, 14);
  g.fillStyle = "#1d2b24"; g.textBaseline = "alphabetic";
  g.font = "700 46px " + serif; g.fillText("Prayer Times", 80, 130);
  g.fillStyle = "#5d6b63"; g.font = "400 34px " + sans; g.fillText(ms.title, 80, 190);
  g.fillStyle = "#1f6b52"; g.font = "700 300px " + serif; g.fillText(ms.pct + "%", 70, 520);
  g.fillStyle = "#1d2b24"; g.font = "500 40px " + sans; g.fillText("of my prayers completed this month", 80, 590);
  const stat = (x, v, l) => { g.fillStyle = "#a4561a"; g.font = "700 76px " + serif; g.fillText(String(v), x, 730); g.fillStyle = "#5d6b63"; g.font = "400 30px " + sans; g.fillText(l, x, 780); };
  stat(80, ms.full, "perfect days"); stat(440, ms.best, "best streak"); stat(780, ms.fasts, "fasts kept");
  FARD.forEach((n, i) => {
    const y = 900 + i * 82, w = ms.days ? ms.per[n] / ms.days : 0;
    g.fillStyle = "#1d2b24"; g.font = "500 34px " + sans; g.fillText(n, 80, y + 12);
    g.fillStyle = "#e4eee8"; g.fillRect(300, y - 16, 560, 26);
    g.fillStyle = "#1f6b52"; g.fillRect(300, y - 16, 560 * w, 26);
    g.fillStyle = "#5d6b63"; g.font = "400 30px " + sans; g.fillText(ms.per[n] + "/" + ms.days, 890, y + 10);
  });
  g.fillStyle = "#5d6b63"; g.font = "400 28px " + sans; g.fillText("shahbazlakhani.github.io/Prayer-Times-and-Qibla", 80, 1290);
  return c;
}
$("shareImg").addEventListener("click", async () => {
  const ms = monthStats($("repMonth").value || dayKey().slice(0, 7));
  if (!ms.days) return setStatus("No entries for this month yet. Tick your prayers first.", true);
  const c = drawShare(ms), blob = await new Promise(r => c.toBlob(r, "image/png")), file = new File([blob], "prayer-report.png", { type: "image/png" });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: "My prayer report" }); return; }
  } catch (e) { if (e && e.name === "AbortError") return; }
  download("prayer-report.png", blob, "image/png");
});

// Tasbeeh counter (saved on this device)
const TAS = "pq-tasbeeh";
const tasLoad = () => { try { return Object.assign({ n: 0, total: 0, rounds: 0, target: 33 }, JSON.parse(localStorage.getItem(TAS) || "{}")); } catch (e) { return { n: 0, total: 0, rounds: 0, target: 33 }; } };
function tasDraw() {
  const t = tasLoad(); $("tasTap").textContent = t.n; $("tasTarget").value = String(t.target);
  $("tasInfo").textContent = (t.target ? "Rounds: " + t.rounds + " | " : "") + "Total: " + t.total;
}
function tasSave(t) { try { localStorage.setItem(TAS, JSON.stringify(t)); } catch (e) {} }
$("tasTap").addEventListener("click", () => {
  const t = tasLoad(); t.n++; t.total++;
  if (t.target && t.n >= t.target) { t.n = 0; t.rounds++; try { navigator.vibrate && navigator.vibrate([80, 60, 80]); } catch (e) {} }
  else { try { navigator.vibrate && navigator.vibrate(15); } catch (e) {} }
  tasSave(t); tasDraw();
});
$("tasTarget").addEventListener("change", () => { const t = tasLoad(); t.target = Number($("tasTarget").value); t.n = 0; tasSave(t); tasDraw(); });
$("tasReset").addEventListener("click", () => { const t = tasLoad(); tasSave({ n: 0, total: 0, rounds: 0, target: t.target }); tasDraw(); });
tasDraw();

// Dua of the day
const DUAS = [
  ["رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ", "Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire.", "Quran 2:201"],
  ["رَبِّ زِدْنِي عِلْمًا", "My Lord, increase me in knowledge.", "Quran 20:114"],
  ["رَبِّ اشْرَحْ لِي صَدْرِي وَيَسِّرْ لِي أَمْرِي", "My Lord, expand my chest for me and make my task easy for me.", "Quran 20:25-26"],
  ["رَبَّنَا ظَلَمْنَا أَنفُسَنَا وَإِن لَّمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُونَنَّ مِنَ الْخَاسِرِينَ", "Our Lord, we have wronged ourselves. If You do not forgive us and have mercy on us, we will surely be among the losers.", "Quran 7:23"],
  ["حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ", "Allah is enough for me. There is no god but Him. In Him I place my trust, and He is the Lord of the Mighty Throne.", "Quran 9:129"],
  ["اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ", "O Allah, help me to remember You, thank You, and worship You well.", "Abu Dawud"],
  ["لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ", "There is no power and no strength except with Allah.", "Bukhari and Muslim"],
  ["سُبْحَانَ اللَّهِ وَبِحَمْدِهِ سُبْحَانَ اللَّهِ الْعَظِيمِ", "Glory be to Allah and praise be to Him. Glory be to Allah, the Almighty.", "Bukhari and Muslim"],
  ["اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي", "O Allah, You are the Pardoner and You love to pardon, so pardon me.", "Tirmidhi"],
  ["رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً إِنَّكَ أَنتَ الْوَهَّابُ", "Our Lord, do not let our hearts deviate after You have guided us, and grant us mercy from Yourself. You are the Giver.", "Quran 3:8"]
];
let duaIdx = (() => { const [Y, M, D] = dayKey().split("-").map(Number); return Math.floor((Date.UTC(Y, M - 1, D) - Date.UTC(Y, 0, 0)) / 86400000) % DUAS.length; })();
function renderDua() {
  const d = DUAS[duaIdx];
  $("duaBody").innerHTML = '<p class="duaar" lang="ar" dir="rtl">' + d[0] + "</p><p>" + d[1] + '</p><p class="muted small-note">' + d[2] + "</p>";
}
$("duaNext").addEventListener("click", () => { duaIdx = (duaIdx + 1) % DUAS.length; renderDua(); });
renderDua();

// "Did you pray?" card: asks about the latest prayer time that has passed and is not ticked
const askSkip = (() => { try { return JSON.parse(sessionStorage.getItem("pq-ask") || "{}"); } catch (e) { return {}; } })();
const askSave = () => { try { sessionStorage.setItem("pq-ask", JSON.stringify(askSkip)); } catch (e) {} };
function askTarget() {
  if (!state.times || !state.tz) return null;
  const now = nowSec(state.tz), day = loadLog()[dayKey()] || {}, k = dayKey();
  const miss = FARD.filter(n => toSec(state.times[n]) <= now && !day[n] && !((askSkip[k + n] || 0) > Date.now()));
  return miss.length ? { n: miss[miss.length - 1], more: miss.length - 1 } : null;
}
function renderAsk() {
  const t = askTarget(), c = $("askCard");
  if (!t) { c.hidden = true; return; }
  const text = "Did you pray " + t.n + "?" + (t.more ? " (" + t.more + " more earlier today not ticked)" : "");
  if ($("askText").textContent !== text) $("askText").textContent = text;
  c.dataset.p = t.n; c.hidden = false;
}
$("askYes").addEventListener("click", () => {
  const p = $("askCard").dataset.p; if (!p) return;
  const log = loadLog(), k = dayKey(); log[k] = log[k] || {}; log[k][p] = true;
  saveLog(log); stampDay(k); renderChecks(); renderStats(); renderAsk();
});
$("askLater").addEventListener("click", () => {
  const p = $("askCard").dataset.p; askSkip[dayKey() + p] = Date.now() + 30 * 60000; askSave(); renderAsk();
});
$("askMissed").addEventListener("click", () => {
  const p = $("askCard").dataset.p; if (!p) return;
  const q = loadQ(); q[p] = (parseInt(q[p], 10) || 0) + 1; saveQ(q); renderQaza();
  askSkip[dayKey() + p] = 8.64e15; askSave(); setStatus(p + " was added to your qaza.", false); renderAsk();
});

// Quran reading tracker (saved on this device)
const QUR = "pq-quran";
const quLoad = () => { try { return Object.assign({ total: 604, days: 30, start: null, log: {}, khatams: 0 }, JSON.parse(localStorage.getItem(QUR) || "{}")); } catch (e) { return { total: 604, days: 30, start: null, log: {}, khatams: 0 }; } };
const quSave = q => { try { localStorage.setItem(QUR, JSON.stringify(q)); } catch (e) { setStatus("Could not save. Allow site storage in your browser.", true); } };
const ymdMs = k => { const [y, m, d] = k.split("-").map(Number); return Date.UTC(y, m - 1, d); };
function quRender() {
  const q = quLoad(), today = dayKey(), start = q.start || today;
  const done = Object.keys(q.log).filter(k => k >= start).reduce((a, k) => a + (q.log[k] || 0), 0);
  const left = Math.max(0, q.total - done), pct = Math.min(100, Math.round(done / q.total * 100));
  const elapsed = Math.max(0, Math.round((ymdMs(today) - ymdMs(start)) / 86400000)), daysLeft = Math.max(1, q.days - elapsed);
  const read = q.log[today] || 0;
  $("quTotal").value = q.total; $("quDays").value = q.days;
  $("quran").querySelector("#quranBody").innerHTML =
    '<div class="qbar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + pct + '%"></i></div>' +
    "<p><strong>" + done + " of " + q.total + " pages</strong> (" + pct + "%)" + (q.khatams ? " | Khatams completed: " + q.khatams : "") + "</p>" +
    (left ? '<p class="muted">' + left + " pages left. To finish in " + q.days + " days, read about <strong>" + Math.ceil(left / daysLeft) + "</strong> pages per day from now (" + daysLeft + (daysLeft === 1 ? " day" : " days") + " left).</p>"
          : '<p class="lock">Khatam complete. May Allah accept it.</p>') +
    '<p class="muted">Pages read today: <strong>' + read + '</strong></p><div class="quc">' + [-1, 1, 5, 10].map(d => '<button type="button" class="ghost small" data-qd="' + d + '">' + (d > 0 ? "+" : "") + d + "</button>").join("") + "</div>";
  $("quNew").hidden = left > 0;
}
$("quran").addEventListener("click", e => {
  const d = e.target.dataset.qd; if (!d) return;
  const q = quLoad(), t = dayKey(); if (!q.start) q.start = t;
  q.log[t] = Math.max(0, (q.log[t] || 0) + Number(d)); quSave(q); quRender();
});
$("quTotal").addEventListener("change", () => { const q = quLoad(); q.total = Math.max(1, parseInt($("quTotal").value, 10) || 604); quSave(q); quRender(); });
$("quDays").addEventListener("change", () => { const q = quLoad(); q.days = Math.max(1, parseInt($("quDays").value, 10) || 30); quSave(q); quRender(); });
$("quNew").addEventListener("click", () => { const q = quLoad(); q.khatams++; q.start = dayKey(1); quSave(q); quRender(); });
quRender();

// Calendar alarms (.ics) for the five prayers
const icsStamp = dt => dt.getFullYear() + pad(dt.getMonth() + 1) + pad(dt.getDate()) + "T" + pad(dt.getHours()) + pad(dt.getMinutes()) + "00";
$("icsBtn").addEventListener("click", async () => {
  if (state.lat == null) return setStatus("Your location is not loaded yet. Open Home first.", true);
  const mode = $("icsMonths").value, alarm = Number($("icsAlarm").value);
  let y = Number(dayKey().slice(0, 4)), m = Number(dayKey().slice(5, 7));
  const list = mode === "next" ? [] : [[y, m, true]];
  if (mode !== "this") list.push(m === 12 ? [y + 1, 1, false] : [y, m + 1, false]);
  setStatus("Preparing your calendar file…");
  try {
    const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Prayer Times//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Prayer Times"];
    const stampNow = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z", place = $("place").textContent, today = dayKey();
    for (const [yy, mm, fromToday] of list) {
      const url = "https://api.aladhan.com/v1/calendar/" + yy + "/" + mm + "?latitude=" + state.lat + "&longitude=" + state.lng + "&" + params() + "&timezonestring=" + encodeURIComponent(state.tz);
      const j = await (await fetch(url)).json();
      if (j.code !== 200) throw new Error("bad response");
      j.data.forEach(day => {
        const [dd, mo, ye] = day.date.gregorian.date.split("-");
        if (fromToday && ye + "-" + mo + "-" + dd < today) return;
        FARD.forEach(n => {
          const [hh, mi] = day.timings[n].slice(0, 5).split(":").map(Number);
          const st = new Date(Number(ye), Number(mo) - 1, Number(dd), hh, mi), en = new Date(st.getTime() + 10 * 60000);
          L.push("BEGIN:VEVENT", "UID:" + n + "-" + ye + mo + dd + "@prayer-times", "DTSTAMP:" + stampNow, "DTSTART:" + icsStamp(st), "DTEND:" + icsStamp(en),
            "SUMMARY:" + n + " prayer", "DESCRIPTION:Prayer time for " + place.replace(/[,;]/g, " "),
            "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + n + " prayer", "TRIGGER:" + (alarm ? "-PT" + alarm + "M" : "PT0S"), "END:VALARM", "END:VEVENT");
        });
      });
    }
    L.push("END:VCALENDAR");
    download("prayer-times.ics", L.join("\r\n") + "\r\n", "text/calendar");
    setStatus("Calendar file downloaded. Open it to add the prayer times to your calendar.");
  } catch (e) { setStatus("Could not prepare the calendar file. Check your internet and try again.", true); }
});
