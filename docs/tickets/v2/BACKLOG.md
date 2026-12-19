# Ticket backlog

Low-priority work found by the tech-docs backfill (`docs/tech-design-docs/`) and by ticket browser checks. Each line becomes a full
`/ticket` when it's picked up, so it's written against the code as it is then rather than going stale here.

| Ticket | What | Source |
| --- | --- | --- |
| 092 Hygiene | Duplicate kind-emoji and dot maps in `Entry.tsx` and `StatsRail.tsx`. Stale comments: `Journal.tsx:24` (`fill`), `calendarGrid.ts:138`, `dashboard_controller.rb:44` vs `:58` (the comment-standards pass may take these). | spaces, journal, scheduling docs §9 |
| 093 Auth leftovers | After two failed `DELETE /session` attempts the refresh cookie stays valid until it expires; the UI signs out and warns. Token rotation is still pending. | auth doc §9 |
| 098 Care date from the server | LogCareDialog sends the device's own "now" for today, so a device clock ahead of the server gets "can't be in the future". Omit `performed_at` when the picked date is today and let the server stamp it. | TICKET-081 browser check |
| 110 Reduced-motion onboarding | Onboarding Step 0 waits ~0.8s for the morph under reduced motion; it should show at once. Its entry delays come from `MORPH_SETTLED` in `Step0Welcome.tsx` with no reduced-motion branch, unlike `Welcome.tsx`. | TICKET-109 browser check |

**Fully written, not built:** TICKET-084 (reset-link expiry copy), 088, 089, 095, 096.

**Elsewhere:**
- Production configuration: `trusted_proxies`, refresh rotation, `force_ssl`, CSP, cable origins. Memory: pre-production checklist.
- The Encyclopedia identity question: a product decision, in memory.
- Plant Detail's 404 covering every error: the error-states sweep, in memory.
