# App shell and navigation

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** TICKET-095 skeletons (#130, colour #133; card skeletons #151), TICKET-096 selective prefetch (#131), TICKET-103 page transitions (#134, follow-ups from use #140), onboarding overflow fix (#125), TICKET-107 desktop-only shell (#178 notice and sidebar rail, #179 dialogs and gestures, #180 breakpoint sweep and page cap), plus the April a11y pass (commit 156ad96) and progress bar (commit f3a493d)

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4, 5 and 7.

## 1. Outline

**What it does.** Every signed-in page sits inside one shell: the sidebar (full, or a 64px icon
rail on narrower desktops or when collapsed), a single scrolling `<main>`, and the global drawers and
dialogs. Below 1024px a notice replaces the app. Moving between pages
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
| Depth | 1 for top-level tabs (and any route not listed as detail), 2 for `/plants/:id` and `/encyclopedia/species/:id`. |
| Direction | `forward` (deeper), `back` (shallower), `same` (same depth, different path), `none` (same pathname, e.g. a query-string change). |
| First load | A query with no data yet (`isLoading` / `isPending`). Not `isFetching`, which is also true during a background refetch. |

## 3. What exists

- **Shell:** `client/src/layouts/AppLayout.tsx` wraps every signed-in route (`App.tsx` `ProtectedAppLayout`). It holds the skip link, `Sidebar` (`components/Sidebar.tsx`), `ProgressBar`, `<main>`, and the global drawers and dialogs. `MinWidthNotice` (`components/MinWidthNotice.tsx`, mounted in `App.tsx`) covers every route below 1024px. §4.1
- **Transitions:** `RouteTransition` and `RoutePage` in `AppLayout.tsx`, with depth in `client/src/utils/routeDepth.ts`. §5.1–5.3
- **Code preloading:** `client/src/pages/appPages.tsx` (`lazyPage`, the pages, `preloadAppPages`). §5.4
- **Loading states:** `components/ui/Skeleton.tsx` (base, `Text`, `Rows`, `Card`, `Region`), `DialogCard`'s `loading` prop, the `skeleton-shimmer` and `skeleton-reveal` `@utility`s in `globals.css`, and shapes beside their components. §4.4, §5.5–5.6
- **Prefetch:** `hooks/usePrefetchOnIntent.ts` (`usePrefetchOnIntent`, `usePrefetchOnPress`), `hooks/useOpenWhenReady.ts`, `plantQuery` (`hooks/usePlants.ts`), `speciesQuery` (`hooks/useSpecies.ts`), `journalCalendarQuery` and `usePrefetchAdjacentMonths` (`hooks/useJournalCalendar.ts`). §5.8

## 4. Front-end behaviour

### 4.1 Nav by width

- **What:** Below 1024px, `MinWidthNotice` replaces the app on every route, auth and onboarding included. From 1024 to 1199px the sidebar is a 64px icon rail; from 1200px the full 260px sidebar (Today, House, Journal, Encyclopedia, Me). Both carry search, the Organiser and the bell. On the rail the magnifier opens the search field in a popover, and ⌘K / Ctrl+K focuses whichever field is on screen (never past an open dialog or drawer). A toggle at the sidebar's foot collapses it to the rail at any width, its width animating over the `large` motion token (focus moves to the other toggle, after the expand finishes so it never lands on a clipped button), kept per device in localStorage `sidebar:collapsed`; expand only shows from 1200px. The shell is a flex row, sidebar then `<main>`, and the page column caps at 1600px and centres. A route change closes the rail's search popover.
- **Why:**
  - The web app is desktop-only (TICKET-107; CLAUDE.md "Desktop-only"). A mobile app comes later.
  - The notice and the rail/full split are pure CSS (`globals.css:289`, `Sidebar.tsx:63`), so resizing needs no listener or first-render guess, and the hidden app stays out of the tab order and the accessibility tree (PR #178).
  - 1200px is mockup 26's rail/full split; Tailwind's `xl` (1280) would leave the rail on too many laptops (`globals.css:106`).
  - The rail used to have no search, Organiser or bell, the gap the Search and Organiser docs found; TICKET-107 fixed it (PR #178).
  - The collapse choice is per device, not account data, so it lives in localStorage (TICKET-107).
  - The 1600px cap keeps fixed column counts readable on ultra-wide monitors and changes nothing at 1440 and below (PR #180).
  - The rail search is keyed to the page it opened on, so Back and Forward never reopen it (`Sidebar.tsx:407`, PR #178).

### 4.2 After every navigation

- **What:** `<main>` scrolls to the top and takes focus. The first render doesn't steal focus. A skip link is the first focusable element.
- **Why:**
  - An SPA navigation doesn't move focus, so screen-reader users heard nothing after a nav click (commit 156ad96).
  - One scroll container serves every page, so it has to be reset by hand (commit daeb593).

### 4.3 Transitions

- **What:**
  - **Every direction:** the old page goes at once. Only the arriving page moves, and nothing fades.
  - **Forward:** the new page slides in from 24px right over 200ms (`TRANSITION.pageEnter`, the `standard` token), at full opacity.
  - **Back:** the mirror image, from 24px left, including the browser Back button.
  - **Same depth (tab to tab):** an instant swap.
  - **Query-string change** (House's `?view=`, filters): no transition and no remount.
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

- **What:** `routeDirection(from, to)` compares `routeDepth` of the two pathnames (`routeDepth.ts:20`). Only the two detail patterns are depth 2 (`routeDepth.ts:7`); everything else in the shell, including the `/notifications` placeholder, is depth 1. The direction is settled during render and passed through `AnimatePresence`'s `custom`.
- **Why:**
  - Depth, not whether a link or Back was used, so browser Back from a plant still slides back (TICKET-103, Rob 17 Dec; commit 2e95756).
  - Settling it during render: the leaving page reads `custom` the moment its exit starts, so an effect would be one navigation late (`AppLayout.tsx:110`).
  - Pages are keyed by pathname, so a query change never remounts the page (`AppLayout.tsx:133`).
  - Every unlisted route counts as depth 1. Tabs are the norm and detail pages the exception, so only the few detail patterns are listed; a new page snaps by default rather than sliding the wrong way (confirmed 2026-12-17).

### 5.2 popLayout, a frozen outlet, and an inert leaving page

- **What:** `AnimatePresence mode="popLayout"` lifts the leaving page out of flow on top of the arriving one for its `INSTANT_EXIT` (0.01s) exit (§5.3). `RouteTransition` passes `useOutlet()`'s element in as the `RoutePage`'s children, so the leaving copy keeps the element it was rendered with; it is `inert` once it's leaving (`AppLayout.tsx:96`).
- **Why:**
  - `popLayout` so the new page takes its place at once and is never held back behind the exit (PR #134).
  - A plain `<Outlet>` re-renders with the new route straight away, so the leaving copy would show the wrong page (TICKET-103).
  - `inert` because the leaving copy sits on top and would otherwise swallow clicks and focus (`AppLayout.tsx:86`; removing it fails a test, PR #134).
  - The wrapper passes `min-h-0` through when a page root has it, so Journal's internal scroll still bounds itself as if it were `<main>`'s direct child (`AppLayout.tsx:88`).

### 5.3 Only the arriving page moves, nothing fades; exits use 0.01, not 0

- **What:** Every exit is `opacity: 0` over `INSTANT_EXIT` (0.01s), whatever the direction. The arriving page starts 24px to the side (forward and back) or in place (same depth) and moves to 0 over the `standard` duration (0.2s) with Motion's `easeOut`, at full opacity throughout (`TRANSITION.pageEnter` / `pageExit`, `AppLayout.tsx:78`). Under reduced motion every move is an instant swap: the page starts in place (`useReducedMotionConfig`, which follows the app-wide `MotionConfig`), because `MotionConfig` alone would paint the 24px offset for a frame before snapping it.
- **Why:**
  - Rob found the original same-depth cross-fade sluggish: both pages faded and overlapped for 150–200ms. A sideways tab switch carries no meaning, so the old page goes at once (commit 2326618, PR #134).
  - The forward/back slides then still overlapped: the old page slid out while the new one slid in, and two pages sliding past each other read as a glitch on busy screens, Encyclopedia especially. So the old page goes at once in every direction (Rob, 17 Dec; PR #140, commit 0d5b2c7).
  - No fade-in: with the old page already gone, a fade-in showed the empty background for a frame, which Rob saw as a flash between pages. Entering at full opacity fills the space at once; a tab switch or reduced motion is therefore an instant swap rather than a fade (Rob, 17 Dec; PR #140, commit d15dcd6).
  - Motion treats a zero duration as unset in the browser and falls back to its default, so the old page lingered about 150ms (`utils/motion.ts:19`).
  - The slide keeps `easeOut` rather than the shared `enter` curve: it is the curve these three rounds were judged on (`utils/motion.ts:26`, TICKET-109).

### 5.4 Idle code preload and a skeleton route fallback

- **What:** Signed-in pages are code-split, each defined once through `lazyPage` (`appPages.tsx:29`). `lazyPage` wraps `React.lazy` but, once the page's code has been preloaded, renders the loaded component directly; each mount makes that choice once (`appPages.tsx:10`). After the shell mounts, `requestIdleCallback` (or a 1500ms timer where it's missing) calls `preloadAppPages`. The shell's `Suspense` fallback is a generic page outline (`AppLayout.tsx:26`). Each page has its own `Suspense` and `ErrorBoundary` inside its `RoutePage`; the boundary renders the 500 state with Try again and Back to Today.
- **Why:**
  - Without preloading, the first click on each tab waited on its chunk behind the fallback spinner before the page's own skeleton could render (commit 1f60d0b).
  - `lazyPage`, because plain `React.lazy` suspends on a page's first render even after its code has arrived, which flashed the route fallback for a frame on every first visit; Rob saw it as the page going blank on opening a species (Rob, 17 Dec; PR #140, commit 938d507).
  - The choice is made once per mount so a page that started on the lazy wrapper never swaps component type mid-life, which would remount it and drop its state (`appPages.tsx:7`, PR #140).
  - The fallback is generic because it's now rare: it only shows if the code still hasn't arrived (`AppLayout.tsx:24`).
  - `Promise.allSettled`: a failed preload is harmless, since `lazy()` retries on navigation (`appPages.tsx:39`).
  - The 1500ms fallback (Safari has no `requestIdleCallback`): long enough for the first page's own data and render to finish first, short enough to beat a typical first click. The exact number isn't critical (confirmed 2026-12-17). Idle-time deferral itself first appeared in onboarding's Step 3 image preload, "without stealing frames from the entry animation" (commit 4e6118c); that fallback was 400ms, and 1500ms came with the app-page preload on 17 Dec (commit 1f60d0b).
  - A boundary per page: one page breaking mustn't take down the sidebar or the next page, and navigating away resets it without a reload (confirmed 2026-12-17; also mockup 32, whose notes wrap every region "in a top-level `ErrorBoundary`", with the full-page 500 only for errors that escape every boundary).

### 5.5 One skeleton primitive; shapes live beside their components

- **What:** `Skeleton` is a compound (`Object.assign`): the base block (`block` | `round` | `line`, sized at the call site), `Text` (lines, last one 2/3 width), `Rows` (avatar, two lines and a tag: the common list-card row, `Skeleton.tsx:41`), `Card` (Card's frame, no shadow) and `Region` (`Skeleton.tsx:99`). Widget cards don't build their own: `DialogCard` takes `loading`, keeps its real header and shimmers the body, with `skeleton` for a closer shape and `loadingLabel` for the status (`DialogCard.tsx:52`, `:135`; PR #151). Named shapes sit next to what they imitate: `spaces/rooms/RoomCardSkeleton`, `plants/RowSkeleton`, `journal/EntrySkeleton`, `journal/calendar/MonthGridSkeleton`, `encyclopedia/SpeciesGridSkeleton` (which shares `SPECIES_GRID_LAYOUT` with the real grid).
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
  - plant detail (`plantQuery`, the plant record only) from plant `Row`s in House's list view and `RoomCard` plant links;
  - the journal month view's previous and next months, once the visible month has settled and isn't placeholder data (`Entries.tsx:68`);
  - species detail (`speciesQuery`) from an Encyclopedia `SpeciesCard`, on press. The same card's click goes through `useOpenWhenReady(query, to)`: it keeps the grid on screen until the record is in, up to 400ms, then navigates. Modified and non-primary clicks are left to the browser, and a Perenual search result that isn't saved yet has no query, so it navigates normally (`SpeciesCard.tsx:49`, `useOpenWhenReady.ts:14`).
- **Why:**
  - The rules and the list live in CLAUDE.md "Prefetch — selective, on intent"; the reasons follow.
  - Prefetch only where a click is likely, the wait is visible, and the request is cheap: prefetching everything wastes requests against the 2-minute default staleTime and the Perenual budget (TICKET-096).
  - `prefetchQuery` already skips fresh data, joins in-flight fetches and swallows errors, so repeat hovers or hover-then-click cost one request and a failed prefetch stays invisible (PR #131).
  - A touch `pointerenter` fires as part of the tap that's already navigating, so the hover handler ignores non-mouse pointers. The old `(hover: none)` gate went with the desktop-only change (PR #179): a touchscreen laptop at 1024px+ still gets focus prefetch, and `prefetchQuery` joins the click's own fetch, so it costs nothing extra (`usePrefetchOnIntent.ts:19`).
  - `plantQuery(Number(id))` is shared by the hover (number) and the route (string param) so both land in one cache slot (`usePlants.ts:39`). `speciesQuery(id)` does the same for the card's press-time fetch and the species page (`useSpecies.ts:43`).
  - Care logs stay on demand; only the record the page needs first is warmed (commit 0dfaa4c).
  - Waiting for the visible month keeps its request first in line; week view is left alone because the ticket scoped this to month paging (commit ab9b9a1).
  - Today's tiles open a dialog, not a page, so they don't prefetch (PR #131).
  - **Species detail is never prefetched on hover.** `GET /species/:id` runs `refresh_if_stale!` against Perenual, and `Species#as_json` gives the client no way to tell a seed row from a stale Perenual row (PR #131; species doc).
  - It is fetched on press instead: pressing is commitment, and the click lands about 100ms later, so it spends no Perenual quota the click wouldn't and the record is usually in by then (`usePrefetchOnIntent.ts:27`, PR #140).
  - `useOpenWhenReady`, because opening a species on a cold cache showed a blank page, then a skeleton that vanished a moment later (Rob, 17 Dec; PR #140, commit 938d507). 400ms covers a normal load (a species record takes about 300ms in dev) while a slow one still navigates promptly to the page's own skeleton (`useOpenWhenReady.ts:5`).

### 5.9 Clip, not hidden, on animated wrappers

- **What:** The transition wrapper uses `overflow-x-clip` (`AppLayout.tsx:131`), and `OnboardingLayout`'s outer wrapper uses `overflow-clip` (`OnboardingLayout.tsx:34`).
- **Why:** An `overflow: hidden` box can still be scrolled programmatically. Focus moving into a step mid-slide scrolled the onboarding wrapper 200px sideways and 140px down, and it never scrolled back: the wizard card sat off-centre and the progress strip was cut off. `clip` clips the same but can't scroll at all (PR #125). The page-transition wrapper took the same fix so no horizontal scrollbar appears mid-slide (PR #134, TICKET-103).

## 6. Impact on other areas

- **Every signed-in page** renders inside `RoutePage`. A page root that needs to bound its own scroll must carry `min-h-0` (§5.2).
- **Adding a detail route** means adding its pattern to `DETAIL_PATTERNS` (`routeDepth.ts:7`), or it will swap instantly like a tab.
- **Adding a signed-in page** means defining it with `lazyPage` in `appPages.tsx` and listing it in `appPages`, or its first visit falls back to the generic skeleton.
- **Query-string-only navigation** (House's `?view=` and `?space_id=`) never remounts or animates. Plant's space breadcrumb relies on this to keep House's current view (commit 314b545).
- **Adding a prefetch surface** means adding it to CLAUDE.md's list on purpose; anything that can call Perenual is fetched on press, never on hover (§5.8, species doc).
- **Onboarding and auth pages** sit outside the shell: no page transitions, and `App.tsx`'s spinner fallback.
- **Below 1024px** every route, auth and onboarding included, shows `MinWidthNotice` instead. One CSS rule also hides anything portalled outside `#root` (dialogs, toasts), so nothing behind the notice can be tabbed to (`globals.css`). The width comes from the `--breakpoint-min` theme token (64rem), applied with `@variant max-min`, so the rule and any `min:` utility share one value. New layouts are fluid from 1024px with no phone variants (CLAUDE.md "Desktop-only").

## 7. Known gaps

- **Unlisted routes default to depth 1.** A new detail page that isn't added to `DETAIL_PATTERNS` silently gets the tab swap instead of a slide.
- ~~**Expired Perenual image links** (backlog 104). Perenual's storage URLs are time-limited and we keep them on `Species#image_url`. `SpeciesImage` remembers a failed URL for the session, so coming back to the grid goes straight to the 🌿 fallback instead of flashing a broken image on every visit (`SpeciesImage.tsx:16`, PR #140); the link itself stays dead until 104 lands.~~ Fixed in #167: species images are copied into Active Storage.
- **Leftover spinners** in `Timeline.tsx:105` and `Photos.tsx:154` are the "load more" indicators, kept on purpose (PR #130).
- ~~**The sidebar's collapse and expand snap.** The aside's width swaps classes with no transition; the shared motion standard (TICKET-109) is where that gets decided.~~ Fixed in TICKET-109: the width animates over the `large` token, each body keeps a fixed width under the aside's clip so nothing reflows, and reduced motion snaps it (`Sidebar.tsx:63`).
