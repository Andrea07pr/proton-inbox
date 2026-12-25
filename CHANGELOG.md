# CHANGELOG proton-inbox (PirateMail)

## 2026-12-25 — real clean kit: settings, good flags, batch trash, Gmail Trash+undo, move-that-moves (Diamond Karen, BeerCan; Andrea go)
- What/why: settings.json (poll rate, dry-run toggle, per-pile auto-trash, goodIds) + Settings UI; Keep button (good never re-piled, skips auto-trash); poller auto-trashes fresh junk local-only; trash select-all batch Remove/+Gmail (double-tap), single drop, restore/untrash both sides; /api/ai/delete + trash/batch Gmail-Trash on Freya approval+LIVE (dry-run blocks, Trash-first, never expunge); UI Move fixed (was rules-only, mail never moved — now mail+rule in one tap). TEST PASSED.
- Files: src/server.js src/ai.js src/gmail.js src/poller.js public/piles.html test.js. Undo: git revert.

## 2026-12-25 — 502 fix: listen localhost+tailnet (Diamond Karen, BeerCan; Andrea go)
- What/why: tailscale serve 8445 proxies 127.0.0.1:8811 but server bound tailnet-only → 502. HOST now comma-list, both bound.
- Files: src/server.js. Undo: git revert.

## 2026-12-25 — trash restore+empty, respect-trash (Diamond Karen, BeerCan; Andrea go)
- What/why: local-only trash (Gmail never touched); re-poll skips trashed; UI restore per mail + empty-trash (cleared return on next poll). Remote Gmail delete REVERTED per Andrea.
- Files: src/gmail.js src/poller.js src/server.js src/ai.js public/piles.html test.js. Undo: git revert.

## 2026-12-25 — all 14 piles always (Diamond Karen, BeerCan; Andrea go)
- What/why: empty piles (trash/spam/bank/appointment/…) listed with 0; batch move/approve examples in FREYA.md.
- Files: src/server.js test.js docs/FREYA.md. Undo: git revert.

## 2026-12-25 — Freya fast lane: unsure+delta+batch (Diamond Karen, BeerCan; Andrea go)
- What/why: summary counts+unsure only, delta cursor, key-locked move/approve/create/undo + batch endpoints, isUnsure helper, llms+FREYA scope.
- Files: src/rules.js src/server.js src/ai.js test.js docs/FREYA.md VERSIONE.txt. Undo: git revert.

## 2026-12-25 — Freya connector + 14 piles (Diamond Karen, BeerCan; Andrea go)
- What/why: piles bank/receipt/appointment/orders/parcels/accounts/newsletters, people allowlist-only (fallback newsletters), trash pile in API + mails, create-pile endpoint + UI button (rules follow, undo removes), FREYA.md scope doc, storeGmail pile refresh.
- Files: data/rules.json src/rules.js src/server.js src/gmail.js src/poller.js public/piles.html test.js docs/FREYA.md VERSIONE.txt. Undo: git revert.

## 2026-12-25 — PWA UI + tailnet bind (Diamond Karen, BeerCan; Andrea go)
- What/why: pretty mobile UI (seal header, Rome time, pile drill-down + move + undo, kill), PWA manifest + apple-touch-icon, /api/mails, HOST env (Rusty binds tailnet IP, never public).
- Files: public/piles.html public/manifest.webmanifest src/server.js test.js. Undo: git revert.

## 2026-12-25 — LIVE=1 go (Diamond Karen, BeerCan; Andrea go)
- What/why: Andrea authorized real send/delete; recorded pending AI key + server start on Rusty. Key is the real guard (approval length-checked only).
- Files: docs/GMAIL.md. Undo: git revert.

## 2026-12-25 — Gmail part (Diamond Karen, BeerCan; Andrea go)
- What/why: Gmail read-only IMAP (headers/snippets, UID dedupe, no STORE/DELETE), poller --gmail + report source tag, tile reads inbox truth, Proton manual (Pino clean + registry), Bridge frozen.
- Files: src/gmail.js src/poller.js src/report.js docs/GMAIL.md docs/PROTON.md data/proton-registry.json lib/piratemail.mjs (megaditta) test.js VERSIONE.txt .gitignore. Undo: git revert.

## 2026-12-25 — finish trial build (Diamond Karen, BeerCan; Andrea go)
- What/why: Mail tab piles/rules approve+undo, Parcels tab tracking extract, AI summary/read + send/delete gated (approval + LIVE flag, Trash-first, codes metadata-only), kill double-tap, Bridge login doc, test.js PASS.
- Files: src/server.js src/ai.js src/rules.js src/poller.js src/parcels.js public/piles.html docs/BRIDGE_LOGIN.md test.js. Undo: git revert.

## 2026-12-25 — scaffold trial week (Diamond Karen, BeerCan; Andrea go)
- What/why: existing mailbox, Bridge secret mode 600, home :8811, AI tailnet-only :8445. Poller headers/snippets JSONL, offline rules piles, report-first week, no send/delete, codes metadata-only.
- Files: src/poller.js src/rules.js src/ai.js src/report.js src/server.js public/piles.html data/rules.json. Undo: git revert.
