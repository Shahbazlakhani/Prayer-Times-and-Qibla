const $ = id => document.getElementById(id);
const PRAYERS = [["Fajr","الفجر"],["Sunrise","الشروق"],["Dhuhr","الظهر"],["Asr","العصر"],["Maghrib","المغرب"],["Isha","العشاء"]];
const KAABA = { lat: 21.4225, lng: 39.8262 };
const state = { times: null, tz: null, qibla: 0, heading: null, hour12: false };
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
  alertCheck(now); ramTick(now);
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
  renderReport(); renderDash();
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
$("dlCsv").addEventListener("click", () => {
  const rows = sortedDays().map(([k, d]) => [k].concat(FARD.map(n => d[n] ? "Yes" : "No"), FARD.filter(n => d[n]).length, d.Fast ? "Yes" : "No").join(","));
  download("prayer-log.csv", ["Date," + FARD.join(",") + ",Total,Fasting"].concat(rows).join("\n"), "text/csv");
});
$("dlTxt").addEventListener("click", () => {
  const rows = sortedDays().map(([k, d]) => k + "  " + FARD.map(n => n + (d[n] ? " [x]" : " [ ]")).join("  ") + "  (" + FARD.filter(n => d[n]).length + "/5)" + (d.Fast ? "  Fasted" : ""));
  download("prayer-log.txt", "Prayer log\n==========\n" + (rows.join("\n") || "No entries yet."), "text/plain");
});

function renderDash() {
  const log = loadLog(), keys = [];
  for (let i = 29; i >= 0; i--) keys.push(dayKey(-i));
  const first = Object.keys(log).sort()[0] || "9999";
  const days = Math.max(keys.filter(k => k >= first).length, 1);
  const per = {}; FARD.forEach(n => per[n] = 0);
  let total = 0, best = 0, run = 0, streak = 0;
  keys.forEach(k => FARD.forEach(n => { if ((log[k] || {})[n]) { per[n]++; total++; } }));
  for (let i = 364; i >= 0; i--) { const d = log[dayKey(-i)] || {}; if (FARD.every(n => d[n])) { run++; best = Math.max(best, run); } else run = 0; }
  for (let i = 0; i < 366; i++) { const d = log[dayKey(-i)] || {}; if (FARD.every(n => d[n])) streak++; else if (i > 0) break; }
  const today = FARD.filter(n => (log[dayKey()] || {})[n]).length;
  const stat = (v, l) => '<div class="stat"><strong>' + v + "</strong><span>" + l + "</span></div>";
  $("dashBody").innerHTML =
    '<div class="statrow">' + stat(today + "/5", "Today") + stat(streak, "Day streak") + stat(Math.round(total / (days * 5) * 100) + "%", "Last 30 days") + stat(best, "Best streak") + "</div>" +
    '<div class="heat">' + FARD.map(n => '<span class="hl">' + n[0] + "</span>" + keys.map(k => '<span class="hc' + ((log[k] || {})[n] ? " on" : "") + '" title="' + k + " " + n + '"></span>').join("")).join("") + "</div>" +
    '<p class="muted small-note">Each row is a prayer (F, D, A, M, I) and each column is a day. Oldest day is on the left, today on the right.</p>' +
    '<div class="bars">' + FARD.map(n => '<div class="bar"><span>' + n + '</span><div><i style="width:' + Math.round(per[n] / days * 100) + '%"></i></div><span>' + per[n] + "/" + days + "</span></div>").join("") + "</div>";
}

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

// Install as an app (PWA): shows a card with an install button (Android) or steps (iPhone)
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
let installEvt = null;
const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
const installDismissed = () => { try { return localStorage.getItem("pq-install-no") === "1"; } catch (e) { return false; } };
function showInstall() {
  if (standalone || installDismissed()) return;
  if (installEvt) {
    $("installText").textContent = "Install this app on your phone for quick access, full screen and offline use.";
    $("install").hidden = false; $("installCard").hidden = false;
  } else if (isIos) {
    $("installText").textContent = "To add this app to your home screen, tap the Share button, then Add to Home Screen.";
    $("install").hidden = true; $("installCard").hidden = false;
  }
}
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; showInstall(); });
window.addEventListener("appinstalled", () => { $("installCard").hidden = true; });
$("install").addEventListener("click", async () => {
  if (!installEvt) return;
  installEvt.prompt(); await installEvt.userChoice; installEvt = null; $("installCard").hidden = true;
});
$("installNo").addEventListener("click", () => { $("installCard").hidden = true; try { localStorage.setItem("pq-install-no", "1"); } catch (e) {} });
showInstall();

// Menu: Home / My Dashboard
function showView() {
  const v = location.hash === "#dashboard" ? "dashboard" : "home";
  $("view-home").hidden = v !== "home";
  $("view-dashboard").hidden = v !== "dashboard";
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
const QUEUE = FARD.concat("Witr"), QKEY = "pq-qaza";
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
