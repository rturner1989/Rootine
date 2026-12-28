# Achievements

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** TICKET-038 (#50), cable fix (#52), plant-delete cascade in TICKET-052 (#60, `84685c2`), TICKET-043 opt-out (#78, `7353cb0`), MilestoneNotifier removed (#82), broadcast validation (`150a97e`), TICKET-086 event cascade (#120), anniversary milestones and user time zones (#165), journal refresh on unlock (#168), achievement drawer rows (#169), one dispatcher and the list endpoint removed (#171), streak naming (#172), growth milestones (TICKET-121), TICKET-127 Milestones on Home

Supersedes `docs/achievements.md` (since removed). Its catalogue had drifted from the code.

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4 and 5.

## 1. Outline

**What it does.** People earn one-off trophies for milestones: their first plant, their first logged
care, a 7- or 30-day care streak, a 7- or 30-day visit streak, each of a plant's anniversaries, and each plant's first measurement and first new leaf. Each unlock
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
| Kind | Catalogue key: `first_plant`, `first_care_log`, `care_streak_7`, `care_streak_30`, `login_streak_7`, `login_streak_30`, `plant_anniversary`, `first_measurement`, `first_new_leaf`. |
| Trigger event | What a caller passes to the dispatcher: `plant_created`, `care_logged`, `daily_sweep`, `user_logged_in`, `journal_entry_saved`. |
| Per-source vs user-level | A per-source kind stores its source (`plant_anniversary`, `first_measurement` and `first_new_leaf`, all on a plant) and can unlock once per source and milestone. A user-level kind stores a nil source and unlocks once per user, even when the event that fired it came from a plant or care log. |
| Surface | `:toast` (default): broadcast on unlock. `:splash`: no broadcast, shown from the unseen queue. Only the two login streaks are splash. |
| `seen_at` | Set when a splash is dismissed. Meaningful only for splash kinds. |
| Milestone | `achievements.milestone`: the day count a plant anniversary was earned at (30, 100, then each yearly anniversary's day count). Part of the unique key; nil for every other kind. Also the older name for plant anniversaries (plan B6, `MilestoneNotifier`), which is why the Journal calendar still draws achievements as a "milestone" dot. |
| Visit streak / Care streak | The UI names for the login streak (Today's ring) and the care streak (Me's stat strip, the journal rail) (#172). The `login_streak_*` labels read "visit streak" to match. |

## 3. What exists

- **Catalogue:** `api/app/models/achievement_catalogue.rb`, a plain module holding `KINDS` and lookups by event and surface. §5.2
- **Model:** `Achievement` (`api/app/models/achievement.rb`) with `unlock!`, `check_triggers`, `mark_seen!`, and the `notify_user` / `broadcast_unlock` callbacks. §5.3–5.5
- **Triggers:** `Plant`, `CareLog` and `JournalEntry` enqueue `CheckAchievementsJob`. `NotificationsSweeperJob` (daily, 07:00 UTC) and `BaseController#touch_user_login` call `check_triggers` inline. §5.6–5.7
- **Delivery:** `AchievementNotifier` (bell and drawer) and `AchievementsChannel` (toast). §5.5, §5.8
- **API:** `GET /achievements`, `PATCH /achievements/:id`, `GET /achievements/unseen`. §7
- **Client:** `AchievementsListener` and `AchievementSplash`, both mounted in `AppLayout`, and Home's Milestones card (`home/Milestones.tsx`, on `useAchievements`). Journal entries and the Me page switch belong to other docs. §4

## 4. Front-end behaviour

### 4.1 Toast on unlock

- **What:** `AchievementsListener` subscribes to `AchievementsChannel` and shows a 6-second "Achievement unlocked" toast with the emoji and label. It then invalidates `queryKeys.achievements.list`, so the medal appears on Home (TICKET-127), and `queryKeys.journal.all`, because an unlock is a journal event and the timeline and calendar should show it (#168). A malformed payload skips the toast but still invalidates. The splash queue is left alone: toast kinds never enter it.
- **Why:**
  - The broadcast is a signal, and the schema-checked REST fetch stays the source of truth (`150a97e`).
  - There's no unsubscribe in cleanup because of the StrictMode refcount race. Both rules are shared with notifications, so they're documented in the notifications doc §5.7 (PR #52).
  - The hidden `achievements-cable-ready` marker exists only so e2e specs don't fire an unlock before the subscription lands. Action Cable doesn't replay missed broadcasts (`AchievementsListener.tsx:72`, PR #52).

### 4.2 Splash for login unlocks

- **What:** `AchievementSplash` shows the newest unseen splash achievement as a modal overlay. Continue marks it seen, and the next entry takes its place. Focus moves to Continue, Tab is trapped (`hooks/useFocusTrap`), and focus goes back to `<main>` on close. The unseen query has `staleTime: 0`.
- **Why:**
  - Login unlocks can't toast (§5.8).
  - The focus trap came from the TICKET-038 accessibility review (memory: project_ticket_038_review_outcomes).
  - The visual is a placeholder pending a trophy-room design (`AchievementSplash.tsx:9`).

### 4.3 Milestones on Home

- **What:** The latest twelve achievements as medals, newest first, with the count of all of them. Medals are buttons; the newest is chosen until another is picked, and a polite live line names the chosen one, when it was earned and whose it is (`metadata.plant_nickname`, or "for the whole house"). One earned while Home is open pops in first. With nothing earned, or no plants, there is no card; a failed request offers a retry.
  - Glyphs are FontAwesome by `kind` (`utils/milestoneGlyphs.ts`), with a medal for a kind the client doesn't know. The server's emoji stays on the toast and the splash.
  - The list refreshes on every unlock broadcast, after a plant or room is deleted, and on a new day once the profile has answered, because the day's first request is what earns a visit streak. Home's skeleton waits for the list's first attempt only.
- **Why:** v3 shell and Simple view doc, §6.8 and §8.6.

### 4.4 Elsewhere (pointers)

- **Bell and drawer rows, opt-out switch:** notifications doc §4 and §5.6. Achievement rows show the achievement's emoji on a sunshine disc under an "Achievement unlocked" eyebrow, with no plant avatar, and open the Journal filtered to achievements (#169).
- **Journal entries and calendar dots:** journal doc §5.1. The plant filter hides user-level achievements.
- **Me page:** shows only the Achievements notification switch. There is no achievements list on Me yet (the full list comes with v3's Me page): achievements live on Home, in Notifications and in the Journal (memory: project_me_page_scope). A trophy room on Me is a parked Phase 2/3 idea, along with login rewards and a battle pass (memory: project_login_rewards_idea, project_battle_pass_avatars_idea).

## 5. Decisions and justifications

### 5.1 A stored record, not a computed milestone

- **What:** Unlocks are rows in `achievements`. The v2 plan's B6 had instead computed 7/30/100/365-day milestones from `Plant.created_at` with no table.
- **Why:**
  - An achievement is earn-once, trophy style. That's distinct from notifications, which are transient, and from goals, which are in progress (`achievement.rb:3`).
  - Stored rows also feed later systems, such as quests that count earned achievements (memory: project_battle_pass_avatars_idea).

### 5.2 One catalogue, one dispatcher

- **What:** Each kind declares `emoji`, `label` (a string, or a lambda over the stored metadata), `notifier`, `trigger_event`, `condition`, and optionally `source_for`, `metadata_for`, `milestone_for` and `surface`. Callers only name an event.
  - **Adding a kind** with an existing event is one catalogue entry.
  - **Adding an event** also needs one call site that enqueues `CheckAchievementsJob` or calls `Achievement.check_triggers`.
- **Why:**
  - Adding an achievement should be a single edit (`achievement_catalogue.rb:3`, former `docs/achievements.md`).
  - A plain module is boring Rails. Promote it to a model only if Phase 2 needs runtime configuration (TICKET-038 DHH review; memory: project_ticket_038_review_outcomes).
  - Removing an entry leaves earned rows in place. Validation only runs on save, and `label` and `emoji` fall back (`achievement_catalogue.rb:5`).

### 5.3 "Once" is enforced by the database

- **What:** There's a unique index on `(user_id, kind, source_type, source_id, milestone)` with `NULLS NOT DISTINCT`. `unlock!` uses `find_or_initialize_by` and returns the existing row on a repeat. On a race it rescues `RecordNotUnique` and re-fetches. For a per-source kind it first locks the source's row and earns nothing if that is gone: no foreign key ties an achievement to its source, so a milestone saved just after its plant was deleted would otherwise stay for good.
- **Why:**
  - Postgres treats NULLs as distinct by default. The first index therefore let user-level kinds (nil source) duplicate, and the fix migration deleted the duplicates (`20260503144943_fix_achievements_unique_index_nulls_not_distinct.rb:2`, TICKET-038).
  - Index plus rescue is the standard Rails idiom (TICKET-038 DHH review).
  - `milestone` joined the key so a plant can earn more than one anniversary. Without it, the first anniversary a plant reached blocked every later one. The migration backfilled existing rows from `metadata.day_count` (`20261217120000_add_milestone_to_achievements.rb`, #165).

### 5.4 Per-source only where the source matters

- **What:** `source_for` lifts the plant for `plant_anniversary`, so each plant gets its own, and `milestone_for` adds the day count so each anniversary is separate. `first_measurement` and `first_new_leaf` lift the plant from the journal entry and have no milestone, so each plant earns each of them once. Every other kind stores a nil source and milestone.
- **Why:** One trophy per plant per anniversary, one per plant for a growth first, and once per user for global firsts and streaks (former `docs/achievements.md`).

### 5.5 Achievement is canonical, and delivery follows the commit

- **What:** Callers never call a notifier. `after_create` on `Achievement` saves `AchievementNotifier` when the kind sets `notifier: :achievement` and the user hasn't opted out, in the same transaction, so deleting the plant always takes both. The push to the bell waits for the commit (`api/config/initializers/noticed.rb`). `after_create_commit` broadcasts on `AchievementsChannel` when the surface is toast. The notification's `url` is `/journal?kinds=achievement` for every kind, since each one has a home in the Journal and user-level ones have no plant to open (`achievement_notifier.rb:22`, #169).
- **Why:** The unique row guarantees one unlock means one notification (former `docs/achievements.md`, "Coupling B"). The opt-out gates only the bell, not the toast (`7353cb0`); the details live in the notifications doc §5.6.

### 5.6 In-request events are checked in a job, against cached aggregates

- **What:** `Plant`, `CareLog` and `JournalEntry` enqueue `CheckAchievementsJob` after commit (a rain watering does not; a journal entry does when changed as well as when created), which only loads the user and source and calls `Achievement.check_triggers`. That is the one dispatcher (#171): it loads the user's earned `(kind, source_type, source_id, milestone)` keys once and skips those kinds before evaluating any condition, for the job and the inline callers in §5.7 alike. Conditions read cached `User` columns (`care_logs_count`, `current_care_streak_days`, `current_login_streak_days`), not scans. The two growth kinds read only the entry they are handed.
- **Why:**
  - Care logging should return in milliseconds (`check_achievements_job.rb:3`).
  - The cached aggregates avoid table scans.
  - One dispatcher: the job used to walk the catalogue itself and was the only path that skipped earned kinds, so login and the sweep re-ran condition queries and a change to one loop could miss the other (#171).
  - Conditions may read the raw streak column, not the lazy-decayed accessor, because they run right after the bump while the cache is fresh (`user.rb:243`).

### 5.7 Login and daily-sweep events are checked inline

- **What:** The first authenticated request of the user's calendar day bumps the login streak, then calls `check_triggers(:user_logged_in)` synchronously. "Day" follows the profile time zone: `BaseController` wraps every request in `Time.use_zone(current_user.time_zone)` (#165). The daily sweeper calls `check_triggers(:daily_sweep)` for every plant inside its own job, in the same per-user zone.
- **Why:**
  - Login runs inline so a splash unlock is committed before `GET /achievements/unseen` reads the queue (`base_controller.rb:16`, `3ef97a2`; auth doc §6).

### 5.8 Two surfaces: toast and splash

- **What:** Login-streak kinds are `surface: :splash`. They skip the broadcast and wait in `GET /achievements/unseen` until dismissed.
- **Why:** At login the cable subscription isn't ready, so a broadcast would be lost (`achievement.rb:143`, `achievement_catalogue.rb:29`).

### 5.9 Plant anniversaries

- **What:** Each daily sweep asks `Plant#anniversary` for the latest milestone the plant has reached on the user's date: day 30, day 100, then each yearly anniversary, counted from `acquired_at` and falling back to `created_at`. It unlocks `plant_anniversary` with that day count as the milestone, unless the plant already has it. The label ("100 days with Wilty", "1 year with Wilty") is built from `day_count`, `years` and `plant_nickname`, copied into `metadata` at unlock.
- **Why:**
  - Day 30 and day 100 come from the plan's milestone set (plan 2026-04-24 B6, `Plant::ANNIVERSARY_DAYS`). The plan's day 365 became every yearly anniversary (#165).
  - **Latest reached, not an exact-day match:** a missed sweep catches up the next day. Only the latest milestone is awarded, so a plant that missed several gets one notification rather than a burst (`plant.rb:272`, #165). The original exact-day check was stateless, but a sweep that didn't run that day lost the anniversary for good.
  - **`acquired_at` rather than `created_at`:** anniversaries first counted from `created_at` (the v2 plan's choice; `acquired_at` only arrived with TICKET-089, #127). Rob decided on 17 Dec to count from `acquired_at`, falling back to `created_at`, to match the age badge (backlog 105), and #165 shipped it.
  - **Nickname snapshot:** the label renders without loading the plant, and keeps the name the plant had when it earned the badge, even if it's later renamed or deleted (confirmed 2026-12-17).

### 5.10 Growth milestones

- **What:** `first_measurement` (📏 "First measurement of Monty") is earned by a plant's first `measurement` journal entry, and `first_new_leaf` (🍃 "Monty's first new leaf") by its first one with a new leaf. One entry can earn both. An edit that adds the first new leaf earns it too. The nickname is copied into `metadata` at unlock, as for anniversaries (§5.9). Both stay if the entry is later cleared or deleted; an entry already gone when the job runs earns nothing.
- **Why:** v3 server foundations §8.11.

### 5.11 Deleting a plant takes its trophies

- **What:** `Plant has_many :achievements, as: :source, dependent: :destroy` and `has_many :noticed_events, as: :record, dependent: :destroy`. Per-plant achievements and their notifications go with the plant, and user-level achievements survive.
- **Why:**
  - Left behind, per-plant achievements became cards linking to a 404 (`84685c2`, TICKET-052).
  - The events cascade closed leftover notifications (PR #120; plants doc §5.3).

### 5.12 No backfill

- **What:** Triggers fire only on new activity. Plants and streaks that predate a kind never unlock it. Anniversaries are a partial exception: because the sweep awards the latest milestone reached, a plant past day 30 with no row for that milestone earns it on the next sweep, including plants that predate #165 and plants whose `acquired_at` is backdated.
- **Why:** None was needed. If one is ever wanted, a rake task calling `unlock!` is idempotent through the unique index (former `docs/achievements.md`).

## 6. Impact on other areas

- **Notifications:** all nine kinds set `notifier: :achievement`, so every unlock is a bell row unless opted out (notifications doc §5.6).
- **Journal:** `JournalStream` reads `achievements` as one of its sources. The calendar's milestone dot and the stats rail's counts include them (journal doc §5.1).
- **Auth:** every authenticated endpoint can run the login checks on the day's first request (auth doc §6).
- **Care logging:** `CareLog` declares `update_user_aggregates` before `check_care_logged_achievements`. With `load_defaults 8.1`, after-commit callbacks run in the order they're declared, so the streak is bumped before the job is enqueued. Reordering them, or reading counters in a new kind, depends on that order (`care_log.rb:61`).
- **Plant, space and account delete:** these cascade as in §5.11. Account delete destroys the user's Noticed events first, user-level achievement events included (`user.rb:162`, #169).

## 7. APIs

Both remaining endpoints are scoped through `current_user`. Another user's id returns 404.

- **`GET /api/v1/achievements`:** every milestone the person has earned, seen or not, newest first. Returns `{ achievements: [...] }`. An earlier version was removed in #171 because nothing read it; it is back for the v3 Milestones list.
- **`PATCH /api/v1/achievements/:id`:** has no body and always marks the achievement seen (idempotent). Returns `{ achievement }`. It writes with `update_columns` so the save doesn't re-run validations (`achievement.rb:119`).
- **`GET /api/v1/achievements/unseen`:** splash-surface kinds with nil `seen_at`, newest first. Returns `{ achievements: [...] }`.
- **Cable:** `AchievementsChannel` `stream_for current_user`. The payload is the same `Achievement#as_json`.
- **`plant_id`:** every milestone carries it: the plant it was earned for (plant anniversaries, first measurement, first new leaf, which store the plant as their source), null for the rest (`Achievement#plant_id`). The house's gold dot reads it (house doc §9.9).

<details><summary>Achievement shape</summary>

```json
{ "id": 334, "kind": "plant_anniversary", "label": "100 days with Wilty", "emoji": "🏆",
  "earned_at": "2026-12-17T07:00:04.112Z", "seen_at": null,
  "metadata": { "day_count": 100, "plant_nickname": "Wilty" }, "plant_id": 41 }
```

</details>

## 8. Schema

| Table | Columns that matter | Constraints, indexes, notes |
| ----- | ------------------- | --------------------------- |
| `achievements` | `user_id`, `kind`, `source_type`/`source_id` (polymorphic, nullable), `milestone` (integer, nullable), `earned_at`, `seen_at`, `metadata` jsonb | Unique `(user_id, kind, source_type, source_id, milestone)` `NULLS NOT DISTINCT`. Indexes on `(user_id, seen_at)`, `(source_type, source_id)` and `earned_at`. FK to `users`. `kind` is validated against the catalogue. |
| `users` | `notify_achievements`, `care_logs_count`, `current_care_streak_days`, `current_login_streak_days`, `last_login_on` | The cached aggregates that conditions read. The preference defaults to true. |
