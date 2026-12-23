# Home's Cards and the Weather Pill Implementation Plan

> **For agentic workers:** built inline, task by task, with superpowers:executing-plans: the tasks share Home's layout and its test file. Subagents review. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Beside the rooms, Home shows the care coming up this week and the latest milestones. The top bar shows the weather while you are on Home.

**Architecture:** Next few days is a pure function of the plant list Home already holds, so it cannot disagree with the tiles. Milestones is one new query on an endpoint TICKET-123 built, refreshed by the achievements channel that is already open. The pill is mounted by the top bar only at `/`, so no other page asks for the weather.

**Tech Stack:** React 19, React Router 7, TanStack Query, Motion, Tailwind v4, Zod, Vitest, Playwright. No server change.

**Ticket:** [TICKET-127](../../tickets/v3/TICKET-127.html). **Spec:** [v3 shell and the Simple view](../../tech-design-docs/v3/2026-12-23-shell-and-simple-view.md) §6.4, §6.7, §6.8, §6.12, §8.5, §8.6, §9.2, §11 step 4. **Design:** the private v3 prototype (link held locally): the Simple view's right-hand column, and the pill in the bar.

**Branch:** `ticket-127-home-cards`, off `ticket-126-home`.

## Global Constraints

- Overdue and Today read `care_due` and `left_to_rain`. Only days 1 to 6 read `days_until_*`. Never `water_status` or `feed_status`.
- No date or schedule is worked out in the client. It groups the server's day counts and names the days from `useToday()`.
- No emoji in either card or the pill: FontAwesome glyphs on the `w-2.5 / 3 / 4 / 5` scale. The achievement toast keeps its emoji.
- Late is a `coral-edge` edge and `coral-deep` text. A held watering is never late.
- Nothing moves on hover. What appears or leaves has a transition, from the motion tokens. The 650ms hold is a timer, so a plain number.
- Colours from tokens; the pill's two new disc gradients are added to `@theme`. No hand-written memoisation; no clock read during render.
- In each task the code comes first, then its tests. Commits come after the full gate, one per logical change.
- Test command, from `client/`: `npx vitest run <paths>`. Expected every time: all pass.
- Reused, not rebuilt: `Card` (`ui/Card.tsx`), `Heading`'s `panel`, `WidgetError`, `Skeleton`, `usePrefetchOnIntent` with `plantQuery`, `daysLate` (`utils/careOrder.ts`), `useWeather`, `parseLocalDate`, `pluralize`, `achievementsResponseSchema`, `COLLAPSE`, `CELEBRATE_SPRING`.

## Review Focus

Inputs the spec does not spell out, each pinned by a test in the task named.

- A plant deleted on another device leaves its row at once. It is not shown as "done" (Task 2).
- A plant with water and feed both due today, watered: its chip stays with the feed mark, and is not marked done (Task 2).
- A place name of 60 characters: the pill cuts it short and the bar does not scroll sideways (Task 4).
- The weather answers with no temperature: the pill shows the sky and the place, not "null°" and not "Add your location" (Task 4).
- Milestones wait for a network that isn't there while the plants are already loaded: Home still opens (Task 3).

## File Structure

**Create**, under `client/src/`:
- `utils/nextFewDays.ts`: plants in, rows of chips out
- `hooks/useDoneChips.ts`: remembers a care for 650ms after it leaves the list
- `components/home/NextFewDays.tsx`, `components/home/PlantChip.tsx`
- `hooks/useAchievements.ts`: the milestones list
- `components/home/Milestones.tsx`, `components/home/milestoneGlyphs.ts`
- `components/topBar/WeatherPill.tsx`
- Their tests under `client/tests/`, and `client/tests/fixtures/api/achievements-index.json`

**Modify:** `pages/Home.tsx`, `home/HomeSkeleton.tsx`, `TopBar.tsx`, `AchievementsListener.tsx`, `api/queryKeys.ts`, `hooks/useRefreshOnNewDay.ts`, `hooks/usePlants.ts`, `hooks/useSpaces.ts`, `utils/dates.ts`, `globals.css`, `tests/pages/home.spec.ts`, `tests/pages/achievements.spec.ts`, `tests/pages/overflow.spec.ts`.

---

### Task 1: The week, from the plants

**Files:**
- Create: `utils/nextFewDays.ts`
- Test: `tests/utils/nextFewDays.test.ts`

**Interfaces:**
- Produces: `nextFewDays(plants: Plant[], today: string): DayRow[]`, where `DayRow = { key: 'overdue' | number; label: string; chips: PlantChip[] }` and `PlantChip = { plant: Plant; care: ScheduledCareKind[]; isLeftToRain: boolean; daysLate: number }`. `chips` is every plant in the row, in order; the component applies the cap.

- [ ] Place each care, water and feed apart:

  | Care | Row |
  |---|---|
  | `left_to_rain` | Today, rain mark, `daysLate` 0 |
  | in `care_due`, days below 0 | Overdue |
  | in `care_due`, days 0 | Today |
  | days 1 to 6 | that day |
  | null, or 7 and more | nowhere |

- [ ] One chip per plant per row. Rows: Overdue if it has any, Today if it has any, then the first four later days that have some. Labels: "Overdue", "Today", "Tomorrow", then the weekday's full name.
- [ ] Order in a row: most days late first, then by name.
- [ ] Write the tests below, then run the file.

**Tests:** every row of the table; the ticket's four plants (2 days late, today, 3 days, 8 days); overdue for water with feed in 2 days gives two chips; a held watering a day late is Today, not late; six later days with care gives four; the different plants in Overdue and Today, leaving out those there only for the rain, equal the `waiting` plants from `homeRooms` on the same list.

---

### Task 2: Next few days

**Files:**
- Create: `hooks/useDoneChips.ts`, `components/home/NextFewDays.tsx`, `components/home/PlantChip.tsx`
- Test: `tests/hooks/useDoneChips.test.tsx`, `tests/components/home/NextFewDays.test.tsx`

**Interfaces:**
- Consumes: `nextFewDays`.
- Produces: `useDoneChips(rows: DayRow[], plants: Plant[]): DayRow[]`, the same rows with just-done chips put back and flagged `isDone` for 650ms; `<NextFewDays plants={Plant[]} />`.

- [ ] A chip is done when it was in Overdue or Today, has left that row, and its plant is still in the list with that care's days gone up. Anything else leaves at once: a deleted plant, or a chip that moved because the day turned.
- [ ] A done chip shows a tick in place of its care marks, is plain text and not a link, and does not count against the cap. Then it fades. Under reduced motion the hook returns the rows untouched.
- [ ] The card: "Next few days" with "3 days with care" beside it (Overdue is not a day), then a timeline: a line down the left, a dot and an eyebrow label per row. Overdue is coral, Today emerald. Empty: "Nothing due this week."
- [ ] A chip is a link to the plant with the prefetch handlers: name, then a water, feed or rain glyph in its tinted disc. Named "Monty: water and feed, 2 days overdue" or "Fern: left to the rain". Long names cut short.
- [ ] Today shows six chips, other rows four, then "+2 more" as plain text.
- [ ] Rows open and close with `COLLAPSE`; chips fade.
- [ ] Write the tests below, then run both files.

**Tests:** eight due today gives six and "+2 more", which is not focusable; a late chip has the coral edge and a held one does not; done, then gone after 650ms (fake timers); gone at once under reduced motion; the first two Review Focus lines; hovering a chip asks for the plant once.

---

### Task 3: Milestones

**Files:**
- Create: `hooks/useAchievements.ts`, `components/home/Milestones.tsx`, `components/home/milestoneGlyphs.ts`
- Modify: `api/queryKeys.ts`, `AchievementsListener.tsx`, `useRefreshOnNewDay.ts`, `usePlants.ts`, `useSpaces.ts`, `utils/dates.ts`, `pages/Home.tsx`, `home/HomeSkeleton.tsx`
- Test: `tests/hooks/useAchievements.test.tsx`, `tests/components/home/Milestones.test.tsx`, `tests/components/AchievementsListener.test.tsx`, `tests/hooks/useRefreshOnNewDay.test.tsx`, `tests/hooks/usePlants.test.tsx`, `tests/hooks/useSpaces.test.tsx`, `tests/utils/dates.test.ts`, `tests/api/queryKeys.test.ts`, `tests/pages/Home.test.tsx`

**Interfaces:**
- Produces: `queryKeys.achievements.list`, `['achievements', 'list']`; `useAchievements()`, the query for `Achievement[]`; `daysAgoLabel(iso: string, today: string, timeZone?: string | null): string`.

- [ ] The list is invalidated by the listener on every broadcast, and after deleting a plant or a room. The new day invalidates `achievements.all`, so the splash queue refreshes too, after the profile has answered as the plants do.
- [ ] The card: "Milestones" with "14 earned", twelve 44px medals newest first, and a line under them. The newest is chosen until another is picked. Medals are buttons with `aria-pressed`, named by label and plant.
- [ ] The line is `aria-live="polite"`: the label, then "Yesterday · Monty" or "16 days ago · for the whole house". Whose comes from `metadata.plant_nickname`. "Today", "Yesterday", "n days ago", and months from 60 days, as the prototype.
- [ ] Glyphs: `first_plant` leaf, `plant_anniversary` trophy, `first_measurement` ruler, `first_new_leaf` seedling, `first_care_log` droplet, both care streaks fire, both visit streaks star; anything else a medal.
- [ ] A milestone that arrives while Home is open pops in first with `CELEBRATE_SPRING`, with the prototype's ring; neither under reduced motion. Medals that shift in after a delete do not pop.
- [ ] Status decides: an error with no data is `WidgetError` with a retry; no milestones, or no plants, is no card.
- [ ] Home's skeleton waits for the milestones only while they are being fetched (`isLoading`), so a failed or paused request never holds the page. The skeleton gains the column.
- [ ] Write the tests below, then run the nine files.

**Tests:** thirteen earned gives twelve medals and "13 earned"; choosing one changes the line; an unknown kind still has a glyph; none earned, no card; a failure shows the retry with the tiles working; a broadcast, a deleted plant, a deleted room and a new day each refetch it, the new day only after the profile; the last Review Focus line.

---

### Task 4: The weather pill

**Files:**
- Create: `components/topBar/WeatherPill.tsx`
- Modify: `TopBar.tsx`, `globals.css`
- Test: `tests/components/topBar/WeatherPill.test.tsx`, `tests/components/TopBar.test.tsx`

**Interfaces:**
- Consumes: `useWeather()`. Produces: `<WeatherPill />`, mounted by `TopBar` when `pathname === '/'`, left of Journal.

- [ ] With a saved location: a 28px disc with the sky's glyph, "11°", then "Sunny · London" in ink-soft. Not a control. The sky's word is the server's `label`.
- [ ] Glyph from `icon_name`, with one for a name the client does not know. Disc: sun and sun-with-cloud use `--gradient-sunshine`; cloud and fog a new grey; rain, snow and storms a new blue, both with the prototype's values.
- [ ] Under 1200px (`desktop:`) the words go for the eye and stay for screen readers. The words are cut short at a fixed width.
- [ ] `location_is_default`: a link to `/me` reading "Add your location", at every width.
- [ ] No data, whether loading or failed: nothing. It fades in and out.
- [ ] Write the tests below, then run both files.

**Tests:** both states; loading and failed show nothing and no error; on `/` and not on `/journal`, `/me` or a plant, where no weather request is made; an unknown `icon_name`; the third and fourth Review Focus lines.

---

### Task 5: Layout, browser tests, docs, gate and PR

- [ ] Home's body is two columns: the view, then a 330px `<aside>`, 28px apart, the aside `sticky` at the top. No breakpoint: 1024px leaves room for three tiles.
- [ ] `home.spec.ts`: a chip opens its plant; watering from a tile marks its chip done; the pill's two states. `achievements.spec.ts`: a milestone earned while Home is open appears first. `overflow.spec.ts` covers 1024 and 1440 with both cards and a long place name.
- [ ] Vitest and typecheck, then Playwright on its own. Then `/comment-audit`, `/accessibility`, `/react-best-practices`. Rails review: not applicable, no server change.
- [ ] `/browser-check` in Chrome: every *(UI)* criterion, a milestone earned on a second device, the pill with and without a location.
- [ ] Prototype: whatever is agreed below, with before and after shown.
- [ ] Docs: `CLAUDE.md` (Prefetch, Cache lifetimes, Cards); `v2/2026-12-17-achievements.md`, the weather doc and the app-shell doc; the design doc and `carried-forward.md`; README's shipped list and Home picture.
- [ ] `./scripts/lint.sh` last, then the commits: next few days; milestones; the weather pill; docs. `/code-review high` and the reuse check by name. Merge the layer below, re-run the checks, push, and open the PR on `ticket-126-home` with one picture: Home before and after the cards.

## Self-Review

- **Spec coverage:** §6.7 and §8.5 are Tasks 1 and 2, §6.8 and §9.2 Task 3, §8.6 Task 3, §6.4 Task 4 (its bell half shipped in TICKET-124), §6.12 Task 2. Every acceptance criterion has a test or a browser check.
- **Where the prototype and the ticket differ:** the prototype caps Overdue and Today together at six. The ticket gives Overdue its own four, so the plan does.
- **Followed from the prototype where the ticket is silent:** "Tomorrow" for the next day; "n days with care"; no Milestones card for someone with no plants.
- **Glyph sizes:** the prototype draws 8px marks in the chips and 17px in the medals. The project's scale makes those 10px and 16px.
- **Glyphs the prototype has no example of:** new leaf and visit streak. Its first measurement uses the seedling, which reads better for a new leaf, so measurement takes the ruler.

## Decided

Rob, 23 December:

- **Medals don't move on hover.** They take an emerald edge, like the tiles. The prototype lifted and tilted them; it is changed to match.
- **The column scrolls on its own when it is taller than the window,** as the prototype's house column does. Pinned without that, its end stays hidden until the rooms are scrolled to the bottom.

## What the build changed

- **The cards sit on paper with the shadow every card has** (`paper-warm`), not the prototype's floating one. Rob saw the mismatch; the prototype is changed too. Its Overdue row now has its own four chips, as the ticket says.
- **`useDoneChips(plants)`** returns the finished chips and a `forget`, and each done chip runs its own 650ms timer. A timer per list would restart when a second plant was cared for.
- **Home waits for the milestones' very first attempt only.** Waiting on loading alone would have brought the page's skeleton back when Try again was pressed.
- **A chip is done when its care date moves,** not when its next date does: changing a room's light moves the next date too.
- **A medal is named by its label.** The label already names the plant ("Monty's first new leaf"), so adding it again would say it twice.
- **No new fixture.** The unseen list has the same shape, so its fixture serves both.
- **Found on the way, fixed in TICKET-126's branch:** in development, focus left a tile that moved down its room after care.
