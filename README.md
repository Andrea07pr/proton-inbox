# proton-inbox (PirateMail, Rusty)

Existing mailbox (Andrea answer 1). Bridge password: Rusty secret file mode 600, never git/chat.
Home :8811, AI tailnet-only (host-scoped :8445, confirm no clash at deploy else pick free port + report).

Flow: Bridge IMAP localhost-only -> poller headers/snippets JSONL -> offline rules engine piles people/bills/security/codes/promo/spam.
Trial week report-first (src/report.js daily, AI proposes rule diffs, Andrea approves in piles.html).
After trial offline rules only, AI never classifies per-mail; AI = summary/read only.
Send/delete: POST gated one-time X-Andrea-Approval token + audit.log append. No delete/send without Andrea exact approval.
Codes: alert metadata-only, code value never in API/summary/AI output.

Files: src/poller.js src/rules.js data/rules.json src/ai.js public/piles.html src/report.js data/audit.log data/inbox.jsonl
