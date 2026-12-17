# Ticket backlog

Low-priority work found by the tech-docs backfill (`docs/tech-design-docs/`) and by ticket browser checks. Each line becomes a full
`/ticket` when it's picked up, so it's written against the code as it is then rather than going stale here.

| Ticket | What | Source |
| --- | --- | --- |
| 090 Cache freshness sweep | A space edit doesn't refresh Today or Me's stats, though rescheduling moves vitality. A space delete leaves the journal and photos stale; a plant delete leaves photos stale (086 covers the delete hooks; check what's left). A new-achievement broadcast doesn't refresh the journal. The grouped-species key is a literal, not `queryKeys.species.grouped`. | spaces doc §9, journal doc §9 |
| 091 Species refresh + search | A Perenual refresh rewrites `watering_frequency_days` / `feeding_frequency_days` without rescheduling the plants that use the species. Search runs one `find_by` per Perenual result (up to ~20); one `where(external_id: …)` would do. | species doc §9 |
| 092 Hygiene | Dead code: `SpaceCard`, `useSpace` / `spaces.detail`, plus `CheckboxCardInput` (memory: dead code kept alive by tests; `MilestoneNotifier` already went in PR #82). Onboarding Step 4 duplicates the environment axes instead of using `SpaceEnvFields`. Duplicate kind-emoji and dot maps in `Entry.tsx` and `StatsRail.tsx`. Stale comments: `Journal.tsx:24` (`fill`), `calendarGrid.ts:138`, `dashboard_controller.rb:44` vs `:58`. Edit space doesn't say plants will be rescheduled. | spaces, journal, scheduling docs §9 |
| 093 Auth leftovers | A failed `DELETE /session` leaves the refresh cookie valid while the UI signs out. Expired, revoked and used token rows are never purged. | auth doc §9 |
| 097 Delete follow-ups | DeletePlantDialog renders its warning as children, so ConfirmDialog's new `aria-describedby` never reaches it: move it into `message`. After a delete, `useDeletePlant`'s invalidation refetches the deleted plant's detail and care logs (two 404s): `removeQueries` for them first. | TICKET-086 browser check |
| 098 Care date from the server | LogCareDialog sends the device's own "now" for today, so a device clock ahead of the server gets "can't be in the future". Omit `performed_at` when the picked date is today and let the server stamp it. | TICKET-081 browser check |
| 099 Focus after restore | Restoring an archived space on House removes its row and drops keyboard focus to the body; the toast announces it. Move focus to the restored room or the toggle. | TICKET-087 triad |
| 100 E2E test users pile up | Playwright specs sign up `test-*` users against the dev DB and never delete them (3,708 on 17 Dec). Add teardown, or a `rails runner` cleanup in the e2e script. | TICKET-087 browser check |
| 101 Age badge in years | Plant Detail's `ageLabel` stops at months, so a two-year-old plant reads "24 months with you". Add a ≥ 365-day branch. | TICKET-089 browser check |
| 104 Perenual image links expire | Perenual returns time-limited storage URLs (e.g. desert rose's `wasabisys.com` link now 403s), and we store them permanently on `Species#image_url`, so cards fall back to 🌿 once a link expires. Refresh the URL in `refresh_if_stale!`, or copy the image into Active Storage on first fetch. | Encyclopedia image flash (17 Dec) |
| 105 Plant anniversaries | Only a plant's first anniversary can ever unlock: the uniqueness key `(user, kind, source)` has no day, so after 30 days the 100- and 365-day checks find the existing row (`achievement.rb:74`) and stop. A missed daily sweep also skips an anniversary for good (exact-day match). Fix both: include the milestone in the key, and unlock any milestone reached but not yet earned. Count from `acquired_at`, falling back to `created_at` (Rob, 17 Dec). | Achievements doc §9 |

**Fully written, not built:** TICKET-084 (reset-link expiry copy), 088, 089, 095, 096.

**Elsewhere:**
- Production configuration: `trusted_proxies`, refresh rotation, `force_ssl`, CSP, cable origins. Memory: pre-production checklist.
- The Encyclopedia identity question: a product decision, in memory.
- Plant Detail's 404 covering every error: the error-states sweep, in memory.
