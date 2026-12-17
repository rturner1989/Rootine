# App shell and navigation

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** TICKET-095 skeletons (#130, colour #133), TICKET-096 selective prefetch (#131), TICKET-103 page transitions (#134), onboarding overflow fix (#125), plus the April a11y pass (commit 156ad96) and progress bar (commit f3a493d)

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4, 5 and 7.

## 1. Outline

**What it does.** Every signed-in page sits inside one shell: the nav (sidebar, rail, drawer or dock,
by width), a single scrolling `<main>`, and the global drawers and dialogs. Moving between pages
slides forward or back by how deep the page sits, the next page's code is usually already loaded,
waits show the outline of what's coming, and the likeliest next data is fetched on hover.

**How it works.**

- Direction comes from route depth, not browser history: tabs are depth 1, plant and species detail are depth 2 (§5.1).
- The leaving page overlaps the arriving one and goes inert, so the new page is never held back (§5.2).
- Every page's code preloads while the browser is idle; the route fallback is a generic skeleton (§5.4).
- First loads draw shaped skeletons; refetches never do. Prefetch is limited to a short, named list (§5.5–5.7).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Depth | 1 for top-level tabs (and any route not listed as detail), 2 for `/plants/:id` and `/encyclopedia/species/:id`. |
| Direction | `forward` (deeper), `back` (shallower), `same` (same depth, different path), `none` (same pathname, e.g. a query-string change). |
| First load | A query with no data yet (`isLoading` / `isPending`). Not `isFetching`, which is also true during a background refetch. |

## 3. What exists

- **Shell:** `client/src/layouts/AppLayout.tsx` wraps every signed-in route (`App.tsx` `ProtectedAppLayout`). It holds the skip link, nav, `ProgressBar`, `<main>`, and the global drawers and dialogs. §4.1
- **Transitions:** `RouteTransition` and `RoutePage` in `AppLayout.tsx`, with depth in `client/src/utils/routeDepth.ts`. §5.1–5.3
- **Code preloading:** `client/src/pages/appPages.ts` (lazy pages plus `preloadAppPages`). §5.4
- **Loading states:** `components/ui/Skeleton.tsx` (base, `Text`, `Card`, `Region`), the `skeleton-shimmer` `@utility` in `globals.css`, and shapes beside their components. §5.5–5.6
- **Prefetch:** `hooks/usePrefetchOnIntent.ts`, `plantQuery` (`hooks/usePlants.ts`), `journalCalendarQuery` and `usePrefetchAdjacentMonths` (`hooks/useJournalCalendar.ts`). §5.7

## 4. Front-end behaviour

### 4.1 Nav by width

- **What:** Under 480px, a top bar plus a bottom dock (Today, House, Journal, Me). From 480px the top bar's menu opens a drawer sidebar. From 768px a 64px icon rail; from 1200px the full 260px sidebar (Today, House, Journal, Encyclopedia, Me). `<main>` pads around whichever is showing. A route change closes the nav drawer and the mobile search drawer.
- **Why:** The 480 and 1200 breakpoints match mockup 26's nav states; Tailwind's defaults miss them (`globals.css:93`).

### 4.2 After every navigation

- **What:** `<main>` scrolls to the top and takes focus. The first render doesn't steal focus. A skip link is the first focusable element.
- **Why:**
  - An SPA navigation doesn't move focus, so screen-reader users heard nothing after a nav click (commit 156ad96).
  - One scroll container serves every page, so it has to be reset by hand (commit daeb593).

### 4.3 Transitions

- **What:**
  - **Forward:** the new page enters from 24px right over 200ms; the old page leaves left over 150ms.
  - **Back:** the mirror image, including the browser Back button.
  - **Same depth (tab to tab):** the old page goes at once and the new one fades in over 100ms.
  - **Query-string change** (House's `?view=`, filters): no transition and no remount.
  - **Reduced motion:** no slide, the short fade only.
- **Why:** The motion says whether you went in or came back out. Forward enters from the right, iOS-style (TICKET-103, Rob's decision on 17 Dec). Travel stays slight and quick so it never delays reaching the page (TICKET-103). The snap between tabs is §5.3.

### 4.4 Waiting

- **What:** A first load shows the page's shaped skeleton with one polite status ("Loading plants…"). A refetch keeps the data on screen. A thin progress bar at the top tracks every in-flight query, appearing only after 120ms and lingering 260ms. Spinners remain only for pending actions and "load more".
- **Why:**
  - A spinner then full layout read as slow and shifted the page (TICKET-095).
  - The bar's delay stops fast requests flashing it; the linger makes "finished" visible (`ProgressBar.tsx:4`, commit f3a493d).

## 5. Decisions and justifications

### 5.1 Direction from depth, not history

- **What:** `routeDirection(from, to)` compares `routeDepth` of the two pathnames (`routeDepth.ts:20`). Only the two detail patterns are depth 2 (`routeDepth.ts:7`); everything else in the shell, including the `/notifications` placeholder, is depth 1. The direction is settled during render and passed through `AnimatePresence`'s `custom`.
- **Why:**
  - Depth, not whether a link or Back was used, so browser Back from a plant still slides back (TICKET-103, Rob 17 Dec; commit 2e95756).
  - Settling it during render: the leaving page reads `custom` the moment its exit starts, so an effect would be one navigation late (`AppLayout.tsx:129`).
  - Pages are keyed by pathname, so a query change never remounts the page (`AppLayout.tsx:132`).
  - Every unlisted route counts as depth 1. Tabs are the norm and detail pages the exception, so only the few detail patterns are listed; a new page snaps by default rather than sliding the wrong way (confirmed 2026-12-17).

### 5.2 Overlap, a frozen outlet, and an inert leaving page

- **What:** `AnimatePresence mode="popLayout"` lifts the leaving page out of flow on top of the arriving one. Each `RoutePage` renders its own `useOutlet()` captured at mount, and is `inert` once it's leaving (`AppLayout.tsx:110`).
- **Why:**
  - `popLayout` so the new page is never held back behind the exit (PR #134).
  - A plain `<Outlet>` re-renders with the new route straight away, so the leaving copy would show the wrong page (TICKET-103).
  - `inert` because the fading copy sits on top and would otherwise swallow clicks and focus (`AppLayout.tsx:106`; removing it fails a test, PR #134).
  - The wrapper passes `min-h-0` through when a page root has it, so Journal's internal scroll still bounds itself as if it were `<main>`'s direct child (`AppLayout.tsx:108`).

### 5.3 Tab switches snap; exits use 0.01, not 0

- **What:** Same-depth exits last 0.01s and the enter fades over 0.1s. Slides take 0.2s in and 0.15s out (`AppLayout.tsx:88`).
- **Why:**
  - Rob found the original same-depth cross-fade sluggish: both pages faded and overlapped for 150–200ms. A sideways tab switch carries no meaning, so the old page goes at once (commit 2326618, PR #134).
  - Motion treats a zero duration as unset in the browser and falls back to its default, so the old tab lingered about 150ms (`AppLayout.tsx:98`).

### 5.4 Idle code preload and a skeleton route fallback

- **What:** Signed-in pages are lazy, defined once as loaders (`appPages.ts:7`). After the shell mounts, `requestIdleCallback` (or a 1500ms timer where it's missing) calls `preloadAppPages`. The shell's `Suspense` fallback is a generic page outline (`AppLayout.tsx:28`). Each page has its own `Suspense` and `ErrorBoundary` inside its `RoutePage`; the boundary renders the 500 state with Try again and Back to Today.
- **Why:**
  - Without preloading, the first click on each tab waited on its chunk behind the fallback spinner before the page's own skeleton could render (commit 1f60d0b).
  - The fallback is generic because it's now rare: it only shows if the code still hasn't arrived (`AppLayout.tsx:26`).
  - `Promise.allSettled`: a failed preload is harmless, since `lazy()` retries on navigation (`appPages.ts:25`).
  - The 1500ms fallback (Safari has no `requestIdleCallback`): long enough for the first page's own data and render to finish first, short enough to beat a typical first click. The exact number isn't critical (confirmed 2026-12-17).
  - A boundary per page: one page breaking mustn't take down the sidebar, the dock or the next page, and navigating away resets it without a reload (confirmed 2026-12-17).

### 5.5 One skeleton primitive; shapes live beside their components

- **What:** `Skeleton` is a compound (`Object.assign`): the base block (`block` | `round` | `line`, sized at the call site), `Text` (lines, last one 2/3 width), `Card` (Card's frame, no shadow) and `Region` (`Skeleton.tsx:63`). Named shapes sit next to what they imitate: `spaces/rooms/RoomCardSkeleton`, `plants/RowSkeleton`, `journal/EntrySkeleton`, `journal/calendar/MonthGridSkeleton`, `encyclopedia/SpeciesGridSkeleton` (which shares `SPECIES_GRID_LAYOUT` with the real grid).
- **Why:**
  - One primitive so no page hand-rolls grey boxes; beside the component so the two change together (TICKET-095).
  - No shadow on `Card`: a lifted placeholder reads as content that's already arrived (`Skeleton.tsx:41`, TICKET-095).
  - Shapes are `aria-hidden`; `Region` puts one `role="status"` **beside** the `aria-busy` wrapper, not inside it, because some screen readers hold back live-region output inside a busy subtree (`Skeleton.tsx:60`, a11y review on PR #130).

### 5.6 Shimmer colour and motion

- **What:** `@utility skeleton-shimmer` is a 22% `ink-softer` tint (`color-mix`) with a white sweep over 1.6s, static under `prefers-reduced-motion` (`globals.css:616`).
- **Why:**
  - The ticket's `paper-deep` base sat almost the same tone as the cards, so loading barely registered. Rob picked the 22% `ink-softer` tint (option C) from a side-by-side of three (PR #133, commit 8de1f3c).
  - Static under reduced motion is a TICKET-095 requirement. The `@utility` placement follows CLAUDE.md "CSS — no inline `style` for decorative CSS".

### 5.7 Skeletons key off first load, never `isFetching`

- **What:** Pages keep their first-load flag (`isLoading` / `isPending`) for the skeleton. Journal calendar queries also hold previous data through period changes.
- **Why:** A background refetch must keep data on screen and not flash skeletons (TICKET-095). Keying on `isFetching` fails a test (PR #130).

### 5.8 Prefetch: on intent, from a short list

- **What:** `usePrefetchOnIntent(query)` returns `onPointerEnter` (mouse only) and `onFocus` handlers that call `prefetchQuery`, and does nothing on `(hover: none)` devices (`usePrefetchOnIntent.ts:15`). The surfaces:
  - plant detail (`plantQuery`, the plant record only) from plant `Row`s in House's list view and `RoomCard` plant links;
  - the journal month view's previous and next months, once the visible month has settled and isn't placeholder data (`Entries.tsx:74`).
- **Why:**
  - The rules and the list live in CLAUDE.md "Prefetch — selective, on intent"; the reasons follow.
  - Prefetch only where a click is likely, the wait is visible, and the request is cheap: prefetching everything wastes requests against the 2-minute default staleTime and the Perenual budget (TICKET-096).
  - `prefetchQuery` already skips fresh data, joins in-flight fetches and swallows errors, so repeat hovers or hover-then-click cost one request and a failed prefetch stays invisible (PR #131).
  - On touch, `pointerenter` and focus fire as part of the tap that's already navigating, so a prefetch only races the real request (`usePrefetchOnIntent.ts:4`).
  - `plantQuery(Number(id))` is shared by the hover (number) and the route (string param) so both land in one cache slot (`usePlants.ts:39`).
  - Care logs stay on demand; only the record the page needs first is warmed (commit 0dfaa4c).
  - Waiting for the visible month keeps its request first in line; week view is left alone because the ticket scoped this to month paging (commit ab9b9a1).
  - Today's tiles open a dialog, not a page, so they don't prefetch (PR #131).
  - **Species detail is never prefetched.** `GET /species/:id` runs `refresh_if_stale!` against Perenual, and `Species#as_json` gives the client no way to tell a seed row from a stale Perenual row (PR #131; species doc).

### 5.9 Clip, not hidden, on animated wrappers

- **What:** The transition wrapper uses `overflow-x-clip` (`AppLayout.tsx:148`), and `OnboardingLayout`'s outer wrapper uses `overflow-clip` (`OnboardingLayout.tsx:27`).
- **Why:** An `overflow: hidden` box can still be scrolled programmatically. Focus moving into a step mid-slide scrolled the onboarding wrapper 200px sideways and 140px down, and it never scrolled back: the wizard card sat off-centre and the progress strip was cut off. `clip` clips the same but can't scroll at all (PR #125). The page-transition wrapper took the same fix so no horizontal scrollbar appears mid-slide (PR #134, TICKET-103).

## 6. Impact on other areas

- **Every signed-in page** renders inside `RoutePage`. A page root that needs to bound its own scroll must carry `min-h-0` (§5.2).
- **Adding a detail route** means adding its pattern to `DETAIL_PATTERNS` (`routeDepth.ts:7`), or it will cross-fade like a tab.
- **Adding a signed-in page** means adding its loader to `appPages.ts`, or its first visit falls back to the generic skeleton.
- **Query-string-only navigation** (House's `?view=` and `?space_id=`) never remounts or animates. Plant's space breadcrumb relies on this to keep House's current view (commit 314b545).
- **Adding a prefetch surface** means adding it to CLAUDE.md's list on purpose; anything that can call Perenual stays out (species doc).
- **Onboarding and auth pages** sit outside the shell: no page transitions, and `App.tsx`'s spinner fallback.

## 7. Known gaps

- **Unlisted routes default to depth 1.** A new detail page that isn't added to `DETAIL_PATTERNS` silently gets the tab snap instead of a slide.
- **Leftover spinners** in `Timeline.tsx:105` and `Photos.tsx:157` are the "load more" indicators, kept on purpose (PR #130).
