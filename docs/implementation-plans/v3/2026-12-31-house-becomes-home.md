# The House Becomes Home: Implementation Plan

> **For agentic workers:** built inline with superpowers:executing-plans once Rob approves this plan. **Task 5 ends with Rob's local check**, before any test is written. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Home shows the house to everyone whose saved view is House. The Simple view stands in, for that visit only, when the house can't be drawn or the person asks for the list.

**Architecture:** One plain function decides what Home shows from the saved view, a standing failure and the address; Home and the layout both ask it. The failure lives in the visit context, above the pages, so Home and the menu read the same one. Home alone retries, because only `components/House.tsx` may reach the 3D code. The stage watches its own pace and draws softer when it is slow.

**Tech Stack:** React 19 with the Compiler, React Router, Motion, three.js 0.187.0, Vitest, Playwright. No server change.

**Ticket:** [TICKET-139](../../tickets/v3/TICKET-139.html), with its "Settled with Rob, 24 December" notes. **Spec:** [The 3D house](../../tech-design-docs/v3/2026-12-24-three-js-house.md) §6.1, §6.12, §9.5, §9.6, §9.10, "Step 7" in §11. **Design:** the private v3 prototype: "Prototype: 3D unavailable", the skip link and the line it leads to.

**Branch:** `ticket-139-house-becomes-home`, off `main`. A plain PR. **Gate:** standard.

## Where the ticket no longer fits

| The ticket says | Now | This plan |
|---|---|---|
| Every "+n more" on the house goes to the Simple view | Nothing on the house goes there but the skip link (Rob, 28 December). A room's "+n more" is a count; a Next few days row opens in place | Only the skip link leads to `/?view=simple`. The "+n more" criterion is dropped |
| `view=house` is read by Home | The layout reads it too, for the first-run fade and the welcome toast (`layouts/AppLayout.tsx:168`) | Both ask the same function |
| The house component is in `components/house/`; `house.spec.ts` is new | It is `components/House.tsx`; the spec has eight tests, all at `/?view=house` | They move to accounts with House saved |
| Home must start the 3D code beside its data | `House` is mounted from Home's first render since TICKET-138, and asks for the code itself | `preloadStage` has no job left and goes |
| The full house has 112 plants drawn | A room draws at most five (`utils/house/rooms.ts:26`), so 14 rooms of eight draw 70 | Measured with 112 plants, all overdue, 70 drawn; the PR says so |
| If the browser remembers a failed load, Try the house again reloads the page | Tested for this plan: Chromium asks again and works. Safari's engine remembers when a file the scene needs had failed (three.js, say) | **Needs Rob's yes.** No reload by itself: offline it would swap a working list for the browser's error page. The toast that says it failed again carries a "Reload" button |
| No file contains `view=house` | The development picture page has its own `?view=house`, named in a comment in `scene/picturePage.ts` | The page keeps it; the comment is reworded |

## Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| What a failed retry says | The notice stays as it is; a toast says "The house still can't be drawn here." or "The house still would not load." (with Reload) | The doc asks for it without words. Announced as every toast is |
| The busy button | "Try the house again" keeps its words and focus, with a spinner and `aria-busy`, as a tile's care button does (`home/PlantTile.tsx:138`). As this is the second one, the look moves into `Action` as `busy`, and the tile uses it | A disabled button would drop focus |
| Changing view on an open page | The arriving view fades in; the leaving one goes at once, as pages do. Nothing fades when Home itself arrives | Two live canvases or headings must not overlap |
| Focus after a change of view | One rule: when the view changes and focus has nowhere to be, it goes to the heading, or to the notice when the drawing was lost. A retry that works also takes it from the button or menu that started it | It covers the skip link, Back to the house and the browser's Back, and replaces the `focusHeading` link state. A person in a dialog keeps their place |
| Switching to House while the address says `view=simple` | On Home the menu also drops `view` | Otherwise nothing would change, against "changes the page at once" |
| The menu's promise | "Home will open as the house" only when no failure stands and the check for 3D passes | Either alone could promise a house that doesn't come |
| **What counts as slow** | Over the last 30 moving frames the middle gap is over 20 ms (under 50 a second), **and** one frame's own drawing, timed to when the graphics card finishes it, takes over 1/60 s | The first alone would blame a browser that holds every page at 30 frames a second to save power, which was seen in the 3D test. The second is the doc's target, not a guess |
| The steps | Drawn resolution times 0.75, then times 0.5, then no shadows. Each needs a fresh 30 frames | Doc §9.5: twice, then shadows |
| Stepping back up | Never while that house stands. Leaving Home and coming back starts sharp | Going up and down would flicker |

## Global Constraints

- Nothing here changes the saved view. No new request, endpoint or query key.
- With Simple saved, no page asks for the 3D code.
- The notice, exactly, each ending "Your home view is still set to House.":
  - "**The house can't be drawn here.** This browser isn't giving us 3D graphics, so this is the simple view for now." · Try the house again
  - "**The house would not load.** This is the simple view for now." · Try the house again
  - "**The house stopped drawing.** This is the simple view for now." · Try the house again
  - "**This is the simple view for now.**" · Back to the house
- Menu toasts, exactly: "Saved. Home will open as the simple view." · "Saved. Home will open as the house." · "Saved. The house will open when it can be drawn."
- No notice while rooms and plants load or have failed.
- three.js and `scene/` are reached only from `components/House.tsx`, by `import()`.
- Render reads only props, state and context; the check for 3D runs in effects and handlers.
- No emoji. Colours, timings and buttons from the tokens and `Action`.

## Review Focus

- Leaving `/?view=simple` for another page: the address loses `view` while Home slides out, and must not start the house (Task 2).
- Leaving Home, or signing out, while a retry is on its way: no toast on another page, nothing left for the next account (Task 3).
- The drawing lost with a plant forward, a room's menu open, or during the opening: the Simple view is whole and usable, and the welcome toast still comes once (Task 2).
- Three.js refused again after a loss (browsers block a page that keeps losing it): the reason changes to "can't be drawn here" (Task 3).
- Resizing, or moving to a sharper screen, after a step down: it stays stepped down (Task 4).

## File Structure

**Create, in `client/`:**

| File | Job |
|---|---|
| `src/utils/home/view.ts` | What Home shows, and why the Simple view is standing in |
| `src/utils/house/canDraw.ts` | The check for 3D, moved out of `House.tsx:74` |
| `src/hooks/useHomeView.ts` | That rule with the saved view, the visit and the address read for it |
| `src/hooks/useHouseRetry.ts` | Runs a retry someone asked for, and says how it went |
| `src/components/home/StandInNotice.tsx` | The line above the rooms |
| `src/scene/pace.ts` | Whether frames are slow, and what to give up next |

**Modify:** `src/components/ui/Action.tsx` and `home/PlantTile.tsx` (`busy`), `src/pages/Home.tsx`, `src/components/House.tsx`, `home/SimpleView.tsx`, `topBar/MainMenu.tsx`, `src/context/VisitContext.tsx`, `src/layouts/AppLayout.tsx`, `src/utils/house/view.ts` (`asksForHouse` goes), `src/scene/stage.ts`, `picturePage.ts` (comment).

**Reused as they are:** `useVisit`, `useUpdateProfile`, `Action`, `Spinner`, `FADE` (`utils/motion.ts:55`), `keepNewest`, `isFocusLostOrIn` (`utils/focus.ts`), the toast's `action`.

`Home.tsx` is 451 lines, past the limit the last plan set. It loses the preload, the `focusHeading` effect and the local failure, and gains two hooks. If it still ends longer than it began, its house view moves to a component of its own, in its own commit.

## Tasks

### Task 1: The rule and the visit

**Interfaces, produced:**

```ts
// utils/home/view.ts
export type HouseFailure = 'no-3d' | 'not-loaded' | 'lost'
export type StandInReason = HouseFailure | 'asked'
export type HomeShows = { view: HomeView; standIn: StandInReason | null }   // HomeView from types/user.ts
export function homeShows(facts: { saved: HomeView; failure: HouseFailure | null; search: URLSearchParams }): HomeShows
// utils/house/canDraw.ts
export function canDrawHouse(): boolean
// context/VisitContext.tsx: Visit gains
houseFailure: HouseFailure | null
isTryingHouse: boolean
failHouse(reason: HouseFailure): void     // also ends a try
tryHouse(): void                          // does nothing unless a failure stands
restoreHouse(): void                      // clears both
// hooks/useHomeView.ts
export function useHomeView(): HomeShows
```

| Saved | Failure | Address | View | Reason |
|---|---|---|---|---|
| simple | any | any | simple | none |
| house | stands | any | simple | the failure |
| house | none | `view=simple` | simple | `asked` |
| house | none | anything else | house | none |

- [x] Build the four. `forget()` clears the failure and the try as well.
- [x] `AppLayout`: `isOnHouse` is the path `/` with `useHomeView().view === 'house'`. `asksForHouse` goes.

**Check:** typecheck; `npm run lint:react-compiler`.

### Task 2: Home, and the notice

**Interfaces, produced:**

```ts
// components/House.tsx
onFailed(reason: HouseFailure): void
export async function loadHouse(): Promise<HouseFailure | null>   // checks, then import(); null when it is there
// components/home/StandInNotice.tsx
{ reason: StandInReason; isTrying: boolean; onTry(): void; ref: Ref<HTMLDivElement> }
// components/home/SimpleView.tsx gains
notice: ReactNode   // drawn above the rooms, and above "Nobody's moved in yet"
```

- [x] `House` reports `no-3d` when the check fails, `not-loaded` when the import or `createStage` throws, `lost` from the stage's `onLost`. `preloadStage` goes.
- [x] Home takes its view from `useHomeView`, held while it is leaving (`useIsPresent`), as `wantsHouse` is today (`Home.tsx:91`). `onFailed` is `failHouse`.
- [x] Home's Try again after a failed load also calls `restoreHouse`, so the house, and its code, are tried too.
- [x] `Action`'s button gains `busy?: boolean`: the words keep their width, a small `Spinner` stands over them, `aria-busy` and `aria-disabled` are set, and a press does nothing. `PlantTile` drops its own copy and looks the same.
- [x] The notice: the prototype's box (paper, `rounded-md`, `shadow-warm-sm`, 13px), `role="status"`, focusable by script, its button the usual 36px `Action`. "Back to the house" is `Action to="/"`.
- [x] The skip link goes to `/?view=simple`.
- [x] The arriving view fades in, and focus follows the one rule above.

**Check:** `/`, `/?view=simple`, `/?view=house` with each saved view.

### Task 3: Trying again, and the menu

**Interfaces, produced:**

```ts
// hooks/useHouseRetry.ts, called by Home
useHouseRetry({ load }: { load: () => Promise<HouseFailure | null> }): void
```

- [x] While `isTryingHouse`, it runs `load`. Null: `restoreHouse()`, and `view` leaves the address by a replace. A reason: `failHouse(reason)` and the toast. Unmounting drops the answer; coming back to Home tries again.
- [x] `MainMenu`: with House saved and a failure standing, "Try the house again" sits under the view entry. It calls `tryHouse()`, and goes to `/` first from another page.
- [x] The view entry saves as today, with the three toasts. `SAVED_COPY`'s comment and its "once it's ready" go.

**Check:** with the scene's request blocked, then let through; from Home and from Me.

### Task 4: Slow frames

**Interfaces, produced:**

```ts
// scene/pace.ts
export const DRAWN_SHARES = [1, 0.75, 0.5]
export function createPace(options: { whenDrawn: () => Promise<void>; onSlow: () => void }): {
  drew(startedAt: number, isMoving: boolean): void   // isMoving: the frame before asked for this one
  forget(): void
}
// scene/stage.ts: StageOptions gains
whenDrawn?: () => Promise<void>                 // a stand-in for tests, as createRenderer is
```

- [x] `whenDrawn` in the app: a WebGL2 fence set after a frame is drawn, and polled until the card has passed it.
- [x] Gaps across a pause, a hidden tab or a resize don't count. Slow by the gaps, then slow by the timing, calls `onSlow` once and starts a fresh 30.
- [x] The stage answers with the next step: the pixel ratio in `resize` (`stage.ts:1202`) is multiplied by the share; the last step sets `sun.castShadow = false`.

**Check:** with the limits lowered by hand for a moment, a turn on the full house steps down twice and then loses its shadows. Each step is looked at, and the limits put back.

### Task 5: Seen in Chrome, measured, then Rob

- [x] A throwaway account in its own `localhost` tab, made in the console and deleted after. The password manager may cut the tool off on the sign-in page; if it does, signing in is on Rob's list below.
- [x] The house as Home: network panel (the scene's request beside `/plants` and `/spaces`); reload; the skip link, Back, the logo; each of the three failures, then Try again; another page and back with a failure standing; the menu's switch on Home and on Me; no rooms; blocked data; the five widths. Then a walk of every route.
- [x] The arrival, never seen in the browser before: signing in, and finishing setup, each land on the shut house, which opens once.
- [x] Speed: 14 rooms (two outdoor), 112 plants, all overdue. Frames counted from the page with `requestAnimationFrame` while turning, crossing rooms and opening the quick look. Frames a second, the longest frame, the window, the screen's pixel ratio and the machine go in the PR. No measuring code is added to the app.
- [x] The prototype: the menu keeps its view entry with "Try the house again" under it and its toasts; the busy button and the failed-again toast; the decision log ("+n more" no longer leads to the Simple view; Home is the house). Before and after shown to Rob.

**STOP: show Rob the screens and how they work. Fix until he says so.**

### Task 6: Tests (after Rob's OK)

- [x] `tests/utils/home/view.test.ts`: every row of the table; Simple saved with a failure and `view=simple` gives no reason; `view=house` means nothing. `tests/utils/house/canDraw.test.ts`: yes, no, and the context let go.
- [x] `tests/context/VisitContext.test.tsx`: a failure stands until restored or forgotten; `tryHouse` without one does nothing; the value holds still. `tests/hooks/useHomeView.test.tsx`, `useHouseRetry.test.tsx`: works, fails again, unmounted midway.
- [x] `tests/components/ui/Action.test.tsx`: `busy`. `tests/components/home/StandInNotice.test.tsx`: the four texts and buttons, busy. `House.test.tsx`: the three reasons.
- [x] `tests/components/topBar/MainMenu.test.tsx`: the entry only with House saved and a failure; from another page; the three toasts, "can be drawn" also with nothing remembered; `view` dropped on Home.
- [x] `tests/pages/Home.test.tsx`: each test says which view it means. The focus rule; no notice while loading or failed; Try again there asks for the code; leaving `/?view=simple` starts no house.
- [x] `tests/scene/pace.test.ts`, `stage.test.ts`: slow twice then no shadows; slow gaps with quick drawing change nothing; a resize keeps the step.
- [x] `tests/layouts/AppLayout.test.tsx`: the first-run cases by saved view.
- [x] `tests/helpers/onboarding.ts`: `registerUser(page, name, { homeView = 'simple' })` saves the view with the token from the sign-up's own response, so a spec can't forget it.
- [x] `tests/pages/house.spec.ts`: House saved, plain `/`; plus no 3D, the code blocked then let through, the drawing lost (`WEBGL_lose_context`), `home_view` still `house` after each, and, with Simple saved, a walk of every page asking for nothing in `scene/`.
- [x] `tests/pages/overflow.spec.ts`: the house and quick look at `/`, and the longest notice, at five widths.
- [x] `grep -r "view=house" client/src client/tests` finds nothing. The test that the word is ignored builds its address with `new URLSearchParams({ view: 'house' })`.

### Task 7: Docs, gate, PR

- [x] `CLAUDE.md`: "v3 design" (the wheel does nothing on the house until the room level); "Tests" (a spec that reaches Home has the Simple view saved, which `registerUser` does, unless it tests the house).
- [x] House doc: §6.1 and §9.5 as built, §9.10, §9.11, §11 step 7. Shell doc: the Home view definition, §6.2, §6.5, "Everyone sees the Simple view". `carried-forward.md`: the `home_view` row keeps only Me's part. README's status.
- [x] The ticket: the stale rows above, its place (a plain PR), this plan's link.
- [x] Gate: Vitest, typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices` (`/dhh-rails-reviewer` n/a: no Rails), the reuse check, the whole Playwright suite, `./scripts/lint.sh` last, commits, `/code-review high` and narrow follow-ups until clean, PR with before and after images.

**Commits:** the plan and ticket; the rule and the visit; Home, the notice and the menu; slow frames; docs. Each with its tests.

## Changed on the way

- **`hooks/useHomeSwitch.ts`** holds which view is on screen, whether one has taken the other's place, and the one focus rule. `Swap` moved out of `Home.tsx` to `components/home/Swap.tsx`. The page ends at 439 lines, from 451.
- **Five frames are timed, not one,** and their middle is judged, so one stutter can't cost the drawing its sharpness. A resize or a hidden tab forgets both counts.
- **The failed-again toast goes** when another try starts and when Home does, or it would still say so beside a house that works.
- **The menu drops `view` before it saves House,** not after: while Simple is saved the word means nothing, and afterwards the wrong notice showed for a moment.
- **The notice's button is 36px,** as in the prototype.
- **The two views change places in steps** (Rob, 31 December), where the plan had the new one fade in and the old one cut: what only the old view has fades out (300 ms), the cards travel to their side (300 ms), what only the new view has fades in (300 ms), and the house's labels and turn buttons follow 150 ms behind. The page behind, the top bar and the title hold still. `utils/viewTransition.ts` uses the browser's own view transition, called from `useHomeSwitch`, and the steps are CSS (`globals.css`, `::view-transition`). One view is on the page throughout, so there is still one page heading. A browser without view transitions changes over at once. The house does not play its opening backwards: that is 1.5 seconds each time, and a shut house already means no rooms or a failure.
- **The house's labels and turn buttons follow the rooms in** (the same look): `house-overlay`, 300 ms after a 150 ms pause. The drawing itself never faded in before: the canvas started visible and empty, so its fade was cut short. It now starts transparent.
- **Tests the plan did not list:** `utils/viewTransition`, and a browser test that the cards and title stay in sight while the views change places. It fails on the rule that hid them during the build.
- **A busy button keeps its words see-through, not hidden** (`opacity-0`): hidden words take the button's name away from a screen reader, which the tile's button escaped only by having a label of its own. A busy submit button also submits nothing.
- **From the review:** the navigations whose room (`space_id`) has been gone to are kept by Home (`arrivals`), above both views, so changing view at such an address doesn't take focus and scroll there again. The empty wrappers beside the shut house no longer count as cards and a title in both views, and the notice opens and closes rather than blinking.
- **Left as it was:** on the house, browser Back to an earlier room's address does not go to that room, where the Simple view does. The house skips every address it has handled, so that closing a quick look doesn't light the room again.
- **The README** (Rob, 31 December): the house in what the app does, new pictures of Home, and what comes next.

## Measured, 31 December 2026

14 rooms (two outdoor), 112 plants, all overdue, 70 drawn. MacBook with an Apple M4 Pro, on battery, a 120 Hz screen at pixel ratio 2, Chrome, a 1512 by 778 window, the drawing 2928 by 1340 pixels. The development build.

| Move | Frames a second | Longest frame |
|---|---|---|
| Turning | 119 | 14 ms |
| Pointing from room to room | 119 | 35 ms |
| Opening the quick look | 120 | 16 ms |
| Closing it | 117 | 24 ms |

The slow path, with its limits lowered by hand: 2928, then 2196, then 1464 pixels wide, then no shadows, and nothing more. With the browser held to 30 frames a second, the middle drawing time was at most 10 ms against the 16.7 ms limit, so a capped browser keeps the full drawing.

## Risks

- **The fence timing may be too coarse, or count waiting as drawing.** Checked in Task 4 against the known 120 frames a second. If it can't be trusted, slow becomes the gaps alone at over 40 ms, which a 30-a-second browser never reaches, and Rob hears.
- **Turning shadows off rebuilds every material once,** a single stutter on a machine already struggling.
- **The house's browser tests now draw at `/` in CI,** in software. The specs on the Simple view don't, so the suite should not slow down; the job's time is compared.
- **How it runs on a weaker machine stays unknown** (house doc §8) until Rob has one to measure on.
