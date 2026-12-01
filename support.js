/* Support footer: copy this one file into any project and add
   <script src="support.js"></script> before </body>.
   Fill in YOUR details below. */
const SUPPORT_ACCOUNTS = [
  { name: "Easypaisa", title: "YOUR FULL NAME", number: "03XX-XXXXXXX" },
  { name: "SadaPay",   title: "YOUR FULL NAME", number: "03XX-XXXXXXX" }
  // { name: "Raast ID", title: "YOUR FULL NAME", number: "03XX-XXXXXXX" }
];
(function () {
  const css = ".support{max-width:1000px;margin:40px auto 0;padding:20px 14px;border-top:1px solid rgba(127,127,127,.35);text-align:center;font:inherit}" +
    ".support p{margin:0 0 12px;opacity:.85}.support button{font:inherit;cursor:pointer;min-height:44px;padding:8px 18px;border-radius:8px;border:1px solid currentColor;background:transparent;color:inherit}" +
    ".support ul{list-style:none;margin:16px auto 0;padding:0;max-width:420px;text-align:left}" +
    ".support li{display:flex;align-items:center;gap:10px;justify-content:space-between;padding:10px 12px;margin-top:8px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:rgba(127,127,127,.1)}" +
    ".support small{display:block;opacity:.75}@media print{.support{display:none}}";
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  const f = document.createElement("footer"); f.className = "support";
  f.innerHTML = "<p>This project is free. If it helps you, you can support its upkeep.</p>" +
    '<button type="button" aria-expanded="false">Support us</button><ul hidden>' +
    SUPPORT_ACCOUNTS.map(a => "<li><span><strong>" + a.name + "</strong><small>" + a.title + "</small>" + a.number + '</span><button type="button" data-n="' + a.number + '">Copy number</button></li>').join("") + "</ul>";
  document.body.appendChild(f);
  const toggle = f.querySelector("button"), list = f.querySelector("ul");
  toggle.addEventListener("click", () => { list.hidden = !list.hidden; toggle.setAttribute("aria-expanded", String(!list.hidden)); });
  list.addEventListener("click", async e => {
    const n = e.target.dataset.n; if (!n) return;
    try { await navigator.clipboard.writeText(n); e.target.textContent = "Copied"; }
    catch (err) { e.target.textContent = "Copy manually"; }
    setTimeout(() => { e.target.textContent = "Copy number"; }, 1800);
  });
})();
