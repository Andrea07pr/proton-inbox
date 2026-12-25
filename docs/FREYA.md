# PirateMail connector — Freya (Diamond Karen 2026-12-25)

Live address (verified): `http://100.74.162.93:8811` — Rusty over Tailscale, tailnet-only, never public.
Do NOT use casa-fantozzi or any other address: this connector lives only here. Wrong-address calls are the Casa mess — check the host first.

## What Freya sees (scope upfront)
- `GET /llms.txt` — machine contract, no secrets.
- `GET /api/ai/summary` — piles + last 20 mails, scrubbed. Needs `X-AI-Key` (Andrea hands the value to Freya directly, never chat/repo).
- `GET /api/ai/read?id=` — one scrubbed mail.
- `GET /api/piles`, `GET /api/mails?pile=` (trash included), `GET /api/parcels`, `GET /api/rules` — open, same trust zone as the UI.
- Piles: people (allowlist humans ONLY), bills, bank, receipt, appointment, orders, parcels, accounts, security, codes (metadata only — values never leave the mailbox), newsletters, promo, spam, trash. Unknown senders fall to newsletters, never people.
- Never stored/sent anywhere: bodies, code values, the AI key, approval tokens.

## Rules of the game
- Freya PROPOSES in chat: rule diffs (`{list, add}`), new pile names. She MAY call `POST /api/rules/create {name}` herself (empty list, inert, audited, undo removes it).
- Andrea APPROVES: moves + word approvals happen only in his UI (or his explicit go). Freya never calls `/api/rules/approve`, `/api/ai/send`, `/api/ai/delete`.
- Send/delete: exact Andrea go per action (`X-Andrea-Approval` 16+ chars) + `PIRATEMAIL_LIVE=1`, else 403 dry-run. Delete is Trash-first, never hard.
- Limits: 60/h per key, fail-open (quota errors never break reads). Every gated refusal + read + kill lands in `audit.log`.

## Trial week flow
1. Freya reads summary → spots mis-piled mail → proposes `{list, add}` or a new pile name.
2. Andrea taps approve/move/add-category in the UI (or says go).
3. Next poll re-piles old mail automatically (UID dedupe + pile refresh, no duplicates).
4. Proton side stays manual: Pino weekly clean, registry `data/proton-registry.json`. No Bridge, no pay, no scrape.
