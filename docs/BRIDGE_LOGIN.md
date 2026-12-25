# Bridge login — Andrea hands, step-by-step (PirateMail)

Bridge runs on Rusty only, localhost:1143. Secret in Rusty `~/.proton-bridge-secret` mode 600. Never git/chat.

1. Rusty: `protonmail-bridge --cli` → login with Proton user + Bridge password (from Proton settings).
2. Rusty: check `ss -ltn | grep 1143` shows 127.0.0.1:1143.
3. Rusty: `node ~/applicazioni/proton-inbox/src/poller.js` → expect `bridge localhost:1143 OPEN`.
4. BeerCan first poll: `node src/poller.js` → `OFF` is fine (Bridge lives on Rusty); real count comes from Rusty `data/inbox.jsonl`.
5. First real count: on Rusty after poll, `node src/report.js` → total + piles.
6. No send/delete till Andrea go: server returns 403 dry-run even with approval until `PIRATEMAIL_LIVE=1`.

Codes: metadata-only everywhere (summary/read/parcels never show the value).
Trash-first: delete moves inbox line → `data/trash.jsonl`, never hard-deletes.
Kill: double-tap (tap 1 arms 60s, tap 2 + Parrot confirms). Single tap never kills.
