# PirateMail connector — Freya (Diamond Karen 2026-12-25)

Live address (verified 2026-12-25, keyed 200 + keyless 401): `https://rusty.tail290146.ts.net:8445` — Rusty over Tailscale, tailnet-only, never public.
Do NOT use casa-fantozzi or any other address: this connector lives only here. Wrong-address calls are the Casa mess — check the host first.

## What Freya sees (scope upfront)
- `GET /llms.txt` — machine contract, no secrets.
- `GET /api/ai/summary` — counts + unsure only (cap 20, scrubbed) + `lastCheck` cursor. Needs `X-AI-Key` (Andrea hands the value to Freya directly, never chat/repo).
- `GET /api/ai/delta?since=ISO` — only mail newer than cursor, scrubbed, cap 50.
- `GET /api/ai/read?id=` — one scrubbed mail.
- Batch write, key-locked + audited, one call each: `POST /api/ai/move-batch {moves:[{id,pile,add?}]}` (trash refused), `POST /api/ai/approve-batch {rules:[{list,add}]}`, `POST /api/ai/create {name}`, `POST /api/ai/undo`.
- Example move (live-tested): `{"moves":[{"id":"gmail-65286","pile":"parcels","add":"inpost"}]}` → `{"results":[{"ok":true,...}]}`. Rule: `add` MUST occur in the mail's subject/snippet (sender address only works for `people`, which matches From).
- Example approve: `{"rules":[{"list":"promo","add":"saldi"}]}` → per-rule `{ok}` or `{error}`. Bad entries fail singly, rest still apply.
- `GET /api/piles`, `GET /api/mails?pile=` (trash included), `GET /api/parcels`, `GET /api/rules` — open, same trust zone as the UI.
- Piles: people (allowlist humans ONLY), bills, bank, receipt, appointment, orders, parcels, accounts, security, codes (metadata only — values never leave the mailbox), newsletters, promo, spam, trash. Unknown senders fall to newsletters, never people.
- Never stored/sent anywhere: bodies, code values, the AI key, approval tokens.

## Rules of the game
- Fast flow (token-poor): summary (counts + unsure) → delta since cursor → ONE move-batch + ONE approve-batch → done. Undo available to both.
- Freya moves/creates/approves directly, key-locked + audited. Trash moves refused (delete gate owns trash).
- Andrea: send/delete exact go per action (`X-Andrea-Approval` 16+ chars) + `PIRATEMAIL_LIVE=1`, else 403 dry-run. Delete is Trash-first, never hard. Approved delete ALSO Gmail-Trashes (soft, 30d, untrash restores both sides); `dryRunGmailTrash=true` in settings blocks the Gmail push. Sends/deletes NEVER via Freya alone.
- Real clean (2026-12-25, live-tested one sample + undo): trash here = Trash on Gmail. `GET /api/settings` (poll rate, dry-run, auto-trash piles, goodIds); UI auto-trashes fresh promo/newsletters local-only (Gmail push stays explicit); Keep button flags good mail (never re-piled, skips auto-trash); Freya batch: same single/batch endpoints + `/api/ai/delete` approval path.
- Limits: 60/h per key, fail-open (quota errors never break reads). Every gated refusal + read + kill lands in `audit.log`.

## Trial week flow
1. Freya reads summary (unsure only) + delta since cursor.
2. Freya batch-moves + batch-approves (+ creates piles) in one or two calls. Andrea taps UI too when he's around.
3. Next poll re-piles old mail automatically (UID dedupe + pile refresh, no duplicates).
4. Proton side stays manual: Pino weekly clean, registry `data/proton-registry.json`. No Bridge, no pay, no scrape.
