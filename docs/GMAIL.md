# Gmail — Andrea hands, step-by-step (PirateMail)

1. Google account → Security → 2-Step Verification ON → App passwords → generate one named `PirateMail` → copy the 16-char code.
2. Rusty: `GMAIL_USER=you@gmail.com GMAIL_APP_PASSWORD=xxxx node ~/applicazioni/proton-inbox/src/poller.js --gmail` (env only — never chat, never git).
3. `node src/report.js` → total + piles. Re-poll safe: stable gmail UIDs dedupe, never re-stores.
4. No send/delete till Andrea go: 403 dry-run without approval + `PIRATEMAIL_LIVE=1`.

Read-only, forever: LOGIN/SELECT/FETCH-PEEK/LOGOUT only. No STORE, no EXPUNGE, no DELETE — no cleanup in Gmail, real samples stay.

## LIVE status
- 2026-12-25: Andrea said GO on `PIRATEMAIL_LIVE=1` (real send/delete armed).
- Live needs BOTH on Rusty where the server runs: `PROTON_AI_KEY=<Andrea mints>` + `PIRATEMAIL_LIVE=1`. Key = the real guard (approval header is length-checked only, so never leak the key).
- Pending Andrea hands: mint key, start server (see step 2), revoke the chat-exposed App Password.
Proton side stays manual: Pino weekly clean, see docs/PROTON.md.
