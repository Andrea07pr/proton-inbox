// proton-inbox rules engine - offline only after trial week (Diamond Karen 2026-12-25)
// AI never classifies per-mail post-trial; Andrea approves rule diffs in UI.
import fs from "node:fs";
import path from "node:path";
const RULES = path.join(import.meta.dirname, "..", "data", "rules.json");
export function loadRules() { return JSON.parse(fs.readFileSync(RULES, "utf8")); }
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
