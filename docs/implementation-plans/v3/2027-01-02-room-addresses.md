# Room Addresses: Implementation Plan

> **For agentic workers:** built inline with superpowers:executing-plans, manual flow: Tasks 1 to 4 straight through, then **stop and show Rob**. Tests (Task 5) and the gate (Task 6) only after his OK. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An open room's address is `/spaces/3` in place of `/?space_id=3`, a plant's quick look is `/plants/7/summary` in place of `/?plant_id=7`, and nothing else a person sees or does changes.

**Architecture:** One parent route draws Home for `/` and `/spaces/:id`, and the layout keys its page by which page it is, not by the path, so Home and its scene stay mounted through both. One util owns Home's addresses; the house's view is read from, and written to, the path and the query together.

**Tech Stack:** React 19 with the Compiler, React Router 7, Vitest, Playwright, Biome with GritQL. No server change, no new package, no new query key.

**Ticket:** [TICKET-154](../../tickets/v3/TICKET-154.html). **Spec:** [The room level](../../tech-design-docs/v3/2026-12-31-room-level.md) §6.1, §8.13 and §10 (§6.1). **Design:** no visual decisions.

**Branch:** `ticket-154-room-addresses`, off `ticket-153-moving-between-rooms`. Stack 5 of 5. **Gate:** standard.

## Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| How Home stays mounted | A parent route with no path draws Home; `index` and `spaces/:id` are its children and draw nothing | Two routes that each draw Home would also keep it today, but only because React Router happens to put them in the same place. The parent says it |
| What the layout keys on | `pagePath(pathname)`: `/` for every Home address, otherwise the path itself | The slide, the focus, the scroll and the dialogs all ask one question, "is this another page?" |
| Who reads the id | `roomIdIn(pathname)`, a plain function, not `useParams` | The layout, the weather pill, search and the main menu stand outside the route and need it too |
| While Home slides out | `useHouseView` holds the path along with the query it holds today | The address is the next page's by then; without the path the room would vanish as a plant is pressed |
| Old links | `/?space_id=3` goes on to `/spaces/3`, keeping the rest of the query; `/house?space_id=3` goes straight there. Both replace the entry | Rob's bookmarks and open tabs, and Back must not land on a redirect |
| An id that makes no sense | As §10 has it: on the house the address becomes `/`; on the Simple view it is left alone and Home opens at the top | The same as today |
| Keeping the next person out of the trap | A GritQL rule, `home-path`: a path compared with `'/'` fails outside `utils/address.ts` | Four files compare that way today, five places in all. Each would be wrong only inside a room |

## Global Constraints

- Opening adds an entry, stepping and leaving replace, and the `fromHouse` mark travels as it does now (`utils/house/view.ts`, `FROM_HOUSE`).
- The quick look is `/plants/7/summary`; the plant's page stays `/plants/7`, which reminders link to. An old address naming both a room and a plant is the plant's.
- Links to a room are made by `roomAddress`, never spelled out. API addresses keep `space_id`.
- No hand-written memo, no page lookups, no chained ternaries.

## Review Focus

1. Stepping quickly through rooms: the same canvas element, no flash, focus not thrown to the page (Tasks 2 and 3).
2. Pressing a plant's tile in a room: the room stays drawn while Home slides away, and Back brings it back (Task 3).
3. Opening a room from the search dialog with a room already open: the dialog closes once and the details get focus (Tasks 2 and 4).
4. Saving the other view from the main menu inside a room, with the request slow and the person gone to another page meanwhile: they are not pulled back to `/` (Task 4).
5. `/spaces/3/` with a trailing slash, and `/spaces` alone: the first is the room, the second the not-found page (Tasks 1 and 2).

## File Structure

| File | Change |
|---|---|
| `client/src/utils/address.ts` | **Create.** Home's addresses |
| `client/src/App.tsx` | The parent route; the two redirects |
| `client/src/layouts/AppLayout.tsx`, `client/src/utils/routeDepth.ts` | "Another page", not "another path" |
| `client/src/utils/house/view.ts`, `client/src/hooks/useHouseView.ts` | A view read from, and written to, a path and a query |
| `client/src/utils/home/view.ts` | `listForNow` by `roomAddress`; `withoutPlace` goes, as leaving the room is now the path's job |
| `client/src/components/home/SimpleView.tsx`, `components/topBar/MainMenu.tsx`, `components/plants/CareView.tsx`, `pages/Plant.tsx`, `hooks/useSearchGroups.ts`, `hooks/useShowsWeather.ts` | Ask the util |
| `client/biome-plugins/home-path.grit`, `client/biome.json` | **Create**, and switch on |

**Reused as they are:** `matchPath` (as in `utils/routeDepth.ts:16`), `isFromHouse`, `judgeView`, `arrivals` in `Home.tsx:78`, `HouseRedirect` in `App.tsx:51`, `withoutView`.

### Task 1: Home's addresses

**Files:** `utils/address.ts`

**Interfaces, produced:**

```ts
roomAddress(roomId: number): string            // '/spaces/3'
roomIdIn(pathname: string): number | null      // digits only; null for '/', '/spaces/kitchen', '/plants/3'
isHomePath(pathname: string): boolean          // '/' and '/spaces/<anything>'
pagePath(pathname: string): string             // '/' for a Home path, else the path itself
```

- [ ] Write the four, by `matchPath`, so a trailing slash is taken.

### Task 2: One page through both addresses

**Files:** `App.tsx`, `layouts/AppLayout.tsx`, `utils/routeDepth.ts`

- [ ] `App.tsx`: the parent route with `index` and `spaces/:id`. Its element sends `/?space_id=` on to the new address, and draws Home otherwise. `HouseRedirect` goes to `roomAddress`.
- [ ] `AppLayout`: `RoutePage`'s key, `lastRoute`, the dialogs' effect and the focus and scroll effect use `pagePath`; `isOnHouse` uses `isHomePath`.
- [ ] `routeDirection` compares `pagePath`s, so `/` to `/spaces/3` is `none`.

**Check, in Chrome:** keep the canvas element in a variable, go from `/` to `/spaces/3` and back, and find the same element on the page.

### Task 3: The house reads and writes both

**Files:** `utils/house/view.ts`, `hooks/useHouseView.ts`, `utils/home/view.ts`

**Interfaces:**

```ts
readView(pathname: string, search: URLSearchParams): HouseView
viewAddress(search: URLSearchParams, view: HouseView): { pathname: string; search: string }   // was viewSearch
viewKey(view: HouseView): string                                                              // 'house', 'plant-7', 'room-3'
```

- [ ] `viewsMatch` compares `viewKey`s. `viewAddress` keeps the rest of the query, and drops `plant_id` unless the view is a plant.
- [ ] `useHouseView` holds path and query together while Home is leaving, and its four `navigate` calls give both.
- [ ] `listForNow` is `/spaces/3?view=simple` from a room and `/?view=simple` from the house.

**Check, in Chrome:** open by click, label and wheel; three steps, then Back, chip and Escape; reload; a made-up id; a plant's tile and Back; the quick look from `/` and by Back from a room.

### Task 4: Everyone who links or asks

**Files:** the six in the table above, and the lint rule

- [ ] `SimpleView` arrives by `roomIdIn(location.pathname)`. `CareView`, `Plant` and `useSearchGroups` link by `roomAddress`; a room already open is known by its path.
- [ ] `MainMenu`: Home is current by `isHomePath`; `startFresh` acts when on Home and either in a room or asked for the list, and goes to `/` with `withoutView`; "Try the house again" stays put anywhere on Home.
- [ ] `useShowsWeather` by `isHomePath` and `readView`.
- [ ] `home-path.grit`: fails on `===`, `!==` between anything ending in `pathname` and `'/'` in `src/`, but for `utils/address.ts`. Proved by putting one back and seeing lint fail.
- [ ] `grep -rn space_id client/src` finds only API use and the two redirects.

**Check, in Chrome, then stop for Rob:** search to a room from the house, from a room and from the journal; the breadcrumb and "Edit in"; the weather pill indoors and out; the Simple view at a room, the skip link and "Back to the house"; the switch of view from a room.

### Task 5: Tests

- [ ] `tests/utils/address.test.ts`: each function over `/`, `/spaces/3`, `/spaces/3/`, `/spaces/kitchen`, `/spaces`, `/plants/3`.
- [ ] `tests/layouts/AppLayout.test.tsx`: from `/` to `/spaces/3` to `/spaces/4` keeps the same page element, moves no focus and closes no dialog; to `/plants/1` slides. `tests/utils/routeDepth.test.ts`: `none` between Home's addresses, `back` from a plant to a room.
- [ ] `tests/utils/house/view.test.ts`, `tests/hooks/useHouseView.test.tsx`: the cases there now, at the new address; the path held while leaving.
- [ ] `tests/pages/Home.test.tsx`: its router takes the parent route and both children. `MainMenu`, `useShowsWeather`, `useSearchGroups`, `SearchDialog`, `House`, `Breadcrumb` and `home/view` tests move to the new address; the menu's slow save (Review Focus 4) is added if it isn't there.
- [ ] `house.spec.ts`: the canvas is the same element after opening, stepping and leaving. `home.spec.ts`: both old links land on `/spaces/3`, and Back does not return to them. `search.spec.ts`, `overflow.spec.ts`: new addresses.

### Task 6: Docs, gate, PR

- [ ] Room level doc: §6.1, §8.13 and §10 are written already; sync §11's line references. House doc §6.1, §6.9 and §11 step 5, and the shell doc's Home link. v2: app shell and navigation §5, spaces and environment §5.
- [ ] `CLAUDE.md`: the "v3 design" rule is written already; `home-path` and `place-address` rows in "Enforced by tooling"; "Motion" names query-string changes as instant, and gains Home's own paths. README: twenty-two GritQL plugins.
- [ ] Gate in order: `./scripts/run_tests.sh` and typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices` (Rails review not needed: no backend change), the reuse check, `./scripts/lint.sh`, commits on Rob's word, `/code-review high` against TICKET-153's branch, narrow follow-ups, then the PR on `ticket-153-moving-between-rooms`, "Stack: 5 of 5". Screenshots: none, as no screen changes; the PR says so.

**Commits:** ticket, plan and the reworded doc and rule; one page through both addresses; the links and the lint rule; docs. Tests go with the code they cover.

## Changed while building

- **Plants too (Rob, 2 January 2027, at his first look):** the quick look takes a path as well. "Quick look" is our name for it, so the address says what it is, `summary`. `address.ts` gains `summaryAddress`, `summaryPlantIdIn` and `movedAddress`.
- **The view is read from the path alone.** With both in the path there is no query left to read, so `viewAddress` became `viewPath`, and what is held while Home leaves is the view itself.
- **A path that says more than is shown is tidied:** `/spaces/kitchen` stayed in the address, against the doc's §10. The one step that settles each address now puts it right.
- **A plant under its room (Rob, the same day):** opened from a room, its page is `/spaces/3/plants/7`; `/plants/7` stays for search, reminders, the journal and the Simple view. Both are one page to `pagePath`, and `Plant.tsx` corrects the room when it is out of date. `PlantTile` is told where it goes (`to`).
- **The rule for every page** is `CLAUDE.md`, "Addresses". The util moved to `utils/address.ts`, as it is no longer only Home's, and the GritQL rule `place-address` keeps every other file from building these paths; the seven that did now use it.
- **The child routes say `element={null}`:** without it React Router warns about each of them in development.
- **Three.js logged an error** for a room with no walls to raise, since TICKET-151. Fixed in `scene/house/builder.ts`, with a test.

## Risks

- **A rebuilt scene looks almost right.** That is why the canvas element itself is checked, in Chrome and in `house.spec.ts`.
- **#263 may change before it merges.** Any fix there is merged up into this branch, and the checks run again.
