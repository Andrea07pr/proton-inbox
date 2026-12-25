// proton-inbox home server :8811 - trial report-first, no live send/delete till Andrea go (Diamond Karen 2026-12-25)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { loadRules, pileOf, approveDiff, undoLast, createPile } from "./rules.js";
import { checkKey, checkApproval, scrubForAI, audit, rateLimited, sendGate, deleteGate, trashFirst } from "./ai.js";
import { parcelsFromMails } from "./parcels.js";
const ROOT = path.join(import.meta.dirname, "..");
const PORT = Number(process.env.PORT || 8811);
const HOSTS = (process.env.HOST || "127.0.0.1").split(",").map((s) => s.trim()).filter(Boolean); // Rusty: "127.0.0.1,100.74.162.93" (tailscale serve 8445 needs localhost; tile needs tailnet; never public)
function inbox() { try { return fs.readFileSync(path.join(ROOT, "data", "inbox.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } }
function pilesOf(mails) {
  let rules = {};
  try { rules = loadRules(); } catch {}
  const counts = {};
  for (const m of mails) { const p = m.pile || pileOf(m, rules); counts[p] = (counts[p] || 0) + 1; }
  try { const tl = fs.readFileSync(path.join(ROOT, "data", "trash.jsonl"), "utf8").split("\n").filter(Boolean).length; if (tl) counts.trash = (counts.trash || 0) + tl; } catch {}
  return Object.entries(counts).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}
function body(req) { return new Promise((res) => { let s = ""; req.on("data", (c) => (s += c)); req.on("end", () => { try { res(JSON.parse(s || "{}")); } catch { res({}); } }); }); }
// Kill tap test: single tap arms only, double-tap with Parrot confirms. Prevents pocket taps.
let killArmedAt = 0;
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  const J = (code, o) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  if (u.pathname === "/api/piles") {
    const mails = inbox();
    return J(200, { lastCheck: mails.length ? mails[mails.length - 1].date : null, total: mails.length, piles: pilesOf(mails), diffs: [] });
  }
  if (u.pathname === "/api/rules" && req.method === "GET") {
    try { return J(200, loadRules()); } catch { return J(500, { error: "no rules" }); }
  }
  if (u.pathname === "/api/rules/approve" && req.method === "POST") {
    const b = await body(req);
    try { const r = approveDiff(b); audit("rules-approve", b); return J(200, { ok: true, rules: r }); }
    catch (e) { return J(400, { error: String(e.message || e) }); }
  }
  if (u.pathname === "/api/rules/create" && req.method === "POST") { // new category anytime (Andrea/ Freya): empty list, undo removes it
    const b = await body(req);
    try { const r = createPile(b.name); audit("rules-create", { name: b.name }); return J(200, { ok: true, rules: r }); }
    catch (e) { return J(400, { error: String(e.message || e) }); }
  }
  if (u.pathname === "/api/rules/undo" && req.method === "POST") {
    try { const r = undoLast(); audit("rules-undo", {}); return J(200, { ok: true, rules: r }); }
    catch (e) { return J(400, { error: String(e.message || e) }); }
  }
  if (u.pathname === "/api/parcels") {
    return J(200, { parcels: parcelsFromMails(inbox()) });
  }
  if (u.pathname === "/api/mails") {
    // Pile drill-down for the UI: latest 50, codes scrubbed. Same trust zone as / (localhost/tailnet UI).
    const pile = String(u.searchParams.get("pile") || "");
    let list;
    if (pile === "trash") {
      try { list = fs.readFileSync(path.join(ROOT, "data", "trash.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { list = []; }
    } else list = inbox().filter((m) => (m.pile || "") === pile);
    const mails = list.slice(-50).reverse().map(scrubForAI);
    return J(200, { pile, mails });
  }
  if (u.pathname === "/api/ai/summary") {
    if (!checkKey(req)) return J(401, { error: "bad key" });
    if (rateLimited(req.headers["x-ai-key"])) return J(429, { error: "slow down" });
    const mails = inbox().map(scrubForAI);
    const piles = pilesOf(inbox());
    return J(200, { total: mails.length, piles, mails: mails.slice(-20) });
  }
  if (u.pathname === "/api/ai/read") {
    if (!checkKey(req)) return J(401, { error: "bad key" });
    if (rateLimited(req.headers["x-ai-key"])) return J(429, { error: "slow down" });
    const m = inbox().find((x) => String(x.id) === String(u.searchParams.get("id")));
    if (!m) return J(404, { error: "unknown id" });
    audit("ai-read", { id: m.id });
    return J(200, { mail: scrubForAI(m) });
  }
  if (u.pathname === "/api/ai/send" && req.method === "POST") {
    if (!checkKey(req)) return J(401, { error: "bad key" });
    const g = sendGate(req);
    if (g.err) return J(g.status, { error: g.err, dryRun: true });
    const b = await body(req);
    audit("send", { to: b.to, subject: b.subject });
    return J(200, { ok: true, id: "sent-" + Date.now() });
  }
  if (u.pathname === "/api/ai/delete" && req.method === "POST") {
    if (!checkKey(req)) return J(401, { error: "bad key" });
    const g = deleteGate(req);
    if (g.err) return J(g.status, { error: g.err, dryRun: true });
    const b = await body(req);
    const moved = trashFirst(b.id); // Trash-first, never hard delete
    if (!moved) return J(404, { error: "unknown id" });
    return J(200, { ok: true, trashed: moved.id });
  }
  if (u.pathname === "/api/kill" && req.method === "POST") {
    const b = await body(req);
    const now = Date.now();
    if (b.tap === 1) { killArmedAt = now; audit("kill-tap1", {}); return J(200, { armed: true, needSecond: true }); }
    if (b.tap === 2 && b.confirm === "Parrot" && now - killArmedAt < 60000) {
      killArmedAt = 0; audit("kill", {});
      return J(200, { ok: true, job: "notify-off" });
    }
    return J(400, { error: "tap 1 first, then tap 2 + Parrot within 60s" });
  }
  if (u.pathname === "/" || u.pathname === "/piles.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(fs.readFileSync(path.join(ROOT, "public", "piles.html"), "utf8"));
  }
  if (u.pathname === "/manifest.webmanifest") { // (Diamond Karen 2026-12-25) PWA install, iPhone home screen
    res.writeHead(200, { "content-type": "application/manifest+json" });
    return res.end(fs.readFileSync(path.join(ROOT, "public", "manifest.webmanifest")));
  }
  if (u.pathname.startsWith("/icons/")) { // wax-seal logo, Andrea's art (basename only, no ..)
    const f = path.basename(u.pathname);
    if (!f.endsWith(".png")) { res.writeHead(404); return res.end("no"); }
    try {
      res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=86400" });
      return res.end(fs.readFileSync(path.join(ROOT, "public", "icons", f)));
    } catch { res.writeHead(404); return res.end("no"); }
  }
  if (u.pathname === "/piles" || u.pathname === "/favicon.ico") { // forgiving: extensionless + browser icon probe
    const f = u.pathname === "/piles" ? path.join(ROOT, "public", "piles.html") : path.join(ROOT, "public", "icons", "piratemail.png");
    res.writeHead(200, { "content-type": u.pathname === "/piles" ? "text/html; charset=utf-8" : "image/png" });
    return res.end(fs.readFileSync(f));
  }
  if (u.pathname === "/llms.txt") {
    res.writeHead(200, { "content-type": "text/plain" });
    return res.end("PirateMail AI (Freya): base http://100.74.162.93:8811 (tailnet-only). Header X-AI-Key (Andrea hands it over). GET /api/ai/summary (piles+last 20 scrubbed), GET /api/ai/read?id=, GET /api/piles, GET /api/mails?pile= (trash included), GET /api/parcels. Propose rule diffs + new piles in chat; Andrea approves in UI. POST /api/ai/send + POST /api/ai/delete need X-Andrea-Approval (>=16 chars) + PIRATEMAIL_LIVE=1 else 403 dry-run, Trash-first. Piles: people(allowlist humans only), bills, bank, receipt, appointment, orders, parcels, accounts, security, codes(metadata only), newsletters, promo, spam, trash. POST /api/rules/create {name} open+audited (empty list, undo removes). No approve/send/delete by AI without Andrea.\n");
  }
  res.writeHead(404); res.end("no");
});
if (process.argv[1] && process.argv[1].endsWith("server.js")) for (const h of HOSTS) srv.listen(PORT, h, () => console.log("proton-inbox listening " + h + ":" + PORT));
export { srv, inbox, pilesOf };
