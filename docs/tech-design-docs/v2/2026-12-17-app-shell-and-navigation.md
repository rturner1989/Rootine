# App shell and navigation

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** TICKET-095 skeletons (#130, colour #133; card skeletons #151), TICKET-096 selective prefetch (#131), TICKET-103 page transitions (#134, follow-ups from use #140), onboarding overflow fix (#125), TICKET-107 desktop-only shell (#178 notice and sidebar rail, #179 dialogs and gestures, #180 breakpoint sweep and page cap), TICKET-124 (top bar and menu in place of the sidebar), plus the April a11y pass (commit 156ad96) and progress bar (commit f3a493d)

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4, 5 and 7.

## 1. Outline

**What it does.** Every signed-in page sits inside one shell: the top bar, a single scrolling `<main>`, and the
global drawers and dialogs. Below 1024px a notice replaces the app. Moving between pages
slides forward or back by how deep the page sits, the next page's code is usually already loaded,
waits show the outline of what's coming, and the likeliest next data is fetched on hover (or, for a
species, on press).

**How it works.**

- Direction comes from route depth, not browser history: tabs are depth 1, plant and species detail are depth 2 (§5.1).
- The leaving page goes at once and only the arriving page moves, so two pages never overlap and the new one is never held back (§5.2–5.3).
- Every page's code preloads while the browser is idle, and a preloaded page renders without suspending; the route fallback is a generic skeleton (§5.4).
- First loads draw shaped skeletons, held back 150ms so fast loads don't flicker; refetches never do. Prefetch is limited to a short, named list (§4.4, §5.5–5.8).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Depth | 1 for top-level tabs (and any route not listed as detail), 2 for a plant's page (`/plants/:id`, `/spaces/:id/plants/:id`) and `/encyclopedia/species/:id`. |
| Direction | `forward` (deeper), `back` (shallower), `same` (same depth, different path), `none` (the same page: a query-string change, or another of its addresses). |
| First load | A query with no data yet (`isLoading` / `isPending`). Not `isFetching`, which is also true during a background refetch. |

## 3. What exists

- **Shell:** `client/src/layouts/AppLayout.tsx` wraps every signed-in route (`App.tsx` `ProtectedAppLayout`). It holds the skip link, `TopBar` (`components/TopBar.tsx`, with `components/topBar/MainMenu.tsx`), `ProgressBar`, `<main>`, and the global drawers and dialogs. `MinWidthNotice` (`components/MinWidthNotice.tsx`, mounted in `App.tsx`) covers every route below 1024px. §4.1
- **Transitions:** `RouteTransition` and `RoutePage` in `AppLayout.tsx`, with depth in `client/src/utils/routeDepth.ts`. §5.1–5.3
- **Code preloading:** `client/src/pages/appPages.tsx` (`lazyPage`, the pages, `preloadAppPages`). §5.4
- **Loading states:** `components/ui/Skeleton.tsx` (base, `Text`, `Rows`, `Card`, `Region`), `DialogCard`'s `loading` prop, the `skeleton-shimmer` and `skeleton-reveal` `@utility`s in `globals.css`, and shapes beside their components. §4.4, §5.5–5.6
- **Prefetch:** `hooks/usePrefetchOnIntent.ts` (`usePrefetchOnIntent`, `usePrefetchOnPress`), `hooks/useOpenWhenReady.ts`, `plantQuery` (`hooks/usePlants.ts`), `speciesQuery` (`hooks/useSpecies.ts`), `journalCalendarQuery` and `usePrefetchAdjacentMonths` (`hooks/useJournalCalendar.ts`). §5.8

## 4. Front-end behaviour

### 4.1 Nav by width

- **What:** Below 1024px, `MinWidthNotice` replaces the app on every route, auth and onboarding included. From 1024px up there is one top bar and no sidebar: the menu button and the logo on the left, the search button in the middle, and on the right the weather pill (on Home only; weather doc §4.5), Journal and the bell, on the same 1600px column as the page. The menu holds Home, Find a plant and Me, then the switch between the simple and house views, then Log out; the page you're on is bold and carries `aria-current`. The shell is a flex column, bar then `<main>`, so only `<main>` scrolls.
- **Why:**
  - The web app is desktop-only (TICKET-107; CLAUDE.md "Desktop-only"). A mobile app comes later.
  - The notice is pure CSS (`globals.css`), so resizing needs no listener or first-render guess, and the hidden app stays out of the tab order and the accessibility tree (PR #178).
  - One bar at every width replaced the sidebar and its icon rail in TICKET-124: v3 pages need the full width, and the bar is the same on all of them (v3 shell doc §6.1).
  - Menu entries that open a page are links, so they open in a new tab like any other link (v3 shell doc §6.1).
  - Search opens from its button, or with ⌘K on a Mac and Ctrl K elsewhere, unless a modal is open. One listener in `AppLayout` covers every page. Not Ctrl K on a Mac: there it deletes to the end of a line (TICKET-125).
  - The 1600px cap keeps fixed column counts readable on ultra-wide monitors and changes nothing at 1440 and below (PR #180).

### 4.2 After every navigation

- **What:** `<main>` scrolls to the top and takes focus. The first render doesn't steal focus. A skip link is the first focusable element.
- **Why:**
  - An SPA navigation doesn't move focus, so screen-reader users heard nothing after a nav click (commit 156ad96).
  - One scroll container serves every page, so it has to be reset by hand (commit daeb593).
  - Both happen in a layout effect, before the arriving page's own effects, so a page that goes to one thing on arrival has the last word: Home, to the room in its address (TICKET-126).

### 4.3 Transitions

- **What:**
  - **Every direction:** the old page goes at once. Only the arriving page moves, and nothing fades.
  - **Forward:** the new page slides in from 24px right over 200ms (`TRANSITION.pageEnter`, the `standard` token), at full opacity.
  - **Back:** the mirror image, from 24px left, including the browser Back button.
  - **Same depth (tab to tab):** an instant swap.
  - **The same page at another address** (a filter; Home's `/`, `/spaces/3` and `/plants/7/summary`; a plant's page with or without its room): no transition and no remount.
  - **Reduced motion:** an instant swap in every direction.
- **Why:** The motion says whether you went in or came back out. Forward enters from the right, iOS-style (TICKET-103, Rob's decision on 17 Dec). Travel stays slight and quick so it never delays reaching the page (TICKET-103). Why only one page moves, and why nothing fades, is §5.3.

### 4.4 Waiting

- **What:** A first load shows the page's shaped skeleton with one polite status ("Loading plants…"). The skeleton stays invisible for its first 150ms, then fades in over the `quick` motion token, 150ms (`skeleton-reveal` on every `Skeleton.Region`, the route fallback included; `globals.css:600`), so a load that finishes inside that window goes straight to content. A refetch keeps the data on screen. A thin progress bar at the top tracks every in-flight query, appearing only after 120ms and lingering 260ms. Spinners remain only for pending actions and "load more".
- **Why:**
  - A spinner then full layout read as slow and shifted the page (TICKET-095).
  - Most loads beat 150ms, and a skeleton shown for two or three frames reads as a flicker, not as loading; slow loads still get it. Rob saw the flicker as a flash between pages (Rob, 17 Dec; PR #140, commit ddc45d9).
  - The bar's delay stops fast requests flashing it; the linger makes "finished" visible (`ProgressBar.tsx:4`, commit f3a493d).

## 5. Decisions and justifications

### 5.1 Direction from depth, not history

- **What:** `routeDirection(from, to)` compares `routeDepth` of the two pages (`routeDepth.ts:21`). Only the two detail patterns are depth 2 (`routeDepth.ts:8`); everything else in the shell, including the `/notifications` placeholder, is depth 1. The direction is settled during render and passed through `AnimatePresence`'s `custom`.
- **Why:**
  - Depth, not whether a link or Back was used, so browser Back from a plant still slides back (TICKET-103, Rob 17 Dec; commit 2e95756).
  - Settling it during render: the leaving page reads `custom` the moment its exit starts, so an effect would be one navigation late (`AppLayout.tsx:115`).
  - Pages are keyed by `pagePath` (`client/src/utils/address.ts`), the one path that stands for every address a page answers, so neither a query change nor a room opened on Home remounts the page (`AppLayout.tsx:144`).
  - Every unlisted route counts as depth 1. Tabs are the norm and detail pages the exception, so only the few detail patterns are listed; a new page snaps by default rather than sliding the wrong way (confirmed 2026-12-17).

### 5.2 popLayout, a frozen outlet, and an inert leaving page

- **What:** `AnimatePresence mode="popLayout"` lifts the leaving page out of flow on top of the arriving one for its `INSTANT_EXIT` (0.01s) exit (§5.3). `RouteTransition` passes `useOutlet()`'s element in as the `RoutePage`'s children, so the leaving copy keeps the element it was rendered with; it is `inert` once it's leaving (`AppLayout.tsx:101`).
- **Why:**
  - `popLayout` so the new page takes its place at once and is never held back behind the exit (PR #134).
  - A plain `<Outlet>` re-renders with the new route straight away, so the leaving copy would show the wrong page (TICKET-103).
  - `inert` because the leaving copy sits on top and would otherwise swallow clicks and focus (`AppLayout.tsx:91`; removing it fails a test, PR #134).
  - The wrapper passes `min-h-0` through when a page root has it, so Journal's internal scroll still bounds itself as if it were `<main>`'s direct child (`AppLayout.tsx:93`).

### 5.3 Only the arriving page moves, nothing fades; exits use 0.01, not 0

- **What:** Every exit is `opacity: 0` over `INSTANT_EXIT` (0.01s), whatever the direction. The arriving page starts 24px to the side (forward and back) or in place (same depth) and moves to 0 over the `standard` duration (0.2s) with Motion's `easeOut`, at full opacity throughout (`TRANSITION.pageEnter` / `pageExit`, `AppLayout.tsx:83`). Under reduced motion every move is an instant swap: the page starts in place (`useReducedMotionConfig`, which follows the app-wide `MotionConfig`), because `MotionConfig` alone would paint the 24px offset for a frame before snapping it.
- **Why:**
  - Rob found the original same-depth cross-fade sluggish: both pages faded and overlapped for 150–200ms. A sideways tab switch carries no meaning, so the old page goes at once (commit 2326618, PR #134).
  - The forward/back slides then still overlapped: the old page slid out while the new one slid in, and two pages sliding past each other read as a glitch on busy screens, Encyclopedia especially. So the old page goes at once in every direction (Rob, 17 Dec; PR #140, commit 0d5b2c7).
  - No fade-in: with the old page already gone, a fade-in showed the empty background for a frame, which Rob saw as a flash between pages. Entering at full opacity fills the space at once; a tab switch or reduced motion is therefore an instant swap rather than a fade (Rob, 17 Dec; PR #140, commit d15dcd6).
  - Motion treats a zero duration as unset in the browser and falls back to its default, so the old page lingered about 150ms (`utils/motion.ts:19`).
  - The slide keeps `easeOut` rather than the shared `enter` curve: it is the curve these three rounds were judged on (`utils/motion.ts:26`, TICKET-109).

### 5.4 Idle code preload and a skeleton route fallback

- **What:** Signed-in pages are code-split, each defined once through `lazyPage` (`appPages.tsx:29`). `lazyPage` wraps `React.lazy` but, once the page's code has been preloaded, renders the loaded component directly; each mount makes that choice once (`appPages.tsx:10`). After the shell mounts, `requestIdleCallback` (or a 1500ms timer where it's missing) calls `preloadAppPages`. The shell's `Suspense` fallback is a generic page outline (`AppLayout.tsx:31`). Each page has its own `Suspense` and `ErrorBoundary` inside its `RoutePage`; the boundary renders the 500 state with Try again and Back to Home.
- **Why:**
  - Without preloading, the first click on each tab waited on its chunk behind the fallback spinner before the page's own skeleton could render (commit 1f60d0b).
  - `lazyPage`, because plain `React.lazy` suspends on a page's first render even after its code has arrived, which flashed the route fallback for a frame on every first visit; Rob saw it as the page going blank on opening a species (Rob, 17 Dec; PR #140, commit 938d507).
  - The choice is made once per mount so a page that started on the lazy wrapper never swaps component type mid-life, which would remount it and drop its state (`appPages.tsx:7`, PR #140).
  - The fallback is generic because it's now rare: it only shows if the code still hasn't arrived (`AppLayout.tsx:29`).
  - `Promise.allSettled`: a failed preload is harmless, since `lazy()` retries on navigation (`appPages.tsx:39`).
  - The 1500ms fallback (Safari has no `requestIdleCallback`): long enough for the first page's own data and render to finish first, short enough to beat a typical first click. The exact number isn't critical (confirmed 2026-12-17). Idle-time deferral itself first appeared in onboarding's Step 3 image preload, "without stealing frames from the entry animation" (commit 4e6118c); that fallback was 400ms, and 1500ms came with the app-page preload on 17 Dec (commit 1f60d0b).
  - A boundary per page: one page breaking mustn't take down the top bar or the next page, and navigating away resets it without a reload (confirmed 2026-12-17; also mockup 32, whose notes wrap every region "in a top-level `ErrorBoundary`", with the full-page 500 only for errors that escape every boundary).

### 5.5 One skeleton primitive; shapes live beside their components

- **What:** `Skeleton` is a compound (`Object.assign`): the base block (`block` | `round` | `line`, sized at the call site), `Text` (lines, last one 2/3 width), `Rows` (avatar, two lines and a tag: the common list-card row, `Skeleton.tsx:41`), `Card` (Card's frame, no shadow) and `Region` (`Skeleton.tsx:99`). Widget cards don't build their own: `DialogCard` takes `loading`, keeps its real header and shimmers the body, with `skeleton` for a closer shape and `loadingLabel` for the status (`DialogCard.tsx:52`, `:135`; PR #151). Named shapes sit next to what they imitate: `home/HomeSkeleton`, `journal/EntrySkeleton`, `journal/calendar/MonthGridSkeleton`, `encyclopedia/SpeciesGridSkeleton` (which shares `SPECIES_GRID_LAYOUT` with the real grid).
- **Why:**
  - One primitive so no page hand-rolls grey boxes; beside the component so the two change together (TICKET-095). Which shape a card reaches for is in CLAUDE.md "Loading states" and "Cards".
  - No shadow on `Card`: a lifted placeholder reads as content that's already arrived (`Skeleton.tsx:64`, TICKET-095).
  - Shapes are `aria-hidden`; `Region` puts one `role="status"` **beside** the `aria-busy` wrapper, not inside it, because some screen readers hold back live-region output inside a busy subtree (`Skeleton.tsx:83`, a11y review on PR #130).

### 5.6 Shimmer colour and motion

- **What:** `@utility skeleton-shimmer` is a 22% `ink-softer` tint (`color-mix`) with a white sweep over 1.6s, static under `prefers-reduced-motion` (`globals.css:616`). It is an ambient loop, so it keeps its own timing outside the motion tokens (CLAUDE.md "Motion").
- **Why:**
  - The ticket's `paper-deep` base sat almost the same tone as the cards, so loading barely registered. Rob picked the 22% `ink-softer` tint (option C) from a side-by-side of three (PR #133, commit 8de1f3c).
  - Static under reduced motion is a TICKET-095 requirement. The `@utility` placement follows CLAUDE.md "CSS — no inline `style` for decorative CSS".

### 5.7 Skeletons key off first load, never `isFetching`

- **What:** Pages keep their first-load flag (`isLoading` / `isPending`) for the skeleton. Journal calendar queries also hold previous data through period changes.
- **Why:** A background refetch must keep data on screen and not flash skeletons (TICKET-095). Keying on `isFetching` fails a test (PR #130).

### 5.8 Prefetch: on intent, from a short list

- **What:** `usePrefetchOnIntent(query)` returns `onPointerEnter` (mouse pointers only) and `onFocus` handlers that call `prefetchQuery` (`usePrefetchOnIntent.ts:17`). `usePrefetchOnPress(query)` returns `onPointerDown` and `onKeyDown` (Enter) handlers instead (`usePrefetchOnIntent.ts:31`). The surfaces:
  - plant detail (`plantQuery`, the plant record only) from a plant's tile on Home;
  - the journal month view's previous and next months, once the visible month has settled and isn't placeholder data (`Entries.tsx:71`);
  - species detail (`speciesQuery`) from an Encyclopedia `SpeciesCard`, on press. The same card's click goes through `useOpenWhenReady(query, to)`: it keeps the grid on screen until the record is in, up to 400ms, then navigates. Modified and non-primary clicks are left to the browser, and a Perenual search result that isn't saved yet has no query, so it navigates normally (`SpeciesCard.tsx:49`, `useOpenWhenReady.ts:14`).
- **Why:**
  - The rules and the list live in CLAUDE.md "Prefetch — selective, on intent"; the reasons follow.
  - Prefetch only where a click is likely, the wait is visible, and the request is cheap: prefetching everything wastes requests against the 2-minute default staleTime and the Perenual budget (TICKET-096).
  - `prefetchQuery` already skips fresh data, joins in-flight fetches and swallows errors, so repeat hovers or hover-then-click cost one request and a failed prefetch stays invisible (PR #131).
  - A touch `pointerenter` fires as part of the tap that's already navigating, so the hover handler ignores non-mouse pointers. The old `(hover: none)` gate went with the desktop-only change (PR #179): a touchscreen laptop at 1024px+ still gets focus prefetch, and `prefetchQuery` joins the click's own fetch, so it costs nothing extra (`usePrefetchOnIntent.ts:19`).
  - `plantQuery(Number(id))` is shared by the hover (number) and the route (string param) so both land in one cache slot (`usePlants.ts:49`). `speciesQuery(id)` does the same for the card's press-time fetch and the species page (`useSpecies.ts:47`).
  - Care logs stay on demand; only the record the page needs first is warmed (commit 0dfaa4c).
  - Waiting for the visible month keeps its request first in line; week view is left alone because the ticket scoped this to month paging (commit ab9b9a1).
  - **Species detail is never prefetched on hover.** `GET /species/:id` runs `refresh_if_stale!` against Perenual, and `Species#as_json` gives the client no way to tell a seed row from a stale Perenual row (PR #131; species doc).
  - It is fetched on press instead: pressing is commitment, and the click lands about 100ms later, so it spends no Perenual quota the click wouldn't and the record is usually in by then (`usePrefetchOnIntent.ts:27`, PR #140).
  - `useOpenWhenReady`, because opening a species on a cold cache showed a blank page, then a skeleton that vanished a moment later (Rob, 17 Dec; PR #140, commit 938d507). 400ms covers a normal load (a species record takes about 300ms in dev) while a slow one still navigates promptly to the page's own skeleton (`useOpenWhenReady.ts:5`).

### 5.9 Clip, not hidden, on animated wrappers

- **What:** The transition wrapper uses `overflow-x-clip` (`AppLayout.tsx:142`), and `OnboardingLayout`'s outer wrapper uses `overflow-clip` (`OnboardingLayout.tsx:37`).
- **Why:** An `overflow: hidden` box can still be scrolled programmatically. Focus moving into a step mid-slide scrolled the onboarding wrapper 200px sideways and 140px down, and it never scrolled back: the wizard card sat off-centre and the progress strip was cut off. `clip` clips the same but can't scroll at all (PR #125). The page-transition wrapper took the same fix so no horizontal scrollbar appears mid-slide (PR #134, TICKET-103).

## 6. Impact on other areas

- **Every signed-in page** renders inside `RoutePage`. A page root that needs to bound its own scroll must carry `min-h-0` (§5.2).
- **Adding a detail route** means adding its pattern to `DETAIL_PATTERNS` (`routeDepth.ts:8`), or it will swap instantly like a tab.
- **Adding a signed-in page** means defining it with `lazyPage` in `appPages.tsx` and listing it in `appPages`, or its first visit falls back to the generic skeleton.
- **Navigation within a page** (from room to room on Home, the Journal's filters) never remounts or animates, so Home watches the navigation itself to go to a second room (TICKET-126).
- **Adding a prefetch surface** means adding it to CLAUDE.md's list on purpose; anything that can call Perenual is fetched on press, never on hover (§5.8, species doc).
- **Onboarding and auth pages** sit outside the shell: no page transitions, and `App.tsx`'s spinner fallback.
- **Below 1024px** every route, auth and onboarding included, shows `MinWidthNotice` instead. One CSS rule also hides anything portalled outside `#root` (dialogs, toasts), so nothing behind the notice can be tabbed to (`globals.css`). The width comes from the `--breakpoint-min` theme token (64rem), applied with `@variant max-min`, so the rule and any `min:` utility share one value. New layouts are fluid from 1024px with no phone variants (CLAUDE.md "Desktop-only").

## 7. Known gaps

- **Unlisted routes default to depth 1.** A new detail page that isn't added to `DETAIL_PATTERNS` silently gets the tab swap instead of a slide.
- ~~**Expired Perenual image links** (backlog 104). Perenual's storage URLs are time-limited and we keep them on `Species#image_url`. `SpeciesImage` remembers a failed URL for the session, so coming back to the grid goes straight to the 🌿 fallback instead of flashing a broken image on every visit (`SpeciesImage.tsx:16`, PR #140); the link itself stays dead until 104 lands.~~ Fixed in #167: species images are copied into Active Storage.
- **Leftover spinners** in `Timeline.tsx:108` and `Photos.tsx:154` are the "load more" indicators, kept on purpose (PR #130).
