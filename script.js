const $ = id => document.getElementById(id);
// If content.js did not load, the app still works and shows a clear message instead of freezing.
const CONTENT_OK = typeof CONTENT !== "undefined";
const CT = CONTENT_OK ? CONTENT : { duas: [], tasbeeh: [], ayahRefs: [], ayahRamadan: [], ayahFriday: [], events: [], seasons: {} };
window.addEventListener("error", e => {
  const el = document.getElementById("status");
  if (el && !el.textContent) { el.textContent = "Something went wrong (" + (e.message || "script error") + "). Please refresh. If it continues, send a screenshot."; el.classList.add("err"); }
});
const PRAYERS = [["Fajr","الفجر"],["Sunrise","الشروق"],["Dhuhr","الظهر"],["Asr","العصر"],["Maghrib","المغرب"],["Isha","العشاء"]];
const KAABA = { lat: 21.4225, lng: 39.8262 };
const state = { times: null, tz: null, qibla: 0, heading: null, hour12: false };
let insDays = 30;
let lastNext = null;
let wStep = 1, wLocAsked = false;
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
    renderList(); drawCompass(); renderChecks(); renderStats(); renderEvents(); renderRamadan(); renderSeasons(); renderDaily(); tick();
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

const CHECK_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function renderList() {
  $("list").innerHTML = PRAYERS.map(([n, ar]) => {
    const fard = n !== "Sunrise";
    return '<li id="row-' + n + '" class="' + (fard ? "" : "sun") + '">' +
      (fard ? '<button type="button" class="tick" data-tick="' + n + '" aria-label="Mark ' + n + ' as prayed" aria-pressed="false">' + CHECK_SVG + "</button>" : '<span class="tickspace"></span>') +
      '<span class="en">' + n + '<small id="sub-' + n + '"></small></span><span class="arn">' + ar + '</span><span class="t">' + fmtTime(state.times[n]) + "</span></li>";
  }).join("");
  paintRows(nowSec(state.tz));
}
function tick() {
  if (lastDay && dayKey() !== lastDay) { trackDay = null; renderChecks(); renderStats(); renderEvents(); renderSeasons(); renderDaily(); }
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
  lastNext = { n: next, at: now + diff }; paintRows(now);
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
  renderReport(); renderInsights(); renderAsk(); if (state.times) paintRows(nowSec(state.tz));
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
else if (firstRun()) showWelcome(); else autoLocate();
setInterval(tick, 1000);


// Menu: Home / Track / Insights / More
const VIEWS = ["home", "track", "ramadan", "insights", "more"];
function showView() {
  let v = location.hash.slice(1);
  if (v === "dashboard") v = "track";
  if (!VIEWS.includes(v)) v = "home";
  VIEWS.forEach(n => { $("view-" + n).hidden = n !== v; });
  document.querySelectorAll(".menu a").forEach(a => {
    if (a.dataset.v === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  window.scrollTo(0, 0);
  if (v === "ramadan") renderRamadanView();
}
window.addEventListener("hashchange", showView);

// Upcoming Islamic events (Hijri month, day)
const EVENTS = CT.events;
const HF = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "numeric", timeZone: "UTC" });
const hijri = ms => {
  const p = HF.formatToParts(new Date(ms));
  const g = t => parseInt(p.find(x => x.type === t).value, 10);
  return [g("month"), g("day")];
};
function upcomingEvents() {
  const adj = +$("hijriAdj").value, showCustom = $("evCustom").checked;
  const [Y, M, D] = dayKey().split("-").map(Number);
  const t0 = Date.UTC(Y, M - 1, D), out = [];
  for (let i = -3; i <= 400; i++) {
    const [m, d] = hijri(t0 + i * 86400000 + 43200000);
    EVENTS.forEach(([name, em, ed, note, custom]) => { if (m === em && d === ed && (showCustom || !custom)) out.push({ name, note, custom, ms: t0 + (i + adj) * 86400000 }); });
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
  if (!f) { $("evBody").innerHTML = '<p class="muted">No events to show.</p>'; return; }
  $("evBody").innerHTML = '<div class="evnext">' + chip(f.ms, true) + '<div><div class="evname">' + f.name + '</div><div class="evdays">' + whenText(f.days) + '</div><div class="muted">' + fmtDate(f.ms) + "</div>" +
    (f.note ? '<p class="muted small-note">' + f.note + "</p>" : "") + "</div></div>" +
    '<ul class="evlist">' + evs.slice(1).map(e => "<li>" + chip(e.ms) + '<span class="en">' + e.name + '<small class="when">' + fmtDate(e.ms) + '</small></span><span class="t">' + whenText(e.days) + "</span></li>").join("") + "</ul>";
}
try { $("evCustom").checked = localStorage.getItem("pq-evc") !== "0"; } catch (e) {}
$("evCustom").addEventListener("change", () => { try { localStorage.setItem("pq-evc", $("evCustom").checked ? "1" : "0"); } catch (e) {} renderEvents(); });
try { const a = localStorage.getItem("pq-adj"); if (a !== null) $("hijriAdj").value = a; } catch (e) {}
$("hijriAdj").addEventListener("change", () => { try { localStorage.setItem("pq-adj", $("hijriAdj").value); } catch (e) {} renderEvents(); renderSeasons(); renderDaily(); });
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
function tasOpt(n) {
  const sel = $("tasTarget");
  if (![...sel.options].some(o => o.value === String(n))) { const o = document.createElement("option"); o.value = String(n); o.textContent = String(n); sel.insertBefore(o, sel.options[sel.options.length - 1]); }
}
function tasDraw() {
  const t = tasLoad(); tasOpt(t.target); $("tasTap").textContent = t.n; $("tasTarget").value = String(t.target);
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

// ===== Seasons: cards that appear and disappear by the Hijri date =====
const DAYMS = 864e5, isoUTC = ms => new Date(ms).toISOString().slice(0, 10);
const todayMsUTC = () => { const [Y, M, D] = dayKey().split("-").map(Number); return Date.UTC(Y, M - 1, D); };
function hijriToday() {
  const adj = Number($("hijriAdj").value) || 0, [m, d] = hijri(todayMsUTC() + 43200000 - adj * DAYMS);
  return { m, d };
}
const ordH = (m, d) => m * 31 + d;
function inWin(h, a, b) { const x = ordH(h.m, h.d), s0 = ordH(a[0], a[1]), e0 = ordH(b[0], b[1]); return s0 <= e0 ? x >= s0 && x <= e0 : x >= s0 || x <= e0; }
function seasonIds() {
  let h; try { if (!/islamic/.test(HF.resolvedOptions().calendar)) return []; h = hijriToday(); } catch (e) { return []; }
  const wd = new Date(dayKey() + "T12:00:00Z").getUTCDay(), ids = [];
  if (inWin(h, [10, 1], [10, 3])) ids.push("eidFitr");
  if (inWin(h, [12, 10], [12, 13])) ids.push("eidAdha");
  if (h.m === 9) ids.push("ramadan");
  if (inWin(h, [8, 15], [8, 31])) ids.push("preRamadan");
  if (inWin(h, [12, 1], [12, 9])) ids.push("dhulhijjah");
  if (inWin(h, [1, 9], [1, 11])) ids.push("ashura");
  if (h.d >= 13 && h.d <= 15 && h.m !== 9 && h.m !== 12) ids.push("beez");
  if (wd === 5) ids.push("jumuah");
  return ids;
}
function ramStartMs() {
  const t0 = todayMsUTC(), adj = Number($("hijriAdj").value) || 0;
  for (let i = 0; i >= -45; i--) { const [m, d] = hijri(t0 + i * DAYMS + 43200000 - adj * DAYMS); if (m === 9 && d === 1) return t0 + i * DAYMS; }
  for (let i = 1; i <= 400; i++) { const [m, d] = hijri(t0 + i * DAYMS + 43200000 - adj * DAYMS); if (m === 9 && d === 1) return t0 + i * DAYMS; }
  return null;
}
const SEASON_NOTE = '<p class="muted small-note">The date can change by a day with moon sighting.</p>';
const sToggle = (k, label, day) => '<label class="chk"><input type="checkbox" data-sk="' + k + '"' + (day[k] ? " checked" : "") + "><span>" + label + "</span></label>";
const reportLink = what => (typeof SUPPORT_WHATSAPP === "string" && !/X/.test(SUPPORT_WHATSAPP))
  ? '<p class="small-note"><a class="rep" target="_blank" rel="noopener" href="https://wa.me/' + SUPPORT_WHATSAPP + "?text=" + encodeURIComponent("Prayer Times app: please check this content: " + what) + '">Report an error in this</a></p>' : "";
function seasonCard(id, day, h) {
  const c = CT.seasons[id]; if (!c) return "";
  let text = c.text ? c.text.replace("{d}", h.d) : "";
  if (id === "preRamadan") {
    const s0 = ramStartMs(), n = s0 === null ? null : Math.round((s0 - todayMsUTC()) / DAYMS);
    text = (n === null ? "Get ready for Ramadan." : n <= 0 ? "Ramadan is about to begin." : "Ramadan starts in about " + n + (n === 1 ? " day" : " days") + ".") + " " + c.text;
  }
  return "<h3>" + c.title + "</h3>" + (text ? "<p>" + text + "</p>" : "") +
    (c.items ? '<ul class="sl">' + c.items.map(x => "<li>" + x + "</li>").join("") + "</ul>" : "") +
    (c.toggles ? '<div class="checks">' + c.toggles.map(([k, l]) => sToggle(k, l, day)).join("") + "</div>" : "") +
    (c.link ? '<a class="btn" href="#ramadan">Open Ramadan planner</a>' : "") + SEASON_NOTE + (c.items || c.text ? reportLink(c.title) : "");
}
const SEASON_ORDER = ["eidFitr", "eidAdha", "ramadan", "preRamadan", "dhulhijjah", "ashura", "beez", "jumuah"];
function renderSeasons() {
  const ids = seasonIds(), day = loadLog()[dayKey()] || {};
  let h = { m: 0, d: 0 }; try { h = hijriToday(); } catch (e) {}
  $("seasonBody").innerHTML = SEASON_ORDER.filter(x => ids.includes(x)).slice(0, 3).map(id => '<aside class="seasoncard" data-s="' + id + '">' + seasonCard(id, day, h) + "</aside>").join("");
  $("navRamadan").hidden = !(ids.includes("preRamadan") || ids.includes("ramadan") || ids.includes("eidFitr"));
}
$("seasonBody").addEventListener("change", e => {
  const k = e.target.dataset.sk; if (!k) return;
  const log = loadLog(), t = dayKey(); log[t] = log[t] || {}; log[t][k] = e.target.checked;
  saveLog(log); stampDay(t); renderChecks(); renderStats();
});

// ===== Ramadan view: timetable and planner =====
let ramTimes = {};
async function calMonth(y, m) {
  const key = "pq-cal-" + y + "-" + m + "-" + state.lat.toFixed(2) + "," + state.lng.toFixed(2) + "-" + params();
  try { const c = localStorage.getItem(key); if (c) return JSON.parse(c); } catch (e) {}
  const j = await (await fetch("https://api.aladhan.com/v1/calendar/" + y + "/" + m + "?latitude=" + state.lat + "&longitude=" + state.lng + "&" + params() + "&timezonestring=" + encodeURIComponent(state.tz))).json();
  if (j.code !== 200) throw new Error("bad response");
  const out = {};
  j.data.forEach(d => { const [dd, mo, ye] = d.date.gregorian.date.split("-"); out[ye + "-" + mo + "-" + dd] = { f: d.timings.Fajr.slice(0, 5), m: d.timings.Maghrib.slice(0, 5) }; });
  try { localStorage.setItem(key, JSON.stringify(out)); } catch (e) {}
  return out;
}
const ft = x => x ? fmtTime(x) : "--";
const RAMK = ["Fast", "Taraweeh", "Sadaqah"];
function renderRamTable() {
  const s0 = ramStartMs(); if (s0 === null) return;
  const log = loadLog(), today = todayMsUTC(); let rows = "", f = 0, t = 0, sd = 0;
  for (let i = 0; i < 30; i++) {
    const ms = s0 + i * DAYMS, k = isoUTC(ms), tm = ramTimes[k] || {}, d = log[k] || {}, future = ms > today;
    if (d.Fast) f++; if (d.Taraweeh) t++; if (d.Sadaqah) sd++;
    rows += '<tr class="' + (ms === today ? "today" : "") + '"><td>' + (i + 1) + (i === 29 ? "*" : "") + "</td><td>" + new Date(ms).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) + "</td><td>" + ft(tm.f) + "</td><td>" + ft(tm.m) + "</td>" +
      RAMK.map(key => '<td><input type="checkbox" data-rk="' + key + '" data-d="' + k + '" aria-label="' + key + " day " + (i + 1) + '"' + (d[key] ? " checked" : "") + (future ? " disabled" : "") + "></td>").join("") + "</tr>";
  }
  $("ramTable").innerHTML = '<table class="rtable"><thead><tr><th>Day</th><th>Date</th><th>Sehri ends</th><th>Iftar</th><th>Roza</th><th>Taraweeh</th><th>Sadaqah</th></tr></thead><tbody>' + rows + "</tbody></table>";
  const passed = Math.max(0, Math.min(30, Math.floor((today - s0) / DAYMS) + 1));
  $("ramSum").innerHTML = '<div class="statrow"><div class="stat"><strong>' + f + '</strong><span>Fasts kept' + (passed ? " of " + passed + " days" : "") + '</span></div><div class="stat"><strong>' + t + "</strong><span>Taraweeh nights</span></div><div class=\"stat\"><strong>" + sd + "</strong><span>Days of sadaqah</span></div></div>";
}
async function renderRamadanView() {
  const s0 = ramStartMs(), head = $("ramHead");
  if (s0 === null) { head.textContent = "Ramadan dates are not available in this browser."; return; }
  const today = todayMsUTC(), n = Math.round((s0 - today) / DAYMS), hh = hijriToday();
  head.textContent = n > 0 ? "Ramadan starts in about " + n + (n === 1 ? " day" : " days") + ", around " + new Date(s0).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) + "."
    : hh.m === 9 ? "Day " + hh.d + " of Ramadan." : "Ramadan has ended. Eid Mubarak, may Allah accept your worship.";
  renderRamTable();
  if (state.lat == null) { $("ramTable").insertAdjacentHTML("afterbegin", '<p class="muted">Open Home first so your location is loaded for the times.</p>'); return; }
  try {
    const months = new Set(); for (let i = 0; i < 30; i++) { const d = new Date(s0 + i * DAYMS); months.add(d.getUTCFullYear() + "-" + (d.getUTCMonth() + 1)); }
    for (const ym of months) { const [y, m] = ym.split("-").map(Number); Object.assign(ramTimes, await calMonth(y, m)); }
    renderRamTable();
  } catch (e) { setStatus("Could not load the Sehri and Iftar times. Check your internet and try again.", true); }
}
$("ramTable").addEventListener("change", e => {
  const k = e.target.dataset.rk, d = e.target.dataset.d; if (!k) return;
  const log = loadLog(); log[d] = log[d] || {}; log[d][k] = e.target.checked;
  saveLog(log); stampDay(d); renderRamTable(); renderChecks(); renderStats();
});
$("ramKhatam").addEventListener("click", () => {
  const s0 = ramStartMs(); const q = quLoad(); q.days = 30; q.start = isoUTC(Math.max(s0 === null ? 0 : s0, todayMsUTC())); quSave(q); quRender();
  location.hash = "#track"; setTimeout(() => $("quran").scrollIntoView({ block: "start" }), 60);
});
$("ramShare").addEventListener("click", async () => {
  const s0 = ramStartMs(); if (s0 === null || !Object.keys(ramTimes).length) return setStatus("The timetable is not loaded yet. Wait a moment and try again.", true);
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1560;
  const g = c.getContext("2d"), serif = "Fraunces, Georgia, serif", sans = "'DM Sans', system-ui, sans-serif";
  g.fillStyle = "#f4efe6"; g.fillRect(0, 0, 1080, 1560); g.fillStyle = "#1f6b52"; g.fillRect(0, 0, 1080, 14);
  g.fillStyle = "#1d2b24"; g.font = "700 60px " + serif; g.fillText("Ramadan Timetable", 70, 120);
  g.fillStyle = "#5d6b63"; g.font = "400 32px " + sans; g.fillText($("place").textContent, 70, 170);
  g.fillStyle = "#1f6b52"; g.font = "700 30px " + sans; ["Day", "Date", "Sehri ends", "Iftar"].forEach((t, i) => g.fillText(t, [70, 170, 560, 820][i], 250));
  for (let i = 0; i < 30; i++) {
    const ms = s0 + i * DAYMS, tm = ramTimes[isoUTC(ms)] || {}, y = 300 + i * 40;
    if (i % 2 === 0) { g.fillStyle = "#ece6d8"; g.fillRect(50, y - 30, 980, 40); }
    g.fillStyle = "#1d2b24"; g.font = "500 28px " + sans;
    g.fillText(String(i + 1), 70, y); g.fillText(new Date(ms).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }), 170, y);
    g.fillText(ft(tm.f), 560, y); g.fillText(ft(tm.m), 820, y);
  }
  g.fillStyle = "#5d6b63"; g.font = "400 26px " + sans; g.fillText("Dates can change by a day with moon sighting. shahbazlakhani.github.io/Prayer-Times-and-Qibla", 70, 1530);
  const blob = await new Promise(r => c.toBlob(r, "image/png")), file = new File([blob], "ramadan-timetable.png", { type: "image/png" });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: "Ramadan timetable" }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  download("ramadan-timetable.png", blob, "image/png");
});

// ===== Daily: ayah (alquran.cloud API), dua, tasbeeh =====
const dayNum = () => { const [Y, M, D] = dayKey().split("-").map(Number); return Math.floor((Date.UTC(Y, M - 1, D) - Date.UTC(Y, 0, 0)) / DAYMS); };
let dailyMode = "ayah"; const dailyOff = { ayah: 0, dua: 0, tasbeeh: 0 };
function ayahPool() {
  const ids = seasonIds();
  if (ids.includes("ramadan")) return CT.ayahRamadan;
  if (ids.includes("jumuah")) return CT.ayahFriday;
  return CT.ayahRefs;
}
async function loadAyah(ref) {
  const key = "pq-ayah-" + ref;
  try { const c = localStorage.getItem(key); if (c) return JSON.parse(c); } catch (e) {}
  const j = await (await fetch("https://api.alquran.cloud/v1/ayah/" + ref + "/editions/quran-uthmani,en.sahih")).json();
  if (j.code !== 200) throw new Error("bad response");
  const ar = j.data.find(x => x.edition.identifier === "quran-uthmani"), en = j.data.find(x => x.edition.identifier === "en.sahih");
  const v = { ar: ar.text, en: en.text, name: ar.surah.englishName + " " + ar.surah.number + ":" + ar.numberInSurah };
  try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {}
  return v;
}
function setTasTarget(n) {
  tasOpt(n); const t = tasLoad(); t.target = n; t.n = 0; tasSave(t); tasDraw();
  location.hash = "#track"; setTimeout(() => $("tasbeeh").scrollIntoView({ block: "start" }), 60);
}
function dailyBlock(ar, en, src, what, extra) {
  return '<p class="duaar" lang="ar" dir="rtl">' + ar + "</p><p>" + en + '</p><p class="muted small-note">' + src + "</p>" + (extra || "") + reportLink(what);
}
function renderDaily() {
  const body = $("dailyBody"), off = dailyOff[dailyMode]; body.dataset.ref = "";
  if (!CONTENT_OK) { body.innerHTML = '<p class="muted">The content file (content.js) is missing on this site. Please upload it.</p>'; return; }
  document.querySelectorAll(".segd button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.m === dailyMode)));
  const fromApi = (ref, label, what) => {
    body.dataset.ref = label + ref; body.innerHTML = '<p class="muted">Loading from the Quran API…</p>';
    loadAyah(ref).then(v => { if (body.dataset.ref === label + ref) body.innerHTML = dailyBlock(v.ar, v.en, "Quran " + v.name + " (Sahih International)", what + " Quran " + v.name); })
      .catch(() => { if (body.dataset.ref === label + ref) body.innerHTML = '<p class="muted">This could not be loaded. Check your internet and press Next.</p>'; });
  };
  if (dailyMode === "dua") {
    const d = CT.duas[(dayNum() + off) % CT.duas.length];
    if (d.q) fromApi(d.q, "d", "Dua:"); else body.innerHTML = dailyBlock(d.ar, d.en, d.src, "Dua: " + d.src);
  } else if (dailyMode === "tasbeeh") {
    const t = CT.tasbeeh[(dayNum() + off) % CT.tasbeeh.length];
    body.innerHTML = dailyBlock(t.ar, t.en, "Suggested count: " + t.n + ". " + t.src, "Tasbeeh: " + t.en, '<button type="button" class="small" data-use="' + t.n + '">Use in counter (' + t.n + ")</button>");
  } else {
    const pool = ayahPool(); fromApi(pool[(dayNum() + off) % pool.length], "a", "Ayah:");
  }
}
document.querySelectorAll(".segd button").forEach(b => b.addEventListener("click", () => { dailyMode = b.dataset.m; renderDaily(); }));
$("duaNext").addEventListener("click", () => { dailyOff[dailyMode]++; renderDaily(); });
$("dailyBody").addEventListener("click", e => { const n = e.target.dataset.use; if (n) setTasTarget(Number(n)); });
renderSeasons(); renderDaily();

// ===== v5: one-tap ticks in the prayer list =====
const humanLeft = sec => { const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return h ? h + "h " + m + "m" : m ? m + "m" : "under 1m"; };
function paintRows(now) {
  if (!state.times || !$("list").children.length) return;
  const day = loadLog()[dayKey()] || {}; let done = 0;
  FARD.forEach(n => {
    const b = document.querySelector('[data-tick="' + n + '"]'); if (!b) return;
    const passed = toSec(state.times[n]) <= now, isDone = !!day[n]; if (isDone) done++;
    b.classList.toggle("done", isDone); b.classList.toggle("miss", passed && !isDone);
    b.setAttribute("aria-pressed", String(isDone)); b.disabled = !passed && !isDone;
    const sub = $("sub-" + n);
    const t = isDone ? "" : passed ? "Tap the circle after you pray" : (lastNext && lastNext.n === n) ? "Next, in " + humanLeft(Math.max(0, lastNext.at - now)) : "";
    if (sub && sub.textContent !== t) sub.textContent = t;
  });
  $("todayCount").textContent = done + " of 5";
  [...$("todayDots").children].forEach((d, i) => d.classList.toggle("on", i < done));
}
$("list").addEventListener("click", e => {
  const b = e.target.closest(".tick"); if (!b || b.disabled) return;
  const n = b.dataset.tick, log = loadLog(), k = dayKey();
  log[k] = log[k] || {}; log[k][n] = !log[k][n];
  saveLog(log); stampDay(k); renderChecks(); renderStats(); renderAsk();
  const nb = document.querySelector('[data-tick="' + n + '"]');
  if (nb) { nb.classList.remove("pop"); void nb.offsetWidth; nb.classList.add("pop"); }
  try { navigator.vibrate && navigator.vibrate(12); } catch (err) {}
});
if (window.matchMedia("(min-width:860px)").matches) document.querySelectorAll("details.fold").forEach(d => { d.open = true; });

// ===== v5: first-run welcome =====
function firstRun() { try { return !localStorage.getItem("pq-welcome") && !saved().mode; } catch (e) { return false; } }
function wShow(n) {
  wStep = n;
  document.querySelectorAll("#welcome .wstep").forEach(x => { x.hidden = Number(x.dataset.w) !== n; });
  [...document.querySelectorAll("#welcome .wdots i")].forEach((d, i) => d.classList.toggle("on", i === n - 1));
}
function showWelcome() { const d = $("welcome"); wShow(1); if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
function wFinish() {
  try { localStorage.setItem("pq-welcome", "1"); } catch (e) {}
  if (!wLocAsked) { wLocAsked = true; autoLocate(); }
  const d = $("welcome"); if (d.close) d.close(); else d.removeAttribute("open");
}
$("wLoc").addEventListener("click", () => { wLocAsked = true; autoLocate(); wShow(2); });
$("wCity").addEventListener("click", () => { wLocAsked = true; showFinder(true); wShow(2); });
$("wNext2").addEventListener("click", () => {
  const v = $("wFiqh").value;
  if (v !== "auto") { $("fiqh").value = v; savePq({ manual: true, f: v }); if (state.times) refresh(); }
  wShow(3);
});
$("wInstall").addEventListener("click", () => { installClick(); });
$("wDone").addEventListener("click", wFinish);
$("welcome").addEventListener("close", () => { try { localStorage.setItem("pq-welcome", "1"); } catch (e) {} if (!wLocAsked) { wLocAsked = true; autoLocate(); } });

if (!CONTENT_OK) setStatus("content.js is missing on this site, so duas, ayat and events are off. Please upload it.", true);
