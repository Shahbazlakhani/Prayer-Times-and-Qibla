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
const setStatus = (msg, err) => { $("status").textContent = msg; $("status").style.color = err ? "#ff8a80" : ""; };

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
    $("dates").textContent = d.date.readable + "  |  " + h.day + " " + h.month.en + " " + h.year + " AH  |  " + (label || "") ;
    setStatus("");
    renderList(); drawCompass(); renderChecks(); renderStats(); renderEvents(); tick();
  } catch (e) {
    setStatus("Could not load times. Check the city and country spelling, then try again.", true);
  }
}

function params() {
  return "method=" + $("method").value + "&school=" + $("school").value;
}
function byCity() {
  const city = $("city").value.trim(), country = $("country").value.trim();
  try { localStorage.setItem("pq", JSON.stringify({ city, country, m: $("method").value, s: $("school").value })); } catch (e) {}
  load("https://api.aladhan.com/v1/timingsByCity?city=" + encodeURIComponent(city) + "&country=" + encodeURIComponent(country) + "&" + params(), city + ", " + country);
}

function renderList() {
  $("list").innerHTML = PRAYERS.map(([n, ar]) =>
    '<li id="row-' + n + '" class="' + (n === "Sunrise" ? "sun" : "") + '"><span class="en">' + n + '</span><span class="arn">' + ar + '</span><span class="t">' + fmtTime(state.times[n]) + "</span></li>").join("");
}

function tick() {
  if (lastDay && dayKey() !== lastDay) { trackDay = null; renderChecks(); renderStats(); renderEvents(); }
  if (!state.times) return;
  const now = nowSec(state.tz);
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
    s += '<line x1="' + (120 + r1 * Math.sin(a)) + '" y1="' + (124 - r1 * Math.cos(a)) + '" x2="' + (120 + r2 * Math.sin(a)) + '" y2="' + (124 - r2 * Math.cos(a)) + '" stroke="#9aa2d6" stroke-width="' + (long ? 2 : 1) + '"/>';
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
$("method").addEventListener("change", byCity);
$("school").addEventListener("change", byCity);
$("geo").addEventListener("click", () => {
  if (!navigator.geolocation) return setStatus("Location is not supported in this browser.", true);
  setStatus("Finding your location…");
  navigator.geolocation.getCurrentPosition(
    p => load("https://api.aladhan.com/v1/timings?latitude=" + p.coords.latitude + "&longitude=" + p.coords.longitude + "&" + params(), "Your location"),
    () => setStatus("Location blocked. Allow it in the browser, or type your city.", true));
});
$("fmt").addEventListener("click", () => {
  state.hour12 = !state.hour12;
  $("fmt").textContent = state.hour12 ? "Switch to 24-hour clock" : "Switch to 12-hour clock";
  if (state.times) { renderList(); tick(); }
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
  $("checks").innerHTML = FARD.map(n => '<label class="chk"><input type="checkbox" data-p="' + n + '"' + (t[n] ? " checked" : "") + "><span>" + n + "</span></label>").join("");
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
  saveLog(log); renderStats();
});
$("dlCsv").addEventListener("click", () => {
  const rows = sortedDays().map(([k, d]) => [k].concat(FARD.map(n => d[n] ? "Yes" : "No"), FARD.filter(n => d[n]).length).join(","));
  download("prayer-log.csv", ["Date," + FARD.join(",") + ",Total"].concat(rows).join("\n"), "text/csv");
});
$("dlTxt").addEventListener("click", () => {
  const rows = sortedDays().map(([k, d]) => k + "  " + FARD.map(n => n + (d[n] ? " [x]" : " [ ]")).join("  ") + "  (" + FARD.filter(n => d[n]).length + "/5)");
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
  let total = 0, full = 0, run = 0, best = 0;
  const rows = days.map(k => {
    const d = log[k] || {}, c = FARD.filter(n => d[n]).length;
    FARD.forEach(n => { if (d[n]) per[n]++; });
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
    (per[weakest] < days.length ? "<li>Most missed: <strong>" + weakest + " (" + per[weakest] + " of " + days.length + " prayed)</strong></li>" : "") + "</ul>" +
    "<p>" + FARD.map(n => n + " " + per[n] + "/" + days.length).join("  |  ") + "</p>" +
    '<div class="tablewrap"><table><thead><tr><th>Date</th>' + FARD.map(n => "<th>" + n[0] + "</th>").join("") + "<th>Total</th></tr></thead><tbody>" + rows + "</tbody></table></div>";
}
$("repMonth").addEventListener("change", renderReport);
$("printRep").addEventListener("click", () => window.print());
$("trackDate").addEventListener("change", e => { trackDay = e.target.value || null; renderChecks(); });

try {
  const s = JSON.parse(localStorage.getItem("pq") || "null");
  if (s) { $("city").value = s.city; $("country").value = s.country; $("method").value = s.m; $("school").value = s.s; }
} catch (e) {}
renderChecks(); renderStats();
byCity();
setInterval(tick, 1000);

// Install as an app (PWA)
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
let installEvt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; $("install").hidden = false; });
$("install").addEventListener("click", async () => {
  if (!installEvt) return;
  installEvt.prompt(); await installEvt.userChoice; installEvt = null; $("install").hidden = true;
});
window.addEventListener("appinstalled", () => { $("install").hidden = true; });
const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone) $("iosHint").hidden = false;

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

if (window.matchMedia("(max-width:859px)").matches) $("finder").open = false;
