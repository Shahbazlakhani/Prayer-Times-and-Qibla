/* Support footer: copy this one file into any project and add
   <script src="support.js"></script> before </body>.
   Put YOUR WhatsApp number below: country code first, digits only
   (no + sign, no spaces). Example for Pakistan: "923001234567" */
const SUPPORT_WHATSAPP = "923322836022";
const SUPPORT_MESSAGE = "Assalamu alaikum, I would like to support your Prayer Times app. Please share the details.";
(function () {
  const css = ".support{max-width:1000px;margin:40px auto 0;padding:20px 14px;border-top:1px solid rgba(127,127,127,.35);text-align:center;font:inherit}" +
    ".support p{margin:0 0 12px;opacity:.85}" +
    ".support a.wa{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 20px;border-radius:10px;border:1px solid currentColor;color:inherit;text-decoration:none;font-weight:700}" +
    ".support small{display:block;margin-top:12px;opacity:.75}.support .cp{font:inherit;cursor:pointer;min-height:36px;padding:2px 12px;margin-left:6px;border-radius:8px;border:1px solid currentColor;background:transparent;color:inherit}@media print{.support{display:none}}";
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  const f = document.createElement("footer"); f.className = "support";
  f.innerHTML = "<p>This app is free. If it helps you, you can support its upkeep.</p>" +
    '<a class="wa" target="_blank" rel="noopener" href="https://wa.me/' + SUPPORT_WHATSAPP + "?text=" + encodeURIComponent(SUPPORT_MESSAGE) + '">Support us on WhatsApp</a>' +
    "<small>Tap to message me. I will send my account details in the chat. Please confirm the account name before you send anything.</small>" +
    '<small>If the button does not open WhatsApp, save this number and message me directly: <strong>+' + SUPPORT_WHATSAPP + '</strong> <button type="button" class="cp">Copy</button></small>';
  document.body.appendChild(f);
  f.querySelector(".cp").addEventListener("click", async e => {
    try { await navigator.clipboard.writeText("+" + SUPPORT_WHATSAPP); e.target.textContent = "Copied"; } catch (err) { e.target.textContent = "Copy manually"; }
    setTimeout(() => { e.target.textContent = "Copy"; }, 1800);
  });
})();
