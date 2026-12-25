// proton-inbox rules engine - offline only after trial week (Diamond Karen 2026-12-25)
// AI never classifies per-mail post-trial; Andrea approves rule diffs in UI.
import fs from "node:fs";
import path from "node:path";
const RULES = path.join(import.meta.dirname, "..", "data", "rules.json");
export function loadRules() { return JSON.parse(fs.readFileSync(RULES, "utf8")); }
export function saveRules(rules) { fs.writeFileSync(RULES, JSON.stringify(rules, null, 2) + "\n"); }
const HIST = path.join(import.meta.dirname, "..", "data", "rule-history.jsonl");
export function approveDiff(diff) {
  const rules = loadRules();
  const prev = JSON.parse(JSON.stringify(rules));
  const { list, add } = diff || {};
  if (!rules[list] || typeof add !== "string" || !add.trim()) throw new Error("bad diff");
  const w = add.trim().toLowerCase();
  if (!rules[list].includes(w)) rules[list].push(w);
  rules.updated = new Date().toISOString().slice(0, 10);
  saveRules(rules);
  try { fs.appendFileSync(HIST, JSON.stringify({ at: new Date().toISOString(), prev }) + "\n", { mode: 0o600 }); } catch {}
  return rules;
}
export function undoLast() {
  let lines = [];
  try { lines = fs.readFileSync(HIST, "utf8").split("\n").filter(Boolean); } catch { throw new Error("nothing to undo"); }
  if (!lines.length) throw new Error("nothing to undo");
  const last = JSON.parse(lines[lines.length - 1]);
  saveRules(last.prev);
  fs.writeFileSync(HIST, lines.slice(0, -1).join("\n") + (lines.length > 1 ? "\n" : ""));
  return last.prev;
}
export function pileOf(mail, rules = loadRules()) {
  const from = String(mail.from || "").toLowerCase();
  const subj = String(mail.subject || "").toLowerCase();
  const text = subj + " " + String(mail.snippet || "").toLowerCase();
  if (rules.people_allowlist.some((a) => from.includes(a.toLowerCase()))) return "people";
  const has = (list) => list.some((w) => text.includes(w.toLowerCase()));
  if (has(rules.codes)) return "codes";
  if (has(rules.security)) return "security";
  if (has(rules.bills)) return "bills";
  if (has(rules.promo)) return "promo";
  if (has(rules.spam_words)) return "spam";
  return "people";
}
