// proton-inbox trial-week daily report - report-first, AI proposes rule diffs, Andrea approves in UI (Diamond Karen 2026-12-25)
import fs from "node:fs";
import path from "node:path";
const INBOX = path.join(import.meta.dirname, "..", "data", "inbox.jsonl");
function read() { try { return fs.readFileSync(INBOX, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } }
const mails = read();
const piles = {};
for (const m of mails) piles[m.pile] = (piles[m.pile] || 0) + 1;
console.log("PIRATEMAIL DAILY REPORT " + new Date().toISOString().slice(0, 10));
console.log("total " + mails.length + " piles: " + JSON.stringify(piles));
console.log("last check " + (mails.length ? mails[mails.length - 1].date : "never"));
console.log("trial week: AI proposes rule diffs, Andrea approves in piles.html. Codes: count only, no values.");
const src = mails.some((m) => m.source === "gmail") ? "gmail" : "bridge";
console.log("source " + src + " (Bridge frozen: Pino weekly clean, registry data/proton-registry.json)");
