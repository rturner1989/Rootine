# Tech docs backlog

Shipped features with no as-built tech design doc, ranked. `/backfill-tech-docs <feature>` writes one
per run; mark the row Documented when it lands. Reorder freely: later runs edit rows, they don't
regenerate the table.

**Inventory:** 2026-11-12, against `main` @ `2d9061c`.

- **Churn:** commits touching the feature's files in the last 6 months, with fix commits in brackets.
- **Fan-in:** files outside the feature that use its hooks, models or endpoints.
- **Tacit:** decisions living only in memory, CLAUDE.md, comments or fix commits. Rated by hand.

The April specs (`docs/tech-design-docs/v1/2026-04-*` and `v2/2026-04-23-plantcare-design-v2.md`) predate most of the v2 build, so Partial coverage from them
is probably out of date.

## Top band

| # | Feature | Coverage | Churn | Fan-in | Tacit | Main paths | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Plant care scheduling | Partial: CLAUDE.md "Plant Scheduling", MVP spec | 7 (3) | H 17 | H: TICKET-048 schedule anchor, overdue sweep dropped, server owns calculation | `api/app/models/plant.rb`, `care_schedule.rb`, `care_log.rb`, `client/src/utils/care/status` | Documented: [2026-11-12-plant-care-scheduling.md](2026-11-12-plant-care-scheduling.md) |
| 2 | Auth & sessions | Partial: MVP spec §Authentication | 11 (2) | H 38 | H: refresh-cookie path coupled to cable mount (`api/config/routes.rb:29`), token rotation pending, trusted_proxies unset | `concerns/authenticatable.rb`, token models, `AuthContext`, `api/client.ts` | Documented: [2026-11-12-auth-and-sessions.md](2026-11-12-auth-and-sessions.md) |
| 3 | Species & Encyclopedia | Partial: encyclopedia space-matching spec | 34 (4) | M 8 | H: Perenual 100/day + cache, 7-day stale gate, cache-key bump rule | `species.rb`, `perenual_client.rb`, `pages/encyclopedia/` | Documented: [2026-11-12-species-and-encyclopedia.md](2026-11-12-species-and-encyclopedia.md) |
| 4 | Plants (CRUD + add flow) | Partial: UI spec §9–10 (v1) | 18 (5) | H 18 | H: self-managed AddPlant wizard (the space-move no-op was fixed in #119) | `plants_controller.rb`, `AddPlantContext`, `components/plants/` | Documented: [2026-11-12-plants.md](2026-11-12-plants.md) |
| 5 | Spaces & environment | Partial: WizardDialog spec | 18 (2) | H 15 | M: presets, archive, environment modifiers | `space.rb`, `controllers/api/v1/spaces/`, `House.tsx` | Documented: [2026-12-17-spaces-and-environment.md](2026-12-17-spaces-and-environment.md) |
| 6 | Journal + photos | Partial: calendar-alignment spec | 25 (4) | L 2 | H: TICKET-059–064, timeline + calendar merge, shared feed filtering | `journal_stream.rb`, `photo_feed.rb`, `feed_filtering.rb`, `components/journal/` | Documented: [2026-12-17-journal-and-photos.md](2026-12-17-journal-and-photos.md) |

## Mid band

| # | Feature | Coverage | Churn | Fan-in | Tacit | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 7 | Notifications | None | 13 (4) | L 5 | H: resolve / roll-off / close-on-nav lifecycle (#105), Organiser split, sweeper job | Documented: [2026-12-17-notifications.md](2026-12-17-notifications.md) |
| 8 | Onboarding | Partial: UI spec §7 (v1) | 9 (1) | M 11 | H: eager commit per step, resume from `step_reached` | Documented: [2026-12-17-onboarding.md](2026-12-17-onboarding.md) |
| 9 | Realtime (ActionCable) | None | 3 (0) | M 7 | H: three silent dev-setup gotchas, cookie path coupling. May fold into #2 or #7 | Documented: folded into [2026-12-17-notifications.md](2026-12-17-notifications.md) §5.7; cable auth in [2026-11-12-auth-and-sessions.md](2026-11-12-auth-and-sessions.md) §5.7 |
| 10 | Today / dashboard | Partial: UI spec §5 (v1) | 12 (4) | L 6 | M: one-click log vs Plant Detail dialog, intentionally split | Documented: [2026-12-17-today-and-dashboard.md](2026-12-17-today-and-dashboard.md) |
| 11 | Achievements | Partial: `docs/achievements.md` | 7 (2) | M 8 | M: Achievement is canonical, backfilling | Documented: [2026-12-17-achievements.md](2026-12-17-achievements.md) (supersedes `docs/achievements.md`) |
| 12 | API client + Zod boundary | Partial: TypeScript migration spec, CLAUDE.md | 10 (3) | H 24 | L: already written down | Documented: [2026-12-17-api-client-and-zod.md](2026-12-17-api-client-and-zod.md) |

## Low band

| # | Feature | Coverage | Churn | Fan-in | Status |
| --- | --- | --- | --- | --- | --- |
| 13 | Profile / Me | Partial: memory only | 10 (1) | L 2 | Documented: [2026-12-17-profile-and-me.md](2026-12-17-profile-and-me.md) |
| 14 | Weather | None (forecast-only rule lives in memory) | 2 (1) | L 2 | Documented: [2026-12-17-weather.md](2026-12-17-weather.md) |
| 15 | Organiser | None | 4 (1) | L 1 | Documented, then replaced in v3 (TICKET-124): [2026-12-17-organiser.md](2026-12-17-organiser.md) |
| 16 | Search | None | 6 (0) | M 8 | Documented, then replaced in v3 (TICKET-124): [2026-12-17-search.md](2026-12-17-search.md) |
| 17 | App shell & navigation | Partial: CLAUDE.md "Prefetch — selective, on intent" | 7 (2) | H 24 | Documented: [2026-12-17-app-shell-and-navigation.md](2026-12-17-app-shell-and-navigation.md) |
