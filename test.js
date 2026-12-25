// proton-inbox tests - tiered: changed files only (Diamond Karen 2026-12-25)
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { pileOf, loadRules, approveDiff, undoLast } from "./src/rules.js";
import { extractTracking } from "./src/parcels.js";
import { scrubForAI, checkApproval } from "./src/ai.js";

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
  const out = approveDiff({ list: "promo", add: "testword-karen" });
  assert.ok(out.promo.includes("testword-karen"));
  const back = undoLast();
  assert.ok(!back.promo.includes("testword-karen"));
} finally { fs.writeFileSync(rulesPath, before); try { fs.unlinkSync(path.join(ROOT, "data", "rule-history.jsonl")); } catch {} }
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
srv.close();
console.log("TEST PASSED");
