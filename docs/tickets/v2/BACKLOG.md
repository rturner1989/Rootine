# Ticket backlog

Low-priority work found by the tech-docs backfill (`docs/tech-design-docs/`) and by ticket browser checks. Each line becomes a full
`/ticket` when it's picked up, so it's written against the code as it is then rather than going stale here.

| Ticket | What | Source |
| --- | --- | --- |
| 093 Auth leftovers | After two failed `DELETE /session` attempts the refresh cookie stays valid until it expires; the UI signs out and warns. Token rotation is still pending. | auth doc §9 |

**Fully written, not built:** TICKET-084 (reset-link expiry copy), 088, 089, 095, 096.

**Elsewhere:**
- Production configuration: `trusted_proxies`, refresh rotation, `force_ssl`, CSP, cable origins. Memory: pre-production checklist.
- The Encyclopedia identity question: a product decision, in memory.
