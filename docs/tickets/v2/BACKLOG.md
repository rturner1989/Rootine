# Ticket backlog

Low-priority work found by the tech-docs backfill (`docs/tech-design-docs/`). Each line becomes a full
`/ticket` when it's picked up, so it's written against the code as it is then rather than going stale here.

| Ticket | What | Source |
| --- | --- | --- |
| 090 Cache freshness sweep | A space edit doesn't refresh Today or Me's stats, though rescheduling moves vitality. A space delete leaves the journal and photos stale; a plant delete leaves photos stale (086 covers the delete hooks; check what's left). A new-achievement broadcast doesn't refresh the journal. The grouped-species key is a literal, not `queryKeys.species.grouped`. | spaces doc §9, journal doc §9 |
| 091 Species refresh + search | A Perenual refresh rewrites `watering_frequency_days` / `feeding_frequency_days` without rescheduling the plants that use the species. Search runs one `find_by` per Perenual result (up to ~20); one `where(external_id: …)` would do. | species doc §9 |
| 092 Hygiene | Dead code: `SpaceCard`, `useSpace` / `spaces.detail`, plus `CheckboxCardInput` and `MilestoneNotifier` (memory: dead code kept alive by tests). Onboarding Step 4 duplicates the environment axes instead of using `SpaceEnvFields`. Duplicate kind-emoji and dot maps in `Entry.tsx` and `StatsRail.tsx`. Stale comments: `Journal.tsx:24` (`fill`), `calendarGrid.ts:138`, `dashboard_controller.rb:44` vs `:58`. Edit space doesn't say plants will be rescheduled. | spaces, journal, scheduling docs §9 |
| 093 Auth leftovers | A failed `DELETE /session` leaves the refresh cookie valid while the UI signs out. Expired, revoked and used token rows are never purged. | auth doc §9 |

**Parked, fully written:**
- TICKET-081: care schedule anchor fixes (backdated logs, two day-count clocks, the 12-month bound, raise on a bad date).
- TICKET-084: reset-link expiry copy.

**Elsewhere:**
- Production configuration: `trusted_proxies`, refresh rotation, `force_ssl`, CSP, cable origins. Memory: pre-production checklist.
- The Encyclopedia identity question: a product decision, in memory.
- Plant Detail's 404 covering every error: the error-states sweep, in memory.
