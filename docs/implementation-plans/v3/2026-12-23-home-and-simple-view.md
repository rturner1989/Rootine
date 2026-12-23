# Home and the Simple View Implementation Plan

> **For agentic workers:** built inline, task by task, with superpowers:executing-plans: each task mounts what the one before it produces. Subagents review. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/` says in one headline what needs you today, lists every room with its plants as tiles, and lets you water, feed and manage rooms there. Today and the House page go.

**Architecture:** Home reads three queries the app already has (plants, rooms, profile) and groups them once, in one pure function. The headline, the room summaries, the coral edges and the buttons all read that grouping, so they cannot disagree. Care waits for the server and then for the refreshed plant list; nothing is shown early.

**Tech Stack:** React 19, React Router 7, TanStack Query, Motion, Tailwind v4, Vitest, Playwright. No server change.

**Ticket:** [TICKET-126](../../tickets/v3/TICKET-126.html). **Spec:** [v3 shell and the Simple view](../../tech-design-docs/v3/2026-12-23-shell-and-simple-view.md) §6.2, §6.5, §6.6, §6.9 to §6.13, §8.5 to §8.10, §11 step 4. **Design:** the private v3 prototype (link held locally): Home in the Simple view, with its loading, error and no-rooms states.

**Branch:** `ticket-126-home`, off `ticket-125-search`.

## Global Constraints

- "Does it need me?" is always `plant.care_due.length > 0`. Never `water_status` or `feed_status`, or a watering held for rain is counted.
- No date or schedule is worked out in the client. It groups, counts, sorts and words what the server sends.
- No picture on a tile, no 3D, no cards, no weather pill. No emoji on the page; the dialogs it opens keep theirs.
- `isPending`, not `isLoading`. A refresh that fails keeps what is on screen.
- Buttons are flat at rest with a shadow on hover; tiles keep a resting shadow and show hover as a 2px emerald edge. Nothing moves on hover. What appears or leaves has a transition, from the motion tokens.
- State words: `emerald` (thriving, recovering), `sunshine-deep` (watchful, thirsty), `coral-deep` (struggling). Due edge: `coral-edge`.
- Colours, shadows and timings from tokens; no hand-written memoisation; no clock read during render.
- In each task the code comes first, then its tests. Commits come after the full gate, one per logical change.
- Test command, from `client/`: `npx vitest run <paths>`. Expected every time: all pass.
- Reused, not rebuilt: `byCareNeeded` (`utils/careOrder.ts`), `usePrefetchOnIntent` with `plantQuery`, `useAddPlant`, `useAddSpace`, `SpaceFormDialog`, `DeleteSpaceDialog`, `ArchivedSpaces`, `Menu`, `ErrorState`, `Skeleton`, `PageHeader`, `Action`'s `flat` look, `formatSpaceName`, `pluralize`, `tests/helpers/records.ts`.

## Review Focus

Inputs the spec does not spell out, each pinned by a test in the task named.

- The pressed plant's room moves down the page when it is watered: focus stays on that tile's link and the page does not jump (Task 4).
- A plant list that was already loading when the care was saved: its older answer does not turn the button back on (Task 4).
- A person whose profile zone is a day ahead of their device: the greeting, the date and "due today" agree (Task 2).
- A nickname of 60 characters with no spaces: cut short on the tile, in the headline and in the toast; nothing scrolls sideways (Tasks 2 and 3).
- `/?space_id=` with a word, an archived room or another person's room: the page opens at the top, with no error (Task 5).

## File Structure

**Create**, under `client/src/`:
- `pages/Home.tsx`: the queries, the four states, and the one place that picks the view
- `components/home/Headline.tsx`, `SimpleView.tsx`, `Room.tsx`, `PlantTile.tsx`, `HomeSkeleton.tsx`
- `utils/homeRooms.ts`: rooms with their plants, ordered, with who needs you
- `utils/headline.ts`: the headline's words from those rooms
- `hooks/useTileCare.ts`: log a care and hold the buttons until the plant is fresh
- `components/plants/actionSpokes.ts`: the plant page's list of actions, moved out of the action wheel's file
- Their tests under `client/tests/`, and `client/tests/pages/home.spec.ts`

**Modify:** `App.tsx`, `pages/appPages.tsx`, `layouts/AppLayout.tsx`, `topBar/MainMenu.tsx`, `hooks/usePlants.ts`, `useSpaces.ts`, `useProfile.ts`, `useToday.ts`, `useRefreshOnNewDay.ts`, `useSearchGroups.ts`, `utils/careStatus.ts`, `utils/dateInput.ts`, `api/queryKeys.ts`, `api/rainDayCache.ts`, `spaces/ArchivedSpaces.tsx`, `pages/Plant.tsx`, and every link or line of copy that says Today or House.

**Delete:** see Task 6.

---

### Task 1: One reading of the plants

**Files:**
- Create: `utils/homeRooms.ts`, `utils/headline.ts`
- Modify: `utils/careStatus.ts`
- Test: `tests/utils/homeRooms.test.ts`, `tests/utils/headline.test.ts`, `tests/utils/careStatus.test.ts`

**Interfaces:**
- Produces: `homeRooms(spaces: Space[], plants: Plant[]): HomeRoom[]`, where `HomeRoom = { space: Space; plants: Plant[]; waiting: Plant[] }`. `plants` is in tile order; `waiting` is the ones with care due; rooms with most waiting come first, otherwise in the server's order.
- Produces: `headline(rooms: HomeRoom[], careStreakDays: number): { lead: string; emphasis: string; isLate: boolean; detail: string }`.
- Produces: `careLine(plant: Plant): string` and `isLate(plant: Plant): boolean`, in `careStatus.ts`. The unused `getDaysDisplay` there goes.

- [ ] Headline words, from the prototype:

  | Waiting | Lead and emphasis | Line under it |
  |---|---|---|
  | 0 | Nothing *needs you* today. | "Next up: Monty, tomorrow." / "…, in 4 days." / "Nothing scheduled yet." |
  | 1 | Monty *needs you* today. | "One is overdue." or "All due today, none overdue." |
  | 2 to 9 | Three plants *need you* today. | the same, or "2 are overdue." |
  | 10 or more | 12 plants *need you* today. | the same |

  With someone waiting and `careStreakDays >= 3`, the line gains "Your 5-day care streak is still alive." Next up looks only at care a day or more away; ties go by name.
- [ ] Tile line: "Water · 2 days overdue", "Water · due today", "Feed · due today", "Water and feed · due today", "Water in 5 days", "Skipping water · rain expected", and "Nothing scheduled yet" for a plant with no dates. With both due and one late, the later leads: "Water 2 days overdue · feed due", "Feed 3 days overdue · water due".
- [ ] Write the tests below, then run the three files.

**Tests:** one table of plants (late, due, held for rain, held and feeding due, both due, never fed, nothing scheduled) run through all of it: the headline count equals the plants in `waiting` across rooms, and equals the tiles with care due; every row of both tables above; a room with nobody waiting keeps the server's place; an empty room is listed.

---

### Task 2: The headline and the day

**Files:**
- Create: `components/home/Headline.tsx`
- Modify: `utils/dateInput.ts`, `hooks/useToday.ts`, `hooks/useProfile.ts`, `hooks/useRefreshOnNewDay.ts`
- Test: `tests/components/home/Headline.test.tsx`, `tests/hooks/useToday.test.tsx`, `tests/hooks/useRefreshOnNewDay.test.tsx`

**Interfaces:**
- Consumes: `headline`.
- Produces: `useLocalClock(): { today: string; hour: number }` in `useToday.ts`, re-read at midnight and when the tab comes back; `useToday()` returns its `today`.
- Produces: `profileQuery`, the `queryOptions` that `useProfile` and the new-day refresh share.

- [ ] "Good morning, Rob · Tue 23 December" as the eyebrow, then the `h1` at `display-lg` through `PageHeader`, then the line. Morning before 12, afternoon before 17, in the profile's zone.
- [ ] Home reads the streak through `useProfile()`. `useAuth()` never fetches, so on its own the streak would not follow a watering or a new day.
- [ ] A new day asks for the profile first, whichever page is open, then refreshes plants and the journal once it has answered or failed.
- [ ] Write the tests below, then run the three files.

**Tests:** the greeting at 11:59, 12:00 and 17:00 in the profile's zone with the device in another; the date changes at that zone's midnight; plants are not asked for until the profile answers, and still are when it fails; the emphasis is coral with one late and emerald with none.

---

### Task 3: Rooms and tiles

**Files:**
- Create: `components/home/SimpleView.tsx`, `Room.tsx`, `PlantTile.tsx`, `HomeSkeleton.tsx`, `pages/Home.tsx`
- Modify: `App.tsx`, `pages/appPages.tsx`
- Test: `tests/pages/Home.test.tsx`, `tests/components/home/PlantTile.test.tsx`, `tests/components/home/Room.test.tsx`

**Interfaces:**
- Consumes: `homeRooms`, `careLine`, `isLate`.
- Produces: `<SimpleView rooms={HomeRoom[]} />`, `<PlantTile plant={Plant} />`.

- [ ] Home is a `lazyPage` at `/`, in `appPages`, depth 1. Its `renderBody()` returns early for loading (`isPending` on either list), failed (no data and an error), no rooms, then the view.
- [ ] A room: eyebrow "3 plants · Bright light · average humidity" ("1 plant · outdoors" outside), its name as an `h2` at `display`, and the summary in italic: "Monty is waiting on you.", "Monty and Fern are waiting on you.", "All quiet in here." (emerald), "No plants in here yet." (ink-soft).
- [ ] Tiles: a grid of 176px columns, 12px gaps, rows as tall as their tallest tile. Name (19px display italic, one line, cut short), the state as an eyebrow, the care line at 12px, then the buttons.
- [ ] The tile's link is stretched over it and named "Monty, thirsty, Water · due today"; the buttons sit above the link, not inside it. The link carries the prefetch handlers.
- [ ] Failed: "The house would not *open*", "We could not load your rooms and plants. Nothing is lost. Try again in a moment.", Try again. No rooms: "Nobody's moved in *yet*" as the page's `h1`, "Add your first space", and Archived spaces under it. No headline in either.
- [ ] Write the tests below, then run the three files.

**Tests:** the four states; pending with the network off shows the skeleton; a failed refresh keeps the tiles; the accessible names of tile and buttons; a held plant has no coral edge; hovering the tile asks for the plant once; the three counts agree on the rendered page.

---

### Task 4: Care from a tile

**Files:**
- Create: `hooks/useTileCare.ts`
- Modify: `hooks/usePlants.ts`, `components/home/PlantTile.tsx`
- Test: `tests/hooks/useTileCare.test.tsx`, `tests/hooks/usePlants.test.tsx`, `tests/components/home/PlantTile.test.tsx`

**Interfaces:**
- Produces: `invalidateAfterCare(queryClient, plantId): Promise<void>` in `usePlants.ts`. `useLogCare` calls it without waiting, exactly as today, so the plant page's dialog does not change.
- Produces: `useTileCare(plant: Plant): { busyCare: CareType | null; logCare: (careType: CareType) => Promise<void> }`.

- [ ] The tile's mutation sends `care_type` only, with `networkMode: 'always'`, and waits for `invalidateAfterCare`. It replaces `useQuickCare`, whose two callers go in Task 6; the module-scope Retry pattern and its reason move with it.
- [ ] After a save, the pressed button stays off until a plant list newer than the save has arrived. The query's `dataUpdatedAt` says so; invalidating already cancels an answer that was on its way.
- [ ] While busy the tile's buttons are `aria-disabled`, not `disabled`, which would drop keyboard focus. The pressed one shows a small spinner in place of its label's leading space and keeps its name.
- [ ] Toasts: "Watered Monty", "Fed Monty"; "Couldn't log watering for Monty" with Retry. A 404 refreshes plants and rooms and says "Monty has been deleted, so nothing was logged", with no Retry.
- [ ] When the pressed button goes and nothing else has taken focus, the tile's link takes it, without scrolling.
- [ ] Buttons: Water and Feed are filled with the brand gradient, flat until hovered; Water anyway is quiet text that gains a mint fill. The tile's edge and buttons fade as they change.
- [ ] Write the tests below, then run the three files.

**Tests:** two quick presses send one request; the button stays busy until the list answers, and off when that answer fails; a care saved while an older list was loading; offline shows Retry at once and nothing is sent on reconnecting; Retry after leaving the page still works; 404; focus goes to the link, and is left alone if it had moved; `useLogCare` still settles before its lists refetch.

---

### Task 5: Rooms: add, edit, archive, delete, restore, arrive

**Files:**
- Modify: `components/home/SimpleView.tsx`, `Room.tsx`, `spaces/ArchivedSpaces.tsx`, `layouts/AppLayout.tsx`, `topBar/MainMenu.tsx`, `hooks/useProfile.ts`, `hooks/useSearchGroups.ts`, `App.tsx`
- Test: `tests/components/home/SimpleView.test.tsx`, `tests/components/spaces/ArchivedSpaces.test.tsx`, `tests/components/topBar/MainMenu.test.tsx`, `tests/layouts/AppLayout.test.tsx`

- [ ] Each room has Add a plant (the dialog opens on that room) and a menu: Edit space, Archive space, a divider, Delete space. Add a space follows the last room.
- [ ] Archive calls `useArchiveSpace`. Success: "Kitchen archived", with "Its history is kept. Restore it from Archived spaces, under the rooms." A refusal shows the server's own sentence, from `ValidationError.message`.
- [ ] `ArchivedSpaces` changes in place, since only Home uses it now: "Archived spaces · 2", rows without emoji, the list opening and closing with a transition.
- [ ] Focus: a restored room's heading; after archiving or deleting a room, the page's `h1`.
- [ ] `/?space_id=7` scrolls to that room and focuses its heading once data is in, once per navigation (`location.key`), so a later refresh does not pull the page back.
- [ ] The layout moves focus to `<main>` in its layout effect, beside the scroll reset, so a page that focuses something of its own on arrival has the last word.
- [ ] `/house` redirects to `/`, keeping `space_id` and dropping the rest. Search's room rows go to `/?space_id=`.
- [ ] The menu loses House and gains "Switch to simple view" or "Switch to house view" above Log out's divider, saving `home_view` through `useUpdateProfile`. A failure toasts "Couldn't switch the view".
- [ ] Write the tests below, then run the four files.

**Tests:** each action opens its dialog on the right room; the server's refusal is shown and the room stays; restore focuses the heading; a second room chosen from search while on Home; the five odd values of `space_id`; a refresh does not scroll again; the menu's label follows the saved value.

---

### Task 6: Today and House go

- [ ] Delete `pages/Today.tsx`, `pages/House.tsx`, `components/today/`, `components/spaces/` `FilterChip`, `ListView`, `RoomsView`, `WeatherPill`, `list/`, `rooms/`, `components/plants/` `ActionWheel`, `QuickDialog`, `Row`, `RowSkeleton`, `hooks/useDashboard.ts`, `hooks/useQuickCare.ts`, `types/dashboard.ts`, `queryKeys.dashboard` and every invalidation that names it, and their tests.
- [ ] Keep `useWeather` and `types/weather.ts`: TICKET-127's pill reads them.
- [ ] The plant page: breadcrumb "Home › Living Room › Monty", with the room at `/?space_id=`; after a delete it lands on Home. "Back to Today" becomes "Back to Home" everywhere, and onboarding's two lines about Today stop promising rings that no longer exist.
- [ ] Walk the import graph from `main.tsx` for files nothing reaches, and `globals.css` for utilities nothing uses, and delete what this change orphaned.

**Checks:** `npm run typecheck`; no match in `client/src` for `dashboard`, `useQuickCare`, `ActionWheel`, `QuickDialog` or a link to `/house`; the plant page's test still finds its actions.

---

### Task 7: Browser tests, docs, gate and PR

- [ ] `home.spec.ts` replaces `today.spec.ts` and `house.spec.ts`: water a due plant from its tile and see the count, edge and button go, with no request to `/api/v1/dashboard` on any page; add, archive and restore a room; arrive from `/house?space_id=`. The two dialog tests in `house.spec.ts` move to run from Home. `overflow.spec.ts` measures Home at 1024 and 1440 with one room and with twelve. The specs for nav, search, errors, first run, plant and achievements follow the new names.
- [ ] Vitest and Playwright side by side, `npm run typecheck`, then `/comment-audit`, `/accessibility` and `/react-best-practices`. Rails review: not applicable, no server change.
- [ ] `/browser-check` in Chrome: every *(UI)* criterion, care with two devices open, and a walk of every page.
- [ ] Docs: `CLAUDE.md` (Prefetch, Cards, Loading states, Memoisation's House example, the design checks, page-header examples, the cache table, moved line references); v2 docs for Today, spaces, plants and the app shell; the design doc and `carried-forward.md` where the build settles something; README's shipped list and its Today and House pictures.
- [ ] `./scripts/lint.sh` last, then the commits: care that waits for its refresh; Home; rooms from Home; Today and House removed; docs.
- [ ] `/code-review high` and the reuse check by name. Then merge the layer below, re-run the checks, push, and open the PR on `ticket-125-search` with pictures: Today before and Home after, House before and Home's rooms after.

## Self-Review

- **Spec coverage:** §6.5 is Task 3, §6.6 Tasks 1 and 2, §6.9 Tasks 1, 3 and 5, §6.10 Task 4, §6.12 Task 3, §6.13 Task 6, §6.2 and §8.7 Task 5, §8.6 Task 2 (its milestones half is TICKET-127). Every acceptance criterion has a test or a browser check.
- **Where the prototype and the ticket differ:** the tile's drawing waits for the house (§6.11), so tiles are shorter than the prototype's 236px. The prototype's tile line says "due today" for a plant whose feeding is days late when its water is due today; the ticket asks for how late, so the later care leads.
- **Followed from the prototype where the ticket is silent:** the streak sentence shows only when a plant needs you.
- **Found while planning:** the ticket lists `AuthContext`'s update type; the menu saves through `useUpdateProfile`, so only that type changes.

## Decided

Rob, 23 December:

- **A plant left to the rain that also needs feeding** shows its feeding ("Feed · due today"), because that is why its edge is coral. Water anyway says the rest. Its two buttons stack. The prototype is updated to match.
- **No notice slot and no "can the house be shown?" check yet.** Nothing would use either. Home still picks its view in one place, and the house step adds both there.
- **The menu's view switch says what it did:** "Saved. Home will open as the house once it's ready.", or "Saved. Home will open as the simple view."

## What the build changed

Small changes of route, found while building:

- **Names.** The headline's words come from `headlineWords`, which says `hasLate`; `isLate` for one plant sits with `daysLate` in `utils/careOrder.ts`. `useTileCare` returns `{ logCare, isOff, isLogging }`.
- **A press is kept in the mutation cache, not in the tile.** Someone can press Water, open the plant and come back before the save lands. The tile then still knows. A Retry asks the same cache first, so it cannot log a care that has since been logged. The Log care dialog saves under the same key (`careMutation` in `usePlants.ts`), so care logged on the plant's page counts too.
- **The Log care dialog now fails at once offline,** like a tile. It used to wait and save the care when the network returned, on whatever day that was.
- **Signing out takes down every toast** (`ToastContext`'s `dismissAll`), so a Retry isn't left for whoever signs in next. A save that settles after its session has ended shows no toast at all, for the same reason (`useTileCare`).
- **Saving a care stops a prefetch of that plant that is still loading.** Its answer could be from before the care, and would have counted as fresh.
- **A menu gives focus back to its button before it runs the choice** (`ui/Menu.tsx`). Without that, archiving a room or switching the view left the keyboard nowhere. All menus gain it.
- **A dialog whose opener has gone returns focus to the page** (`ui/Dialog.tsx`), as when the first space replaces "Add your first space".
- **A heading that can take focus shows a ring** (`ui/Heading.tsx`).
- **A tile's test lives in `tests/pages/Home.test.tsx`,** with the page around it, rather than in files of its own.
