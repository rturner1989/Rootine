# Achievements

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** TICKET-038 (#50), cable fix (#52), plant-delete cascade in TICKET-052 (#60, `84685c2`), TICKET-043 opt-out (#78, `7353cb0`), MilestoneNotifier removed (#82), broadcast validation (`150a97e`), TICKET-086 event cascade (#120)

Supersedes `docs/achievements.md`, which now points here. Its catalogue had drifted from the code.

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4, 5 and 9.

## 1. Outline

**What it does.** People earn one-off trophies for milestones: their first plant, their first logged
care, a 7- or 30-day care streak, a 7- or 30-day visit streak, and a plant's anniversary. Each unlock
shows once as a toast or a full-screen splash, lands in the notifications bell, and stays in the Journal.

**How it works.**

- Every kind is one entry in `AchievementCatalogue`. Callers fire an event name, and the dispatcher
  unlocks every matching kind whose condition holds (§5.2).
- An `achievements` row is the earn-once record. A unique index enforces "once", and the notification
  and broadcast hang off the row's commit (§5.3, §5.5).
- Unlocks that happen mid-session toast over the cable. Login unlocks happen before the cable is up,
  so the client polls a splash queue instead (§5.8).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Kind | Catalogue key: `first_plant`, `first_care_log`, `care_streak_7`, `care_streak_30`, `login_streak_7`, `login_streak_30`, `plant_anniversary`. |
| Trigger event | What a caller passes to the dispatcher: `plant_created`, `care_logged`, `daily_sweep`, `user_logged_in`. |
| Per-source vs user-level | A per-source kind stores its source (today only `plant_anniversary`, on a plant) and can unlock once per source. A user-level kind stores a nil source and unlocks once per user, even when the event that fired it came from a plant or care log. |
| Surface | `:toast` (default): broadcast on unlock. `:splash`: no broadcast, shown from the unseen queue. Only the two login streaks are splash. |
| `seen_at` | Set when a splash is dismissed. Meaningful only for splash kinds. |
| Milestone | Older name for plant anniversaries (plan B6, `MilestoneNotifier`). The Journal calendar still draws achievements as a "milestone" dot. |

## 3. What exists

- **Catalogue:** `api/app/models/achievement_catalogue.rb`, a plain module holding `KINDS` and lookups by event and surface. §5.2
- **Model:** `Achievement` (`api/app/models/achievement.rb`) with `unlock!`, `check_triggers`, `mark_seen!`, and the `notify_user` / `broadcast_unlock` commit callbacks. §5.3–5.5
- **Triggers:** `Plant` and `CareLog` enqueue `CheckAchievementsJob`. `NotificationsSweeperJob` (daily, 07:00 UTC) and `BaseController#touch_user_login` call `check_triggers` inline. §5.6–5.7
- **Delivery:** `AchievementNotifier` (bell and drawer) and `AchievementsChannel` (toast). §5.5, §5.8
- **API:** `PATCH /achievements/:id`, `GET /achievements/unseen`. §7
- **Client:** `AchievementsListener` and `AchievementSplash`, both mounted in `AppLayout`. Journal entries and the Me page switch belong to other docs. §4

## 4. Front-end behaviour

### 4.1 Toast on unlock

- **What:** `AchievementsListener` subscribes to `AchievementsChannel` and shows a 6-second "Achievement unlocked" toast with the emoji and label. It then invalidates the `['achievements']` queries. A malformed payload skips the toast but still invalidates.
- **Why:**
  - The broadcast is a signal, and the schema-checked REST fetch stays the source of truth (`150a97e`).
  - There's no unsubscribe in cleanup because of the StrictMode refcount race. Both rules are shared with notifications, so they're documented in the notifications doc §5.7 (PR #52).
  - The hidden `achievements-cable-ready` marker exists only so e2e specs don't fire an unlock before the subscription lands. Action Cable doesn't replay missed broadcasts (`AchievementsListener.tsx:74`, PR #52).

### 4.2 Splash for login unlocks

- **What:** `AchievementSplash` shows the newest unseen splash achievement as a modal overlay. Continue marks it seen, and the next entry takes its place. Focus moves to Continue, Tab is trapped, and focus goes back to `<main>` on close. The unseen query has `staleTime: 0`.
- **Why:**
  - Login unlocks can't toast (§5.8).
  - The focus trap came from the TICKET-038 accessibility review (memory: project_ticket_038_review_outcomes).
  - The visual is a placeholder pending a trophy-room design (`AchievementSplash.tsx:7`).

### 4.3 Elsewhere (pointers)

- **Bell and drawer rows, opt-out switch:** notifications doc §4 and §5.6.
- **Journal entries and calendar dots:** journal doc §5.1. The plant filter hides user-level achievements.
- **Me page:** shows only the Achievements notification switch. There is no achievements list on Me, and none on Today or in the Organiser, whose comment says achievements live in Notifications (`OrganiserDrawer.tsx:16`; memory: project_me_page_scope). A trophy room on Me is a parked Phase 2/3 idea, along with login rewards and a battle pass (memory: project_login_rewards_idea, project_battle_pass_avatars_idea).

## 5. Decisions and justifications

### 5.1 A stored record, not a computed milestone

- **What:** Unlocks are rows in `achievements`. The v2 plan's B6 had instead computed 7/30/100/365-day milestones from `Plant.created_at` with no table.
- **Why:**
  - An achievement is earn-once, trophy style. That's distinct from notifications, which are transient, and from goals, which are in progress (`achievement.rb:3`).
  - Stored rows also feed later systems, such as quests that count earned achievements (memory: project_battle_pass_avatars_idea).

### 5.2 One catalogue, one dispatcher

- **What:** Each kind declares `emoji`, `label` (a string, or a lambda over the stored metadata), `notifier`, `trigger_event`, `condition`, and optionally `source_for`, `metadata_for` and `surface`. Callers only name an event.
  - **Adding a kind** with an existing event is one catalogue entry.
  - **Adding an event** also needs one call site that enqueues `CheckAchievementsJob` or calls `Achievement.check_triggers`.
- **Why:**
  - Adding an achievement should be a single edit (`achievement_catalogue.rb:3`, former `docs/achievements.md`).
  - A plain module is boring Rails. Promote it to a model only if Phase 2 needs runtime configuration (TICKET-038 DHH review; memory: project_ticket_038_review_outcomes).
  - Removing an entry leaves earned rows in place. Validation only runs on save, and `label` and `emoji` fall back (`achievement_catalogue.rb:5`).

### 5.3 "Once" is enforced by the database

- **What:** There's a unique index on `(user_id, kind, source_type, source_id)` with `NULLS NOT DISTINCT`. `unlock!` uses `find_or_initialize_by` and returns the existing row on a repeat. On a race it rescues `RecordNotUnique` and re-fetches.
- **Why:**
  - Postgres treats NULLs as distinct by default. The first index therefore let user-level kinds (nil source) duplicate, and the fix migration deleted the duplicates (`20260503144943_fix_achievements_unique_index_nulls_not_distinct.rb:2`, TICKET-038).
  - Index plus rescue is the standard Rails idiom (TICKET-038 DHH review).

### 5.4 Per-source only where the source matters

- **What:** `source_for` lifts the plant for `plant_anniversary`, so each plant gets its own. Every other kind stores a nil source.
- **Why:** One trophy per plant for anniversaries, and once per user for global firsts and streaks (former `docs/achievements.md`).

### 5.5 Achievement is canonical, and delivery follows the commit

- **What:** Callers never call a notifier. `after_create_commit` on `Achievement` delivers `AchievementNotifier` when the kind sets `notifier: :achievement` and the user hasn't opted out. It also broadcasts on `AchievementsChannel` when the surface is toast. The notification's `url` is `/plants/:id` for a plant source and nil otherwise.
- **Why:** The unique row guarantees one unlock means one notification (former `docs/achievements.md`, "Coupling B"). The opt-out gates only the bell, not the toast (`7353cb0`); the details live in the notifications doc §5.6.

### 5.6 In-request events are checked in a job, against cached aggregates

- **What:** `Plant` and `CareLog` enqueue `CheckAchievementsJob` after commit, which calls `Achievement.check_triggers`. The dispatcher loads the user's earned `(kind, source_type, source_id, milestone)` keys once and skips those kinds before evaluating any condition; the inline callers in §5.7 get the same skip. Conditions read cached `User` columns (`care_logs_count`, `current_care_streak_days`, `current_login_streak_days`), not scans.
- **Why:**
  - Care logging should return in milliseconds (`check_achievements_job.rb:3`).
  - The cached aggregates avoid table scans.
  - Conditions may read the raw streak column, not the lazy-decayed accessor, because they run right after the bump while the cache is fresh (`user.rb:215`).

### 5.7 Login and daily-sweep events are checked inline

- **What:** The first authenticated request of the day (UTC) bumps the login streak, then calls `check_triggers(:user_logged_in)` synchronously. The daily sweeper calls `check_triggers(:daily_sweep)` for every plant inside its own job.
- **Why:**
  - Login runs inline so a splash unlock is committed before `GET /achievements/unseen` reads the queue (`base_controller.rb:9`, `3ef97a2`; auth doc §6).

### 5.8 Two surfaces: toast and splash

- **What:** Login-streak kinds are `surface: :splash`. They skip the broadcast and wait in `GET /achievements/unseen` until dismissed.
- **Why:** At login the cable subscription isn't ready, so a broadcast would be lost (`achievement.rb:132`, `achievement_catalogue.rb:26`).

### 5.9 Plant anniversaries

- **What:** Each daily sweep unlocks `plant_anniversary` for a plant whose age is exactly 30, 100 or 365 days, counting from `created_at` on the UTC date. The label is built from `day_count` and `plant_nickname`, which are copied into `metadata` at unlock.
- **Why:**
  - The anniversary days come from the plan's milestone set (plan 2026-04-24 B6, `PLANT_ANNIVERSARY_DAYS`).
  - **Exact-day match:** the daily sweep only asks "is today day N?", so the check stays stateless (confirmed 2026-12-17). The cost is in Known gaps: a missed sweep skips that anniversary.
  - **`created_at` rather than `acquired_at`:** `acquired_at` didn't exist when anniversaries were built (it arrived with TICKET-089, #127). Counting from `created_at` was also the v2 plan's (plan 2026-04-24 B6: "Computed from `Plant.created_at`"). Rob decided on 17 Dec that they should count from `acquired_at`, falling back to `created_at`, to match the age badge (backlog 105).
  - **Nickname snapshot:** the label renders without loading the plant, and keeps the name the plant had when it earned the badge, even if it's later renamed or deleted (confirmed 2026-12-17).
- **Inferred:**
  - Exact match keeps the condition stateless.
  - `acquired_at` didn't exist until TICKET-089 (#127), and it's optional.
  - The snapshot lets the label render without loading the plant.
  - Two of these have side effects; see §9.

### 5.10 Deleting a plant takes its trophies

- **What:** `Plant has_many :achievements, as: :source, dependent: :destroy` and `has_many :noticed_events, as: :record, dependent: :destroy`. Per-plant anniversaries and their notifications go with the plant, and user-level achievements survive.
- **Why:**
  - Left behind, per-plant achievements became cards linking to a 404 (`84685c2`, TICKET-052).
  - The events cascade closed leftover notifications (PR #120; plants doc §5.3).

### 5.11 No backfill

- **What:** Triggers fire only on new activity. Plants and streaks that predate a kind never unlock it.
- **Why:** None was needed. If one is ever wanted, a rake task calling `unlock!` is idempotent through the unique index (former `docs/achievements.md`).

## 6. Impact on other areas

- **Notifications:** all seven kinds set `notifier: :achievement`, so every unlock is a bell row unless opted out (notifications doc §5.6).
- **Journal:** `JournalStream` reads `achievements` as one of its four sources. The calendar's milestone dot and the stats rail's counts include them (journal doc §5.1).
- **Auth:** every authenticated endpoint can run the login checks on the day's first request (auth doc §6).
- **Care logging:** `CareLog` declares `update_user_aggregates` before `check_care_logged_achievements`. With `load_defaults 8.1`, after-commit callbacks run in the order they're declared, so the streak is bumped before the job is enqueued. Reordering them, or reading counters in a new kind, depends on that order (`care_log.rb:48`).
- **Plant, space and account delete:** these cascade as in §5.10. Account delete leaves user-level achievement events orphaned (notifications doc §9).

## 7. APIs

Both endpoints are scoped through `current_user`. Another user's id returns 404.

- **`GET /api/v1/achievements`:** removed in #171; it had no consumer once `AchievementsWidget` went.
- **`PATCH /api/v1/achievements/:id`:** has no body and always marks the achievement seen (idempotent). Returns `{ achievement }`. It writes with `update_columns` so the save doesn't re-run validations (`achievement.rb:106`).
- **`GET /api/v1/achievements/unseen`:** splash-surface kinds with nil `seen_at`, newest first. Returns `{ achievements: [...] }`.
- **Cable:** `AchievementsChannel` `stream_for current_user`. The payload is the same `Achievement#as_json`.

<details><summary>Achievement shape</summary>

```json
{ "id": 334, "kind": "plant_anniversary", "label": "100 days with Wilty", "emoji": "🏆",
  "earned_at": "2026-12-17T07:00:04.112Z", "seen_at": null,
  "metadata": { "day_count": 100, "plant_nickname": "Wilty" } }
```

</details>

## 8. Schema

| Table | Columns that matter | Constraints, indexes, notes |
| ----- | ------------------- | --------------------------- |
| `achievements` | `user_id`, `kind`, `source_type`/`source_id` (polymorphic, nullable), `earned_at`, `seen_at`, `metadata` jsonb | Unique `(user_id, kind, source_type, source_id)` `NULLS NOT DISTINCT`. Indexes on `(user_id, seen_at)`, `(source_type, source_id)` and `earned_at`. FK to `users`. `kind` is validated against the catalogue. |
| `users` | `notify_achievements`, `care_logs_count`, `current_care_streak_days`, `current_login_streak_days`, `last_login_on` | The cached aggregates that conditions read. The preference defaults to true. |

## 9. Known gaps

- ~~**Only the first anniversary a plant reaches can ever unlock.** The unique key has no day in it, so once a plant has a `plant_anniversary` row, the 100- and 365-day checks find that row and return it. Nothing new unlocks, and nothing is notified (`achievement.rb:74`, `achievement_catalogue.rb:34`). No test covers a second anniversary. All 10 dev rows are day 100, from plants that missed day 30.~~ Fixed in #165.
- ~~**A missed sweep skips an anniversary for good.** The condition is an exact day match, so if the 07:00 UTC sweep doesn't run that day, the plant never earns it (`achievement_catalogue.rb:58`).~~ Fixed in #165.
- ~~**The index endpoint and `AchievementsWidget` have no consumer.** `organiser/AchievementsWidget.tsx` and `useAchievements` have been unmounted since TICKET-038 and are kept alive only by their test. `GET /achievements` exists only for them. (Same dead-with-tests pattern as memory: project_dead_code_with_tests.)~~ Fixed in #171. All three are deleted.
- ~~**Two dispatch loops.** `Achievement.check_triggers` and `CheckAchievementsJob#perform` each walk the catalogue; only the job skips kinds already earned. A change to one can miss the other.~~ Fixed in #171.
- ~~**Pointers:** the journal isn't refreshed by an unlock broadcast (journal doc §9). Achievement rows in the drawer look like plant rows (notifications doc §9).~~ Fixed in #168 and #169.
