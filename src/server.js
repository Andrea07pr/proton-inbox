// proton-inbox home server :8811 - trial report-first, no send/delete (Diamond Karen 2026-12-25)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { loadRules, pileOf } from "./rules.js";
import { checkKey, scrubForAI } from "./ai.js";
const ROOT = path.join(import.meta.dirname, "..");
const PORT = Number(process.env.PORT || 8811);
function inbox() { try { return fs.readFileSync(path.join(ROOT, "data", "inbox.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } }
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/api/piles") {
    const mails = inbox();
    const piles = {};
    for (const m of mails) piles[m.pile || pileOf(m, loadRules())] = (piles[m.pile || "people"] || 0) + 1;
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ lastCheck: mails.length ? mails[mails.length - 1].date : null, total: mails.length, piles }));
  }
  if (u.pathname === "/api/ai/summary") {
    if (!checkKey(req)) { res.writeHead(401); return res.end("no"); }
    const mails = inbox().map(scrubForAI);
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ total: mails.length, mails: mails.slice(-20) }));
  }
  if (u.pathname === "/" || u.pathname === "/piles.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(fs.readFileSync(path.join(ROOT, "public", "piles.html"), "utf8"));
  }
  if (u.pathname === "/icons/piratemail.png") { // (Diamond Karen 2026-12-25) wax-seal logo, Andrea's art
    res.writeHead(200, { "content-type": "image/png" });
    return res.end(fs.readFileSync(path.join(ROOT, "public", "icons", "piratemail.png")));
  }
  res.writeHead(404); res.end("no");
});
srv.listen(PORT, "127.0.0.1", () => console.log("proton-inbox listening " + PORT));
