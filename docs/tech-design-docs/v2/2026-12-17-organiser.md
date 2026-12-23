# Organiser

**Author:** Rob · **Date:** 2026-12-17 · **Status:** Replaced in v3
**Built in:** TICKET-038 R2 Today rewrite (#50, which absorbed plan TICKET-034 / F8), trigger icon and honest Goals placeholder (commit ad27938), widget error states (commit 60c90fb), card skeletons (#151, #152), desktop-only shell with the rail trigger (TICKET-107: #178, #179, #180)

> **Replaced:** the Organiser is gone (TICKET-124). Weather and the visit streak stayed on Today until Home replaced it (TICKET-126); the Goals placeholder has no successor (goals are parked). What replaced its trigger is the top bar, in [App shell and navigation](2026-12-17-app-shell-and-navigation.md) §4.1. The rest of this doc is history, and its file references no longer resolve.

> **Skimming, or checking whether this affects something else?** Read 1, 2 and 5.
> **Changing it?** Read 3, 4 and 7.

## 1. Outline

**What it does.** The Organiser is a glass drawer that slides in from the right on any signed-in page.
It shows what's true right now: the weather, your visit streak, and a Goals card that says goals are
coming soon. On Today it shows only Goals, because the page already shows the rest.

**How it works.**

- It's a state view, not an inbox or an archive. Events go to Notifications and history to the Journal (§4.1).
- It floats over the page as a drawer at every width, rather than the desktop column the plan described (§4.2).
- It's global and route-aware: it opens from the app chrome anywhere, and drops what the current page already shows (§4.3).
- It owns no data. Each card reuses a Today widget and its query (§3.3).

## 2. What exists

- **State:** `OrganiserContext` holds one `open` flag, provided in `App.tsx:61` and read through `useOrganiserContext`. §3.1
- **Trigger:** `organiser/OrganiserTrigger.tsx`, a layer-group icon button in the full sidebar (`Sidebar.tsx:186`) and the icon rail (`Sidebar.tsx:342`), the rail showing at 1024–1199px or whenever the sidebar is collapsed. Its tooltip opens below by default; the rail passes `tooltipPlacement="right"`. §3.1
- **Drawer:** `OrganiserDrawer.tsx`, mounted once in `AppLayout.tsx:232`, built on the shared `ui/Drawer`. §3.2
- **Cards:** `today/WeatherWidget` (card variant), a "Visit streak" card wrapping `today/StreakStat`, and `organiser/GoalsWidget`. §3.2
- **No API, schema or query keys of its own.** Weather and the dashboard are documented elsewhere (§6).

## 3. Front-end behaviour

### 3.1 Opening and closing

- **What:** The trigger sits beside the bell (26px in the full sidebar, 36px on the rail). The drawer closes on Esc, the close button, or a click outside. There's no scrim: the page stays fully visible behind it.
- **Why:**
  - The trigger and the drawer live in different trees (chrome vs `AppLayout`), so the flag is shared through context (`OrganiserContext.tsx:9`).
  - The icon was a pencil, which read as "edit"; layers read as a stack of widgets, the drawer's job (commit ad27938).
  - The close button and its "Close Organiser" label come from `Dialog`. The drawer's own X was removed after the two stacked (commit 523958e; memory: project_ticket_038_review_outcomes).
  - No scrim is the Mac notification-centre style both drawers share (`Drawer.tsx:19`, mockup 17 `.t-rail.floating`).

### 3.2 What's in it

| Route | Cards |
| --- | --- |
| Today (`/`) | Goals |
| Every other page | Weather, Visit streak, Goals |

- **What:** The content switches on `pathname === '/'` (`OrganiserDrawer.tsx:38`). Goals is a static card: "Goals coming soon" plus one line on what goals will track. No progress, no data.
- **Why:** See §4.3 and §4.5.

### 3.3 Data, loading and errors

- **What:** Weather uses `useWeather` (15-minute staleTime, `useWeather.ts:12`); the streak uses `useDashboard()` for today. Both are already cached when you come from Today. While loading, the Weather card keeps its real header and shimmers a body shaped like the loaded one (`DialogCard` `loading`, `WeatherWidget.tsx:180`), and the Visit streak card shows the ring with placeholder bars in its centre rather than "0" (`StreakStat.tsx:63`). A failed weather fetch shows `WidgetError` with retry inside the card. A failed streak keeps the 72px ring and swaps its centre for a retry glyph.
- **Why:**
  - The streak card budgets for exactly the ring, so a block error would break it (commit 60c90fb). Error-state detail lives in the Today doc §4.7.
  - Off Today there's no page skeleton covering these queries, so each card carries its own loading state. A ring reading "0" while the dashboard loaded looked like a lost streak (PR #152; CLAUDE.md "Loading states" and "Cards").

## 4. Decisions and justifications

### 4.1 State snapshots only

- **What:** Every card is present tense and always current: no read state, no dismiss, no list of recent events. There's no Journal preview card, though mockup 17 draws one.
- **Why:** Organiser is "what's true right now", Notifications is "what just happened", and the Journal is the permanent archive. Showing the same thing in two places means people trust neither, so the Journal card was dropped (memory: project_organiser_vs_notifications_scope; TICKET-038 "Organiser is state, not events"). Notifications' side of the split is in `2026-12-17-notifications.md` §5.1.

### 4.2 A floating drawer at every width, not a desktop column

- **What:** The plan's F8 primitive had a `mode="drawer"|"column"` prop, with a static column on desktop Today (plan 2026-04-24 TICKET-034, R2). What shipped is the shared right-hand `Drawer`, at every width, with no column mode.
- **Why:** Mockup 17 draws the desktop organiser as a floating glass panel that "overlays main area, doesn't reshape layout", opened by an always-visible trigger, in the Mac notification-centre style (mockup 17 `.t-rail.floating`, `.organiser-trigger`). TICKET-038 said to reuse R8's `Drawer`, not add a primitive. Since TICKET-107 the app is desktop-only (1024px and up), and `Dialog` has only the centred modal and this right-hand drawer, so "every width" means every desktop width; there's no mobile path or safe-area inset (#179, #180).

### 4.3 Global and route-aware

- **What:** The drawer is mounted in the app shell, so it opens from every signed-in page, not only Today as TICKET-038 described. On Today it holds Goals alone.
- **Why:**
  - Off Today it gives quick-look context from House, Plant Detail, Encyclopedia, the Journal and Me (`OrganiserDrawer.tsx:10`).
  - On Today, weather and the streak are already in the page body, so repeating them would be duplication (`OrganiserDrawer.tsx:10`).

### 4.4 No achievements card

- **What:** `AchievementsWidget` ("Recently earned", mockup 17's ★ card) was built in TICKET-038 but never mounted, and was deleted with `GET /achievements` in #171.
- **Why:** Achievements are events, so they belong to Notifications, not the state view (`OrganiserDrawer.tsx:13`). A trophy room on Me is a parked Phase 2/3 idea (achievements doc §4.3).

### 4.5 Goals is an honest placeholder

- **What:** Goals renders "coming soon", with no backend and no numbers.
- **Why:**
  - It first shipped with three hardcoded rows. A fresh account saw "8/30 watering streak", which read as real progress (commit ad27938, `GoalsWidget.tsx:12`).
  - The backend waits on design (user-defined or seeded per intent, what counts, negative goals, when one ends). The wrong shape costs a migration and a UI rework, so it waits for the per-intent surfaces (R10–R13) (memory: project_goals_exploration).

### 4.6 Planned cards that didn't ship

- **What:** TICKET-038 listed four cards: Weather, This week, Jobs, Streak. "This week" and Jobs were not built.
- **Why:**
  - **This week:** a 7-cell care calendar was drafted in the drawer during TICKET-038 but never committed. Rob found it and the weather card busy at drawer width (320–360px) and wanted to iterate them alongside the backend (memory: project_organiser_card_visual_iteration). The cleanup pass then dropped the Organiser cards item (memory: project_cleanup_first_policy, Tier 3 #9), and the Today calendar rework folded into a later calendar build (memory: project_today_calendar_redesign). Today's week strip is the shipped calendar (Today doc §4.3).
  - **Jobs:** Reason not recorded. Today's jobs rail from the same brief was never built either (Today doc §9).

## 5. Impact on other areas

- **Today:** the drawer's contents depend on what Today's body shows. Adding or removing weather or the streak there means revisiting §4.3 (`2026-12-17-today-and-dashboard.md` §4.6).
- **Dashboard load:** opening the Organiser off Today fetches the full dashboard payload just for the streak number (Today doc §6).
- **Notifications:** shares the `Drawer`, the trigger styling and the chrome slot.

## 6. Where the data is documented

| Card | Source | Doc |
| --- | --- | --- |
| Weather | `GET /api/v1/weather` via `useWeather` | backlog #14 (Weather, not yet written); forecast-only (memory: reference_open_meteo_client) |
| Visit streak | `GET /api/v1/dashboard` `streak.current` via `useDashboard` | `2026-12-17-today-and-dashboard.md` |
| Goals | none | §4.5 |

## 7. Known gaps

- ~~**No way to open it between 768 and 1199px.** The icon rail had no Organiser or Notifications trigger.~~ Fixed in #178: the rail carries both (`Sidebar.tsx:342`).
- ~~**Dead code kept alive by its test.** `AchievementsWidget.tsx` and its test (`2026-12-17-achievements.md` §9; memory: project_dead_code_with_tests).~~ Fixed in #171.
- **The trigger is hand-rolled.** `OrganiserTrigger` builds `Action` + `rounded-full` + FontAwesome by hand, which CLAUDE.md "Icon-only buttons" reserves for buttons ActionIcon can't express. It has no badge (the bell's exemption). Its 26px small size is also off ActionIcon's 28px `sm`.
- **Two names for one number.** The card says "Visit streak", Today's ring says "Day streak" (PR #96; Today doc §9).
- ~~**Comment drift.** OrganiserDrawer called it the "✎ trigger"; Drawer and globals.css mentioned a future desktop organiser column.~~ Fixed in #172.
- ~~**No end-to-end check.** No Playwright spec opened the drawer.~~ Fixed in #172: `tests/pages/organiser.spec.ts`, plus the rail case in `nav.spec.ts:79`.
