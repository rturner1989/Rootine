# Top Bar and Menu Implementation Plan

> **For agentic workers:** built inline, task by task, with superpowers:executing-plans, not by the default subagents: tasks 2 to 4 all edit the layout and remove what the one before stopped using, so they cannot run side by side. Subagents review. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Every signed-in page gets one bar across the top in place of the sidebar, and Find a plant gets a search field of its own.

**Architecture:** The layout becomes a column: bar, then the page. The bar is built from primitives we have; `Menu` learns links and `Action` learns one flat look. The sidebar, the Organiser and the shared search context are deleted with everything only they used. Find a plant's query moves to the address.

**Tech Stack:** React 19, React Router 7, TanStack Query, Tailwind v4, Vitest, Playwright.

**Ticket:** [TICKET-124](../../tickets/v3/TICKET-124.html). **Spec:** [v3 shell and the Simple view](../../tech-design-docs/v3/2026-12-23-shell-and-simple-view.md) §6.1, §6.2, §6.4, §6.13, §8.8 step 2, §8.9, §8.10, §11 step 2. **Design:** the private v3 prototype, top bar and menu.

**Branch:** `ticket-124-shell`, off `ticket-123-home-server`.

## Global Constraints

- The prototype decides what a person sees. Values below are read from its source.
- No page inside the frame is rebuilt. No search button, ⌘K, weather pill or view switch yet (TICKET-125 to 127).
- No emoji in the bar or menu. Nothing moves on hover. Glyphs on the `w-2.5 / 3 / 4 / 5` scale.
- Colours, shadows and timings from tokens; no hand-written memoisation; no `sm:` / `md:` / `lg:`.
- Existing dialogs and buttons look exactly as they do now.
- In each task the code comes first, then its tests. Commits come after the full gate, one per logical change.
- Test command, from `client/`: `npx vitest run <paths>`. Expected every time: all pass.
- Reused, not rebuilt: `Menu` and its keyboard handling (`ui/Menu.tsx`), `NotificationsTrigger` at `size="lg"`, `Logo` at `size="sm"`, `SearchInput` (`search/SearchInput.tsx`), `useSignOut`, `useDebouncedValue`.

## Review Focus

Inputs the spec does not spell out, each pinned by a test in the task named.

- Fast typing in Find a plant: no letter is lost and the caret stays put (Task 3).
- Choosing Find a plant from the menu while `?q=fern` is open: the field empties with the address (Task 3).
- Back from a species page: the search is still there (Task 3).
- Applying a filter or switching view keeps the rest of the address (Task 3).
- A species page is inside Find a plant, a plant page is inside no menu item (Task 2).

## File Structure

**Create:**
- `client/src/components/TopBar.tsx`: the bar, its three columns
- `client/src/components/topBar/MainMenu.tsx`: the menu and its list of pages
- `client/tests/components/TopBar.test.tsx`, `client/tests/components/topBar/MainMenu.test.tsx`

**Modify:**
- `ui/Menu.tsx`: items that are links, the current item, the trigger's look
- `ui/Action.tsx`: a `flat` variant
- `layouts/AppLayout.tsx`: the bar in place of the sidebar
- `pages/encyclopedia/Encyclopedia.tsx`: its own search field, `?q=`
- `pages/House.tsx`, `spaces/RoomsView.tsx`, `spaces/ListView.tsx`: no filter by text
- `NotificationsDrawer.tsx`: pending, not loading
- `App.tsx`: two providers fewer

**Delete:** `Sidebar.tsx`, `OrganiserDrawer.tsx`, `organiser/`, `spaces/QueryChip.tsx`, `context/OrganiserContext.tsx`, `context/SearchContext.tsx`, `hooks/useOrganiserContext.ts`, `useSearch.ts`, `useRegisterSearchScope.ts`, and their tests. Before each deletion, grep for other readers; Today's own weather and streak cards stay until TICKET-126.

---

### Task 1: Menu links and the flat button

**Files:**
- Modify: `client/src/components/ui/Menu.tsx`, `client/src/components/ui/Action.tsx`
- Test: `client/tests/components/ui/Menu.test.tsx`, `client/tests/components/ui/Action.test.tsx`

**Interfaces:**
- Produces: `Menu.Item` accepts `to` (a link) or `onClick` (a button), never both, and `current`; `Menu.Trigger` accepts `scheme` and `size`, defaulting to today's; `<Action variant="flat">`.

- [ ] `Menu.Item` renders `Action` with `variant="unstyled"`, `role="menuitem"` and the same classes for both forms. Its props are a union, as `Action`'s are. `current` sets `aria-current="page"` and `font-extrabold`.
- [ ] `Menu.Trigger` passes `scheme` and `size` to `ActionIcon`. Every existing menu keeps `neutral` and `sm`.
- [ ] `flat`: 36px high, 16px side padding, full radius, 13px extrabold ink, paper at 82% with the primary blur, a 1px inset `paper-edge` hairline; on hover the hairline gives way to `shadow-warm-sm`. Pressed (`aria-current="page"`): mint with a 2px inset emerald edge, hover included. Decorative CSS goes in a `globals.css` `@utility`.
- [ ] Write the tests below, then run `tests/components/ui/Menu.test.tsx tests/components/ui/Action.test.tsx`.

**Tests:** a link item is a menuitem with its address, and choosing it closes the menu; the arrow keys pass through links and buttons in order; `current` is announced and only on that item; an item without `to` is still a button; the other variants' classes are unchanged.

---

### Task 2: The bar, the menu and the layout

**Files:**
- Create: `client/src/components/TopBar.tsx`, `client/src/components/topBar/MainMenu.tsx`
- Modify: `client/src/layouts/AppLayout.tsx`
- Delete: `client/src/components/Sidebar.tsx`
- Test: the two new test files, `client/tests/layouts/AppLayout.test.tsx`

**Interfaces:**
- Consumes: Task 1's `Menu.Item`, `Menu.Trigger` and `flat`.
- Produces: `<TopBar />`, no props. Its middle column is empty; TICKET-125 fills it.

- [ ] `TopBar` is a `<header>` holding a three-column grid, `minmax(max-content,1fr) minmax(120px,380px) minmax(max-content,1fr)`, 14px gaps, 12px above and below, its sides lined up with the 1600px page column plus 24px.
- [ ] Left: `MainMenu`, then `Logo` to `/`. Right, in `<nav aria-label="Primary">`: Journal, a `flat` link with an emerald pen glyph and the current-page mark on `/journal`; then `NotificationsTrigger size="lg"`.
- [ ] `MainMenu`: `faBars`, `scheme="paper"`, `size="md"`, label "Menu", 230px panel under the button, no icons on its items. Home `/`, House `/house`, Find a plant `/encyclopedia`, Me `/me`, a divider, Log out (`danger`, `useSignOut`). Home is current only on `/`; the others on their address and anything under it.
- [ ] `AppLayout`: `flex-col`; skip link, `TopBar`, `ProgressBar`, main. `#main-content`, focus on route change, scroll reset, first-run fade and toast, listeners and dialogs stay. The `sidebar:collapsed` state goes, and its stored value is left alone.
- [ ] Error text here says "Back to Home".
- [ ] Write the tests below, then run the three files.

**Tests:** the menu lists the five items in order; one item is current on `/`, `/house`, `/encyclopedia`, `/encyclopedia/species/3` and `/me`, none on `/plants/1`; Log out signs out through `useSignOut`; Journal is current only on `/journal`; the bell shows its count; the skip link is the first focusable element and lands on main; the first run fades in and shows one toast.

---

### Task 3: Find a plant's own search

**Files:**
- Modify: `client/src/pages/encyclopedia/Encyclopedia.tsx`, `client/src/components/encyclopedia/SpeciesSearchResults.tsx` (comments only)
- Test: `client/tests/pages/encyclopedia/Encyclopedia.test.tsx`

**Interfaces:**
- Produces: `/encyclopedia?q=fern` opens that search. TICKET-125 links to it.

- [ ] A `SearchInput` under the page header, 380px at most, "Search all species…". What is typed is held in state, so the field answers at once: React Router applies address changes as a transition, and a field bound straight to the address drops letters.
- [ ] After 300ms without typing the query is written to `q`, replacing the history entry; an empty one removes `q`. The rest of the address is kept.
- [ ] When `q` changes for any other reason (a link, Back) the field takes it. Set during render, not in an effect.
- [ ] Results keep their 300ms wait before calling the server, so typing spends no more of the plant database's quota than now.
- [ ] Write the tests below, then run the file.

**Tests:** opening `?q=fern` shows the field filled and its results; typing writes `q` once after the pause, not per letter; clearing removes `q` and brings the grid back; `view` and filters survive a search; following a link to `/encyclopedia` empties the field; one letter does not search.

---

### Task 4: Remove the Organiser and the shared search

**Files:**
- Modify: `client/src/App.tsx`, `client/src/layouts/AppLayout.tsx`, `client/src/pages/House.tsx`, `client/src/components/spaces/RoomsView.tsx`, `ListView.tsx`, `client/src/components/NotificationsDrawer.tsx`
- Delete: the rest of the list in File Structure
- Test: `client/tests/pages/House.test.tsx`, `client/tests/components/NotificationsDrawer.test.tsx`

- [ ] House lists every room and plant. Its chip for one room (`?space_id=`) stays.
- [ ] `NotificationsDrawer` shows its skeleton on `isPending`.
- [ ] Remove both providers, then the deleted files. `grep -rnE "Sidebar|Organiser|SearchContext|useSearch\b|useRegisterSearchScope" client/src` finds nothing but comments that then need rewording.
- [ ] Write the tests below, then run the two files and `npm run typecheck`.

**Tests:** House shows every room with no search field, in both views; the drawer shows its skeleton while offline on a first load, and its empty state only once an empty list has arrived.

---

### Task 5: Browser tests, docs, gate and PR

- [ ] Playwright: rewrite `nav.spec.ts` (every page from the bar and menu, by mouse and by keyboard; ⌘K does nothing yet); point `encyclopedia`, `house`, `app` and `first-run-reveal` at the new controls; delete `organiser.spec.ts`; `overflow.spec.ts` also measures the bar at 1024 and 1440. Run the changed specs side by side. Expected: all pass.
- [ ] `./scripts/run_tests.sh client` and `npm run typecheck`, then `/comment-audit`, `/accessibility` and `/react-best-practices`. Rails review: not applicable, no server change.
- [ ] `/browser-check` in Chrome: the bar on every route, the menu by keyboard, Log out then Back, Find a plant's search and reload, a dialog's buttons unchanged.
- [ ] Docs: the v2 app shell, Organiser and search docs marked as replaced; notifications synced. `CLAUDE.md`: Desktop-only and the `desktop:` comment in `globals.css`, Adding a page, Memoisation's search examples, Motion, Components, Cards, Icon source. README's shipped list.
- [ ] `./scripts/lint.sh` last, then the commits: menu and button; bar and layout; Find a plant; removals; docs.
- [ ] `/code-review high` and the reuse check by name. Then merge the layer below, re-run the checks, push, and open the PR on `ticket-123-home-server` with before and after pictures: Today, House, Find a plant searched, the open menu.

## Self-Review

- **Spec coverage:** §6.1 and §6.2 are Tasks 1 and 2, §6.4 Task 4, §6.13 Tasks 2 to 4, §8.10 Task 5. Every acceptance criterion in the ticket has a test or a browser check.
- **Where the prototype changed the ticket:** the ticket gave every bar button a hairline and a hover shadow. In the prototype only Journal has them; the menu and bell are plain cream discs, the look `ActionIcon` already has. So `ActionIcon` does not change, and the ticket and §6.1 now say so.
- **Not drawn in the prototype:** Find a plant's search field. The prototype had the results but no field to reach them, so the field was added to it, under the library's heading.

## Changes of route while building

- **The search text moved into a hook.** `hooks/useSearchQueryParam.ts` holds the typed text, the one 300ms pause and the address. The results no longer wait a second time: mounting at the second letter, they had searched "fe" and then "fern", two calls to the plant database for one search.
- **Back after a log out.** The browser check found the browser bringing the old page back from memory, still signed in. It did so before this ticket too, but the ticket asks for it not to. `AuthContext` now starts such a page's session over.
- **`utils/spaceSearch.ts` is deleted as well,** and `NotificationsTrigger` lost its `size`, which only the sidebar varied.
- **The open menu uses the app's solid menu panel,** shared with every other menu, not the prototype's glass.
