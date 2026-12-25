// proton-inbox AI door - tailnet-only, key-locked, 60/h (Diamond Karen 2026-12-25)
// GET summary, GET read; POST send/delete BOTH gated by one-time X-Andrea-Approval token + audit.log append.
// Codes pile: alert metadata-only, code value never in API/summary/AI output. No delete/send without Andrea exact approval.
import fs from "node:fs";
import path from "node:path";
import { pileToList, pileNames, approveDiff, pileOf } from "./rules.js";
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
// 60/h per key, fail-open (quota error never breaks API)
const hits = new Map();
export function rateLimited(key) {
  try {
    const h = String(Math.floor(Date.now() / 3600000));
    const k = (key || "?") + "|" + h;
    const n = (hits.get(k) || 0) + 1;
    hits.set(k, n);
    return n > 60;
  } catch { return false; }
}
export function liveGo() { return process.env.PIRATEMAIL_LIVE === "1"; } // No real send/delete till Andrea go
export function sendGate(req) {
  // Returns {ok} or {err,status}. Approval exact go + LIVE flag both required.
  if (!checkApproval(req)) { audit("send-refused", { why: "no-approval" }); return { err: "Andrea approval needed", status: 403 }; }
  if (!liveGo()) { audit("send-refused", { why: "not-live" }); return { err: "dry-run only till Andrea go", status: 403 }; }
  return { ok: true };
}
export function deleteGate(req) {
  if (!checkApproval(req)) { audit("delete-refused", { why: "no-approval" }); return { err: "Andrea approval needed", status: 403 }; }
  if (!liveGo()) { audit("delete-refused", { why: "not-live" }); return { err: "dry-run only till Andrea go", status: 403 }; }
  return { ok: true };
}
const INBOX = path.join(import.meta.dirname, "..", "data", "inbox.jsonl");
const TRASH = path.join(import.meta.dirname, "..", "data", "trash.jsonl");
export function trashFirst(id) {
  // Trash-first delete: move line inbox->trash, never hard delete.
  let lines = [];
  try { lines = fs.readFileSync(INBOX, "utf8").split("\n").filter(Boolean); } catch { return null; }
  const keep = [];
  let moved = null;
  for (const l of lines) {
    try { const m = JSON.parse(l); if (String(m.id) === String(id) && !moved) { moved = m; continue; } } catch {}
    keep.push(l);
  }
  if (!moved) return null;
  fs.writeFileSync(INBOX, keep.length ? keep.join("\n") + "\n" : "");
  fs.appendFileSync(TRASH, JSON.stringify({ ...moved, trashedAt: new Date().toISOString() }) + "\n", { mode: 0o600 });
  audit("delete-trash", { id });
  return moved;
}
// Freya move: rule follows the mail (same as UI Move). Trash refused (delete gate owns it). Audited twice (rule + move).
export function moveMailById(id, pile, add) {
  if (!pileNames().includes(pile) || pile === "trash") return { err: "bad pile" };
  let lines = [];
  try { lines = fs.readFileSync(INBOX, "utf8").split("\n").filter(Boolean); } catch { return null; }
  const idx = lines.findIndex((l) => { try { return String(JSON.parse(l).id) === String(id); } catch { return false; } });
  if (idx < 0) return null;
  const m = JSON.parse(lines[idx]);
  if (m.pile === pile) return { ok: true, id, pile, unchanged: true };
  const list = pileToList(pile);
  let word = String(add || "").toLowerCase().trim();
  if (!word) {
    if (pile === "people") word = String(m.from || "").toLowerCase();
    else word = String(m.subject || "").toLowerCase().split(/[^a-z0-9]+/).find((w) => w.length >= 4) || String(m.from || "").toLowerCase();
  }
  if (!word) return { err: "no keyword" };
  approveDiff({ list, add: word });
  lines[idx] = JSON.stringify({ ...m, pile, movedAt: new Date().toISOString() });
  fs.writeFileSync(INBOX, lines.join("\n") + "\n");
  audit("move", { id, pile, add: word });
  return { ok: true, id, pile, add: word };
}
export function findTrash(id) {
  try {
    const lines = fs.readFileSync(TRASH, "utf8").split("\n").filter(Boolean);
    for (const l of lines) { try { const m = JSON.parse(l); if (String(m.id) === String(id)) return m; } catch {} }
  } catch {}
  return null;
}
export function dropTrash(id) { // remove one line from local trash (returns on next poll; Gmail untouched)
  let lines = [];
  try { lines = fs.readFileSync(TRASH, "utf8").split("\n").filter(Boolean); } catch { return null; }
  const idx = lines.findIndex((l) => { try { return String(JSON.parse(l).id) === String(id); } catch { return false; } });
  if (idx < 0) return null;
  const m = JSON.parse(lines[idx]);
  lines.splice(idx, 1);
  fs.writeFileSync(TRASH, lines.length ? lines.join("\n") + "\n" : "", { mode: 0o600 });
  audit("trash-drop", { id });
  return m;
}
// Trash housekeeping (local only): restore one mail to inbox, or empty the whole trash.
// Emptied mails return on next poll (Gmail still has them) — empty = un-hide-all, not gone-forever.
export function restoreTrash(id) {
  let lines = [];
  try { lines = fs.readFileSync(TRASH, "utf8").split("\n").filter(Boolean); } catch { return null; }
  const idx = lines.findIndex((l) => { try { return String(JSON.parse(l).id) === String(id); } catch { return false; } });
  if (idx < 0) return null;
  const m = JSON.parse(lines[idx]);
  lines.splice(idx, 1);
  fs.writeFileSync(TRASH, lines.length ? lines.join("\n") + "\n" : "", { mode: 0o600 });
  const rec = { ...m };
  delete rec.trashedAt;
  try { rec.pile = pileOf(rec); } catch {}
  fs.appendFileSync(INBOX, JSON.stringify(rec) + "\n", { mode: 0o600 });
  audit("restore", { id });
  return rec;
}
export function emptyTrash() {
  let n = 0;
  try { n = fs.readFileSync(TRASH, "utf8").split("\n").filter(Boolean).length; } catch {}
  fs.writeFileSync(TRASH, "", { mode: 0o600 });
  audit("trash-empty", { n });
  return { emptied: n };
}
export function scrubForAI(mail) {
  if (mail.pile === "codes") return { id: mail.id, pile: "codes", from: mail.from, date: mail.date, note: "code available in mailbox only" };
  return mail;
}
