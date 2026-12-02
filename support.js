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
    ".support small{display:block;margin-top:12px;opacity:.7}@media print{.support{display:none}}";
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  const f = document.createElement("footer"); f.className = "support";
  f.innerHTML = "<p>This app is free. If it helps you, you can support its upkeep.</p>" +
    '<a class="wa" target="_blank" rel="noopener" href="https://wa.me/' + SUPPORT_WHATSAPP + "?text=" + encodeURIComponent(SUPPORT_MESSAGE) + '">Support us on WhatsApp</a>' +
    "<small>Tap to message me. I will send my account details in the chat. Please confirm the account name before you send anything.</small>";
  document.body.appendChild(f);
})();
