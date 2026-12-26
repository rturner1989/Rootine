# Today and the dashboard

**Author:** Rob · **Date:** 2026-12-17 · **Status:** Page replaced in v3; the server half is as-built
**Built in:** TICKET-009 v1 Today (#32), TICKET-038 R2 Today rewrite (#50), TICKET-052 empty and error states plus the first-plant flow (#60), TICKET-068 calendar visual alignment (#73), streak label (#96), widget error states (commit 60c90fb), skeletons TICKET-095 (#130), card skeletons (#151, #152), baseline fixes (#165, #168, #171, #172), desktop-only TICKET-107 (#179, #180)

> **Replaced:** the Today page is gone (TICKET-126). Home took its place at `/`: [v3 shell and Simple view](../v3/2026-12-23-shell-and-simple-view.md) §6.5 to §6.10. The week strip's later days, the Heads up tiles, the weather strip and the visit streak ring went by decision. Everything here about the client is history, and its file references no longer resolve. The sections on `GET /dashboard`, streaks and vitality still describe the server, though nothing in the app calls the endpoint now; it goes with the rest of v2.

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4, 5 and 7.

## 1. Outline

**What it does.** Today is the home page: a greeting with the visit streak, the weather, a few
"Heads up" nudges, the week ahead with the selected day's care rituals, and every plant as a tile.
Care is logged from here with one click. New users get an empty state that walks them to their first
space and plant.

**How it works.**

- One endpoint, `GET /dashboard`, returns everything Today needs: the day's tasks, a week of dot
  counts, the plants needing care, streaks and stats (§7).
- The rituals list and the week's dots come from the same rule: a task counts on every day from its
  due date until it's done (§5.1). A watering left to the rain is off today only.
- Care logged from Today is one click with no form; Plant Detail keeps the full dialog (§4.4).
- Picking a day in the week refetches the dashboard for that date and shows read-only rituals (§4.3).
- "Today" is the user's calendar day in their profile time zone, computed on the server; the client
  follows the same zone and turns over at its midnight (§4.3, §5.3).

Due dates, status and the calendar-day clock come from the scheduling doc
(`2026-11-12-plant-care-scheduling.md` §5.4–5.5). Loading skeletons and page transitions come from the
app shell doc (`2026-12-17-app-shell-and-navigation.md` §4.3–4.4).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Ritual (task) | One water or feed due for one plant, on or before the selected date. Built by `Plant#build_task` (`api/app/models/plant.rb:346`). `due_state` is `overdue`, `due_today` or `scheduled` (comes due after today but by the previewed day), never `due_soon`. |
| Visit streak | Consecutive days with an authenticated request (`current_login_streak_days`). Today's ring calls it "Visit streak". |
| Care streak | Consecutive days with a care log (`current_care_streak_days`). Drives the streak-at-risk tile, and the journal's and Me's "Care streak". |
| Effective streak | The stored streak, or 0 if the last activity was before yesterday. Streaks decay when read, not by a job (`user.rb:241`). |
| Vitality | The average of a per-status score over every plant's water and feed status, as a percentage (`user.rb:352`). Shipped in the profile's stats and shown on Me; the dashboard doesn't carry it. |

## 3. What exists

- **API:** `GET /api/v1/dashboard` (`api/app/controllers/api/v1/dashboard_controller.rb`), with an optional `date`. §7
- **Model methods:** `User#tasks_on`, `#effective_current_*_streak_days`, the streak bumps (`api/app/models/user.rb`); `Plant#tasks_on` and `#build_task` (`plant.rb:229`, `:346`). §5
- **Client page:** `client/src/pages/Today.tsx`, reading `useDashboard`, `usePlants` and `useToday` (the profile zone's date). §4
- **Client components** (`client/src/components/today/`):
  - `TodayHeader` and `StreakStat`;
  - `WeatherWidget` (strip on Today) and `LocationButton`;
  - `Highlights` ("Heads up");
  - `week/WeekCard`, `WeekStrip`, `DayRituals` ("This week");
  - `PlantsRow` ("What you've got");
  - `StartJungleDialog`.
- **Shared plant actions:** `components/plants/QuickDialog.tsx` and `ActionWheel.tsx`, the one-click care surfaces, both logging through `hooks/useQuickCare.ts`. §4.4

## 4. Front-end behaviour

### 4.1 Three page states, and an empty state per missing step

- **What:**
  - **First load:** the header renders straight away and a skeleton fills the body (`Today.tsx:26`) until there is data or an error. A first load paused offline keeps the skeleton too. A failed dashboard fetch shows a full-page 500 with Try again. Widgets with their own query (the weather strip, the week strip's days, the streak ring) draw their own skeletons (§4.3, §4.6).
  - **No spaces:** "Start your jungle" opens `StartJungleDialog`: pick or name a space, pick a species, fill in details, then land on the new plant's page.
  - **Spaces but no plants:** "Your jungle starts here" opens the shared Add Plant dialog.
  - **Otherwise:** weather strip, Heads up, This week, What you've got, top to bottom.
- **Why:**
  - A plant needs a space (`plants.space_id` is not null, plants doc §8), so a user with no space can't use Add Plant directly. The first-plant flow does all three steps in one dialog (PR #60).
  - The flow archives a space the user abandons (spaces doc §5.5).
  - Skeletons key off first load only (app shell doc §5.7). The page reads `isPending`, not `isLoading`: offline, TanStack pauses the first fetch, so `isLoading` is false with no data and no error, and the page used to show "Start your jungle" to someone with plants.
  - Cards covered by the page skeleton carry no loading branch of their own; widgets on a separate query, or mounted elsewhere too, keep one (CLAUDE.md "Loading states" and "Cards").

### 4.2 Heads up

- **What:** Up to three tiles for plants with something overdue (deduplicated across water and feed), then a streak-at-risk tile when the care streak is at least 3 days and rituals remain. If neither fires, one "Find your next plant" tile links to the Encyclopedia. A plant tile opens `QuickDialog`; the streak tile scrolls to the rituals.
- **Why:**
  - Deduplicating stops a plant overdue for both water and feed showing twice (`Highlights.tsx:180`).
  - The cap of three keeps overdue tiles on one row of the desktop grid, so the card doesn't grow into a wall; the 3-day streak threshold is where a streak becomes worth protecting, since a one- or two-day streak isn't worth a nudge (confirmed 2026-12-17).
  - The discover fallback means the card always offers something useful to do, never an empty card (confirmed 2026-12-17; also commit 3ef97a2, whose Highlights comment lists a "fallback discover prompt" among the tiles).

### 4.3 This week

- **What:**
  - A seven-day strip, each day showing the weekday, date, the forecast icon and water and feed counts. Today is marked with an emerald ring and label; "today" is the profile zone's date from `useToday`, not the browser's (`WeekStrip.tsx:46`, #172). The seven days sit in one 7-column row (`WeekStrip.tsx:14`).
  - Picking a day refetches the dashboard with `?date=` and lists that day's rituals, sorted overdue, then due today, then upcoming. On a future day, care that only comes due by then shows an "Upcoming" pill and "Due Sat 19 Dec", not "Due today" (`DayRituals.tsx:20`, #165).
  - **Midnight:** at the profile zone's midnight, or when the tab regains focus after it, Today moves to the new day. A selection left on yesterday moves to today, and the dashboard and journal queries are invalidated, because their cached tasks, dots and overdue care belong to yesterday (`Today.tsx:64`; `useRefreshOnNewDay`, run by `AppLayout` so it works from any page, #165).
  - **Today's rows act:** clicking a row, or pressing Enter on it, opens the action wheel centred on the screen, with the row's care type as the primary spoke (`DayRituals.tsx:75`, `:98`). Closing the wheel (Esc, the scrim, or a spoke) returns focus to the row, unless the spoke moved focus on (a navigation or a dialog) (`ActionWheel.tsx`). The footer hint reads "click a row to log care" (`WeekCard.tsx:63`).
  - **Other days are read-only** previews, rendered as plain rows, not disabled buttons.
  - **Loading:** while the forecast loads, the strip draws seven placeholder chips in the loaded chips' frame (`WeekStrip.tsx:18`). `DayRituals` has no loading state of its own: the page skeleton covers the first load, and a picked day holds the previous rituals (§4.8).
- **Why:**
  - Tapping a day to filter rituals, with dots for what's scheduled, was approved to ship and revisit once there's real data (memory: project_today_calendar_redesign).
  - The strip shares the journal calendar's dot colours and darker rims (`DOT_EDGE`, 3:1 on the chip, since the dot alone says water or feed), not its behaviour: Today's strip picks a day, the journal browses history (TICKET-068, #73; memory: project_today_week_journal_calendar_alignment, reference_care_dots).
  - **State as of today:** a future day's list holds what's already overdue, what's due today and what comes due by then, and only the middle group is "Due today". Labelling everything not yet overdue as "Due today" put that pill beside "Due Wed 8 May" (`plant.rb:342`, #165).
  - **`useToday` keeps the day in state,** re-checked by a timer at the zone's midnight and on focus or visibility, because timers stall while a laptop sleeps. It isn't read from the clock during render: the React Compiler caches `todayISO(timeZone)` while the zone is unchanged, so a render-time read stayed on yesterday (`useToday.ts:5`, #169).
  - Future days are "previewing what's coming, not acting on it" (`DayRituals.tsx:35`). Plain rows stop screen readers announcing "button, unavailable" (memory: project_ticket_038_review_outcomes).
  - The web app is desktop-only (min 1024px), so the phone swipe-to-complete was removed; every action keeps a click and keyboard path, and mobile will be its own app (TICKET-107, #179).
  - The strip's days come from the weather forecast rather than the calendar: it was designed to show weather and care dots together, and the forecast already gives seven local days (confirmed 2026-12-17; also TICKET-038, "7-day strip with weather + care dots"). A failed forecast means no days, which is a gap (§9).
  - The placeholder chips share `CHIP_FRAME_CLASSES` with the real chips so the two can't drift; before them the strip rendered nothing until the forecast arrived (PR #152).

### 4.4 One-click care

- **What:** Every Today surface logs care in one click, timestamped now: the plant tiles and Heads up tiles open `QuickDialog` (status for water and feed, an always-open wheel, "Open full detail"), and ritual rows open the action wheel. The wheel has Water, Feed, Photo and Doctor, plus two disabled "Coming soon" spokes. Doctor goes to Plant Detail.
- **Why:**
  - Today is the fast triage path; Plant Detail is where the user is deliberately on one plant, so it keeps `LogCareDialog` with date and notes. Don't route Today through the dialog; add a "+ details" modifier if that's ever wanted (memory: project_log_care_ux_split; TICKET-049). Scheduling doc §4.2 has the clock consequences.
  - The disabled spokes show what's coming without rebalancing the wheel later (`ActionWheel.tsx:14`).
  - **Feedback waits for the server:** the wheel and `QuickDialog` both log through `useQuickCare`. The surface closes at once; the success toast waits for the save, and a failure raises a sticky error toast with Retry. The wheel and dialog used to toast "Watered …" before the request settled and never reported a failure (#168).
  - **`mutateAsync`, not per-call callbacks:** those are dropped when the caller unmounts, and the dashboard refetch can remove the row or tile that logged the care before the request settles (`useQuickCare.ts:42`).

### 4.5 Plants row

- **What:** An Add a plant tile, then every plant with a mood badge (thriving, needs water, wilting) from its server status. A plant that moves from needing care to thriving pulses once.
- **Why:** The mood maps server-shipped `water_status` and `feed_status` (CLAUDE.md "Server owns business calculations"). The pulse fires only on that transition, so plants that were already thriving don't pulse on every refetch (`PlantsRow.tsx:98`).

### 4.6 Header, streak and weather

- **What:**
  - **Greeting** by the device's hour. The **ring** shows the visit streak filling toward 7, 30, 100, then 365 days.
  - **The weather strip:** today's conditions, overnight low and tomorrow.
    - With no saved location, the forecast is for Greenwich and the strip shows **Use my location**. That saves the browser's coordinates to the profile as "Your location" and refetches the weather.
    - On an insecure origin it says so instead of asking.
    - While the forecast loads, the strip shows a skeleton at its loaded size (`WeatherWidget.tsx:90`).
  - **While the dashboard loads,** the ring shows placeholder bars in its centre, not a number (`StreakStat.tsx:60`). A first load paused offline keeps them too.
- **Why:**
  - The milestones port the v2 mockup (`StreakStat.tsx:15`, mockup 17).
  - **One name per number:** the ring says "Visit streak", and the care count is "Care streak" on Me and in the journal. The ring said "Day streak" while the Organiser (removed in TICKET-124) said "Visit streak" for the same number (PR #96); Rob settled on "Visit streak" everywhere on 17 Dec (#172).
  - The loading placeholder replaced a "0", which read as a lost streak rather than one on its way (`StreakStat.tsx:58`, PR #152).
  - The ring shows the visit streak to reward opening the app each day; the care streak drives the at-risk nudge instead (confirmed 2026-12-17). This supersedes the v2 spec's Streak, "days attended to jungle" where anything logged counts (`docs/tech-design-docs/v2/2026-04-23-plantcare-design-v2.md` §3.1e Game primitives); Rob decided on 17 Dec to keep the visit streak and noted it in the spec.
  - Greenwich gives the widgets something to render before a location exists (`user.rb:108`).
  - Use my location only appears at the default location because once a real location is saved there's nothing left to prompt (confirmed 2026-12-17). Changing or clearing a saved location is Me's location row, which shares `useWeatherLocation` with this button (#167; Me doc).
  - Browsers refuse geolocation on insecure origins with a fake denial (`useWeatherLocation.ts:21`, commit b8f1b0b).
  - Weather is forecast-only, with no history (memory: reference_open_meteo_client; weather is backlog #14).

### 4.7 Errors in small places

- **What:** The streak ring keeps its 72px size on error and swaps its centre for a retry glyph. The weather strip shows an inline `WidgetError`.
- **Why:** A block error would break the header, which budgets for exactly the ring (commit 60c90fb).

### 4.8 Cache

- **What:** Today reads the undated key `['dashboard']`; a picked day reads `['dashboard', date]` (`queryKeys.ts:22`). Previous data is held while a new day loads. Plant, care-log and space create, update, archive, unarchive and delete invalidate `dashboard`, and so does the day turning over (§4.3); weather has a 15-minute staleTime.
- **Why:**
  - Today passes no date so it shares the key with `StreakStat`, which reads the dashboard too (`Today.tsx:72`).
  - Holding previous data stops the rituals flashing empty on a day change (`useDashboard.ts:6`).
  - The general rule is CLAUDE.md "Mutation cache pattern". A space edit reschedules every plant in the space, so it invalidates the dashboard, the journal and the profile too (`useSpaces.ts:89`, #168).

## 5. Decisions and justifications

### 5.1 Tasks and dots are cumulative

- **What:** `User#tasks_on(date)` returns every water and feed whose next due date is on or before `date`. `tasks_by_day` counts the same thing for each of the next seven days, so an overdue plant adds to every day until it's cared for.
  - **Left to the rain:** when rain is forecast, an outdoor plant's watering that was due today or yesterday is left out of `plants_needing_water`, today's tasks and today's count. Every later day still counts it, because tomorrow the rain may not have come. Its feed is listed as normal. The page says nothing about rain (v3 server foundations §8.6).
- **Why:** So the dots match the ritual count for that day exactly: both count through `Plant#water_due_on?` / `#feed_due_on?` (`plant.rb`, `dashboard_controller.rb:37`, PR #50). Overdue care is outstanding now; the journal calendar puts it on today for the same reason (scheduling doc §5.8).

### 5.2 Rituals are a payload the model builds

- **What:** `Plant#build_task` returns the row Today renders: an id, kind, nickname, personality, `due_state` (`overdue`, `due_today`, `scheduled`) and a ready-made `due_label` ("2 days overdue", "Due today", "Due Wed 8 May"). State and label describe the task as it stands today, whichever day is previewed.
- **Why:** The label wording is computed relative to `Date.current` on the server, in the user's zone. The DHH review accepted a presenter-shaped hash on the model (memory: project_ticket_038_review_outcomes). The type is deliberately separate from the journal's scheduled entries, because it covers only what's due now (`client/src/types/dashboard.ts:6`).

### 5.3 Two streaks, cached, decaying on read

- **What:**
  - **Care streak:** bumped by each care log a person makes; rain waterings don't count.
  - **Visit streak:** bumped by the first authenticated request of each day (auth doc §6).
  - Both are stored columns with a longest-ever partner, and read through `effective_*`, which returns 0 once the last activity is older than yesterday.
  - `recompute_aggregates!` rebuilds the care streak from the person's own logs; the visit streak has no raw source to rebuild from.
  - "Today" and "yesterday" are the user's calendar days. `BaseController` wraps every authenticated request in `Time.use_zone(current_user.time_zone)`, and `recompute_aggregates!` groups logs in the same zone. The zone comes from the browser, saved to the profile on sign-in and session restore (`base_controller.rb:10`, `user.rb:196`, `AuthContext.tsx:96`; #165, #171).
- **Why:**
  - Splitting care from visits came with the R2 rewrite (PR #50).
  - Bumps are O(1) and never scan care logs (`user.rb:214`).
  - Decay on read means no nightly job, and achievement checks read the raw column at bump time, when it's fresh (`user.rb:243`).
  - **The user's zone, not UTC:** with a UTC "today", a log at 23:30 in Sydney counted for the day before, and Today's day turned over at the wrong hour (`user.rb:196`; Rob, 17 Dec; #165).

### 5.4 Vitality excludes unknown

- **What:** Each plant contributes a water and a feed score: healthy 100, due soon 75, due today 50, overdue 25. `unknown` is skipped. No plants is 0.
- **Why:** Skipping `unknown` stops a new plant with no feed signal dragging the score to half-dead (`user.rb:97`). The score values are four even steps from healthy down to overdue, simple to read as a percentage (confirmed 2026-12-17). The steps are a deliberate Phase 1 simplification of the v2 spec's 0–100 per-plant health score rolled up from mood history, photo cadence and overdue incidents, with vitality as its average (`docs/tech-design-docs/v2/2026-04-23-plantcare-design-v2.md` §3.1e Game primitives). That richer score stays as future work (Rob, 17 Dec; noted in the spec).

## 6. Impact on other areas

**Other screens**

- **Header ring:** `StreakStat` reads the dashboard on Today.
- **Me:** shows vitality and streaks from the profile's stats, not the dashboard; the same mutations refresh both.
- **Journal:** the week strip shares `utils/care/dots.ts` with the journal calendar (journal doc §4.3).

**Writers into Today**

- Care logs, plant create, update and delete, and space create, update, archive, unarchive and delete all invalidate the dashboard (plants doc §4.5). A space edit reschedules its plants, so Today refreshes with it (#168).

**Background behaviour**

- The visit streak advances on the first authenticated API request of the day, so opening any page counts (auth doc §6).
- The profile's `timezone` decides which day is "today" for the dashboard, the streaks and the care-due sweep (notifications doc §5.3).
- Care-due notifications use the same rules (`Plant#needs_water?`, `#needs_feed?`), the hold included; "due soon" stays on Today and never notifies (notifications doc §5.1).

## 7. APIs

### 7.1 `GET /api/v1/dashboard`

- **Access:** signed in; everything is scoped through `current_user`. Unauthenticated is 401.
- **Request:** optional `date` (`YYYY-MM-DD`), which changes only `tasks`; one that doesn't parse means today, not a 400. Everything else is always as of today, in the user's zone.
- **Response:**
  - `plants_needing_water` and `plants_needing_feeding`: full plant records with status `overdue` or `due_today`, minus water for a plant left to the rain;
  - `tasks`: the rituals for the date;
  - `tasks_by_day`: seven `{ water, feed }` counts keyed by ISO date, from today;
  - `streak`: `{ current, care_current }`, where `current` is the visit streak;
  - `stats`: `{ total_plants, total_spaces }`, where `total_spaces` leaves out archived spaces.
  - Nothing else. `upcoming_care`, `streak.longest`, `streak.care_longest` and `stats.vitality_percent` were dropped because no client read them, and vitality cost a second walk of every plant per request; Me reads vitality from the profile (#171).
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
| `users` | `current_care_streak_days`, `longest_care_streak_days`, `last_care_logged_on`, `current_login_streak_days`, `longest_login_streak_days`, `last_login_on`, `timezone`, `latitude`, `longitude`, `location_label` | Streak columns default 0, not null. Maintained by callbacks and `update_columns`, not validations. `timezone` defaults to `UTC` and must be a zone tzinfo knows (422 otherwise). |

Today stores nothing else of its own: tasks, dots and vitality are computed per request from `plants`.

## 9. Known gaps

Code-wrong follow-ups found while writing this doc. Since closed: future days saying "Due today"
(#165), the wheel toasting before the save (#168), the unread dashboard fields (#171), the two streak
names (#172), and the stale dashboard and Highlights comments (#171, #172).

- **The week strip needs the weather.** `WeekStrip` maps `useWeather().week` (`WeekStrip.tsx:52`), so if the forecast fails Today has no days to pick and no dots. While it loads, placeholder chips hold the space (§4.3), but nothing replaces them on failure. TICKET-108 gives the strip its own error boundary.
- **Two clocks.** `tasks_by_day` and the "Today" marker follow the profile's zone (#165, #172), but the strip's days are the forecast's local dates (`timezone: 'auto'`, the saved location's zone). When the location and the profile are in different zones, dots can land on the wrong day and the marker can fall outside the strip.
- **Heads up can still name a plant left to the rain.** `Highlights` reads `water_status`, and finds its plants in both needs lists (`Highlights.tsx:182`). A held plant whose water was due yesterday and whose feed is also due is still in the feeding list, so it gets a "Check on" tile. Left until Today is rebuilt on `care_due` (`carried-forward.md`).
- **Not built from the TICKET-038 brief:** long-press on urgent rows, a desktop complete button, a jobs rail, and a desktop Organiser column. Shipped instead: clicking a row opens the wheel, and the Organiser was a drawer until TICKET-124 removed it.
