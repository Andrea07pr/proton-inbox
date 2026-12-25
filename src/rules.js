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
const CORE = ["codes", "security", "parcels", "receipt", "bills", "bank", "appointment", "orders", "accounts", "newsletters", "promo", "spam_words"];
const META = new Set(["version", "updated"]);
export function listToPile(list) { return list === "people_allowlist" ? "people" : list === "spam_words" ? "spam" : list; }
export function pileToList(pile) { return pile === "people" ? "people_allowlist" : pile === "spam" ? "spam_words" : pile; }
export function pileNames(rules = loadRules()) {
  return Object.keys(rules).filter((k) => Array.isArray(rules[k])).map(listToPile);
}
// New category anytime (UI button, Andrea or Freya): empty word list, rules follow it at once. Undo removes it.
export function createPile(name) {
  const n = String(name || "").toLowerCase().trim();
  const rules = loadRules();
  if (!/^[a-z0-9-]{2,24}$/.test(n) || n === "trash" || pileNames(rules).includes(n)) throw new Error("bad name");
  const prev = JSON.parse(JSON.stringify(rules));
  rules[n] = [];
  rules.updated = new Date().toISOString().slice(0, 10);
  saveRules(rules);
  try { fs.appendFileSync(HIST, JSON.stringify({ at: new Date().toISOString(), prev }) + "\n", { mode: 0o600 }); } catch {}
  return rules;
}
export function pileOf(mail, rules = loadRules()) {
  const from = String(mail.from || "").toLowerCase();
  const subj = String(mail.subject || "").toLowerCase();
  const text = subj + " " + String(mail.snippet || "").toLowerCase();
  if (Array.isArray(rules.people_allowlist) && rules.people_allowlist.some((a) => from.includes(String(a).toLowerCase()))) return "people";
  const has = (list) => Array.isArray(rules[list]) && rules[list].some((w) => text.includes(String(w).toLowerCase()));
  for (const l of CORE) if (has(l)) return listToPile(l);
  for (const k of Object.keys(rules)) {
    if (META.has(k) || k === "people_allowlist" || CORE.includes(k)) continue;
    if (has(k)) return k; // custom piles classify at once, lowest priority
  }
  return "newsletters"; // people is allowlist-only (real humans): strangers land here, Andrea moves humans via UI
}
// Freya fast lane: unsure = fell through every list to the fallback (needs human eyes)
export function isUnsure(mail, rules = loadRules()) {
  const from = String(mail.from || "").toLowerCase();
  const text = (String(mail.subject || "") + " " + String(mail.snippet || "")).toLowerCase();
  if (Array.isArray(rules.people_allowlist) && rules.people_allowlist.some((a) => from.includes(String(a).toLowerCase()))) return false;
  const lists = CORE.concat(Object.keys(rules).filter((k) => !META.has(k) && k !== "people_allowlist" && !CORE.includes(k)));
  return !lists.some((l) => Array.isArray(rules[l]) && rules[l].some((w) => text.includes(String(w).toLowerCase())));
}
