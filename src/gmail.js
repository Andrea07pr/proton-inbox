// src/gmail.js - Gmail read-only IMAP fetch, headers/snippets only (Diamond Karen 2026-12-25)
// READ-ONLY by construction: LOGIN, SELECT, FETCH with BODY.PEEK, LOGOUT. No STORE, no EXPUNGE, no DELETE.
// Creds: GMAIL_USER + GMAIL_APP_PASSWORD env only (Google App Password, typed on Rusty). Never git, never log.
// Real samples only: snippet = first 200 chars of text part. Codes stay metadata-only at API layer (scrubForAI).
import tls from "node:tls";
import fs from "node:fs";
import path from "node:path";
import { pileOf } from "./rules.js";

const HOST = "imap.gmail.com";
const PORT = 993;
const OUT = path.join(import.meta.dirname, "..", "data", "inbox.jsonl");
const TRASH = path.join(import.meta.dirname, "..", "data", "trash.jsonl");

// Minimal RFC2047 decode (=?utf-8?B..?= / =?..?Q..?=) so Italian subjects pile right.
export function rfc2047(s) {
  return String(s || "").replace(/=\?([^?\s]+)\?([bBqQ])\?([^?]*)\?=/g, (_, _cs, enc, t) => {
    try {
      if (enc.toUpperCase() === "B") return Buffer.from(t, "base64").toString("utf8");
      const raw = t.replace(/_/g, " ").replace(/=([0-9A-Fa-f]{2})/g, (_m, h) => String.fromCharCode(parseInt(h, 16)));
      return Buffer.from(raw, "latin1").toString("utf8");
    } catch { return t; }
  });
}

function unfold(h) { return h.replace(/\r\n[ \t]+/g, " "); }
function header(h, name) {
  const m = unfold(h).match(new RegExp("^" + name + ":\\s*(.+)$", "im"));
  return m ? rfc2047(m[1].trim()) : "";
}

// Send one tagged command, read until its tagged completion. latin1 = 1 char per byte, literal math stays exact.
function cmd(sock, tag, line, ms = 20000) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    const done = new RegExp("^" + tag + " (OK|NO|BAD)", "m");
    const to = setTimeout(() => { cleanup(); reject(new Error("imap timeout " + tag)); }, ms);
    function cleanup() { clearTimeout(to); sock.off("data", onData); sock.off("error", onErr); sock.off("close", onErr); }
    function onErr(e) { cleanup(); reject(e || new Error("imap closed")); }
    function onData(c) {
      buf = Buffer.concat([buf, c]);
      const s = buf.toString("latin1");
      if (done.test(s)) { cleanup(); resolve(s); }
    }
    sock.on("data", onData); sock.on("error", onErr); sock.on("close", onErr);
    sock.write(tag + " " + line + "\r\n");
  });
}

// Parse FETCH responses into per-message header/text literals. Byte-walks {n} literals.
export function parseFetch(res) {
  const buf = Buffer.isBuffer(res) ? res : Buffer.from(String(res), "latin1");
  const out = [];
  let pos = 0;
  const peekLine = () => { const e = buf.indexOf("\r\n", pos); return e < 0 ? null : buf.toString("latin1", pos, e); };
  while (true) {
    const line = peekLine();
    if (line === null) break;
    const st = line.match(/^\* (\d+) FETCH \(/);
    if (!st) { pos = buf.indexOf("\r\n", pos) + 2; if (pos < 2) break; continue; }
    const uid = (buf.toString("latin1", pos, pos + 300).match(/UID (\d+)/) || [])[1];
    const m = { id: "gmail-" + (uid || ("seq-" + st[1])), header: "", text: "" };
    const chunk = buf.toString("latin1", pos);
    const litRe = /\{(\d+)\}\r\n/g;
    let lm;
    const blobs = [];
    while ((lm = litRe.exec(chunk))) {
      const start = pos + lm.index + lm[0].length;
      blobs.push(buf.slice(start, start + Number(lm[1])));
    }
    if (blobs[0]) m.header = blobs[0].toString("latin1");
    if (blobs[1]) m.text = blobs[1].toString("utf8");
    if (!blobs[1] && blobs[0] && /TEXT/i.test(chunk.slice(0, 400))) m.text = blobs[0].toString("utf8");
    out.push(m);
    const end = chunk.search(/\r\n\)\r\n/);
    if (end < 0) break;
    pos = pos + end + 5;
  }
  return out;
}

function snippetOf(text) {
  return String(text || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
}

function toMail(p) {
  const from = header(p.header, "From");
  const subject = header(p.header, "Subject");
  const date = header(p.header, "Date");
  return { id: p.id, from, subject, snippet: snippetOf(p.text), date };
}

const defaultConnect = () => new Promise((resolve, reject) => {
  const s = tls.connect(PORT, HOST, { servername: HOST });
  s.once("secureConnect", () => resolve(s));
  s.once("error", reject);
});

export async function fetchGmail({ user, appPass, limit = 50, connect = defaultConnect }) {
  if (!user || !appPass) throw new Error("need GMAIL_USER + GMAIL_APP_PASSWORD");
  const sock = await connect();
  try {
    const greet = await cmd(sock, "k0", "NOOP");
    void greet;
    const q = (s) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
    const login = await cmd(sock, "k1", "LOGIN " + q(user) + " " + q(appPass));
    if (!/^k1 OK/m.test(login)) throw new Error("gmail login refused");
    const sel = await cmd(sock, "k2", "SELECT INBOX");
    const ex = sel.match(/\* (\d+) EXISTS/);
    const total = ex ? Number(ex[1]) : 0;
    if (!total) return [];
    const lo = Math.max(1, total - limit + 1);
    const h = await cmd(sock, "k3", `FETCH ${lo}:${total} (UID BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE MESSAGE-ID)])`);
    const t = await cmd(sock, "k4", `FETCH ${lo}:${total} (UID BODY.PEEK[TEXT]<0.300>)`);
    const heads = parseFetch(h);
    const texts = new Map(parseFetch(t).map((p) => [p.id, p.text]));
    // UID in second FETCH may differ from sequence ids: match by order as fallback.
    return heads.map((p, idx) => {
      const tx = texts.get(p.id) ?? [...texts.values()][idx] ?? "";
      return toMail({ ...p, text: tx });
    });
  } finally {
    try { await cmd(sock, "k9", "LOGOUT", 5000); } catch {}
    try { sock.destroy(); } catch {}
  }
}

// Store with dedupe on stable gmail UID + pile refresh (taxonomy upgrades re-pile old mail). Never deletes lines. Trashed ids stay trashed (skipped, never resurrected) — Gmail itself is never touched.
export function storeGmail(mails, opts = {}) {
  const good = new Set(opts.goodIds || []);
  const auto = new Set(Object.keys(opts.autoTrashPiles || {}).filter((k) => opts.autoTrashPiles[k]));
  let lines = [];
  const have = new Map();
  const trashed = new Set();
  try {
    lines = fs.readFileSync(OUT, "utf8").split("\n").filter(Boolean);
    lines.forEach((l, i) => { try { have.set(JSON.parse(l).id, i); } catch {} });
  } catch {}
  try {
    fs.readFileSync(TRASH, "utf8").split("\n").filter(Boolean).forEach((l) => { try { trashed.add(JSON.parse(l).id); } catch {} });
  } catch {}
  let stored = 0, updated = 0, skipped = 0, autoTrashed = 0;
  for (const m of mails || []) {
    if (!m || !m.id) continue;
    if (trashed.has(m.id)) { skipped++; continue; }
    const pile = pileOf(m);
    if (have.has(m.id)) {
      if (good.has(m.id)) continue; // good stays, never re-piled
      try {
        const cur = JSON.parse(lines[have.get(m.id)]);
        if (cur.pile !== pile) { lines[have.get(m.id)] = JSON.stringify({ ...cur, pile }); updated++; }
      } catch {}
      continue;
    }
    const rec = {
      id: m.id, from: m.from, subject: m.subject,
      snippet: String(m.snippet || "").slice(0, 200),
      date: m.date, pile, source: "gmail",
    };
    if (auto.has(pile) && !good.has(m.id)) { // auto app-trash: local only, Gmail push stays explicit
      fs.appendFileSync(TRASH, JSON.stringify({ ...rec, trashedAt: new Date().toISOString(), auto: true }) + "\n", { mode: 0o600 });
      autoTrashed++;
      continue;
    }
    lines.push(JSON.stringify(rec));
    stored++;
  }
  if (stored || updated) fs.writeFileSync(OUT, lines.join("\n") + (lines.length ? "\n" : ""), { mode: 0o600 });
  return { stored, updated, skipped, autoTrashed };
}
// Gmail Trash (soft, recoverable 30d) + untrash. Only called from explicit user/Freya-approved flows; poller only READS.
export async function gmailTrash(uid, { user, appPass, connect = defaultConnect } = {}) {
  if (!user || !appPass || !uid) return { ok: false, why: "no-creds" };
  const sock = await connect();
  try {
    await cmd(sock, "g0", "NOOP");
    const q = (s) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
    const login = await cmd(sock, "g1", "LOGIN " + q(user) + " " + q(appPass));
    if (!/^g1 OK/m.test(login)) return { ok: false, why: "login-refused" };
    await cmd(sock, "g2", "SELECT INBOX");
    const st = await cmd(sock, "g3", "UID STORE " + uid + " +X-GM-LABELS (\\Trash)");
    if (!/^g3 OK/m.test(st)) return { ok: false, why: "store-refused" };
    return { ok: true };
  } catch (e) { return { ok: false, why: String((e && e.message) || e).slice(0, 80) }; }
  finally { try { await cmd(sock, "g9", "LOGOUT", 5000); } catch {} try { sock.destroy(); } catch {} }
}
export async function gmailUntrash(uid, { user, appPass, connect = defaultConnect } = {}) {
  if (!user || !appPass || !uid) return { ok: false, why: "no-creds" };
  const sock = await connect();
  try {
    await cmd(sock, "g0", "NOOP");
    const q = (s) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
    const login = await cmd(sock, "g1", "LOGIN " + q(user) + " " + q(appPass));
    if (!/^g1 OK/m.test(login)) return { ok: false, why: "login-refused" };
    await cmd(sock, "g2", "SELECT INBOX");
    const st = await cmd(sock, "g3", "UID STORE " + uid + " -X-GM-LABELS (\\Trash)");
    if (!/^g3 OK/m.test(st)) return { ok: false, why: "store-refused" };
    return { ok: true };
  } catch (e) { return { ok: false, why: String((e && e.message) || e).slice(0, 80) }; }
  finally { try { await cmd(sock, "g9", "LOGOUT", 5000); } catch {} try { sock.destroy(); } catch {} }
}
