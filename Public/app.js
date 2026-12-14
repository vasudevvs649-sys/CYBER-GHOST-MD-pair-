const $ = id => document.getElementById(id);
const say = (t, err = false) => { $("msg").textContent = t; $("msg").className = "msg" + (err ? " err" : ""); };
const show = (id, on) => $(id).classList.toggle("hidden", !on);

let timer = null;
$("form").onsubmit = async e => {
  e.preventDefault();
  const phone = $("phone").value.replace(/\D/g, "");
  if (!/^\d{8,15}$/.test(phone)) return say("Enter the number with country code, digits only.", true);
  $("go").disabled = true; show("codeBox", false); show("sessionBox", false);
  say("Requesting code…");
  try {
    const r = await fetch("/api/pair", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    poll(j.id);
  } catch (err) { say(err.message, true); $("go").disabled = false; }
};

function poll(id) {
  clearInterval(timer);
  const began = Date.now();
  let shown = false;
  timer = setInterval(async () => {
    try {
      const r = await fetch("/api/status?id=" + encodeURIComponent(id), { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      if (j.code && !shown) {
        shown = true;
        $("code").textContent = j.code.length === 8 ? j.code.slice(0, 4) + "-" + j.code.slice(4) : j.code;
        show("codeBox", true);
        say("Enter this code in WhatsApp within 2 minutes.");
      }
      if (j.status === "done") {
        clearInterval(timer);
        $("sid").value = j.session;
        show("sessionBox", true);
        say("Paired.", false);
        $("go").disabled = false;
      } else if (j.status === "error") throw new Error(j.error);
      else if (Date.now() - began > 5 * 60 * 1000) throw new Error("Timed out. Try again.");
    } catch (err) { clearInterval(timer); say(err.message, true); $("go").disabled = false; }
  }, 1500);
}

$("copySid").onclick = async () => {
  try { await navigator.clipboard.writeText($("sid").value); say("Copied."); }
  catch { $("sid").select(); document.execCommand("copy"); say("Copied."); }
};

// Decodes an RFKMD~ ID in the browser and shows which number it is linked to.
$("checkBtn").onclick = () => {
  const out = $("checkOut");
  out.className = "note";
  let id = $("check").value.trim().replace(/^["']|["']$/g, "");
  if (!id.startsWith("RFKMD~")) { out.className = "note err"; return out.textContent = "Must start with RFKMD~"; }
  try {
    const creds = JSON.parse(atob(id.slice(6)));
    const missing = ["noiseKey", "signedIdentityKey", "signedPreKey", "registrationId", "advSecretKey"].filter(k => creds[k] == null);
    if (missing.length) { out.className = "note err"; return out.textContent = "Incomplete, missing: " + missing.join(", "); }
    if (!creds.me?.id) { out.className = "note err"; return out.textContent = "Not linked to WhatsApp yet."; }
    out.className = "note ok";
    out.textContent = "Valid. Linked number: +" + creds.me.id.split(/[:@]/)[0];
  } catch { out.className = "note err"; out.textContent = "Cut off or damaged. Copy the whole ID again."; }
};
