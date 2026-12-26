# Plant care scheduling

**Author:** Rob · **Date:** 2026-11-12 · **Status:** As-built
**Built in:** MVP plan 2026-04-03 (`ScheduleCalculator` task, since folded into `Plant`), TICKET-045 (#46), TICKET-048 (#57), TICKET-049 (#59), TICKET-062 (#68), notification lifecycle (#105), TICKET-081 (#123), TICKET-085 (#119), TICKET-110 (health state), TICKET-114, TICKET-119 and TICKET-120 (rain, and the hold)

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 5, 7 and 9.

## 1. Outline

**What it does.** Each plant gets a watering and feeding rhythm that the user never types in. They
describe each space's light, temperature and humidity once. Every surface then shows when each plant
is next due: Home, Plant Detail, the journal calendar and the notification drawer.

**How it works.**

- A plant's interval is its species' base frequency, scaled by one factor built from its space's
  environment (§5.1).
- The schedule is anchored on the last time care happened. Logging newer care moves the anchor forward;
  editing the date can move it either way. Nothing adapts the interval to the user's habits (§5.4).
- The server owns every number. The client renders `as_json` fields and only formats them (§5.6).
- Intervals are stored on the plant and recalculated when the inputs change: species, space, or the
  space's environment (§5.3).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Interval | `plants.calculated_watering_days` / `calculated_feeding_days`: days between care, after environment adjustment. Feeding is `nil` for species with no feeding cycle. |
| Anchor | `plants.last_watered_at` / `last_fed_at`: the last care, from which the next due date counts. |
| Base frequency | `species.watering_frequency_days` (required, > 0) and `feeding_frequency_days` (nullable). |
| Status | `water_status` / `feed_status`: `overdue`, `due_today`, `due_soon`, `healthy`, or `unknown` when there's no anchor or interval. |
| Health state | `health_state`: `thriving`, `watchful`, `thirsty`, `struggling` or `recovering`. One value per plant, never null (§5.9). |

## 3. What exists

- **Calculation:** `Plant#calculate_schedule`, a `before_save` (`api/app/models/plant.rb:470`). §5.1–5.3
- **Modifiers:** `Space::LIGHT_MODIFIERS`, `TEMPERATURE_MODIFIERS`, `HUMIDITY_MODIFIERS` (`api/app/models/space.rb:54`). Validation reads their `.keys`. §5.1
- **Status and due dates:** `Plant#water_status`, `#days_until_water`, `#next_water_on`, and the feed equivalents (`plant.rb:136–199`). §5.5
- **Re-anchoring:** `CareLog#advance_plant_anchor` (`api/app/models/care_log.rb:121`), plus anchors editable directly on the plant. §5.4
- **Readers:** `GET /plants` (`care_due`, `left_to_rain` and `days_until_*`, which Home reads), `GET /dashboard` (no caller since TICKET-126), `GET /journal/calendar` via `CareSchedule` (`api/app/models/care_schedule.rb`), and `NotificationsSweeperJob`. §6, §7
- **Client:** reads the fields above; `client/src/utils/care/status.ts` formats `days_until_*` only. §4

## 4. Front-end behaviour

### 4.1 Read, don't compute

- **What:** The client renders `days_until_*`, `*_status` and `calculated_*_days` as shipped. The only client logic is wording ("In 3 days", "Due today", "2 days overdue").
- **Why:** A client mirror of the formula drifts silently when the server's numbers change; one existed for an Add Plant preview and was deleted (TICKET-047, see CLAUDE.md "Server owns business calculations").

### 4.2 Two ways to log care

- **What:** Home logs care with one press, timestamped now. Plant Detail's `LogCareDialog` takes a date, so care can be backdated. For today the dialog sends no date and the server stamps now; for an earlier day it sends `performed_on` and the server stamps noon in the user's zone (`care_log.rb` `performed_on_time`). Home sends nothing because the device's "today" can be a day off the server's near midnight.
- **Why the server sets the time:** the dialog used to send the device's own "now" for today, so a device clock ahead of the server was told "can't be in the future", and a backdated noon was the device's noon, not the profile zone's (backlog 098).
- **Why:** Home is the fast triage path; Plant Detail is where a user is deliberately working on one plant (decided 2026-05-10, TICKET-049).
- **Bad dates:** a date the server rejects (§7.2) shows inline on the dialog's "When" field, with no toast. `useFormSubmit`'s `clearFieldErrors` runs when the dialog opens, so the error doesn't survive closing and reopening (PR #123).

### 4.3 Anchors on create

- **What:** Add Plant asks when the plant was last watered and fed, defaulting to today. The feed picker is hidden when the species has no feeding cycle.
- **Why:** Without it, every new plant started as "watered just now" and the first due date was wrong (TICKET-048, #57).

## 5. Decisions and justifications

### 5.1 One additive factor from the space

- **What:** `interval = round(base × (1.0 + light + temperature + humidity))`, floored at 1 day. Low light and cool or humid spaces lengthen the interval; bright, warm or dry ones shorten it. The combined factor ranges from 0.65 to 1.5. Feeding uses the same factor.
- **Why:** The modifier values, additive stacking and rounding are starting heuristics, not taken from horticultural data; tune them from real usage (confirmed 2026-11-12). The floor stops a zero-day interval (MVP plan test "never returns less than 1 day").

### 5.2 Environment lives on the space, not the plant

- **What:** Light, temperature and humidity are columns on `spaces`. Plants read them through their space.
- **Why:** Every plant in a room shares its window and humidity, so per-plant values were the wrong model. It also enables matching species needs against space conditions later (TICKET-045, #46).

### 5.3 Stored, and recalculated when inputs change

- **What:** Intervals are columns, computed in `before_save` when the plant is new or its species or space changes (`plant.rb:401`). A change to a space's environment re-saves every plant in it (`space.rb:111`, `Plant#recalculate_schedule!`).
- **Why:** Storing rather than computing on read: reason not recorded. The space callback exists because `should_recalculate?` only watches the plant's own columns (`plant.rb:401`, TICKET-045 #46).
- The space re-save runs in `after_update`, inside the space's transaction: one plant that fails to save rolls back the environment change. The anchor bounds only run when an anchor changes (§5.4), so a long-neglected plant no longer trips this.

### 5.4 Anchored on last care; no adaptive interval

- **What:** Each `CareLog` moves the matching anchor forward to its `performed_at`. A log older than the current anchor is recorded, and shows in the journal, but leaves the anchor alone (`care_log.rb:121`). Edit Plant can also set the anchors directly, backwards included. A new plant with no water date is anchored on creation time (`plant.rb:413`).
- **Why:** Re-anchoring on every log is simple and corrects itself as soon as care is logged. Forward-only, so backfilling an older watering into the journal can't pull the schedule back; Edit Plant moving it backwards is the user correcting the record (decided 2026-11-12, PR #123). An interval that slides toward the user's actual habits is deliberately Phase 2 (decided 2026-05-08).
- **Anchor bounds:** an anchor must be in the past and no more than `Plant::ANCHOR_LOOKBACK` (12 months) ago (`plant.rb:77`). This clamps absurd input from the date pickers (commit `52f43c0`). The bounds run only when that anchor changes: they guard input, not age, so a plant left unwatered for a year can still be renamed or rescheduled by its space (PR #123). `CareLog` validates `performed_at` against the same bounds (`care_log.rb:51`).

- **Rain:** `RainDay.record` waters every plant in the person's active, outdoor, open-to-rain spaces that was created before the rain's time. Each watering is a `CareLog` tied to the rainy day, under the same forward-only rule, and keeps the date it found in `previous_last_watered_at`. `RainDay#dismiss!` puts back a plant whose anchor is still the rain's: to the later of that kept date and the latest watering logged since the rain. One logged before the rain doesn't count: the kept date already took it into account, and the person may have corrected it. It saves without validation, because a date going back is not new input and the 12-month bound would refuse it. `RainCheckJob` runs hourly and, once a day per person from 5am their time, calls `RainDay.record_yesterday`, which records the saved location's yesterday if 5 mm or more fell (`RainDay::WATERING_RAINFALL_MM`; v3 server foundations §8.5).

### 5.5 Status thresholds

- **What:** `due_soon` is up to 2 days out for water and 3 for feed. Below zero is `overdue`; zero is `due_today`.
- **One clock:** `days_until_*` counts calendar days, `next_*_on - Date.current` (`plant.rb:201`). Card status, Today's rituals, the week dots, the calendar and the sweeper all agree: a plant on a 1-day interval watered at 23:00 is due today at 08:00 everywhere. It used to count elapsed 24-hour periods and disagreed with the rituals (decided 2026-11-12, PR #123).
- **Why:** Starting heuristics, tuned like the modifiers (confirmed 2026-11-12).

### 5.6 The server owns the numbers

- **What:** Every value in §5.1–5.5 is computed in Rails and shipped in `Plant#as_json`. The modifier hashes are never exposed or mirrored.
- **Why:** See §4.1. A preview before saving, if ever needed, should be a server endpoint that reuses `calculate_schedule`.

### 5.7 Species is optional on purpose

- **What:** `plants.species_id` is nullable. A plant with no species has no intervals, and its status is `unknown`. Every create path sets a species today (0 of 751 dev plants lack one).
- **Why:** Room for custom or unidentified plants later; `unknown` is the designed fallback (confirmed 2026-11-12).

### 5.8 Overdue on the calendar

- **What:** The journal calendar projects upcoming care forward at its interval. An overdue task appears once, on today, carrying `overdue_since`, and does not recur (`plant.rb:377`).
- **Why:** The next date can't be known until care is logged. Overdue care is outstanding now, so today collects it, the same way Today's rituals do (TICKET-062, #68).

### 5.9 One health state, and what is due today

- **What:** `Plant#health_state` gives the first that matches: `struggling` (water overdue), `thirsty` (water due today), `recovering` (rescued within the last 3 days), `watchful` (water due within the last quarter of the schedule, 2 days at most, or feed due today or overdue), else `thriving`. `Plant#care_due` lists `water` and `feed` when each is due today or overdue, minus water for a plant left to the rain.
- **Left to the rain:** `Plant#left_to_rain?` is true when the plant's space has rain expected (`Space#rain_expected?`) and its water was due on that date or the day before. It takes the watering off what the plant needs today (`needs_water?`), and nothing else: `water_status`, `health_state`, vitality and `days_until_water` still read it as due. Feeding is never held. The rule, its hours and its limits: v3 server foundations doc, §8.6.
- **Rescued:** a watering logged on a day after the plant was due sets `plants.recovering_since` to its `performed_at`, in the same save that moves the anchor. Watering on the due day, feeding, an older backdated log and Edit Plant never set it. It ages out; the only thing that clears it is undoing the rainy day that set it.
- **Why:** The v3 screens need one answer the client does not derive. The reasoning is in the v3 server foundations doc, §8.1 to §8.3. No current screen reads these fields.

## 6. Impact on other areas

**Other screens**

- **Home:** the headline, rooms and tiles read `care_due`, so a watering left to the rain is never counted.
- **The dashboard endpoint** (no caller since TICKET-126): its task list (`User#tasks_on`) and week's dots both read `Plant#water_due_on?` / `#feed_due_on?`. Dots are cumulative: an overdue task counts on every later day until done. A watering left to the rain is off today's list and dot, and counted on every later day.
- **Journal calendar:** `scheduled` entries from `CareSchedule` (§5.8). A watering left to the rain still shows as due there.
- **Plant Detail:** status colours, the urgent ring and "In N days" copy.
- **Onboarding Step 4:** saves each space's environment, which reschedules its plants (§5.3).

**Background behaviour**

- **Care-due notifications:** `NotificationsSweeperJob` runs at 07:00 UTC and notifies on `overdue` / `due_today`, except the watering of a plant left to the rain (§5.9). Changing an anchor resolves the notification when the status is no longer due (`plant.rb:427`, #105). "Due today" is approximate for distant time zones (`api/config/schedule.yml`).
- **Rain:** `RainCheckJob` runs hourly and can move the water anchor of every plant in an open outdoor space (§5.4). From today's forecast it also marks those spaces as expecting rain, which is what holds a watering (§5.9).
- **Streaks and achievements:** every `CareLog` a person makes bumps their care streak and queues `CheckAchievementsJob`. A rain watering does neither.

**Existing data**

- Changing a modifier value or the formula doesn't reschedule existing plants until their space's environment or their species changes; a plain re-save doesn't recalculate. A real change needs a one-off recalculation.

## 7. APIs

### 7.1 Plant schedule fields

#### `GET /api/v1/plants`, `GET /api/v1/plants/:id`: relied on

- **Access:** the current user's plants, through `current_user`.
- **Response:** schedule fields on each plant. `*_status` is a symbol serialised as a string. `days_until_*`, `calculated_*_days` and `last_*_at` are `null` when there's no species, no anchor, or no feeding cycle. `health_state` is never null, `care_due` is always an array, and `left_to_rain` is a boolean (§5.9).

<details><summary>Example response (schedule fields only)</summary>

```json
{
  "id": 627,
  "nickname": "Monty",
  "space_id": 41,
  "calculated_watering_days": 8,
  "calculated_feeding_days": 34,
  "water_status": "due_soon",
  "feed_status": "healthy",
  "health_state": "watchful",
  "care_due": [],
  "left_to_rain": false,
  "days_until_water": 2,
  "days_until_feed": 19,
  "last_watered_at": "2026-11-06T08:12:00.000Z",
  "last_fed_at": "2026-10-28T09:00:00.000Z"
}
```

</details>

#### `PATCH /api/v1/plants/:id`: relied on

- **Request:** accepts `last_watered_at` and `last_fed_at` (`plants_controller.rb:77`), and `space_id`, which moves the plant and recalculates its intervals (§5.3). The move's rules live in the plants doc.
- **Errors:** 422 when a changed anchor is in the future or more than 12 months ago.
- **Side effects:** resolves a care-due notification when the plant is no longer due, and the water one when the plant is left to the rain.

### 7.2 Care logs

#### `POST /api/v1/plants/:plant_id/care_logs`: relied on

- **Access:** a plant of the current user (`PlantScopedController`).
- **Request:** `care_log: { care_type: "watering" | "feeding", performed_on?, notes?, narration? }`. `narration` is the narrator's line for the action, up to 255 characters, kept apart from the person's own `notes`; no current screen sends it. `performed_on` is a `YYYY-MM-DD` day in the user's zone: today stamps now, an earlier day stamps noon. Omitted, the log is stamped now. A `performed_at` in the request is ignored, so no client clock sets the time.
- **Response:** 201 with the log, `narration` included. Every log also carries `source` (`user` or `rain`) and `rainfall_mm` (a number, or null). Both are read from the log's rainy day and can't be sent; only `RainDay.record` writes a rainy day, called from the hourly `RainCheckJob`. The plant page's Recent care reads "Watered by rain · 6.8 mm" for a `rain` log (`CareView.tsx`). The plant's anchor moves forward to `performed_at`, never back (§5.4).
- **Errors:** 422 for a missing or unknown `care_type`, 422 `errors.performed_at` for a day in the future or more than 12 months ago (messages in `en.yml`), 422 `errors.performed_on` for a value that isn't a date, and 422 `errors.narration` for one that is too long.
- **Side effects:** care streak, `CheckAchievementsJob`, care-due resolution.

#### `DELETE /api/v1/rain_days/:id`

- **Access:** one of the current user's rainy days that has not been undone; anything else is a 404, a second undo included.
- **Response:** 204. The day's waterings and bell note go, the plants' anchors go back (§5.4), and the day stays, marked dismissed, so it can't be recorded again.

### 7.3 Readers

- **`GET /api/v1/dashboard`:** `tasks` (the rituals for `?date=`, default today) and `tasks_by_day` (7 days of `{ water, feed }` counts). Both leave out today's watering of a plant left to the rain (§5.9). Each task carries `kind`, `due_on`, `due_state` (`overdue` / `due_today`) and a server-written `due_label`.
- **`GET /api/v1/journal/calendar`:** `scheduled[]` entries `{ date, kind, state: scheduled | due_today | overdue, overdue_since, plant_id, plant_nickname }`, filtered by `plant_ids`, `kinds`, `date_from` and `date_to`.
- **`PATCH /api/v1/spaces/:id`:** changing `light_level`, `temperature_level` or `humidity_level` reschedules every plant in the space.

## 8. Schema

| Table | Columns that matter | Constraints, indexes, notes |
| ----- | ------------------- | --------------------------- |
| `species` | `watering_frequency_days`, `feeding_frequency_days` | Watering not null and > 0; feeding nullable (no feeding cycle) |
| `spaces` | `light_level`, `temperature_level`, `humidity_level`, `rain_expected_on` | Levels not null, defaults `medium` / `average` / `average`; validated against the modifier keys. `rain_expected_on` nullable (spaces doc §5.8) |
| `plants` | `calculated_watering_days`, `calculated_feeding_days`, `last_watered_at`, `last_fed_at`, `recovering_since`, `species_id` | All nullable; anchors validated to the last 12 months when they change |
| `care_logs` | `care_type`, `performed_at`, `narration`, `rain_day_id`, `previous_last_watered_at` | `care_type` in `CareLog::CARE_TYPES`; `performed_at` required, not in the future, within the last 12 months; `narration` nullable, 255 characters at most; `rain_day_id` nullable, unique with `plant_id` where set; `previous_last_watered_at` nullable, set on a rain watering only (v3 server foundations §10) |

## 9. Known gaps

Code-wrong follow-ups, not yet fixed. TICKET-081 (#123) closed the backwards anchor, the two clocks,
the bounds running on every save and the raising backdated log; TICKET-085 (#119) closed the silent
space move.

- ~~**Today's log uses the device clock.** For today's date `LogCareDialog` sent the device's own "now", so a device clock ahead of the server got "can't be in the future".~~ Fixed: the server sets the time, and today's log sends no date at all (§4.2).
- ~~**Contradictory comments in `dashboard_controller.rb`.** Line 41 says future-day dots count only the exact due date; line 58 and the code say they're cumulative.~~ Fixed in #171.
