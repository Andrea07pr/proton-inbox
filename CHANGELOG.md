# CHANGELOG proton-inbox (PirateMail)

## 2026-12-25 — finish trial build (Diamond Karen, BeerCan; Andrea go)
- What/why: Mail tab piles/rules approve+undo, Parcels tab tracking extract, AI summary/read + send/delete gated (approval + LIVE flag, Trash-first, codes metadata-only), kill double-tap, Bridge login doc, test.js PASS.
- Files: src/server.js src/ai.js src/rules.js src/poller.js src/parcels.js public/piles.html docs/BRIDGE_LOGIN.md test.js. Undo: git revert.

## 2026-12-25 — scaffold trial week (Diamond Karen, BeerCan; Andrea go)
- What/why: existing mailbox, Bridge secret mode 600, home :8811, AI tailnet-only :8445. Poller headers/snippets JSONL, offline rules piles, report-first week, no send/delete, codes metadata-only.
- Files: src/poller.js src/rules.js src/ai.js src/report.js src/server.js public/piles.html data/rules.json. Undo: git revert.
