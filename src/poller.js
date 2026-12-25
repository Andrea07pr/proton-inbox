// proton-inbox poller - Bridge IMAP localhost-only, headers/snippets only (Diamond Karen 2026-12-25)
// Existing mailbox (Andrea answer 1). Bridge password lives in Rusty secret file mode 600, never git/chat.
import fs from "node:fs";
import path from "node:path";
import { pileOf } from "./rules.js";
const OUT = path.join(import.meta.dirname, "..", "data", "inbox.jsonl");
// Real IMAP fetch lands here at deploy on Rusty (Bridge localhost:1143).
// Stores only {id,from,subject,snippet,date,pile}. No bodies. Codes: metadata only.
import net from "node:net";
export function bridgeProbe(host = "127.0.0.1", port = 1143, ms = 1500) {
  return new Promise((resolve) => {
    const s = net.connect(port, host);
    const done = (open) => { try { s.destroy(); } catch {} resolve(open); };
    s.setTimeout(ms);
    s.once("connect", () => done(true));
    s.once("timeout", () => done(false));
    s.once("error", () => done(false));
  });
}
export function firstPollCount() {
  try {
    const lines = fs.readFileSync(OUT, "utf8").split("\n").filter(Boolean);
    const piles = {};
    for (const l of lines) { const m = JSON.parse(l); piles[m.pile] = (piles[m.pile] || 0) + 1; }
    return { total: lines.length, piles };
  } catch { return { total: 0, piles: {} }; }
}
export function store(mails) {
  const lines = mails.map((m) => JSON.stringify({
    id: m.id, from: m.from, subject: m.subject,
    snippet: String(m.snippet || "").slice(0, 200),
    date: m.date, pile: pileOf(m),
  }));
  fs.appendFileSync(OUT, lines.join("\n") + "\n", { mode: 0o600 });
}
if (process.argv[1] && process.argv[1].endsWith("poller.js") && process.argv.includes("--gmail")) {
  const { fetchGmail, storeGmail } = await import("./gmail.js");
  const user = process.env.GMAIL_USER || "", pass = process.env.GMAIL_APP_PASSWORD || "";
  if (!user || !pass) {
    console.log("gmail needs GMAIL_USER + GMAIL_APP_PASSWORD env (Google App Password, typed on Rusty, never chat)");
    process.exitCode = 2;
  } else {
    const mails = await fetchGmail({ user, appPass: pass, limit: 50 });
    let settings = {};
    try { settings = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "..", "data", "settings.json"), "utf8")); } catch {}
    const r = storeGmail(mails, { goodIds: settings.goodIds || [], autoTrashPiles: settings.autoTrashPiles || {} });
    console.log("gmail imap.gmail.com:993 OPEN stored=" + r.stored + " updated=" + r.updated + " skipped=" + r.skipped + " autoTrashed=" + (r.autoTrashed || 0));
    const c = firstPollCount();
    console.log("gmail real count total=" + c.total + " " + JSON.stringify(c.piles));
  }
}
if (process.argv[1] && process.argv[1].endsWith("poller.js") && !process.argv.includes("--gmail")) {
  const open = await bridgeProbe();
  const c = firstPollCount();
  console.log("bridge localhost:1143 " + (open ? "OPEN" : "OFF (Andrea hands login, see docs/BRIDGE_LOGIN.md)"));
  console.log("piles real count total=" + c.total + " " + JSON.stringify(c.piles));
}
