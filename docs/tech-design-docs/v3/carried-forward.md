# Carried forward

What earlier v3 tech design docs chose to leave for a later one. A doc's "Out of scope" is only read by someone who opens that doc, so each deferred item is also listed here, against the doc that has to pick it up.

**Writing a v3 tech design doc:**

1. Read this file first. Every row whose "Picked up by" names your feature is part of your scope: cover it, or defer it again with a reason.
2. When your doc covers a row, delete it in the same change.
3. When your doc leaves something for later, add a row.
4. When your doc introduces a first-of-its-kind pattern, add it under "Patterns to promote on second use". When it reuses one listed there, promote it.

A row with no owner yet says "Unassigned". Those are reviewed whenever the build order changes.

## Waiting for a doc

| Item | Left by | Picked up by | Why it was left |
| --- | --- | --- | --- |
| The v3 space form keeps the "Open to rain" switch the current form has (outdoor spaces only). Without it a covered balcony is watered by every wet day. | Server foundations, 2026-12-21 | Room level | The current form got a minimal one so rain is correctable from the start. |
| Growth totals and the height chart on a plant (height now, change since the first measurement, new leaves in total). Decide whether the journal feed filtered to measurements is enough, or the server ships a summary. Totals worked out from a paged feed can be wrong. | Server foundations, 2026-12-21 | Plant level | The screen that needs them is not designed in detail yet. |
| Heights shown and typed in inches for locales that use them. The server stores centimetres only; conversion is by the browser's locale, with no account setting. | Server foundations, 2026-12-21 | Plant level, and the journal (wherever a height is shown or entered) | Display only; no server work. |
| Each rebuilt screen reads `health_state` and `care_due` from the server. The three client copies of "mood" (`plants/Row.tsx`, `plants/CareRingsRow.tsx`, `today/PlantsRow.tsx`) go when their screens do. | Server foundations, 2026-12-21 | Simple view, house, room level, plant level; the last copy goes with the removal of v2 | Changing live v2 screens was outside an additive step. |
| The home headline and "needs you" counts read `care_due`, a held plant shows as "left to the rain", and it can still be watered ("Water anyway"): that is how a person overrides a forecast that turned out wrong. The current Today page only drops a held plant from its lists; its "Heads up" card reads `water_status`, so it still names a held plant that also needs feeding. | Server foundations, 2026-12-21 | Simple view, house, plant level | The v2 Today page got the smallest change that keeps it consistent with the bell. |
| The journal calendar's scheduled care still shows a held watering as due. | Server foundations, 2026-12-21 | Journal | Only Today and the bell were made to follow the hold. |
| The narrator's line: v3 care actions send it as `narration` on the care log, and the journal styles it as narration, apart from a typed note. | Server foundations, 2026-12-21 | Plant level (care tools), journal | The field exists; nothing writes it until a v3 screen does. |
| Rain in the journal is one row per rainy day with a list of plants. The v3 journal draws it properly and keeps the "It didn't rain here" undo (`DELETE /rain_days/:id`) that the current Journal's plain row has. | Server foundations, 2026-12-21 | Journal | Plain rows were the agreed stopgap for the v2 page. |
| The current Journal has no filters and no calendar dots for the eight new kinds. | Server foundations, 2026-12-21 | Journal | Same stopgap. |
| The feed pages on a timestamp, so two rows with the same time can lose one at a page boundary (two backdated logs for one day both land at noon; a rainy day is at noon too). Give the cursor a tie-breaker. | Server foundations, 2026-12-21 | Journal | It exists today; fixing it changes paging for every kind. |
| Nothing calls the journal entry endpoints yet. The v3 journal and plant level add the hooks, query keys and invalidations. | Server foundations, 2026-12-21 | Journal, plant level | No v3 screen existed to call them. |
| `home_view` and `pinned_entry_kinds` are stored and returned, and nothing reads or sets them yet. | Server foundations, 2026-12-21 | Simple view (home view), Me, journal (pinned kinds) | Same. |
| Nothing calls the species suitability endpoint (`GET /species/:id/suitability`) yet. | Server foundations, 2026-12-21 | Find a plant and the species page | Same. |
| Growth milestones belong to a plant; show the gold dot on that plant's pot. | Server foundations, 2026-12-21 | House, room level, plant level | Drawing is the screen's job. |
| Rain needs a saved location, and most people have none. Ask for it where rain is explained; nothing about rain can show until it is set. | Server foundations, 2026-12-21 | Setup and arrival, Me | No v3 screen to ask on. |
| Undoing a rainy day is for the whole day. Undoing it for one plant ("the rain missed this one"). | Server foundations, 2026-12-21 | Unassigned: if whole-day undo proves too blunt | Watering the plant fixes a single miss. |
| New places to prefetch: a plant from its tile, its Next few days chip or the plant on the house; the journal's neighbouring months; a room's journal from the room. The species suitability endpoint is safe to prefetch; species detail still is not. | Prototype decision log, 2026-12-20 | Each screen's own doc | Prefetch is decided with the screen that triggers it. |
| Removing onboarding intent: the column, the wizard step, the Me card, and `onboarding_intent` in the profile and registration endpoints. | Build order, 2026-12-20 | Setup and arrival | The wizard that reads it is replaced in that step. |
| Floors on a space. Explored in the prototype behind a switch; liked, not needed yet. | Server foundations, 2026-12-21 | Unassigned: an extension after the three.js house, shaped by its spike | Nothing reads it yet. |
| Growth and problem entries feeding health state. Today health reads care timing only. | Prototype decision log, 2026-12-20 | Unassigned: after the journal is in use | Needs real entries to judge what should move a plant's state. |
| Push notifications. Today a person must open the app to learn a plant needs them. | Prototype decision log, 2026-12-20 | Its own doc, any time after server foundations | Independent of the screens. |
| Rain job limits: one request per person per day, so a failed request means no hold that day and that day's rain not recorded; after more than a day without a run only the last full day's rain is picked up; the hold is decided once each morning and does not follow the forecast afterwards; a space made or opened to rain after the job ran has no hold that day, while a person who first becomes eligible mid-day is handled at the next hourly run; a plant moved outdoors after the rain still gets the watering. | Server foundations, 2026-12-21 | Unassigned: revisit if any of these shows up in use | Simplest job that is right on a normal day. |
| Rain dates follow the saved location, and the job's timing follows the person's time zone, which the browser sets. Someone signed in from a zone different from their location's gets rain up to a day late, and a hold for only part of their day or none. Travelling back across the date line can lose one day's rain. Storing the location's own time zone would fix it. | Server foundations, 2026-12-21 | Unassigned: with whatever next touches saved location (setup, Me) | Needs a new field and a decision about which zone a person's day follows. |
| Reminders go out once at 07:00 UTC; the rain job runs at 5am local. In the Americas a water reminder can arrive at night and be removed at 5am. Reminders at a local hour would fix it. | Server foundations, 2026-12-21 | Push notifications | Changing when reminders are sent is that doc's subject. |
| After "It didn't rain here", a water reminder the rain had cleared only comes back at the next daily reminder run. | Server foundations, 2026-12-21 | Journal (where the undo button lives) | Smallest correct undo. |
| First load with no connection. Offline, a query is pending but not loading, so a screen that checks `isLoading` shows its empty state to someone who has data. Read `isPending`. Today, the streak ring and the plant page are fixed; the rest look the same from reading the code: House, Me, the journal (list, week, month, day, photos), notifications and a plant's recent care. | Rules cleanup, 2026-12-22 | House, Me, journal, plant level, shell (notifications) | Each of those screens is rebuilt in v3. |
| The date in Today's greeting and weather strip is read from the clock during render, so a page left open past midnight can keep showing yesterday's. Take the day from `useToday`. | Rules cleanup, 2026-12-22 | Simple view | Only the date label is wrong, and v3 replaces both. |
| Which zone a journal day belongs to. Scheduled care and "today" on the calendar follow the profile's zone; logged entries are grouped by the device's. They agree unless the two zones differ (a failed time-zone sync), and then a logged entry can sit a day off. The list labels its days by the device clock and can keep yesterday's "Today" heading past midnight. | Rules cleanup, 2026-12-22 | Journal | Grouping every entry by the profile's zone touches the feed, the calendar and the server's ranges. |

## Patterns to promote on second use

First-of-their-kind patterns a doc introduced without making them a project standard. When your feature needs one of these again, propose the standard (wording in `CLAUDE.md`, a lint rule if it can be checked) in the same change, then delete the row.

| Pattern | Introduced by | First use |
| --- | --- | --- |
| A record written by the system skips the hooks that credit a person, and remembers what it changed so it can be undone. | Server foundations, 2026-12-21 (§8.13) | Rain waterings |
| A job that runs hourly and handles each person at their own local hour. | Server foundations, 2026-12-21 (§8.13) | The rain job |
| A short list of fixed choices on a record is a Postgres array, checked as a subset of the allowed values. | Server foundations, 2026-12-21 (§8.13) | `users.pinned_entry_kinds` |
| One feed row may stand for many records. | Server foundations, 2026-12-21 (§8.13) | A rainy day in the journal |

## Parked on purpose

Not waiting for a doc. Listed so nobody re-proposes them as oversights: goals; "check, don't pour" watering; rescue missions; retiring a plant in place of deleting it; a line-icon set to match the plant drawings; guides and articles; editing or deleting a care log.
