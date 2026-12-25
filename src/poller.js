// proton-inbox poller - Bridge IMAP localhost-only, headers/snippets only (Diamond Karen 2026-12-25)
// Existing mailbox (Andrea answer 1). Bridge password lives in Rusty secret file mode 600, never git/chat.
import fs from "node:fs";
import path from "node:path";
import { pileOf } from "./rules.js";
const OUT = path.join(import.meta.dirname, "..", "data", "inbox.jsonl");
// Placeholder poller: real IMAP fetch lands here at deploy on Rusty.
// Stores only {id,from,subject,snippet,date,pile}. No bodies. Codes: metadata only.
export function store(mails) {
  const lines = mails.map((m) => JSON.stringify({
    id: m.id, from: m.from, subject: m.subject,
    snippet: String(m.snippet || "").slice(0, 200),
    date: m.date, pile: pileOf(m),
  }));
  fs.appendFileSync(OUT, lines.join("\n") + "\n", { mode: 0o600 });
}
console.log("poller placeholder - wire IMAP Bridge localhost:1143 at deploy, out=" + OUT);
