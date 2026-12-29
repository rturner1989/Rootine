# Journal and photos

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** TICKET-059 timeline (#65), TICKET-060 photos, shared journal and filters (#66), TICKET-061 stats rail (#67), TICKET-062 calendar (#68), TICKET-064 timeline + calendar merge (#69), TICKET-086 delete cleanup (#120), TICKET-088 full week and day windows (#126), TICKET-089 acquisition dates (#127)

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4, 5 and 9.

## 1. Outline

**What it does.** The journal is the record of a person's plants over time: waterings, feedings, photos,
new plants and achievements, shown as a month or week calendar or a scrolling list, with the care
that's coming up drawn on the same calendar. A Photos tab collects every photo. The same journal sits
on each plant's page, scoped to that plant.

**How it works.**

- One read model merges six sources (care logs, photos, plant acquisitions, achievements, rainy days, written entries) through the
  current user, filtered in SQL and paged by a timestamp cursor (§5.1–5.2).
- The calendar asks for a compact, unpaginated list of the window's events, so a busy month can't be
  cut short (§5.3).
- Filters live in the URL and drive every view and both tabs (§4.2).
- Photos are a separate cursor feed, validated by what the bytes actually are (§5.5–5.6).

Upcoming and overdue care on the calendar comes from the scheduling doc
(`2026-11-12-plant-care-scheduling.md` §5.8).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Entry kinds | `water`, `feed`, `photo`, `achievement`, `acquisition`, `rain` (one row per rainy day, §4.6). The calendar shows achievement and acquisition as one "milestone" dot. Seven more are written by the person through the API, though no screen writes one yet (§4.6): `note`, `measurement`, `problem`, `repotted`, `cutting`, `pruned`, `treated`. |
| Logged vs scheduled | Logged: something happened (filled dot with a 1px rim in a darker shade of its colour, `DOT_EDGE`). Scheduled: care is due (hollow ring in that darker shade), or overdue (coral, pulsing). The fills are under 3:1 on the calendar grounds and the dot is the only thing that shows the kind, so the rim carries WCAG 1.4.11's 3:1; the legend swatches sit beside their labels and match the logged dot. |
| Summary | Whole-set totals for the current filters, ignoring pagination: entry count, plant count, per-kind counts, top 5 plants, care streak. |

## 3. What exists

- **Read models:** `JournalStream` (`api/app/models/journal_stream.rb`) and `PhotoFeed` (`api/app/models/photo_feed.rb`). They share parameter parsing through `FeedFiltering`. `CareSchedule` adds scheduled care to the calendar. §5
- **API:** `GET /journal`, `GET /journal/calendar`, `GET /photos`, and per-plant photo index/create/destroy. §7
- **Client:** `components/Journal.tsx` has two tabs, Journal entries (List / Week / Month, with a stats rail) and Photos (masonry grid, lightbox). It's shared by `/journal` and Plant Detail. §4

## 4. Front-end behaviour

### 4.1 One journal, two surfaces

- **What:** `/journal` shows every plant, with a desktop-only stats rail. Plant Detail embeds the same component scoped to that plant: no stats rail, no plant filter, and an Add photo button on its Photos tab. Month is the default view.
- **Why:**
  - Sharing the component was a deliberate choice over a separate plant journal (TICKET-060, #66).
  - "Most active plants" means nothing for one plant, and the streak is user-wide (TICKET-061; `Entries.tsx:81`).
  - Month as default was your call when the timeline and calendar merged (TICKET-064 ticket).
  - Uploads happen per plant, because a photo belongs to one (`tests/pages/journal.spec.ts:115`).

### 4.2 Filters in the URL, applied everywhere

- **What:** Plants (multi), event kinds (multi), and a date range (7, 30 or 90 days, all, or custom). They sit in the URL and are edited as a draft until Apply.
  - Week and Month ignore the date filter, because the visible window is the date range.
  - Photos ignores kinds.
  - The filter opens as a popover.
  - Only the first five kinds can be filtered by (`FILTER_KINDS`, `filter/config.ts`). A newer kind in the address is ignored.
- **Why:** The window already limits the calendar, so a date chip there would mislead (`ActiveChips.tsx:19`, `Entries.tsx:52`).

### 4.3 Calendar reading rules

- **What:**
  - **Dots per day show which kinds happened, not how many.** Logged beats scheduled for the same kind, and overdue beats scheduled. Achievement and acquisition share one milestone dot. Written entries and rainy days draw no dot, though opening the day lists them.
  - **The overdue trail:** a coral band runs from the missed day up to today, and today carries an "N overdue" badge.
  - **Clicking a day** opens that day's details in an anchored popover. It opens toward the viewport centre, and `Popover`'s portal mode then flips it to the other side of the day or shifts it inside an 8px margin once its size is known, re-measuring as the day's entries load, so a lower-row day in a short window keeps its header on screen.
  - **Week view** lists each day's entries and due care.
  - **Week view and day details load the whole window.** `useJournalWindow` walks `useJournal`'s pages until `next_cursor` runs out, and reports loading until then (PR #126).
- **Why:**
  - The calendar shows which kinds occurred, not counts.
  - The urgent state should surface.
  - The mockup has no separate acquisition colour (`utils/journal/calendarGrid.ts:11`, `:49`, `:77`, `:123`).
  - Day details use exact local-day bounds, so they match the day the dots were bucketed into, whatever the server's timezone (`DayDetail.tsx:9`).
  - A bounded window must show every entry, like the calendar's dots (§5.3). One default page stopped at 30 and silently cut a busy week or day short. Showing loading until the last page lands stops a partial window reading as complete (`useJournalWindow.ts:4`, PR #126).

### 4.4 Photos

- **What:**
  - **The grid** is a CSS-columns masonry with lazy images and infinite scroll.
  - **The lightbox** moves with its arrow buttons and the arrow keys (the swipe went with TICKET-107), traps focus, and has delete behind a confirm.
  - **Upload** is one click: the native picker opens, the photo uploads straight away, and there's no caption.
  - **A rejected file** gets the server's reason in a toast.
- **Why:**
  - **No layout library:** CSS columns are enough (`Photos.tsx:22`).
  - **The lightbox's own focus trap:** Dialog's trap is tied to its card (`PhotoLightbox.tsx:68`).
  - **No caption at upload:** that's a later edit feature (`usePhotoPicker.ts:6`).
  - **The rejection reason goes in the toast:** the picker is a button, so there's no field to show it on (`usePhotoPicker.ts:36`).

### 4.5 Cache

- **What:** Journal queries are infinite (List, Photos, and week and day details, which walk every page) or single (calendar), on the default 2-minute staleTime, with previous data held through filter and period changes. Only the active view fetches. Care logs, plant changes, space deletes and photo changes invalidate the `journal` keys. Photo changes and plant and space deletes also invalidate `photos`, because a delete cascades through the plant's photos (PR #120), and so do plant edits, because each photo carries the plant's nickname. The day changing invalidates `journal` (`useRefreshOnNewDay`), because the server dates overdue care to its own today. `Entries` takes its day from `useToday` and passes it to the week and month views, so the day labels and overdue badge move with the data.
- **Why:**
  - Holding previous data stops a spinner flash on every change (`useJournalCalendar.ts:56`).
  - A photo is also a timeline entry, so a stale journal would still show a deleted photo (`usePhotos.ts:58`).
  - The hooks used to override staleTime to 30 seconds with no recorded reason. Every write that changes a row refreshes these keys, and so does a new day, so the default is enough.
  - The general rule is CLAUDE.md "Mutation cache pattern".

### 4.6 Written entries and rainy days

- **What:**
  - Written entries and rainy days draw as plain rows (`Entry.tsx`) in List, Week and the day details. The stats rail counts them in its total and does not list them.
  - A rainy day's row has "It didn't rain here". It opens a confirm that waits for the server, then the journal, plants, Today, notifications and profile refetch (`useUndoRainDay`). From the day popover, the popover closes first. The row asks through a context (`UndoRainContext`, provided by `Entries`), which owns the confirm.
  - The server sends written entries (v3 server foundations §9.3, §9.4), but no screen writes one yet. It sends a `rain` row for each rainy day on record; the hourly `RainCheckJob` records them (v3 server foundations §8.5).
- **Why:**
  - The client rejects a journal kind it does not know, and one unknown row puts the whole Journal in its error state. So it learns every kind before the server can send one (v3 server foundations §6.1).
  - The confirm belongs to `Entries`, not the row, because closing the popover removes the row that asked.
- **Known limit:** after an undo in List or Week, keyboard focus returns to the page, because the button it came from is gone.

## 5. Decisions and justifications

### 5.1 One query object over five sources

- **What:** `JournalStream` reads care logs, photos, plants with an `acquired_at`, achievements, rainy days and written entries, all through the current user. Each source is filtered in SQL, then merged and sorted newest first.
  - Filtering to plants hides user-level achievements such as the login streak, and notes about the whole house.
  - A rainy day is one row listing the plants it watered that still exist; filtered to plants, only those. With none left to list it has no row, count or calendar event. Its care logs are left out of `water` rows, counts and plant activity.
  - A photo added with a written entry is shown inside that entry: one row, one count, one calendar event, never a `photo` one as well. The Photos tab still lists it (v3 server foundations §8.8).
  - The summary's streak is the global care streak, not filtered.
- **Why:**
  - Filtering at the source means the merge only sorts already-narrow sets (`journal_stream.rb:3`).
  - User-level achievements have no plant and would clutter a single-plant view (`journal_stream.rb:12`).
  - The streak is labelled "Care streak" to tell it apart from Today's login streak (TICKET-061).

### 5.2 Cursor paging on the event time

- **What:** Each page returns at most `limit` entries (default 30, maximum 100). `next_cursor` is the last entry's time to the millisecond, and the next page asks for entries strictly before it. `date_to` given as a bare date includes that whole day.
  - An acquisition is a date, so its time is midnight. A page whose cursor falls later that same day still includes it; only a cursor at exactly midnight has passed it.
- **Why:**
  - A time cursor is stable under concurrent writes and avoids OFFSET (`journal_stream.rb:3`, CLAUDE.md "Pagination"). Millisecond precision matters because a whole-second cursor leaked the boundary row into the next page (TICKET-059).
  - Comparing the acquisition's date strictly before the cursor's date dropped a same-day acquisition from both pages when a page ended on a later event that day (`journal_stream.rb:143`, PR #127).

### 5.3 The calendar gets compact, unpaginated events

- **What:** `GET /journal/calendar` returns every matching `{ occurred_at, kind }` in the window, the scheduled care from `CareSchedule`, and the summary. Scheduled care stops 100 days ahead, counted from the later of today and `date_from` (`CareSchedule::MAX_DAYS_AHEAD`). The client buckets the events by local day.
- **Why:**
  - Full entries are much heavier, and the 30-per-page cap would silently cut a busy month (`journal_stream.rb:63`).
  - The month grid shows 42 days. Without the cap one request could ask for centuries of due dates (TICKET-122).
  - Raw timestamps let the calendar group by the same local day as the list (`journal_stream.rb:63`).

### 5.4 Photos share one feed

- **What:** `PhotoFeed` serves both `GET /photos` (all or some plants) and the per-plant photo index, with the same cursor (`taken_at`) and payload.
- **Why:** So pagination and shape stay identical across both surfaces (`photo_feed.rb:3`).

### 5.5 What counts as an image

- **What:** An image is accepted only as JPEG, PNG, WebP or HEIC, up to 10MB. The check uses the type identified from the bytes, not the type the upload claims. SVG is refused.
- **Why:**
  - Active Storage takes the declared type from the client, so checking it checks nothing (`attached_image_validator.rb:7`).
  - SVG can carry script and is served back to viewers (`attached_image_validator.rb:20`).
  - 10MB because these come straight off a phone, and the largest seen was about 3MB (`plant_photo.rb:32`).
  - The real protection against a disguised upload is Active Storage serving blobs with `nosniff`; the type check is defence in depth.

### 5.6 Proxy URLs, and upload time as the photo date

- **What:**
  - `image_url` is a Rails proxy path, so the blob streams through Rails rather than redirecting. `ProxiedImage` holds this for plant photos and species pictures, with a 160px `:thumbnail` that the plant's `photo` uses.
  - `taken_at` defaults to the upload time.
- **Why:**
  - A redirect points at the internal API host, which the browser can't reach behind the dev or production proxy (`concerns/proxied_image.rb:5`).
  - Upload time is the simplest date; reading EXIF is a later improvement. The API already accepts `taken_at`, so that needs no contract change (confirmed 2026-12-17).

## 6. Impact on other areas

**Other screens**

- **Plant Detail** embeds the journal (plants doc §4.6).
- **Today's week strip** uses the same dot vocabulary (`client/src/utils/care/dots.ts`).
- **Stats rail links:** they lead to plant pages.

**Writers into the journal**

- **Care logging, plant create/update/delete, space delete, photo upload/delete:** each invalidates the journal (§4.5).
- **Achievements:** they appear in the journal, and the broadcast that announces a new one refreshes it (#168).
- **Written entries:** creating or changing one queues the achievement check, which can add a plant's first-measurement and first-new-leaf rows (achievements doc §5.10).

**Existing data**

- **Deleting a plant** removes its care logs, photos, written entries and per-plant achievements, and with them their journal history (plants doc §5.3). Deleting a space does the same for each of its plants. Delete Plant's copy says photos go with the plant and offers no export, because there isn't one (PR #120).

## 7. APIs

### 7.1 `GET /api/v1/journal`

- **Request:** `plant_ids` and `kinds` (comma-separated or array form), `date_from`, `date_to`, `before` (the cursor), `limit` (1–100).
- **Response:** `{ entries, next_cursor, summary }`. An entry has `id` (`<kind>-<record id>`), `kind`, `occurred_at` and `plant` (null only for a note about the whole house, a milestone not tied to a plant, and rain), plus per-kind fields: `notes` and `narration` (care; the narrator's line, null when there is none), `caption`/`image_url` (photo), `label`/`emoji` (achievement), `rain_day_id`/`plants`/`rainfall_mm` (rain). A written entry's `id` is `entry-<record id>`, and it carries `entry_id`, `body`, `height_cm`, `new_leaves`, `image_url` and `photo_id` (v3 server foundations §9.3).
- **Kinds:** `kinds` and `kind_counts` also take the seven written kinds and `rain`. A name outside the list is dropped, so a filter of only unknown names returns everything.

<details><summary>Example response</summary>

```json
{
  "entries": [
    { "id": "water-512", "kind": "water", "occurred_at": "2026-12-16T08:12:03.418Z",
      "plant": { "id": 627, "nickname": "Monty", "species": { "id": 3, "common_name": "Snake Plant", "personality": "chill" } },
      "notes": null, "narration": "Unmoved." }
  ],
  "next_cursor": "2026-12-16T08:12:03.418Z",
  "summary": {
    "entry_count": 41, "plant_count": 4,
    "kind_counts": { "water": 30, "feed": 6, "photo": 3, "achievement": 2, "acquisition": 0,
      "note": 0, "measurement": 0, "problem": 0, "repotted": 0, "cutting": 0, "pruned": 0, "treated": 0, "rain": 0 },
    "top_plants": [{ "id": 627, "nickname": "Monty", "image_url": null, "count": 14 }],
    "streak": { "days": 5 }
  }
}
```

</details>

### 7.2 `GET /api/v1/journal/calendar`

- **Request:** `date_from`, `date_to` (the visible grid), `plant_ids`, `kinds`.
- **Response:** `{ events: [{ occurred_at, kind }], scheduled: [{ date, kind, state, overdue_since, plant_id, plant_nickname }], summary }`. Not paginated.

### 7.3 Photos

- **`GET /api/v1/photos`:** `plant_ids`, `date_from`, `date_to`, `before`, `limit`. Returns `{ photos: [{ id, image_url, caption, taken_at, plant: { id, nickname } }], next_cursor }`.
- **`POST /api/v1/plants/:plant_id/plant_photos`:** multipart `plant_photo[image]`, plus optional `caption` and `taken_at`. Returns 201 with the photo, or 422 `{ errors: { image: [...] } }`.
- **`DELETE /api/v1/plants/:plant_id/plant_photos/:id`:** 204. Another user's plant or photo returns 404. Deleting a written entry's photo leaves the entry.

## 8. Schema

| Table | Columns that matter | Constraints, indexes, notes |
| ----- | ------------------- | --------------------------- |
| `plant_photos` | `plant_id`, `journal_entry_id`, `caption`, `taken_at`, Active Storage `image` | `taken_at` required (defaults to upload time, or its entry's time); image required, validated by `AttachedImageValidator`; `journal_entry_id` nullable and unique, set on a photo added with a written entry |
| `journal_entries` | `user_id`, `plant_id`, `kind`, `body`, `height_cm`, `new_leaves`, `created_at` | v3 server foundations §8.7, §10; the feed pages on `created_at` |

The feed itself stores nothing: it reads `care_logs`, `plant_photos`, `plants.acquired_at`, `achievements`, `rain_days` and `journal_entries`.

## 9. Known gaps

Recorded during the backfill. TICKET-086 (#120) closed the export Delete Plant promised and the stale
journal and photos after plant and space deletes. TICKET-088 (#126) closed the 30-entry cap on week view
and day details, and TICKET-089 (#127) made acquisitions appear by capturing `acquired_at` (plants doc §4.2).

- ~~**Stale cache after a new achievement.** The broadcast that announces it doesn't refresh the journal.~~ Fixed in #168.
- **Comment and code drift:**
  - `Journal.tsx:24` says Plant Detail doesn't use `fill`, but it does;
  - `utils/journal/calendarGrid.ts:140` describes features that now exist;
  - two components keep their own copies of the kind emoji and dot maps.
- **Not built yet:** weather on calendar days (TICKET-063, waiting on historical weather data); a Milestones tab; caption editing.
