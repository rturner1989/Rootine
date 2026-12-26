# v3 server foundations

**Author:** Rob · **Date:** 2026-12-21 · **Status:** Agreed
**Ticket(s):** TICKET-110 (health state, care due, narration on care logs), TICKET-111 (open to rain), TICKET-112 (feed fields, rainy days table), TICKET-113 (client learns the new kinds), TICKET-114 (rainy day and undo), TICKET-115 (room fit), TICKET-116 (view preferences), TICKET-118 (journal entries), TICKET-119 (hourly rain job), TICKET-120 (the hold), TICKET-121 (growth milestones)

> **Skimming, or checking whether this affects something else?** Read 1, 5 and 7.
> **Building or reviewing?** Read 6, 8 and 9.

## 1. Outline

**What we have now.** The server knows when each plant's water and feed are due, and nothing more about how it is doing. Nobody can write in the journal: it is a read-only merge of care logs, photos, plant arrivals and milestones. Weather is display only, and nothing ranks a person's rooms for a species.

**What we want to achieve.** Everything the v3 screens need from the server exists before the first v3 screen is built: a health state for every plant, a journal people can write in, rain that looks after outdoor plants, growth milestones, a room-by-room answer to "would it be happy here?", and two view preferences. The app as it runs today keeps working throughout.

**How we're doing it.**

- The server works out one health state per plant and says which care it needs today. The client stops deriving either.
- One small rain job handles each person early in their own morning: it waters their outdoor plants from the rain that fell yesterday, and holds today's watering when rain is forecast. Everything else reads what the job wrote, so no page waits on the weather provider.
- A written journal entry is one new record with a kind. Care logs and photos keep their own tables; all are merged into the feed as today.
- Every change is additive. The changes to screens in use are small: they stop the current Journal, Today and care history misreading the new data, and give rain its two controls (§6).
- **Rough size:** about the achievements build (a model, a job, catalogue entries, feed changes, tests) done twice: once for rain, once for journal entries. No other work has to land first; the order within it is in §6.1.

**Wondering what else this touches?** §7: Today, the Journal, the bell, care history, existing data.

## 2. Links

| What         | Link |
| ------------ | ---- |
| Scope source | Step 1 of the v3 build order, and the product decisions taken on 21 December 2026 (recorded in this doc) |
| Designs      | The private v3 prototype, signed off 20 December 2026: its decision log (link held locally) |

## 3. Definitions

| Term | Meaning |
| ---- | ------- |
| Water status, feed status | What the server computes per plant today: `overdue`, `due_today`, `due_soon`, `healthy` or `unknown` (`api/app/models/plant.rb:136`). `unknown` means no schedule or no last date. |
| Anchor | A plant's `last_watered_at` or `last_fed_at`. The next due date is the anchor plus the plant's interval. A care log only ever moves an anchor forward (`api/app/models/care_log.rb:121`). |
| Saved location | A user with both `latitude` and `longitude`. Without them the weather endpoint falls back to Greenwich (`api/app/models/user.rb:263`). |

## 4. Scope

### In scope

- **Plant health and care due:** health state, the care a plant needs today, when it last recovered, the narrator's line on a care log.
- **Rain:** "open to rain" on a space, the rain job, rainy days and undoing one, a bell note per rainy day, rain in the care history and journal, reminders and Today that respect the hold.
- **Journal entries:** the record, its seven kinds, create, edit, delete, an optional photo.
- **Journal feed:** entries and rainy days in the list, the calendar and the summary.
- **Growth milestones:** first measurement and first new leaf, each once per plant.
- **Room fit:** a species' fit for each of a person's rooms, in three tiers, with what is off.
- **Preferences:** home view, pinned optional entry kinds.
- **Screens in use:** client schemas for the new fields; plain rows for new kinds in the current Journal, with undo on a rainy day; an "Open to rain" switch in the space dialogs; a "Watered by rain" label in plant care history.

### Out of scope

Everything here that a later doc must pick up is also a row in `carried-forward.md`, against the feature that owns it.

- **Floors on a space.** Liked, not needed yet; a later extension once the three.js house is explored.
- **Growth or problem reports changing health state.** The decision log puts this after the first version. Health state reads care timing only.
- **Growth totals and the height chart.** The plant-level doc decides whether the feed filtered to measurements is enough or a summary is needed.
- **Showing inches.** The server stores centimetres. Each v3 screen converts by the browser's locale.
- **Editing or deleting care logs.** Unchanged: they cannot be edited.
- **Any change to the weather endpoint.** The rain job makes its own request.
- **Removing onboarding intent, push notifications, new prefetch places.** Each has its own step in the build order.

## 5. What we're building

**Additive server work** that gives every plant a health state, lets rain and people write to the journal, and answers where a species would be happy.

**New interfaces**

- `POST`, `PATCH`, `DELETE /api/v1/journal/entries`: write, change and remove a journal entry (§9.3).
- `DELETE /api/v1/rain_days/:id`: "it didn't rain here", which undoes a rainy day (§9.2).
- `GET /api/v1/species/:species_id/suitability`: the signed-in person's rooms, each with its fit for that species (§9.6).

**Changed interfaces**

- Every response that carries a plant (`GET /plants`, `GET /plants/:id`, plant create and update, `GET /dashboard`): three new fields, `health_state`, `care_due`, `left_to_rain` (§9.1).
- Every response that carries a space, `POST` / `PATCH /spaces`, and each space preset: new field `open_to_rain` (§9.2).
- `GET /dashboard`: plants left to the rain leave its needs-water list and today's tasks (§9.2).
- `GET` and `POST /plants/:plant_id/care_logs`: each log carries `narration`, `source` and `rainfall_mm`; create accepts `narration`; rain waterings appear in the list (§9.1, §9.2).
- `GET /journal`, `GET /journal/calendar`: eight new kinds, new entry shapes, new summary counts, `narration` on care rows (§9.4).
- `GET /profile`, `PATCH /profile` and every response that carries the user: new fields `home_view`, `pinned_entry_kinds` (§9.7).

**Other changes**

- **Rain job:** new, hourly, with a bell note per rainy day (§8.5).
- **Reminder job:** skips the water reminder for a plant left to the rain (§8.6).
- **Rain stays out of stats:** the care streak, care count and streak repair are unmoved by it, and the community watering interval leaves out gaps that touch it (§8.5).
- **Milestones:** two new kinds and one new trigger (§8.11).
- **Schema:** two new tables, ten new columns (§10).

## 6. Front-end considerations

No v3 screen is built here. These changes keep the screens in use correct once the server starts sending new data.

### 6.1 Client schemas accept the new fields

- **What:** The plant, space, user, care log and journal schemas gain the fields in §9. Nothing reads the new plant or user fields yet.
- **Order of release.** Two rules pull opposite ways, and the journal feed is caught by both:
  - *A new field needs the server first.* It is required in its schema, so a new client against the old server fails to read the response.
  - *A new journal or bell kind needs the client first.* Kinds are a closed list on the client, so the Journal shows its error state the moment the feed holds one it does not know. The rain job writes rain rows with no client involved.
  - So the feed ships in three steps: the server adds the feed's new fields (`narration`, the new summary counts, all zero) and the care log's `source` and `rainfall_mm` (always `user` and null), with the `rain_days` table and `care_logs.rain_day_id` they are read from, while nothing can yet create a new kind. It also accepts the new kinds in `kinds`, and returns nothing for them: a name it does not know drops the filter and returns everything. Then the client change in §6.2 and §6.5; then the rain job and the entry endpoints.

### 6.2 The current Journal shows new kinds as plain rows

- **What:** The Journal timeline draws each new kind as one line: an icon, a short sentence, the plant and the time. A measurement reads its height and new leaves; a rainy day reads its millimetres and the plants it watered. No new filters, no calendar dots, no editing.
- **Undo on a rainy day:** its row carries "It didn't rain here", behind a confirm that waits for the server like the app's delete confirms. Afterwards, and when the bell note for a rainy day arrives, the journal, plants, Today, the bell and the profile are refetched; the profile because its vitality figure reads each plant's water status. From the calendar's day popover, the popover closes before the confirm opens.
- **How the types split:** the kinds a row can have (`JournalKind`) and the kinds the page filters on (`FILTER_KINDS`, `client/src/components/journal/filter/config.ts`) are two lists.
  - Rows and calendar events accept every kind: the row's maps (`journal/Entry.tsx:7`) grow.
  - Filter chips, the address check, stats tiles (`journal/StatsRail.tsx`) and calendar dots (`utils/journal/calendarGrid.ts`) keep to today's five.

### 6.3 Plant care history names rain

- **What:** A care log whose `source` is `rain` reads "Watered by rain" with its millimetres, in place of "Watered".

### 6.4 The space dialogs have an "Open to rain" switch

- **What:** The Add space wizard and the space form show the switch for an outdoor space. Its starting position comes from the server: the saved space when editing, the preset that has the chosen icon when adding. Picking another icon puts it back to that starting position, even after the person has moved it, and returning to the icon they moved it on brings their choice back, as the prototype does. The dialogs always send the position they show, so what the person sees is what is saved. Indoor spaces do not show it. Onboarding and the first-plants dialog have no switch for a preset; they send the preset's value.
- **Why:** Rain must be correctable from the day it starts. Without these two controls a covered balcony would be marked watered on every wet day, and read healthy while dry, until the v3 room and journal screens exist.

### 6.5 The bell shows a rainy day

- **What:** The rain note joins the bell's Care group and is drawn as rain, not as a plant that needs something. It opens the plant when the rain watered only one, otherwise the Journal, as the prototype does.
- **Why:** The bell groups rows by kind (`client/src/utils/notificationFamilies.ts:17`); a kind in no group has nowhere to appear.

## 7. Impact on other areas

**Other screens in this app**

- **Today:** a plant left to the rain leaves the needs-water list and today's tasks (§8.6), with no mention of rain. A later day's preview still lists it.
- **Journal calendar:** a held watering still shows as due there.
- **Moods on Today, House and Plant detail:** unchanged. Three client copies (`client/src/components/plants/Row.tsx:28`, `CareRingsRow.tsx:28`, `today/PlantsRow.tsx:14`) stay until each screen is rebuilt on `health_state`.
- **Journal:** new rows appear (§6.2); the stats rail counts them in its total only.

**Background behaviour**

- **Bell:** one new row per rainy day (§8.5). No water reminder while a plant is left to the rain, and an older one is removed (§8.6). A rain watering clears a water reminder the way a logged watering does (`api/app/models/plant.rb:426`).
- **Open-Meteo:** one more request a day for each person who has a saved location and a plant in an open outdoor space.
- **Community watering figure** (`api/app/models/species.rb:402`): its interval leaves out gaps that touch rain; its on-schedule percentage reads water status, which rain resets (§8.5).

**Existing data and users**

- **Plants:** `recovering_since` starts empty, so no plant is recovering on the day this ships.
- **Spaces:** every space starts open to rain, except those using the greenhouse icon (§8.4).
- **Care logs:** existing logs are the person's own; `narration` starts empty.
- **Users without a saved location:** no rain at all. Six of eight development users.

## 8. Technical highlights and justifications

### 8.1 Health state: one value, water first

- **What:** Each plant has one `health_state`, the first rule that matches:

  | State | Rule |
  |---|---|
  | `struggling` | water is overdue |
  | `thirsty` | water is due today |
  | `recovering` | it was watered late within the last 3 days, counting the day of watering |
  | `watchful` | water is due soon (below), or feed is due today or overdue |
  | `thriving` | anything else, including a plant with no schedule |

  - **"Due soon" scales with the plant.** It is the last quarter of the plant's watering schedule, rounded down, and never more than 2 days: 2 days on a 14-day plant, 1 day on a 5 or 7-day plant, none at all on a plant of 3 days or fewer, which goes from `thriving` to `thirsty`.
- **Why:** Water decides whether a plant is in trouble; a plant only owed feed must not read as "thirsty". A fixed 2 days, which the existing `due_soon` status uses (`api/app/models/plant.rb:47`), would leave a well-watered plant on a 1 or 2-day schedule never `thriving`. Schedules that short are real: a Perenual watering range of "1-2" days gives 1 (`api/app/clients/perenual_client.rb:98`). The existing status is unchanged.

### 8.2 Recovering means it was rescued

- **What:** A new `recovering_since` on the plant is set to the watering's time when a watering, by a person or by rain, moves the water anchor and its day is at least one day after the plant was due. It ages out after 3 days; the only thing that clears it is undoing the rainy day that set it (§8.5). Watering on the due day does not set it, and neither does editing a plant's last-watered date.
- **Why:** A watering overwrites the anchor, so afterwards nothing can tell the plant had been waiting. On-time watering must not count, or a plant on a short schedule that is always watered on its due day would rarely read `thriving`.

### 8.3 The server says what a plant needs today

- **What:** `care_due` lists `water` and `feed` when each is due today or overdue, minus water when the plant is left to the rain. `left_to_rain` says so separately. Health state ignores the hold: a held plant still reads `thirsty`.
- **Why:** The rain rule must live in one place. The prototype keeps the two facts apart the same way: the plant looks thirsty, and its label says the rain has it.
- **Narration:** a care log gains `narration`, the narrator's line for that action, apart from `notes`. The current Log care dialog writes what the person typed into `notes`, and the two must stay distinguishable.

### 8.4 "Open to rain" is a property of the space

- **What:** A space has `open_to_rain`. It only matters for outdoor spaces (those whose category is outdoor: `api/app/models/space.rb:72` lists the presets). One rule sets its starting value, for new spaces and for existing ones in the migration: a space with the greenhouse icon starts closed, every other space starts open. A value sent with the request wins, and the app's form always sends one; the icon rule is for the migration and for any caller that leaves it out. Whether one was sent is judged by its presence, never by comparing it with the default. Presets carry the starting value for the form to show. Archived spaces hold no plants (`api/app/models/space.rb:178`), so they need no rule.
- **Why:** A greenhouse is outdoors and rain cannot reach it. A flag, not a category, also covers a covered balcony.

### 8.5 The rain job

- **What:** A new job runs every hour. It takes each person who has a saved location and a plant in an outdoor space that is open to rain, once it is 5am or later in their time zone and they have not been handled that day. The day it last handled them is kept on the user and written just before the request is made, so it stands whatever comes of the attempt. That makes it one attempt a day, lets a late or missed run catch up, stops two overlapping runs handling the same person, and keeps the hold from being decided twice. For each person it makes one request to the weather provider and does two things.

  **1. The last full day's rain waters the plants.** If 5 mm or more fell:
  - a **rainy day** is recorded: the date and the millimetres. One per person per date, enforced by the database;
  - every plant in those spaces gets a watering dated noon that day where the location is, and never later than now, due or not, if it was created before that moment (`created_at`), so its schedule restarts. With no such plant, nothing is recorded;
  - that watering is a care log belonging to the rainy day, so plant care history stays the one record of when soil was watered. It moves the anchor and can set `recovering_since`, like any watering, and remembers the last-watered date it replaced;
  - it gives no credit: the two care log hooks that feed the care streak, the care count and milestones are skipped. The streak repair (`api/app/models/user.rb:198`) counts a person's own logs only. The community watering interval measures gaps between all waterings and keeps only those where both are a person's own, so a gap with rain at either end is left out. Its on-schedule percentage reads water status, which rain does reset;
  - the rainy day, its waterings and its bell note are saved together or not at all.

  **2. Today's forecast sets the hold.** If the chance of rain is 60% or more, each of those spaces is marked "rain expected" for that date (§8.6). If it is less, or missing from the answer, the mark is cleared: where the location is a day ahead of the person, the last mark could otherwise still be in force. The two steps are independent: if saving step 1 fails, step 2 still runs.
- **Whose day it is.** The run is timed by the person's time zone, but every date and time comes from the provider's answer, which is dated where the saved location is. "The last full day" is the location's yesterday, read from the answer's own dates and not from our clock, so an unfinished day's forecast is never recorded as rain, and "today" for the hold is the location's today. The request is a second method on the weather client that reads days by date; the existing one, and the weather endpoint, are untouched (`api/app/clients/open_meteo_client.rb:105`).
- **The person is told, and can undo it.** The rainfall figure is a weather model's estimate, so some rainy days will be wrong.
  - Each rainy day puts one note in the bell: the date, how many plants, how much rain. Not created with care reminders off, and existing ones are then hidden and uncounted like the other care rows (`User::MUTED_NOTIFICATION_TYPES`).
  - "It didn't rain here" undoes the whole day in one transaction. Its waterings are deleted. A plant whose last-watered date is still that rain's goes back to the later of the date that watering remembered and the latest watering logged since the rain. One logged before the rain doesn't count, because the remembered date already took it into account and the person may have corrected it. A later rain watering that had remembered the undone one takes over what it remembered, or a watering logged since and dated before that later rain, if there is one. `recovering_since` set by that rain is cleared, and the bell note goes.
  - Putting a date back is not new input, so the 12-month limit on last-watered dates (`api/app/models/plant.rb:77`) does not apply.
  - The rainy day is kept, marked as dismissed, so the job cannot record it again. It no longer appears anywhere. A water reminder the rain had cleared comes back at the next reminder run.
- **Why a job of its own, at a local hour:** the reminder job runs once a day at 07:00 UTC for everyone (`api/config/schedule.yml:8`), 23:00 the evening before in Los Angeles. Kept apart, a weather failure cannot stop reminders: an error for one person is logged and skipped.
- **Why nothing else calls the provider:** its timeouts add up to 8 seconds (`open_meteo_client.rb:22`).
- **Limits:**
  - One attempt a day. If the request fails, or the worker dies in the middle of it, that person gets no hold and that day's rain is not recorded; nothing retries. If no run happens for more than a day, only the last full day's rain is picked up.
  - "Rain" is the provider's daily precipitation figure, snow included.
  - A person whose time zone differs from their saved location's (signed in while abroad): rain is still recorded, up to a day late. The hold only applies while the location's date is also theirs, so it may cover part of their day or none.
  - A person whose time zone moves back to a date they were already handled on waits until their date passes it. Travelling back across the date line can lose one day's rain.
  - Undo is for the whole day; a single pot the rain missed is fixed by watering it. A plant moved outdoors after the rain still gets the watering.

### 8.6 A wet forecast holds the watering

- **What:** A plant is left to the rain when its space is outdoor, open to rain and marked "rain expected", and its water was due on the marked date or the day before. The mark is a date on the space. It is in force on that date and on into the next morning, until the hour the rain job decides again, so the hold does not lapse between midnight and 5am. A space that is closed to rain, made indoor or archived loses its mark, so reopening it the same day does not bring the hold back. Measuring against the marked date, not today, means a plant that only becomes due after midnight is not held by yesterday's forecast. After that hour the mark has expired by itself.
  - **Decided once a day per person.** Bell, Today and plant responses agree all day. If no rain fell, the plant reads overdue the next morning. For someone already handled that day, a space made or opened to rain later has no hold until tomorrow. Someone who only becomes eligible later (a first open outdoor space, a location saved) is handled at the next hourly run, so their first hold can appear mid-day.
  - **Bell:** the reminder job sends no water reminder for a held plant (`api/app/jobs/notifications_sweeper_job.rb:27`), and the rain job removes one the plant already has. So does saving a held plant, which covers one moved into a wet space. If the plant is still due once the hold ends, the rain job sends a fresh one there and then: in the Americas the reminder job runs at night, inside the hold, so waiting for its next run would cost most of another day. In the Americas a reminder can arrive at night and be removed at 5am.
  - **Today:** the needs-water list, the tasks for today and today's count in the week strip leave a held watering out. A later day still counts it: once a due date passes, the task stays on every later day (`api/app/models/plant.rb:239`), and tomorrow the rain may not have come.
- **Why:** 60% is the threshold the weather advice already uses for "outdoor watering can skip" (`open_meteo_client.rb:172`); both read one constant. Past one day overdue the plant needs a person. Without a saved location the only forecast is Greenwich's.

### 8.7 A journal entry is one record with a kind

- **What:** `JournalEntry` belongs to a user, and to a plant or to nobody (a note about the whole house).

  | Kind | Plant | Must have |
  |---|---|---|
  | `note` | optional | text |
  | `measurement` | required | a height, or at least one new leaf |
  | `problem` | required | nothing more |
  | `repotted`, `cutting`, `pruned`, `treated` | required | nothing more |

  - Fields: text (up to 2,000 characters), an optional photo, and on a measurement only: height in centimetres (0.1 to 999.9) and new leaves since the last look (1 to 99). A height or leaf count sent with any other kind is refused.
  - An entry is stamped when written. It cannot be dated in the past.
  - Text, height, new leaves and photo can change afterwards; an empty value clears a field. Kind and plant cannot: delete and write again.
  - A `problem` may be empty: worth recording before there are words for it.
  - Deleting a plant deletes its entries. Whole-house notes go with the account.
- **Why:** One record keeps the feed, edit and delete to one shape. Fixing kind and plant keeps a "first measurement" from becoming something else. Height is optional: "I noticed a new leaf" arrives without a ruler.

### 8.8 An entry's photo is an ordinary plant photo

- **What:** A photo sent with an entry is saved as a plant photo linked to that entry, in one transaction with it: a rejected image saves neither. The feed shows it inside the entry, not as a second photo row, and it is not counted or put on the calendar as a `photo` either: one entry is one row, one count, one event.
  - The photo takes the entry's own time, whenever it is added or replaced, so the Photos tab keeps its order.
  - A replacement makes a new photo and deletes the old one.
  - Deleting the entry deletes the photo. Deleting the photo leaves the entry.
  - Whole-house notes cannot carry a photo.
- **Why:** Photos stay one table with one feed. A plant photo must belong to a plant.

### 8.9 The feed gains eight kinds

- **What:** `GET /journal` and the calendar accept and return `note`, `measurement`, `problem`, `repotted`, `cutting`, `pruned`, `treated` and `rain`. A whole-house note is hidden when the feed is filtered to plants.
  - **Rain is one row per rainy day**, read from the rainy-day record: its millimetres and the plants it watered that still exist. Filtered to plants, it lists only those. A day with no plants left to list is not shown.
  - Rain's care logs are left out of everything the feed builds from care logs: `water` rows, counts, plant activity, calendar events. Filtering to waterings shows only the person's own.
  - Rain counts in the summary's total and its own kind count, one per rainy day shown. A day that is not shown is not counted, and has no calendar event.
- **Why:** Whole-account milestones are already hidden from a plant's view the same way (`api/app/models/journal_stream.rb:11`).
- **Known fault, not made worse:** the feed pages on a timestamp (`journal_stream.rb:214`), so two rows with the same time can lose one at a page boundary. It exists today: a watering and a feed logged for one past day both land at noon (`care_log.rb:100`), as a rainy day does. Left for the journal doc.

### 8.10 Room fit reuses the one fit rule

- **What:** For a species and a space the server gives a tier and what is off:
  - light is `ok`, or `too_dark` when the space has less light than the species needs;
  - humidity is `ok` within one step, else `too_dry` or `too_humid`;
  - both fine is `fits`, one off is `could_work`, both off is `would_struggle`.

  The existing yes-or-no check (`api/app/models/species.rb:180`) becomes "the tier is `fits`", so grouped browse, which answers the reverse question (which species suit each room), keeps its results. Rooms come back best first, then by name ignoring case. Warmth stays out.
- **Why:** Two definitions of fit would drift. Species data has hardiness ranges, not an ideal temperature (`species.rb:323`).
- **Also:** it reads the local species only and never refreshes from Perenual, so it is safe to prefetch. A species found through Perenual search becomes local when its page is first opened (`api/app/controllers/api/v1/species_controller.rb:12`).

### 8.11 Two growth milestones, once per plant

- **What:** Both are checked, in a job, when an entry is created and when it is changed.

  | Kind | Earned by | Label | Emoji |
  |---|---|---|---|
  | `first_measurement` | a plant's first measurement entry | "First measurement of Monty" | 📏 |
  | `first_new_leaf` | its first measurement with a new leaf | "Monty's first new leaf" | 🍃 |

  - The plant is the milestone's source, as with plant anniversaries, and its nickname is kept with the milestone for the label.
  - An earned milestone stays if the entry is later deleted or its leaf count cleared.
  - The job is handed the entry; if it is gone by then, nothing is earned.
  - One entry can earn both: two toasts, two bell rows, two journal rows.

### 8.12 Preferences live on the user

- **What:** `home_view` is `house` (the default) or `simple`. `pinned_entry_kinds` is a list drawn from the four optional kinds, empty by default. Both are saved through the existing profile update; an empty list clears the pinned kinds. A kind sent twice is stored once, and the order sent is kept.
- **Why:** The notification switches work the same way.

### 8.13 Conventions the build follows

The project's standards (`CLAUDE.md`), as they stood on this doc's date, at each point where this build could drift.

- **Rules live on models; jobs and controllers only call them.** No service objects.
- **Controllers have REST actions only** (`CrudControllerActions` cop): entries are create, update, destroy; room fit is the `show` of a species' suitability, a singular resource like the dashboard; undoing a rainy day is its `destroy`.
- **Suitability's controller is not nested in a `Species` module.** The project nests with `scope module:` (`api/config/routes.rb:44`), but a module named `Species` in the API namespace would hide the `Species` model from every controller beside it. The route names its controller directly, which a singular resource needs anyway.
- **Foreign keys are looked up, never assigned from the request.** `plant_id` is expected, then dropped, and the plant comes from the user's own plants (`ForeignKeyInParams` cop). A miss is a 404; a rule broken on the user's own record is a 422 with field errors.
- **Fixed sets and thresholds are named once, on the model that owns them.** Home view is a string-backed enum with a labels constant, declared to validate like onboarding intent (`api/app/models/user.rb:138`), so a bad value is a 422, not an error, but without its `allow_nil`: this column takes no null, so null is a 422 too; entry kind is a constant list with an inclusion check, like care type. The 60%, 5 mm, 5am and 3 days are constants.
- **Validation messages are locale symbols** (`LocaleValidationMessage` cop).
- **No new rate limit, cache or cache key.**
- **Tests never reach the weather provider:** the rain job's client is swappable, as the weather controller's is. Fixtures gain a person with a saved location and an outdoor space; none exists today.
- **Client schemas** stay one file per noun, parsed, never transformed. On the client `JournalEntry` already names any row of the feed; it keeps that meaning.
- **One new mutation, no new query key:** undoing a rainy day, which invalidates by default. Nothing calls the other new endpoints yet; the v3 screen that first does adds its key to the registry.
- **The two controls reuse the existing toggle and confirm dialog.** No new primitive.
- **The current Journal's rows extend the existing row component** and its maps, not a second component. Those rows keep that page's emoji; v3 screens use none.
- **Narration is third person,** never the plant speaking.
- **Four firsts in the codebase:** a system-written record that can be undone, a job run at each person's local hour, an array column, and one feed row for many records. None is a standard yet; `carried-forward.md` lists them for promotion on second use.

## 9. APIs

### 9.1 Plant health and care due

#### Every response that carries a plant: Changed

`GET /api/v1/plants`, `GET /api/v1/plants/:id`, `POST /api/v1/plants`, `PATCH /api/v1/plants/:id`, and the plant lists inside `GET /api/v1/dashboard`.

- **Access:** unchanged.
- **Response:** three new fields; nothing removed.
  - `health_state`: `thriving`, `watchful`, `thirsty`, `struggling` or `recovering`. Never null.
  - `care_due`: array holding `water`, `feed`, both or neither.
  - `left_to_rain`: boolean, true while the plant's watering is held (§8.6).
  - `space` gains `open_to_rain` (§9.2).

<details>
<summary>Example response</summary>

```json
{
  "id": 16,
  "nickname": "Bay",
  "notes": null,
  "space_id": 7,
  "space": {
    "id": 7,
    "name": "Patio",
    "icon": "patio",
    "category": "outdoor",
    "light_level": "bright",
    "temperature_level": "average",
    "humidity_level": "average",
    "open_to_rain": true,
    "archived_at": null,
    "plants_count": 1,
    "created_at": "2026-11-02T09:14:00.000Z"
  },
  "species": { "id": 11, "common_name": "Bay Laurel", "personality": "stoic" },
  "calculated_watering_days": 9,
  "calculated_feeding_days": 26,
  "water_status": "due_today",
  "feed_status": "healthy",
  "days_until_water": 0,
  "days_until_feed": 11,
  "last_watered_at": "2026-12-12T12:00:00.000Z",
  "last_fed_at": "2026-12-06T12:00:00.000Z",
  "acquired_at": "2026-11-02",
  "created_at": "2026-11-02T09:20:00.000Z",
  "health_state": "thirsty",
  "care_due": [],
  "left_to_rain": true
}
```

`species` is shortened here; its shape is unchanged.

</details>

#### `POST /api/v1/plants/:plant_id/care_logs`: Changed

- **Request:** `care_log[narration]`, optional, up to 255 characters: the narrator's line for this action. `notes` is unchanged and stays the person's own words. Nothing else is newly accepted: a client cannot write a rain watering.
- **Response:** the log, with `narration`, `source` and `rainfall_mm` (§9.2).
- **Errors:** unchanged, plus `422` for a narration that is too long.

<details>
<summary>Example request</summary>

```json
{
  "care_log": {
    "care_type": "watering",
    "narration": "Unmoved. Which, for this one, is contentment."
  }
}
```

</details>

### 9.2 Rain

#### `POST /api/v1/spaces`, `PATCH /api/v1/spaces/:id`, and every response that carries a space: Changed

- **Request:** `space[open_to_rain]`, boolean, optional. Left out, a new space starts closed if its icon is the greenhouse and open otherwise (§8.4). Changing the icon later does not change it.
- **Presets:** `GET /api/v1/spaces/presets` gains `open_to_rain` on each preset (false for Greenhouse), for the form to show.
- **Response:** `open_to_rain` on the space, as in §9.1's example. "Rain expected today" is not exposed: it reaches clients as `left_to_rain` on each plant.
- **Errors:** as today, plus `422` for `open_to_rain` sent as null.

#### `GET /api/v1/dashboard`: Changed

- **Request:** unchanged, including `date` for previewing another day.
- **Response:** same shape. For a plant left to the rain:
  - it is absent from `plants_needing_water`;
  - its watering is absent from `tasks` when the day shown is today, and present for any later day;
  - its watering is not counted in today's entry of `tasks_by_day`, and is counted in the other six;
  - its feed, if due, is listed as normal.

#### `GET /api/v1/plants/:plant_id/care_logs`: Changed

- **Response:** each log gains `narration` (string or null), `source` (`user` or `rain`) and `rainfall_mm` (for rain a number, never a string; else null). Rain waterings are in the list.

<details>
<summary>Example response</summary>

```json
[
  {
    "id": 198,
    "care_type": "watering",
    "performed_at": "2026-12-12T12:00:00.000Z",
    "notes": null,
    "narration": "Unmoved. Which, for this one, is contentment.",
    "source": "user",
    "rainfall_mm": null,
    "created_at": "2026-12-12T12:00:00.000Z"
  },
  {
    "id": 180,
    "care_type": "watering",
    "performed_at": "2026-12-10T12:00:00.000Z",
    "notes": null,
    "narration": null,
    "source": "rain",
    "rainfall_mm": 6.8,
    "created_at": "2026-12-11T05:00:04.000Z"
  }
]
```

</details>

#### `DELETE /api/v1/rain_days/:id`: New

- **Access:** signed in; the rainy day is looked up among the user's own that have not been undone.
- **Request:** none. The id is the `rain_day_id` on a journal `rain` row.
- **Response:** `204`.
- **Errors:** `404` when the lookup finds nothing: someone else's day, or one already undone.
- **Side effects:** everything under "can undo it" in §8.5, in one transaction.

#### `GET /api/v1/notifications`: Changed

- **Response:** same shape. A new `kind`, `rain_day`, with the title and detail filled like other rows. Its link opens the plant when the rain watered only one that still exists, otherwise the Journal. The detail names the date, never "yesterday": a note can sit unread for days.

<details>
<summary>Example row</summary>

```json
{
  "id": 412,
  "kind": "rain_day",
  "title": "Rain watered 3 plants",
  "meta": "Thu 10 Dec · 6.8 mm",
  "url": "/journal",
  "params": { "rain_day_id": 31, "fell_on": "2026-12-10", "plant_count": 3, "rainfall_mm": 6.8 },
  "read_at": null,
  "created_at": "2026-12-11T05:00:04.000Z"
}
```

</details>

### 9.3 Journal entries

#### `POST /api/v1/journal/entries`: New

- **Access:** signed in. The plant is looked up among the user's own plants; the user is never taken from the request.
- **Request:** `journal_entry[kind]` (required), `[plant_id]`, `[body]`, `[height_cm]`, `[new_leaves]`, `[image]`. JSON, or multipart when an image is sent. An empty string counts as no value, and so does text that is only spaces.
- **Response:** `201` with the entry in its feed shape (§9.4).
- **Errors:**
  - `404 { "error": "Not found" }` when `plant_id` is not one of the user's plants.
  - `422 { "errors": { field: [...] } }` for an unknown kind, a missing plant on a kind that needs one, a note with no text, a measurement with neither height nor a new leaf, a height or leaf count on another kind or out of range (§8.7), a photo on a whole-house note, or a rejected image (under `image`).
- **Side effects:** saves a plant photo when an image is sent; queues the milestone check (§8.11).

<details>
<summary>Example request</summary>

```json
{
  "journal_entry": {
    "kind": "measurement",
    "plant_id": 3,
    "body": "Moved closer to the window last week.",
    "height_cm": 42.5,
    "new_leaves": 2
  }
}
```

</details>

<details>
<summary>Example response</summary>

```json
{
  "id": "entry-57",
  "entry_id": 57,
  "kind": "measurement",
  "occurred_at": "2026-12-21T10:42:07.512Z",
  "plant": {
    "id": 3,
    "nickname": "Monty",
    "species": { "id": 1, "common_name": "Monstera", "personality": "dramatic" }
  },
  "body": "Moved closer to the window last week.",
  "height_cm": 42.5,
  "new_leaves": 2,
  "image_url": null,
  "photo_id": null
}
```

</details>

#### `PATCH /api/v1/journal/entries/:id`: New

- **Access:** signed in; the entry is looked up among the user's own.
- **Request:** any of `journal_entry[body]`, `[height_cm]`, `[new_leaves]`, `[image]`.
  - Null, or an empty string, clears `body`, `height_cm` or `new_leaves`.
  - A new image replaces the old photo, so `photo_id` changes. An image cannot be cleared here: a null or empty one is ignored.
  - `kind` and `plant_id` may be sent and are ignored, so a request carrying only them is not rejected as empty. They never change.
- **Response:** `200` with the entry.
- **Errors:** `404` when it is not the user's entry; `422` as for create, including a change that leaves a note with no text or a measurement with neither value.
- **Side effects:** queues the milestone check.
- **Removing a photo** uses the existing `DELETE /api/v1/plants/:plant_id/plant_photos/:id` with the entry's `photo_id`.

#### `DELETE /api/v1/journal/entries/:id`: New

- **Access:** as `PATCH`.
- **Response:** `204`.
- **Errors:** `404` when it is not the user's entry.
- **Side effects:** deletes the entry's photo. Milestones already earned stay.

### 9.4 Journal feed

#### `GET /api/v1/journal`: Changed

- **Request:** `kinds` also accepts `note`, `measurement`, `problem`, `repotted`, `cutting`, `pruned`, `treated`, `rain`. Other parameters unchanged.
- **Response:** entries of the new kinds, merged and paged as today.
  - A written entry has the shape in §9.3. `plant` is null for a whole-house note. `height_cm` is a number, never a string.
  - A `rain` row has `plant: null`, a `plants` list and a `rain_day_id`. Its time is noon on the day the rain fell. `rainfall_mm` is a number, never a string.
  - `water` and `feed` rows gain `narration`.
  - `summary.kind_counts` gains one key per new kind; `rain` counts rainy days. `plant_count` and `top_plants` ignore rain.
  - A photo that belongs to an entry does not appear as its own `photo` row, nor in `kind_counts.photo` or the calendar's events.

<details>
<summary>Example response</summary>

```json
{
  "entries": [
    {
      "id": "entry-58",
      "entry_id": 58,
      "kind": "note",
      "occurred_at": "2026-12-21T11:05:40.120Z",
      "plant": null,
      "body": "Heating came on this week. Watch the bathroom fern.",
      "height_cm": null,
      "new_leaves": null,
      "image_url": null,
      "photo_id": null
    },
    {
      "id": "water-240",
      "kind": "water",
      "occurred_at": "2026-12-21T08:15:22.000Z",
      "plant": {
        "id": 3,
        "nickname": "Monty",
        "species": { "id": 1, "common_name": "Monstera", "personality": "dramatic" }
      },
      "notes": null,
      "narration": "Every leaf is angled toward the light, and toward you."
    },
    {
      "id": "rain-31",
      "rain_day_id": 31,
      "kind": "rain",
      "occurred_at": "2026-12-10T12:00:00.000Z",
      "plant": null,
      "plants": [
        {
          "id": 14,
          "nickname": "Olive",
          "species": { "id": 9, "common_name": "Olive Tree", "personality": "stoic" }
        },
        {
          "id": 15,
          "nickname": "Basil",
          "species": { "id": 12, "common_name": "Basil", "personality": "needy" }
        },
        {
          "id": 16,
          "nickname": "Bay",
          "species": { "id": 11, "common_name": "Bay Laurel", "personality": "stoic" }
        }
      ],
      "rainfall_mm": 6.8
    }
  ],
  "next_cursor": null,
  "summary": {
    "entry_count": 3,
    "plant_count": 1,
    "kind_counts": {
      "water": 1, "feed": 0, "photo": 0, "achievement": 0, "acquisition": 0,
      "note": 1, "measurement": 0, "problem": 0, "repotted": 0, "cutting": 0,
      "pruned": 0, "treated": 0, "rain": 1
    },
    "top_plants": [{ "id": 3, "nickname": "Monty", "image_url": null, "count": 1 }],
    "streak": { "days": 8 }
  }
}
```

</details>

#### `GET /api/v1/journal/calendar`: Changed

- **Response:** `events` includes the new kinds, each as `{ occurred_at, kind }` like the rest, with one `rain` event per rainy day. `summary` as above. `scheduled` is unchanged: a held watering still shows as due.

### 9.5 Growth milestones

No new endpoint. The two kinds arrive through the existing achievements channel, the bell and the journal's `achievement` rows, in the existing shape, with the labels and emoji in §8.11.

### 9.6 Room fit

#### `GET /api/v1/species/:species_id/suitability`: New

- **Access:** signed in. One thing, not a list: how suitable the signed-in person's home is for this species, holding a verdict for each of their spaces that is not archived.
- **Request:** none.
- **Response:** `200`, best fit first, then by name ignoring case.
  - `fit`: `fits`, `could_work` or `would_struggle`.
  - `light`: `ok` or `too_dark`.
  - `humidity`: `ok`, `too_dry` or `too_humid`.
  - An account with no spaces gets an empty list.
- **Errors:** `404 { "error": "Not found" }` when the species is not in the local catalogue.
- **Side effects:** none. It never calls Perenual.

<details>
<summary>Example response</summary>

```json
{
  "spaces": [
    {
      "space": {
        "id": 4, "name": "Bathroom", "icon": "bath", "category": "indoor",
        "light_level": "medium", "temperature_level": "average", "humidity_level": "humid",
        "open_to_rain": true, "archived_at": null, "plants_count": 1,
        "created_at": "2026-11-02T09:12:00.000Z"
      },
      "fit": "fits",
      "light": "ok",
      "humidity": "ok"
    },
    {
      "space": {
        "id": 2, "name": "Bedroom", "icon": "bed", "category": "indoor",
        "light_level": "low", "temperature_level": "average", "humidity_level": "average",
        "open_to_rain": true, "archived_at": null, "plants_count": 1,
        "created_at": "2026-11-02T09:11:00.000Z"
      },
      "fit": "could_work",
      "light": "too_dark",
      "humidity": "ok"
    }
  ]
}
```

</details>

### 9.7 Preferences

#### `GET /api/v1/profile`, `PATCH /api/v1/profile`, and every response that carries the user: Changed

- **Request:** `user[home_view]` (`house` or `simple`) and `user[pinned_entry_kinds][]` (any of `repotted`, `cutting`, `pruned`, `treated`). Send an empty list (JSON) to clear it. Null is ignored, as if the field was not sent; a request with nothing else in it is a 400, like any empty profile update.
- **Response:** both fields on the user. `pinned_entry_kinds` is always an array.
- **Errors:** `422` for an unknown or null view, or for any unknown kind in the list.

<details>
<summary>Example response</summary>

```json
{
  "id": 1,
  "email": "sam@example.com",
  "name": "Sam",
  "timezone": "Europe/London",
  "onboarded": true,
  "onboarding_intent": "forgetful",
  "onboarding_step_reached": 7,
  "avatar_url": null,
  "latitude": 51.5072,
  "longitude": -0.1276,
  "location_label": "London",
  "location_is_default": false,
  "notify_care_reminders": true,
  "notify_achievements": true,
  "joined_on": "2026-11-02",
  "home_view": "house",
  "pinned_entry_kinds": ["repotted"],
  "stats": {
    "care_streak_days": 8,
    "login_streak_days": 12,
    "plants_count": 8,
    "care_logs_count": 41,
    "vitality_percent": 81
  }
}
```

</details>

### Unchanged but relied on

- `GET /api/v1/weather`: untouched. The rain job makes its own request to the provider.
- `DELETE /api/v1/plants/:plant_id/plant_photos/:id`: removes an entry's photo.
- `GET /api/v1/photos`: includes photos added through entries.

## 10. Database schema changes

All additive. No existing column changes.

| Table | Change | Migration notes |
| ----- | ------ | --------------- |
| `plants` | `recovering_since` datetime, nullable | No backfill: nothing is recovering on day one. |
| `spaces` | `open_to_rain` boolean, default true, not null | Backfill to false where `icon = 'greenhouse'` (none in development today): the same rule new spaces follow (§8.4). |
| `spaces` | `rain_expected_on` date, nullable | Written by the rain job: the date, or null when rain is not expected. In force that day and until the job's hour the next morning (§8.6); an older date means no hold. Also cleared when rain can no longer reach the space. |
| `users` | `rain_checked_on` date, nullable | The last day, on the person's own calendar, the rain job took this person on. Written before the request, whatever the outcome. |
| `rain_days` | New: `user_id` (not null, foreign key), `fell_on` date not null, `rainfall_mm` decimal(5,1) not null, `occurred_at` datetime not null, `dismissed_at` datetime, timestamps | Unique on `(user_id, fell_on)`: one rainy day per person per day, undone ones included. Index on `(user_id, occurred_at)`, which the feed pages on. Removed with the account, after its spaces. |
| `care_logs` | `rain_day_id`, nullable, foreign key | Set on rain waterings only; it is what `source` and `rainfall_mm` are read from. Unique on `(rain_day_id, plant_id)` where set, so a re-run cannot water a plant twice. |
| `care_logs` | `previous_last_watered_at` datetime, nullable | Set on a rain watering: the plant's last-watered date before it. What undo restores. |
| `care_logs` | `narration` string, nullable | Empty on existing logs; typed notes stay in `notes`. |
| `journal_entries` | New: `user_id` (not null, foreign key), `plant_id` (nullable, foreign key), `kind` string not null, `body` text, `height_cm` decimal(5,1), `new_leaves` integer, timestamps | Indexes on `(user_id, created_at)` and `(plant_id, created_at)`, the columns the feed pages on. |
| `plant_photos` | `journal_entry_id`, nullable, foreign key, unique index | Null for every existing photo. Unique, so two replacements at once cannot leave an entry with two photos. |
| `users` | `home_view` string, default `house`, not null | Existing users take the default. |
| `users` | `pinned_entry_kinds` string array, default empty, not null | First array column in the schema. |
