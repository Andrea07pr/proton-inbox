// proton-inbox tests - tiered: changed files only (Diamond Karen 2026-12-25)
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { pileOf, loadRules, approveDiff, undoLast, isUnsure } from "./src/rules.js";
import { extractTracking } from "./src/parcels.js";
import { scrubForAI, checkApproval, trashFirst } from "./src/ai.js";
import { parseFetch, rfc2047, fetchGmail, storeGmail, gmailTrash, gmailUntrash } from "./src/gmail.js";
import { EventEmitter } from "node:events";

const ROOT = import.meta.dirname;
// rules
let r = loadRules();
assert.equal(pileOf({ from: "a@x", subject: "fattura luce", snippet: "" }, r), "bills");
assert.equal(pileOf({ from: "a@x", subject: "your OTP here", snippet: "verification code 123", }, r), "codes");
assert.equal(pileOf({ from: "andrea@example.com", subject: "lottery win", snippet: "" }, r), "people");
// parcels
assert.deepEqual(extractTracking({ subject: "UPS shipped", snippet: "1Z9999999999999999 on its way" })[0], { carrier: "UPS", code: "1Z9999999999999999" });
assert.ok(extractTracking({ subject: "Poste", snippet: "RA123456789IT in consegna" }).some((t) => t.code === "RA123456789IT"));
assert.equal(extractTracking({ subject: "hello", snippet: "no tracking here" }).length, 0);
// codes metadata-only
const c = scrubForAI({ id: "1", pile: "codes", from: "x", date: "d", subject: "otp 999", snippet: "code 999999" });
assert.ok(!JSON.stringify(c).includes("999999"), "code value leaks");
assert.equal(checkApproval({ headers: {} }), false);
// approve/undo round-trip on a scratch copy (never touch real rules without restore)
const rulesPath = path.join(ROOT, "data", "rules.json");
const before = fs.readFileSync(rulesPath, "utf8");
try {
  const { createPile } = await import("./src/rules.js");
  assert.equal(pileOf({ from: "stranger@x.it", subject: "ciao", snippet: "" }, r), "newsletters", "unknown not people");
  assert.equal(pileOf({ from: "banca@banca.it", subject: "estratto conto", snippet: "" }, r), "bank");
  assert.equal(pileOf({ from: "poste@poste.it", subject: "pacco in consegna", snippet: "" }, r), "parcels");
  assert.equal(isUnsure({ from: "stranger@x.it", subject: "ciao", snippet: "" }, r), true, "fallback is unsure");
  assert.equal(isUnsure({ from: "x@y", subject: "fattura luce", snippet: "" }, r), false, "matched is sure");
  assert.equal(pileOf({ from: "sky@sky.it", subject: "La tua fattura Sky e disponibile", snippet: "" }, r), "bills", "sky fattura bills");
  assert.equal(pileOf({ from: "sky@sky.it", subject: "Offerta Sky per te, promo 50%", snippet: "" }, r), "promo", "sky offerta promo");
  assert.equal(pileOf({ from: "sky@sky.it", subject: "Appuntamento tecnico domani", snippet: "" }, r), "appointment", "sky tecnico appointment");
  assert.equal(pileOf({ from: "sky@sky.it", subject: "Contratto e attivazione linea", snippet: "" }, r), "accounts", "sky contratto accounts");
  assert.equal(pileOf({ from: "sky@sky.it", subject: "Fattura pagata, grazie", snippet: "" }, r), "receipt", "paid stays receipt, never bills");
  assert.equal(pileOf({ from: "x@y", subject: "Correction: Strava API Base URL Update", snippet: "" }, r), "security", "strava stays security");
  const cr = createPile("zzviaggi");
  assert.ok(Array.isArray(cr.zzviaggi), "pile created");
  assert.throws(() => createPile("zzviaggi"), "dup rejected");
  assert.throws(() => createPile("trash"), "trash rejected");
  approveDiff({ list: "zzviaggi", add: "treno" });
  assert.equal(pileOf({ from: "x@y", subject: "treno regionale", snippet: "" }, loadRules()), "zzviaggi", "rules follow new pile");
  undoLast(); undoLast();
  assert.ok(!loadRules().zzviaggi, "undo removes pile");
  const out = approveDiff({ list: "promo", add: "testword-karen" });
  assert.ok(out.promo.includes("testword-karen"));
  const back = undoLast();
  assert.ok(!back.promo.includes("testword-karen"));
} finally { fs.writeFileSync(rulesPath, before); try { fs.unlinkSync(path.join(ROOT, "data", "rule-history.jsonl")); } catch {} }
// gmail: real-shape transcript parse, read-only wire, store dedupe (inbox backup/restore)
assert.equal(rfc2047("=?UTF-8?B?UGFjY28gw6ggcXVp?="), "Pacco \u00e8 qui");
class FakeSock extends EventEmitter {
  constructor(script) { super(); this.script = script; this.sent = []; }
  write(s) {
    this.sent.push(String(s));
    const k = Object.keys(this.script).find((t) => String(s).startsWith(t + " "));
    const chunk = k ? this.script[k] : k + " BAD unknown\r\n";
    setImmediate(() => this.emit("data", Buffer.from(chunk, "latin1")));
  }
  destroy() {}
}
{
  const subj1 = "Pacco RA123456789IT in consegna";
  const h1 = "From: Poste <poste@poste.it>\r\nSubject: =?UTF-8?B?" + Buffer.from(subj1, "utf8").toString("base64") + "?=\r\nDate: Thu, 25 Dec 2026 09:00:00 +0100\r\nMessage-ID: <a@poste.it>\r\n\r\n";
  const t1 = "Gentile cliente, il tuo pacco viaggia.\r\n";
  const h2 = "From: Banca <noreply@banca.it>\r\nSubject: Your verification code\r\nDate: Thu, 25 Dec 2026 09:05:00 +0100\r\nMessage-ID: <b@banca.it>\r\n\r\n";
  const t2 = "Use this code 999999 now.\r\n";
  const fh = (uid, h) => "* 1 FETCH (UID " + uid + " BODY[HEADER] {" + Buffer.byteLength(h) + "}\r\n" + h + ")\r\n";
  const ft = (uid, t) => "* 1 FETCH (UID " + uid + " BODY[TEXT] {" + Buffer.byteLength(t) + "}\r\n" + t + ")\r\n";
  const script = {
    k0: "* OK ready\r\nk0 OK done\r\n",
    k1: "k1 OK authenticated\r\n",
    k2: "* 100 EXISTS\r\nk2 OK selected\r\n",
    k3: fh(1001, h1) + fh(1002, h2) + "k3 OK fetched\r\n",
    k4: ft(1001, t1) + ft(1002, t2) + "k4 OK fetched\r\n",
    k9: "k9 OK bye\r\n",
  };
  let sock;
  const mails = await fetchGmail({ user: "u", appPass: "p", limit: 2, connect: async () => (sock = new FakeSock(script)) });
  assert.equal(mails.length, 2, "two mails parsed");
  assert.equal(mails[0].id, "gmail-1001");
  assert.equal(mails[0].subject, subj1, "rfc2047 subject decoded");
  assert.equal(pileOf(mails[1], r), "codes", "otp piles to codes");
  assert.ok(!/STORE|EXPUNGE/i.test(sock.sent.join("\n")), "read-only wire");
  const ib = path.join(ROOT, "data", "inbox.jsonl");
  const ibBefore = fs.readFileSync(ib, "utf8");
  try {
    const sg1 = storeGmail(mails);
    assert.equal(sg1.stored, 2, "stores 2 fresh");
    const sg2 = storeGmail(mails);
    assert.equal(sg2.stored, 0, "re-poll stores 0 (UID dedupe)");
    assert.equal(sg2.updated, 0, "nothing to refresh");
    const { parcelsFromMails } = await import("./src/parcels.js");
    assert.ok(parcelsFromMails(mails).some((t) => t.code === "RA123456789IT"), "S10 parcels tab");
  } finally { fs.writeFileSync(ib, ibBefore); }
}
// server endpoints (random port, fake key)
process.env.PROTON_AI_KEY = "k123";
const { srv } = await import("./src/server.js");
await new Promise((res) => srv.listen(0, "127.0.0.1", res));
const port = srv.address().port;
const base = `http://127.0.0.1:${port}`;
const j = async (p, o) => (await (await fetch(base + p, o)).json());
let piles = await j("/api/piles");
assert.ok(Array.isArray(piles.piles), "piles array");
let parcels = await j("/api/parcels");
assert.ok(Array.isArray(parcels.parcels), "parcels array");
const allp = await j("/api/piles");
const names14 = allp.piles.map((p) => p.name);
for (const n of ["people", "bills", "bank", "receipt", "appointment", "orders", "parcels", "accounts", "security", "codes", "newsletters", "promo", "spam", "trash"]) assert.ok(names14.includes(n), "pile " + n + " always listed");
let mails0 = await j("/api/mails?pile=bills");
assert.equal(mails0.pile, "bills", "pile echo");
assert.ok(Array.isArray(mails0.mails), "mails array");
const mf = await fetch(base + "/manifest.webmanifest");
assert.equal(mf.status, 200, "manifest served");
assert.ok((await mf.json().catch(() => ({}))).icons, "manifest icons");
let c1 = await j("/api/rules/create", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "zzapi" }) });
assert.ok(c1.ok, "create endpoint");
assert.ok((await j("/api/rules/create", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "zzapi" }) })).error, "dup rejected endpoint");
await j("/api/rules/undo", { method: "POST" });
assert.ok(!loadRules().zzapi, "endpoint pile cleaned");
let fs0 = await j("/api/ai/summary", { headers: { "x-ai-key": "k123" } });
assert.ok(Array.isArray(fs0.piles) && Array.isArray(fs0.unsure), "summary counts+unsure");
assert.ok(!("mails" in fs0), "no full dump");
let fd0 = await j("/api/ai/delta?since=nope", { headers: { "x-ai-key": "k123" } });
assert.ok(fd0.error, "delta needs ISO");
let fd1 = await j("/api/ai/delta?since=2020-01-01T00:00:00Z", { headers: { "x-ai-key": "k123" } });
assert.ok(Array.isArray(fd1.mails), "delta mails");
let mb0 = await j("/api/ai/move-batch", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
assert.equal(mb0.error, "bad key", "move-batch locked");
const ib3 = path.join(ROOT, "data", "inbox.jsonl");
const ib3Before = fs.readFileSync(ib3, "utf8");
try {
  storeGmail([{ id: "zzbatch1", from: "treno@ferrovie.it", subject: "treno veloce", snippet: "", date: "2026-12-25T00:00:00Z" }]);
  const mb1 = await j("/api/ai/move-batch", { method: "POST", headers: { "content-type": "application/json", "x-ai-key": "k123" }, body: JSON.stringify({ moves: [{ id: "zzbatch1", pile: "nope" }] }) });
  assert.ok(mb1.results[0].error, "unknown pile refused");
  const mc1 = await j("/api/ai/create", { method: "POST", headers: { "content-type": "application/json", "x-ai-key": "k123" }, body: JSON.stringify({ name: "zzbatch" }) });
  assert.ok(mc1.ok, "keyed create");
  const mb2 = await j("/api/ai/move-batch", { method: "POST", headers: { "content-type": "application/json", "x-ai-key": "k123" }, body: JSON.stringify({ moves: [{ id: "zzbatch1", pile: "zzbatch", add: "treno" }, { id: "ghost", pile: "zzbatch" }] }) });
  assert.equal(mb2.results[0].pile, "zzbatch", "batch move works");
  assert.ok(mb2.results[1].error, "unknown id entry errors");
  const ab1 = await j("/api/ai/approve-batch", { method: "POST", headers: { "content-type": "application/json", "x-ai-key": "k123" }, body: JSON.stringify({ rules: [{ list: "promo", add: "zzword9" }, { list: "nope", add: "x" }] }) });
  assert.ok(ab1.results[0].ok && ab1.results[1].error, "approve-batch mixed");
  const mu1 = await j("/api/ai/move-batch", { method: "POST", headers: { "content-type": "application/json", "x-ai-key": "k123" }, body: JSON.stringify({ moves: [{ id: "zzbatch1", pile: "trash" }] }) });
  assert.ok(mu1.results[0].error, "trash move refused");
  await j("/api/ai/undo", { method: "POST", headers: { "x-ai-key": "k123" } });
  await j("/api/ai/undo", { method: "POST", headers: { "x-ai-key": "k123" } });
  await j("/api/ai/undo", { method: "POST", headers: { "x-ai-key": "k123" } });
  assert.ok(!loadRules().zzbatch, "undos unwind batch");
} finally { fs.writeFileSync(ib3, ib3Before); }
const ib4 = path.join(ROOT, "data", "inbox.jsonl"), tb4 = path.join(ROOT, "data", "trash.jsonl");
const ib4Before = fs.readFileSync(ib4, "utf8");
let tb4Before = null; try { tb4Before = fs.readFileSync(tb4, "utf8"); } catch {}
try {
  storeGmail([{ id: "zztrash1", from: "a@x.it", subject: "junk one", snippet: "", date: "2026-12-25T00:00:00Z" }, { id: "zztrash2", from: "b@x.it", subject: "junk two", snippet: "", date: "2026-12-25T00:00:00Z" }]);
  const tm = trashFirst("zztrash1");
  assert.ok(tm && tm.id === "zztrash1", "trash-first moves local");
  const sg4 = storeGmail([{ id: "zztrash1", from: "a@x.it", subject: "junk one", snippet: "", date: "2026-12-25T00:00:00Z" }, { id: "zztrash2", from: "b@x.it", subject: "junk two", snippet: "", date: "2026-12-25T00:00:00Z" }]);
  assert.equal(sg4.stored, 0, "trashed not resurrected");
  assert.equal(sg4.skipped, 1, "trashed skipped");
  assert.ok(!fs.readFileSync(ib4, "utf8").includes("zztrash1"), "stays out of inbox");
  const rs1 = await j("/api/trash/restore", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "zztrash1" }) });
  assert.ok(rs1.ok, "restore works");
  assert.ok(fs.readFileSync(ib4, "utf8").includes("zztrash1"), "restored to inbox");
  const rs9 = await j("/api/trash/restore", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "ghost" }) });
  assert.ok(rs9.error, "restore unknown 404");
  const em1 = await j("/api/trash/empty", { method: "POST" });
  assert.ok(em1.ok && typeof em1.emptied === "number", "empty works");
} finally { fs.writeFileSync(ib4, ib4Before); if (tb4Before === null) { try { fs.unlinkSync(tb4); } catch {} } else fs.writeFileSync(tb4, tb4Before); }
let k1 = await j("/api/kill", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tap: 2, confirm: "Parrot" }) });
assert.ok(k1.error, "tap 2 without tap 1 fails");
k1 = await j("/api/kill", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tap: 1 }) });
assert.ok(k1.needSecond, "tap 1 arms only");
const k2 = await j("/api/kill", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tap: 2, confirm: "Parrot" }) });
assert.ok(k2.ok, "double-tap kills");
const s1 = await fetch(base + "/api/ai/summary");
assert.equal(s1.status, 401, "no key 401");
const s403 = await j("/api/ai/send", { method: "POST", headers: { "content-type": "application/json", "x-ai-key": "k123", "x-andrea-approval": "0123456789abcdef" }, body: "{}" });
assert.ok(s403.dryRun, "no live send till Andrea go");
const d403 = await j("/api/ai/delete", { method: "POST", headers: { "content-type": "application/json", "x-ai-key": "k123" }, body: "{}" });
assert.ok(d403.error, "delete needs approval");
// UI move: the mail itself moves AND the rule follows; undo unwinds the rule
const ib5 = path.join(ROOT, "data", "inbox.jsonl");
const ib5Before = fs.readFileSync(ib5, "utf8");
const rules5Before = fs.readFileSync(rulesPath, "utf8");
try {
  storeGmail([{ id: "zzmove1", from: "mover@x.it", subject: "zzzmove treno rapido", snippet: "", date: "2026-12-25T00:00:00Z" }]);
  const mv1 = await j("/api/move", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "zzmove1", pile: "promo", add: "zzzmove" }) });
  assert.ok(mv1.ok && mv1.pile === "promo", "UI move moves the mail itself");
  const pm = await j("/api/mails?pile=promo");
  assert.ok(pm.mails.some((m) => m.id === "zzmove1"), "moved mail listed under target pile");
  assert.ok(loadRules().promo.includes("zzzmove"), "rule follows the mail");
  const mv9 = await j("/api/move", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "ghost", pile: "promo" }) });
  assert.ok(mv9.error, "move unknown 404");
} finally { fs.writeFileSync(ib5, ib5Before); fs.writeFileSync(rulesPath, rules5Before); }
// settings, good flags, auto-trash, drop, batch dry-run, untrash round-trip
const sf = path.join(ROOT, "data", "settings.json");
let sfBefore = null; try { sfBefore = fs.readFileSync(sf, "utf8"); } catch {}
const ib6 = path.join(ROOT, "data", "inbox.jsonl"), tb6 = path.join(ROOT, "data", "trash.jsonl");
const ib6Before = fs.readFileSync(ib6, "utf8");
let tb6Before = null; try { tb6Before = fs.readFileSync(tb6, "utf8"); } catch {}
try {
  const st0 = await j("/api/settings");
  assert.equal(st0.pollMinutes, 15, "default poll rate");
  assert.equal(st0.dryRunGmailTrash, false, "live by default (Andrea ordered real)");
  const st1 = await j("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ patch: { dryRunGmailTrash: true, pollMinutes: 30 }, goodAdd: "zzgood1" }) });
  assert.ok(st1.ok && st1.settings.dryRunGmailTrash === true && st1.settings.pollMinutes === 30, "settings patch sticks");
  assert.ok(st1.settings.goodIds.includes("zzgood1"), "goodAdd sticks");
  const st2 = await j("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ goodDel: "zzgood1" }) });
  assert.ok(!st2.settings.goodIds.includes("zzgood1"), "goodDel removes");
  const sgA = storeGmail([{ id: "zzauto1", from: "stranger@x.it", subject: "ciao ciao", snippet: "", date: "2026-12-25T00:00:00Z" }], { autoTrashPiles: { newsletters: true } });
  assert.equal(sgA.autoTrashed, 1, "fresh junk auto-trashes local-only");
  assert.ok(!fs.readFileSync(ib6, "utf8").includes("zzauto1"), "auto-trashed stays out of inbox");
  assert.ok(fs.readFileSync(tb6, "utf8").includes("zzauto1"), "auto-trashed lands in trash");
  const sgG = storeGmail([{ id: "zzgood1", from: "stranger@x.it", subject: "ciao", snippet: "", date: "2026-12-25T00:00:00Z" }], { autoTrashPiles: { newsletters: true }, goodIds: ["zzgood1"] });
  assert.equal(sgG.stored, 1, "good skips auto-trash");
  const sgG2 = storeGmail([{ id: "zzgood1", from: "stranger@x.it", subject: "VIAGRA WINNER", snippet: "", date: "2026-12-25T00:00:00Z" }], { goodIds: ["zzgood1"] });
  assert.equal(sgG2.updated, 0, "good never re-piled");
  fs.appendFileSync(tb6, JSON.stringify({ id: "gmail-99999999", from: "junk@x.it", subject: "zzz dry", snippet: "", date: "2026-12-25T00:00:00Z", pile: "promo", trashedAt: "t" }) + "\n", { mode: 0o600 });
  process.env.GMAIL_USER = "u"; process.env.GMAIL_APP_PASSWORD = "p";
  const bt1 = await j("/api/trash/batch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: ["gmail-99999999"], gmail: true }) });
  assert.equal(bt1.results[0].gmail, "dry-run", "dry-run blocks the Gmail push");
  delete process.env.GMAIL_USER; delete process.env.GMAIL_APP_PASSWORD;
  const un1 = await j("/api/trash/untrash", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "gmail-99999999" }) });
  assert.ok(un1.ok && un1.gmail === "local-only", "untrash restores local without creds");
  assert.ok(fs.readFileSync(ib6, "utf8").includes("gmail-99999999"), "untrashed back in inbox");
  const dp1 = await j("/api/trash/drop", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "zzauto1" }) });
  assert.ok(dp1.ok, "drop removes one trash line");
  const dp9 = await j("/api/trash/drop", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "ghost" }) });
  assert.ok(dp9.error, "drop unknown 404");
} finally { fs.writeFileSync(ib6, ib6Before); if (tb6Before === null) { try { fs.unlinkSync(tb6); } catch {} } else fs.writeFileSync(tb6, tb6Before); if (sfBefore === null) { try { fs.unlinkSync(sf); } catch {} } else fs.writeFileSync(sf, sfBefore); }
// gmail trash/untrash wires: label ops only, never delete
{
  const mk = () => {
    const script = { g0: "* OK ready\r\ng0 OK done\r\n", g1: "g1 OK authenticated\r\n", g2: "* 1 EXISTS\r\ng2 OK selected\r\n", g3: "g3 OK done\r\n", g9: "g9 OK bye\r\n" };
    let sock;
    return { script, getSock: () => sock, connect: async () => (sock = new FakeSock(script)) };
  };
  const t = mk();
  const gt = await gmailTrash(42, { user: "u", appPass: "p", connect: t.connect });
  assert.ok(gt.ok, "gmail trash ok");
  assert.ok(/\+X-GM-LABELS/.test(t.getSock().sent.join("\n")), "trash adds label");
  const u2 = mk();
  const gu = await gmailUntrash(42, { user: "u", appPass: "p", connect: u2.connect });
  assert.ok(gu.ok, "gmail untrash ok");
  const wire = u2.getSock().sent.join("\n");
  assert.ok(/-X-GM-LABELS/.test(wire), "untrash removes label");
  assert.ok(!/EXPUNGE|UID EXPUNGE/i.test(t.getSock().sent.join("\n") + wire), "never expunges");
}
srv.close();
console.log("TEST PASSED");
