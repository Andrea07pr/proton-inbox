// proton-inbox parcels - tracking extraction from subject/snippet only (Diamond Karen 2026-12-25)
// No bodies, no codes. Pure regex over headers/snippets.
export function extractTracking(mail) {
  const text = String(mail.subject || "") + "\n" + String(mail.snippet || "");
  const out = [];
  const push = (carrier, code) => {
    code = String(code).replace(/[.,;:!?)\]]+$/, "");
    if (code.length < 8) return;
    if (!out.some((o) => o.code === code)) out.push({ carrier, code });
  };
  let m;
  const ups = /\b(1Z[0-9A-Z]{16})\b/gi;
  while ((m = ups.exec(text))) push("UPS", m[1].toUpperCase());
  const fedex = /\b(\d{12}|\d{15}|\d{20})\b/g;
  const hasFedex = /fedex/i.test(text);
  while ((m = fedex.exec(text))) if (hasFedex) push("FedEx", m[1]);
  const dhl = /\b(\d{10,11}|JJD\d{10,}\w*)\b/g;
  const hasDhl = /dhl/i.test(text);
  while ((m = dhl.exec(text))) if (hasDhl) push("DHL", m[1].toUpperCase());
  const poste = /\b([A-Z]{2}\d{9}[A-Z]{2})\b/g; // UPU S10: Poste, BRT, GLS
  while ((m = poste.exec(text.toUpperCase()))) push("Poste/S10", m[1]);
  // Generic: keyword tracking/spedizione/pacco + nearby code
  const kw = /(tracking|spedizione|pacco|parcel|ordine).*?([A-Z0-9]{10,30})/gi;
  while ((m = kw.exec(text))) {
    const code = m[2].toUpperCase();
    if (/^(THE|AND|FOR|CON|CONSEGNA|SPEDIZIONE|TRACKING)$/.test(code)) continue;
    if (/[A-Z]/.test(code) && /\d/.test(code)) push("generic", code);
  }
  return out;
}

export function parcelsFromMails(mails) {
  const out = [];
  for (const m of mails || []) {
    for (const t of extractTracking(m)) out.push({ id: m.id, date: m.date, from: m.from, ...t });
  }
  return out;
}
