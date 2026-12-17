// Sends website enquiries to the Bimayantra CRM as new leads.
//
// Bimayantra → Campaigns → Website form → "The vector Graphics" gives a Webhook URL and a secret.
// Put them in this server's environment (never in the website's frontend code):
//   BIMAYANTRA_WEBHOOK_URL=https://bimayantra-backend.duckdns.org/v1/hooks/website
//   BIMAYANTRA_WEBHOOK_KEY=skyup_website_...
//
// Bimayantra picks the lead's name, mobile and email from these field names:
//   firstname / lastname (or name), phone, email. Every other field is kept with the lead as a form answer.
// A lead needs a valid Indian mobile number; without one Bimayantra records the submission as SKIPPED.
//
// This never throws: if Bimayantra is down or not configured, the enquiry is still saved here in MongoDB.

const TIMEOUT_MS = 8000;

async function forwardToBimayantra(fields, { formName, submissionId } = {}) {
  const url = process.env.BIMAYANTRA_WEBHOOK_URL;
  const key = process.env.BIMAYANTRA_WEBHOOK_KEY;
  if (!url || !key) {
    console.warn("[bimayantra] BIMAYANTRA_WEBHOOK_URL or BIMAYANTRA_WEBHOOK_KEY not set — lead not forwarded");
    return { ok: false, skipped: true };
  }

  // Flat string values only (Bimayantra ignores arrays and objects).
  const body = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined || v === null || v === "") continue;
    body[k] = Array.isArray(v) ? v.join(", ") : String(v);
  }
  body.formName = formName || "Website form";
  // Our MongoDB id: if this same enquiry is ever sent twice, Bimayantra keeps one.
  if (submissionId) body.submissionId = String(submissionId);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Bimayantra-Key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await res.text();
    if (!res.ok) {
      console.error(`[bimayantra] ${res.status} for ${body.formName} ${body.submissionId || ""}: ${text.slice(0, 300)}`);
      return { ok: false, status: res.status };
    }
    console.log(`[bimayantra] sent ${body.formName} ${body.submissionId || ""}: ${text.slice(0, 200)}`);
    return { ok: true };
  } catch (err) {
    console.error(`[bimayantra] could not reach Bimayantra for ${body.formName}: ${err.message}`);
    return { ok: false, error: err.message };
  }
}

module.exports = { forwardToBimayantra };