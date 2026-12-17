# Today and the dashboard

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** TICKET-009 v1 Today (#32), TICKET-038 R2 Today rewrite (#50), TICKET-052 empty and error states plus the first-plant flow (#60), TICKET-068 calendar visual alignment (#73), streak label (#96), widget error states (commit 60c90fb), skeletons TICKET-095 (#130), card skeletons (#151, #152)

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4, 5 and 7.

## 1. Outline

**What it does.** Today is the home page: a greeting with the visit streak, the weather, a few
"Heads up" nudges, the week ahead with the selected day's care rituals, and every plant as a tile.
Care is logged from here with one tap. New users get an empty state that walks them to their first
space and plant.

**How it works.**

- One endpoint, `GET /dashboard`, returns everything Today needs: the day's tasks, a week of dot
  counts, the plants needing care, streaks and stats (§7).
- The rituals list and the week's dots come from the same rule: a task counts on every day from its
  due date until it's done (§5.1).
- Care logged from Today is one tap with no form; Plant Detail keeps the full dialog (§4.4).
- Picking a day in the week refetches the dashboard for that date and shows read-only rituals (§4.3).

Due dates, status and the calendar-day clock come from the scheduling doc
(`2026-11-12-plant-care-scheduling.md` §5.4–5.5). Loading skeletons and page transitions come from the
app shell doc (`2026-12-17-app-shell-and-navigation.md` §4.3–4.4).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Ritual (task) | One water or feed due for one plant, on or before the selected date. Built by `Plant#build_task` (`api/app/models/plant.rb:193`). `due_state` is `overdue` or `due_today`, never `due_soon`. |
| Visit streak | Consecutive days with an authenticated request (`current_login_streak_days`). Shown on Today's ring as "Day streak". |
| Care streak | Consecutive days with a care log (`current_care_streak_days`). Drives the streak-at-risk tile, and the journal's "Care streak". |
| Effective streak | The stored streak, or 0 if the last activity was before yesterday. Streaks decay when read, not by a job (`user.rb:213`). |
| Vitality | The average of a per-status score over every plant's water and feed status, as a percentage (`user.rb:260`). Shipped by the dashboard, shown on Me. |

## 3. What exists

- **API:** `GET /api/v1/dashboard` (`api/app/controllers/api/v1/dashboard_controller.rb`), with an optional `date`. §7
- **Model methods:** `User#tasks_on`, `#effective_current_*_streak_days`, the streak bumps (`api/app/models/user.rb`); `Plant#tasks_on` and `#build_task` (`plant.rb:146`). §5
- **Client page:** `client/src/pages/Today.tsx`, reading `useDashboard` and `usePlants`. §4
- **Client components** (`client/src/components/today/`):
  - `TodayHeader` and `StreakStat`;
  - `WeatherWidget` (strip on Today, card in the Organiser) and `LocationButton`;
  - `Highlights` ("Heads up");
  - `week/WeekCard`, `WeekStrip`, `DayRituals` ("This week");
  - `PlantsRow` ("What you've got");
  - `StartJungleDialog`.
- **Shared plant actions:** `components/plants/QuickDialog.tsx` and `ActionWheel.tsx`, the one-tap care surfaces. §4.4

## 4. Front-end behaviour

### 4.1 Three page states, and an empty state per missing step

- **What:**
  - **First load:** the header renders straight away and a skeleton fills the body (`Today.tsx:26`). A failed dashboard fetch shows a full-page 500 with Try again. Widgets with their own query (the weather strip, the week strip's days, the streak ring) draw their own skeletons (§4.3, §4.6).
  - **No spaces:** "Start your jungle" opens `StartJungleDialog`: pick or name a space, pick a species, fill in details, then land on the new plant's page.
  - **Spaces but no plants:** "Your jungle starts here" opens the shared Add Plant dialog.
  - **Otherwise:** weather strip, Heads up, This week, What you've got, top to bottom.
- **Why:**
  - A plant needs a space (`plants.space_id` is not null, plants doc §8), so a user with no space can't use Add Plant directly. The first-plant flow does all three steps in one dialog (PR #60).
  - The flow archives a space the user abandons (spaces doc §5.5).
  - Skeletons key off first load only (app shell doc §5.7).
  - Cards covered by the page skeleton carry no loading branch of their own; widgets on a separate query, or mounted elsewhere too, keep one (CLAUDE.md "Loading states" and "Cards").

### 4.2 Heads up

- **What:** Up to three tiles for plants with something overdue (deduplicated across water and feed), then a streak-at-risk tile when the care streak is at least 3 days and rituals remain. If neither fires, one "Find your next plant" tile links to the Encyclopedia. A plant tile opens `QuickDialog`; the streak tile scrolls to the rituals.
- **Why:**
  - Deduplicating stops a plant overdue for both water and feed showing twice (`Highlights.tsx:180`).
  - The cap of three keeps overdue tiles on one row of the desktop grid, so the card doesn't grow into a wall; the 3-day streak threshold is where a streak becomes worth protecting, since a one- or two-day streak isn't worth a nudge (confirmed 2026-12-17).
  - The discover fallback means the card always offers something useful to do, never an empty card (confirmed 2026-12-17; also commit 3ef97a2, whose Highlights comment lists a "fallback discover prompt" among the tiles).

### 4.3 This week

- **What:**
  - A seven-day strip, each day showing the weekday, date, the forecast icon and water and feed counts. Today is marked with an emerald ring and label.
  - Picking a day refetches the dashboard with `?date=` and lists that day's rituals. Rituals are sorted overdue first.
  - **Today's rows act:** tap opens the action wheel; on phones a right-to-left swipe past 96px (or a fast flick) logs the row's care.
  - **Other days are read-only** previews, rendered as plain rows, not disabled buttons.
  - **Loading:** while the forecast loads, the strip draws seven placeholder chips in the loaded chips' frame, and scrolls the selected day into view once the real chips arrive (`WeekStrip.tsx:30`, `:70`). `DayRituals` draws `Skeleton.Rows` while loading (`DayRituals.tsx:61`); on Today the page skeleton covers the first load and a picked day holds the previous rituals (§4.8), so that branch rarely shows.
- **Why:**
  - Tapping a day to filter rituals, with dots for what's scheduled, was approved to ship and revisit once there's real data (memory: project_today_calendar_redesign).
  - The strip shares the journal calendar's dot colours, not its behaviour: Today's strip picks a day, the journal browses history (TICKET-068, #73; memory: project_today_week_journal_calendar_alignment, reference_care_dots).
  - Future days are "previewing what's coming, not acting on it" (`DayRituals.tsx:47`). Plain rows stop screen readers announcing "button, unavailable" (memory: project_ticket_038_review_outcomes).
  - The swipe is right-to-left to match iOS (`DayRituals.tsx:120`). The 96px threshold is far enough that a scroll or a stray swipe won't log care, and short enough to be easy on purpose (confirmed 2026-12-17).
  - The strip's days come from the weather forecast rather than the calendar: it was designed to show weather and care dots together, and the forecast already gives seven local days (confirmed 2026-12-17; also TICKET-038, "7-day strip with weather + care dots"). A failed forecast means no days, which is a gap (§9).
  - The placeholder chips share `CHIP_FRAME_CLASSES` with the real chips so the two can't drift; before them the strip rendered nothing until the forecast arrived (PR #152).

### 4.4 One-tap care

- **What:** Every Today surface logs care in one tap, timestamped now: the plant tiles and Heads up tiles open `QuickDialog` (status for water and feed, an always-open wheel, "Open full detail"), and ritual rows open the action wheel or swipe. The wheel has Water, Feed, Photo and Doctor, plus two disabled "Coming soon" spokes. Doctor goes to Plant Detail.
- **Why:**
  - Today is the fast triage path; Plant Detail is where the user is deliberately on one plant, so it keeps `LogCareDialog` with date and notes. Don't route Today through the dialog; add a "+ details" modifier if that's ever wanted (memory: project_log_care_ux_split; TICKET-049). Scheduling doc §4.2 has the clock consequences.
  - The disabled spokes show what's coming without rebalancing the wheel later (`ActionWheel.tsx:13`).
  - The swipe toasts only after the log succeeds (TICKET-038 review pass 3). The wheel doesn't yet (§9).

### 4.5 Plants row

- **What:** An Add a plant tile, then every plant with a mood badge (thriving, needs water, wilting) from its server status. A plant that moves from needing care to thriving pulses once.
- **Why:** The mood maps server-shipped `water_status` and `feed_status` (CLAUDE.md "Server owns business calculations"). The pulse fires only on that transition, so plants that were already thriving don't pulse on every refetch (`PlantsRow.tsx:98`).

### 4.6 Header, streak and weather

- **What:**
  - **Greeting** by the device's hour. The **ring** shows the visit streak filling toward 7, 30, 100, then 365 days.
  - **The weather strip:** today's conditions, overnight low and tomorrow.
    - With no saved location, the forecast is for Greenwich and the strip shows **Use my location**. That saves the browser's coordinates to the profile as "Your location" and refetches the weather.
    - On an insecure origin it says so instead of asking.
    - While the forecast loads, the strip shows a skeleton at its loaded size (`WeatherWidget.tsx:96`).
  - **While the dashboard loads,** the ring shows placeholder bars in its centre, not a number (`StreakStat.tsx:61`).
  - **Organiser:** on Today the drawer holds only Goals; elsewhere it adds the weather card and the streak.
- **Why:**
  - The milestones port the v2 mockup (`StreakStat.tsx:14`, mockup 17).
  - The ring is labelled "Day streak" so it isn't mistaken for the journal's care streak (PR #96).
  - The loading placeholder replaced a "0", which read as a lost streak rather than one on its way (`StreakStat.tsx:59`, PR #152).
  - The ring shows the visit streak to reward opening the app each day; the care streak drives the at-risk nudge instead (confirmed 2026-12-17). This supersedes the v2 spec's Streak, "days attended to jungle" where anything logged counts (`docs/specs/2026-04-23-plantcare-design-v2.md` §3.1e Game primitives); Rob decided on 17 Dec to keep the visit streak and noted it in the spec.
  - Greenwich gives the widgets something to render before a location exists (`user.rb:94`).
  - Use my location only appears at the default location because once a real location is saved there's nothing left to prompt (confirmed 2026-12-17). That leaves no way to change a saved location today; Rob decided (17 Dec) the control belongs on Me, planned not shipped (Me doc §9).
  - Browsers refuse geolocation on insecure origins with a fake denial (`LocationButton.tsx:47`, commit b8f1b0b).
  - The Organiser drops what Today's body already shows (`OrganiserDrawer.tsx:12`; memory: project_organiser_vs_notifications_scope). The Organiser itself is its own doc (backlog #15).
  - Weather is forecast-only, with no history (memory: reference_open_meteo_client; weather is backlog #14).

### 4.7 Errors in small places

- **What:** The streak ring keeps its 72px size on error and swaps its centre for a retry glyph. The weather strip shows an inline `WidgetError`.
- **Why:** A block error would break the header and the Organiser card, which both budget for exactly the ring (commit 60c90fb).

### 4.8 Cache

- **What:** Today reads the undated key `['dashboard']`; a picked day reads `['dashboard', date]` (`queryKeys.ts:22`). Previous data is held while a new day loads. Plant, care-log and space create, archive, unarchive and delete invalidate `dashboard`; weather has a 15-minute staleTime.
- **Why:**
  - Today passes no date so it shares the key with `StreakStat`, which reads the dashboard too (`Today.tsx:67`).
  - Holding previous data stops the rituals flashing empty on a day change (`useDashboard.ts:6`).
  - The general rule is CLAUDE.md "Mutation cache pattern". Space edit is the exception (§9).

## 5. Decisions and justifications

### 5.1 Tasks and dots are cumulative

- **What:** `User#tasks_on(date)` returns every water and feed whose next due date is on or before `date`. `tasks_by_day` counts the same thing for each of the next seven days, so an overdue plant adds to every day until it's cared for.
- **Why:** So the dots match the ritual count for that day exactly (`dashboard_controller.rb:59`, PR #50). Overdue care is outstanding now; the journal calendar puts it on today for the same reason (scheduling doc §5.8).

### 5.2 Rituals are a payload the model builds

- **What:** `Plant#build_task` returns the row Today renders: an id, kind, nickname, personality, `due_state` and a ready-made `due_label` ("2 days overdue", "Due today", "Due Wed 8 May").
- **Why:** The label wording is computed relative to `Date.current` on the server. The DHH review accepted a presenter-shaped hash on the model (memory: project_ticket_038_review_outcomes). The type is deliberately separate from the journal's scheduled entries, because it covers only what's due now (`client/src/types/dashboard.ts:6`).

### 5.3 Two streaks, cached, decaying on read

- **What:**
  - **Care streak:** bumped by each care log.
  - **Visit streak:** bumped by the first authenticated request of each day (auth doc §6).
  - Both are stored columns with a longest-ever partner, and read through `effective_*`, which returns 0 once the last activity is older than yesterday.
  - `recompute_aggregates!` rebuilds the care streak from logs; the visit streak has no raw source to rebuild from.
- **Why:**
  - Splitting care from visits came with the R2 rewrite (PR #50).
  - Bumps are O(1) and never scan care logs (`user.rb:185`).
  - Decay on read means no nightly job, and achievement checks read the raw column at bump time, when it's fresh (`user.rb:213`).

### 5.4 Vitality excludes unknown

- **What:** Each plant contributes a water and a feed score: healthy 100, due soon 75, due today 50, overdue 25. `unknown` is skipped. No plants is 0.
- **Why:** Skipping `unknown` stops a new plant with no feed signal dragging the score to half-dead (`user.rb:85`). The score values are four even steps from healthy down to overdue, simple to read as a percentage (confirmed 2026-12-17). The steps are a deliberate Phase 1 simplification of the v2 spec's 0–100 per-plant health score rolled up from mood history, photo cadence and overdue incidents, with vitality as its average (`docs/specs/2026-04-23-plantcare-design-v2.md` §3.1e Game primitives). That richer score stays as future work (Rob, 17 Dec; noted in the spec).

## 6. Impact on other areas

**Other screens**

- **Header ring and Organiser:** `StreakStat` reads the dashboard on every page where the Organiser opens.
- **Me:** shows vitality and streaks from the profile's stats, not the dashboard; the same mutations refresh both.
- **Journal:** the week strip shares `utils/careDots.ts` with the journal calendar (journal doc §4.3).

**Writers into Today**

- Care logs, plant create, update and delete, and space create, archive, unarchive and delete all invalidate the dashboard (plants doc §4.5).
- Changing a space's environment reschedules its plants but doesn't refresh Today (spaces doc §9).

**Background behaviour**

- The visit streak advances on the first authenticated API request of the day, so opening any page counts (auth doc §6).
- Care-due notifications use the same statuses; "due soon" stays on Today and never notifies (notifications doc §5.1).

## 7. APIs

### 7.1 `GET /api/v1/dashboard`

- **Access:** signed in; everything is scoped through `current_user`. Unauthenticated is 401.
- **Request:** optional `date` (`YYYY-MM-DD`), which changes only `tasks`; one that doesn't parse means today, not a 400. Everything else is always as of today.
- **Response:**
  - `plants_needing_water` and `plants_needing_feeding`: full plant records with status `overdue` or `due_today`;
  - `tasks`: the rituals for the date;
  - `tasks_by_day`: seven `{ water, feed }` counts keyed by ISO date, from today;
  - `streak`: `{ current, care_current }`, where `current` is the visit streak;
  - `stats`: `{ total_plants, total_spaces }`, where `total_spaces` leaves out archived spaces.
- **Errors and side effects:** none beyond the base controller's visit-streak bump.

<details><summary>Example response (plant records trimmed)</summary>

```json
{
  "plants_needing_water": [{ "id": 627, "nickname": "Monty", "water_status": "overdue", "feed_status": "healthy", "days_until_water": -2 }],
  "plants_needing_feeding": [],
  "tasks": [
    { "id": "plant-627-water", "kind": "water", "plant_id": 627, "plant_nickname": "Monty",
      "personality": "dramatic", "due_on": "2026-12-15", "due_state": "overdue",
      "due_label": "2 days overdue", "target_date": "2026-12-17" }
  ],
  "tasks_by_day": { "2026-12-17": { "water": 1, "feed": 0 }, "2026-12-18": { "water": 1, "feed": 0 } },
  "streak": { "current": 1, "care_current": 1 },
  "stats": { "total_plants": 7, "total_spaces": 4 }
}
```

</details>

## 8. Schema

| Table | Columns that matter | Constraints, indexes, notes |
| ----- | ------------------- | --------------------------- |
| `users` | `current_care_streak_days`, `longest_care_streak_days`, `last_care_logged_on`, `current_login_streak_days`, `longest_login_streak_days`, `last_login_on`, `latitude`, `longitude`, `location_label` | Streak columns default 0, not null. Maintained by callbacks and `update_columns`, not validations. |

Today stores nothing else of its own: tasks, dots and vitality are computed per request from `plants`.

## 9. Known gaps

Code-wrong follow-ups found while writing this doc.

- **The week strip needs the weather.** `WeekStrip` maps `useWeather().week` (`WeekStrip.tsx:79`), so if the forecast fails Today has no days to pick and no dots. While it loads, placeholder chips hold the space (§4.3), but nothing replaces them on failure.
- ~~**Future days say "Due today".** `build_task` sets `due_state` to `due_today` for anything not yet overdue (`plant.rb:196`), so a preview of Wednesday shows a "Due today" pill beside "Due Wed 8 May".~~ Fixed in #165.
- ~~**The wheel toasts before it knows.** `QuickDialog.tsx:52` and `ActionWheel.tsx:121` show "Watered …" before the request settles and report no failure. The swipe was fixed in review; these weren't.~~ Fixed in #168.
- **Three clocks.** ~~`tasks_by_day` keys are the server's UTC date,~~ the strip's days are the forecast's local dates (`timezone: 'auto'`), and "is today" is the browser's date. Near midnight, or away from UTC, dots can land on the wrong day or vanish. ~~`selectedDate` is also set once on mount, so Today left open past midnight keeps showing yesterday, read-only.~~ Partly fixed in #165: the server now keys `tasks_by_day` by the user's day, and Today moves to the new day at midnight. The strip still takes its days from the forecast and the browser.
- ~~**Unread payload.** The client parses but never reads `upcoming_care`, `streak.longest`, `streak.care_longest` or `stats.vitality_percent`. Vitality costs a second query and walk of every plant per request.~~ Fixed in #171. All four are gone from the API and the schema.
- **Two names for one number.** Today's ring says "Day streak", the Organiser card says "Visit streak" (flagged in PR #96, left as is).
- **Comment drift.**
  - ~~`dashboard_controller.rb:41` says future-day dots count only the exact due date. Line 59 and the code say they're cumulative (also in the scheduling doc §9).~~ Fixed in #171.
  - `Highlights.tsx:26` says the card hides when no tile fires, but the discover tile always fires once data exists.
- **Not built from the TICKET-038 brief:** long-press on urgent rows, a desktop complete button, a jobs rail, and a desktop Organiser column. Shipped instead: tap opens the wheel, and the Organiser is a drawer everywhere.
