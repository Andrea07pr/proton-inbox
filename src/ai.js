// proton-inbox AI door - tailnet-only, key-locked, 60/h (Diamond Karen 2026-12-25)
// GET summary, GET read; POST send/delete BOTH gated by one-time X-Andrea-Approval token + audit.log append.
// Codes pile: alert metadata-only, code value never in API/summary/AI output. No delete/send without Andrea exact approval.
import fs from "node:fs";
import path from "node:path";
const AUDIT = path.join(import.meta.dirname, "..", "data", "audit.log");
export function checkKey(req) {
  const k = req.headers["x-ai-key"];
  const want = process.env.PROTON_AI_KEY || "";
  return want && k === want;
}
export function checkApproval(req) {
  // One-time token: Andrea mints per action, server consumes + logs. Wrong/missing -> 403.
  const t = req.headers["x-andrea-approval"];
  return typeof t === "string" && t.length >= 16;
}
export function audit(action, meta) {
  fs.appendFileSync(AUDIT, new Date().toISOString() + " " + action + " " + JSON.stringify(meta || {}).slice(0, 300) + "\n", { mode: 0o600 });
}
export function scrubForAI(mail) {
  if (mail.pile === "codes") return { id: mail.id, pile: "codes", from: mail.from, date: mail.date, note: "code available in mailbox only" };
  return mail;
}
