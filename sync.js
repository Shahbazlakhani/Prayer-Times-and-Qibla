// Login and cloud sync with Firebase (Authentication + Firestore).
// Stays hidden until firebase-config.js has your real values.
import { FIREBASE_CONFIG } from "./firebase-config.js";
import { mergeAll } from "./merge.js";

const $ = id => document.getElementById(id);
if (!/YOUR_/.test(JSON.stringify(FIREBASE_CONFIG))) start().catch(() => {});

async function start() {
  const B = "https://www.gstatic.com/firebasejs/10.12.2/";
  const [{ initializeApp }, A, F] = await Promise.all([import(B + "firebase-app.js"), import(B + "firebase-auth.js"), import(B + "firebase-firestore.js")]);
  const app = initializeApp(FIREBASE_CONFIG), auth = A.getAuth(app), db = F.getFirestore(app);
  $("account").hidden = false;

  let user = null, timer = null, busy = false, last = 0;
  const msg = (t, err) => { $("accMsg").textContent = t; $("accMsg").classList.toggle("err", !!err); };
  const friendly = e => ({
    "auth/invalid-credential": "Wrong email or password.",
    "auth/invalid-email": "That email address is not valid.",
    "auth/email-already-in-use": "An account with this email already exists. Try signing in.",
    "auth/weak-password": "Use a password with at least 6 characters.",
    "auth/popup-closed-by-user": "The sign-in window was closed.",
    "auth/popup-blocked": "The sign-in window was blocked. Use email and password instead.",
    "auth/unauthorized-domain": "This site address is not added in Firebase (Authentication, Settings, Authorized domains).",
    "auth/network-request-failed": "No internet connection.",
    "permission-denied": "Permission denied. Check the Firestore rules."
  }[e.code] || e.code || "Something went wrong.");
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || "{}"); } catch (e) { return {}; } };
  const local = () => ({ track: read("pq-track"), trackTs: read("pq-track-ts"), qaza: read("pq-qaza"), qazaTs: Number(localStorage.getItem("pq-qaza-ts")) || 0 });
  const ref = () => F.doc(db, "users", user.uid);

  async function syncNow() {
    if (!user || busy) return;
    busy = true; msg("Syncing…");
    try {
      const snap = await F.getDoc(ref()), d = snap.exists() ? snap.data() : null;
      const R = d ? { track: JSON.parse(d.trackJson || "{}"), trackTs: JSON.parse(d.trackTs || "{}"), qaza: JSON.parse(d.qazaJson || "{}"), qazaTs: d.qazaTs || 0 } : null;
      const m = mergeAll(local(), R);
      localStorage.setItem("pq-track", JSON.stringify(m.track));
      localStorage.setItem("pq-track-ts", JSON.stringify(m.trackTs));
      localStorage.setItem("pq-qaza", JSON.stringify(m.qaza));
      localStorage.setItem("pq-qaza-ts", String(m.qazaTs));
      await F.setDoc(ref(), { trackJson: JSON.stringify(m.track), trackTs: JSON.stringify(m.trackTs), qazaJson: JSON.stringify(m.qaza), qazaTs: m.qazaTs, updated: Date.now() });
      window.dispatchEvent(new Event("pq-synced"));
      last = Date.now(); msg("Synced at " + new Date().toLocaleTimeString());
    } catch (e) {
      msg(navigator.onLine ? "Could not sync. " + friendly(e) : "You are offline. Your changes will sync when you are back online.", true);
    }
    busy = false;
  }

  window.addEventListener("pq-changed", () => { clearTimeout(timer); timer = setTimeout(syncNow, 3000); });
  window.addEventListener("online", syncNow);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && user && Date.now() - last > 60000) syncNow(); });

  A.onAuthStateChanged(auth, u => {
    user = u;
    $("accOut").hidden = !!u; $("accIn").hidden = !u;
    if (!u) return msg("");
    $("accName").textContent = u.email || u.displayName || "your account";
    const lastUid = localStorage.getItem("pq-sync-uid");
    if (lastUid && lastUid !== u.uid && Object.keys(read("pq-track")).length &&
        !confirm("This device has data saved from another account. Add it to this account? Press Cancel to remove it from this device.")) {
      ["pq-track", "pq-track-ts", "pq-qaza", "pq-qaza-ts"].forEach(k => localStorage.removeItem(k));
      window.dispatchEvent(new Event("pq-synced"));
    }
    localStorage.setItem("pq-sync-uid", u.uid);
    syncNow();
  });

  const run = fn => async () => { try { await fn(); } catch (e) { msg(friendly(e), true); } };
  $("gSign").onclick = run(() => A.signInWithPopup(auth, new A.GoogleAuthProvider()));
  $("emailForm").addEventListener("submit", e => { e.preventDefault(); run(() => A.signInWithEmailAndPassword(auth, $("accEmail").value.trim(), $("accPass").value))(); });
  $("accCreate").onclick = run(() => { if (!$("emailForm").reportValidity()) return; return A.createUserWithEmailAndPassword(auth, $("accEmail").value.trim(), $("accPass").value); });
  $("accReset").onclick = run(async () => {
    const em = $("accEmail").value.trim();
    if (!em) return msg("Type your email first.", true);
    await A.sendPasswordResetEmail(auth, em); msg("Password reset email sent. Check your inbox.");
  });
  $("syncNow").onclick = syncNow;
  $("signOut").onclick = () => A.signOut(auth);
  $("delCloud").onclick = run(async () => {
    if (!user || !confirm("Delete your data from the cloud? The data on this device stays.")) return;
    await F.deleteDoc(ref()); msg("Cloud data deleted.");
  });
}
