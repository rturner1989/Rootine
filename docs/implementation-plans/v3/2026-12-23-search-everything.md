# Search Everything Implementation Plan

> **For agentic workers:** built inline, task by task, with superpowers:executing-plans: Task 3 needs the names Tasks 1 and 2 produce, and Task 4 mounts it. Subagents review. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One search, opened from the top bar or with ⌘K on any page, that finds plants, rooms, saved species, pages and two actions.

**Architecture:** One dialog, mounted once in the layout, with its open state in a context as Add a plant has. Plants and rooms are filtered in the browser from the lists the pages already load; species are asked for from the server, saved ones only. Results become one flat list of rows with a group each, so the arrow keys, the highlight and Enter work on a single array.

**Tech Stack:** React 19, React Router 7, TanStack Query, Tailwind v4, Vitest, Playwright. No server change: TICKET-123 built `scope=local`.

**Ticket:** [TICKET-125](../../tickets/v3/TICKET-125.html). **Spec:** [v3 shell and the Simple view](../../tech-design-docs/v3/2026-12-23-shell-and-simple-view.md) §6.3, §8.4, §8.8 step 3, §9.1, §11 step 3. **Design:** the private v3 prototype (link held locally): the search button in the bar and the dialog it opens.

**Branch:** `ticket-125-search`, off `ticket-124-shell`.

## Global Constraints

- The search never calls the plant database. Every species request it makes carries `scope=local`.
- It lists only what exists: no entry for a screen that is not built.
- No prefetching of results. No picture on a row, no emoji: a glyph in a mint disc.
- No new cache invalidation. Query keys come from the registry; the species discriminator stays at index 1.
- Dialog conventions: plain bold title, the dialog's own close button, no footer.
- Colours, shadows and timings from tokens; no hand-written memoisation.
- In each task the code comes first, then its tests. Commits come after the full gate, one per logical change.
- Test command, from `client/`: `npx vitest run <paths>`. Expected every time: all pass.
- Reused, not rebuilt: `ui/Dialog`, `search/SearchInput`, `useDebouncedValue`, `usePlants`, `useSpaces`, `useAddPlant`, `Skeleton.Rows`, `isSearchQuery` (`hooks/useSpecies.ts:8`), `formatSpaceName`, `Action`'s `flat` look.

## Review Focus

Inputs the spec does not spell out, each pinned by a test in the task named.

- Species rows arriving while a row is highlighted: the highlight stays on that row, not on its position (Task 3).
- ⌘K pressed while typing in a page's own field: the search opens, and Escape puts the caret back in that field (Task 3).
- ⌘K pressed twice, or held down: one dialog, still open (Task 4).
- A query with `%`, `&` or a trailing space: sent encoded and trimmed, and "Search all species" carries the same text (Tasks 2 and 3).
- A plant whose nickname is also a species we hold: one row in each group, each going to its own page (Task 3).

## File Structure

**Create:**
- `client/src/components/search/SearchDialog.tsx`: the dialog, the field, the keyboard
- `client/src/components/search/Results.tsx`: the listbox, its groups, a row, a group's loading and failed states
- `client/src/components/search/SearchButton.tsx`: the bar's button
- `client/src/components/search/entries.ts`: the pages and actions search offers
- `client/src/hooks/useSearchGroups.ts`: a query in, the groups and their rows out
- `client/src/utils/careOrder.ts`: which plant needs care most
- `client/src/context/SearchDialogContext.tsx`, `client/src/hooks/useSearchDialog.ts`: open and close
- `client/src/context/AddSpaceContext.tsx`, `client/src/hooks/useAddSpace.ts`: open and close, as Add a plant has
- Their tests under `client/tests/`, and `client/tests/pages/search.spec.ts`

**Modify:**
- `hooks/useSpecies.ts`, `api/queryKeys.ts`: the saved-species search
- `search/SearchInput.tsx`: passes extra attributes to its input
- `spaces/AddSpaceDialog.tsx`, `pages/House.tsx`: the dialog opens from its context and saves the space itself
- `layouts/AppLayout.tsx`, `App.tsx`, `components/TopBar.tsx`: mount and open
- `client/tests/helpers/test.ts`: the species stub lets `scope=local` through to the API

---

### Task 1: Add a space, from anywhere

**Files:**
- Create: `context/AddSpaceContext.tsx`, `hooks/useAddSpace.ts`
- Modify: `components/spaces/AddSpaceDialog.tsx`, `pages/House.tsx`, `layouts/AppLayout.tsx`, `App.tsx`
- Test: `tests/components/spaces/AddSpaceDialog.test.tsx`, `tests/pages/House.test.tsx`

**Interfaces:**
- Produces: `useAddSpace(): { isOpen: boolean; openKey: number; open: () => void; close: () => void }`. `<AddSpaceDialog />` takes no props.

- [ ] The context mirrors `AddPlantContext`. `openKey` goes up on each open; the layout keys the dialog on it, so its form starts empty as it does on House today (`House.tsx`, `addState.key`).
- [ ] The dialog creates the space with `useCreateSpace` and reads the taken names from `useSpaces`. Its look, steps and hand-off to Add a plant do not change.
- [ ] House calls `useAddSpace().open` from both views and loses its own state and handler.
- [ ] Write the tests below, then run the two files.

**Tests:** opened from a page other than House, it creates a space; a name already used is refused; opened a second time, it is empty; House's tile still opens it.

---

### Task 2: What search looks through

**Files:**
- Create: `utils/careOrder.ts`, `components/search/entries.ts`, `hooks/useSearchGroups.ts`
- Modify: `hooks/useSpecies.ts`, `api/queryKeys.ts`
- Test: `tests/utils/careOrder.test.ts`, `tests/hooks/useSearchGroups.test.tsx`, `tests/hooks/useSpecies.test.tsx`, `tests/api/queryKeys.test.ts`

**Interfaces:**
- Produces: `byCareNeeded(a: Plant, b: Plant): number`, a sort order TICKET-126 reuses for its tiles.
- Produces: `queryKeys.species.local(query)` → `['species', 'local', query]`; `useLocalSpeciesSearch(query: string)`, idle below two letters.
- Produces: `useSearchGroups(query: string): SearchGroup[]`, where `SearchGroup = { label: string; status: 'ready' | 'loading' | 'failed'; retry?: () => void; results: SearchResult[] }` and `SearchResult = { id: string; title: string; detail: string; icon: IconDefinition; choose: () => void }`. Empty ready groups are left out.

- [ ] `byCareNeeded` counts only kinds in `care_due`, so a watering held for rain counts as nothing due. Overdue first, most days late at the top (the later of the two kinds); then due today; then the rest. Ties go by nickname.
- [ ] Plants: with no query the first three by that order; with one, up to six whose nickname or species name holds the text, case ignored, from the first letter. Rooms: only with a query, by name, from the active list, so an archived room never shows.
- [ ] Species: from two letters. The typed text decides whether the group shows; the text after a 300ms pause is what is asked for, and the group is `loading` in between. Its last row is always "Search all species for “…”", to `/encyclopedia?q=…`.
- [ ] `entries.ts` holds the pages (Home, Journal, Find a plant, Me) and the actions (Add a plant, Add a space). The menu reads the names and addresses it shares from the same place.
- [ ] "Add a plant" is left out only when the room list has loaded and is empty.
- [ ] Write the tests below, then run the files.

**Tests:** the order, over a table of plants (two days late, one day late on feed only, due today, held for rain, nothing due, two equal); one letter sends no species request; typing "monstera" quickly sends one, with `scope=local`; a query with `&` is encoded; an archived room is not listed; a failed plant list marks Plants failed and leaves Go to ready; Add a plant over no rooms, one room, loading and failed.

---

### Task 3: The dialog and its keyboard

**Files:**
- Create: `components/search/SearchDialog.tsx`, `components/search/Results.tsx`, `context/SearchDialogContext.tsx`, `hooks/useSearchDialog.ts`
- Modify: `components/search/SearchInput.tsx`
- Test: `tests/components/search/SearchDialog.test.tsx`

**Interfaces:**
- Consumes: `useSearchGroups`.
- Produces: `useSearchDialog(): { isOpen: boolean; open: () => void; close: () => void }`; `<SearchDialog />`, no props.

- [ ] Title "Search everything"; field "Plants, rooms, species, actions…"; results between 260px and half the window high, scrolling on their own. A row: a 28px mint disc with its glyph, the title at 13px bold, the detail at 11px. Values from the prototype's source.
- [ ] The field is a `combobox` controlling a `listbox`; groups are `role="group"` named by their eyebrow; rows are `role="option"`. The highlight is state holding a result's `id`, announced through `aria-activedescendant` and scrolled into view. A polite status says how many results there are.
- [ ] Down and Up move across groups and stop at the ends. Enter chooses the highlighted row. Changing the text clears the highlight.
- [ ] Choosing closes the dialog, then goes. Escape closes. Focus returns to where it was, a text field included: `Dialog` skips text fields to keep a phone keyboard shut, which a desktop-only app does not need, so that exception is removed from `Dialog`.
- [ ] The field takes focus from an effect in `SearchDialog`: `Dialog` focuses its own card first.
- [ ] A loading group shows `Skeleton.Rows`; a failed one a line and "Try again". Nothing at all: "Nothing matches “…”."
- [ ] Write the tests below, then run the file and `tests/components/ui/Dialog.test.tsx`.

**Tests:** no query shows three plants, four pages, two actions and no other group; Down, Down, Enter chooses the second row; the highlight stays on its row when species arrive; Escape returns focus to the button, and to a text field; the field's role and `aria-activedescendant`; each kind of row goes where the ticket's table says; the failed and nothing-matches states.

---

### Task 4: The button, ⌘K and the layout

**Files:**
- Create: `components/search/SearchButton.tsx`
- Modify: `components/TopBar.tsx`, `layouts/AppLayout.tsx`, `App.tsx`
- Test: `tests/components/TopBar.test.tsx`, `tests/layouts/AppLayout.test.tsx`

- [ ] The button fills the bar's middle column in the `flat` look: a magnifier, "Search plants, rooms, species…" cut off with an ellipsis when narrow, and the shortcut. It reads ⌘K on a Mac and Ctrl K elsewhere, and carries `aria-keyshortcuts`.
- [ ] One `keydown` listener in the layout opens the search on ⌘K or Ctrl+K, unless an element with `aria-modal="true"` is on the page. It stops the browser's own ⌘K.
- [ ] Write the tests below, then run the two files.

**Tests:** the button opens the search; ⌘K and Ctrl+K open it; neither does while another dialog is open; pressing it twice leaves one; the listener goes with the layout.

---

### Task 5: Browser tests, docs, gate and PR

- [ ] `search.spec.ts`: open with ⌘K, type a nickname, Down, Enter, land on the plant; type a species, choose "Search all species", land on Find a plant with it searched; Add a space from the journal. The stub answers only searches without `scope=local`; the rest reach the API, which holds saved species only. `overflow.spec.ts` measures the bar with the button at 1024px.
- [ ] `./scripts/run_tests.sh client` and `npm run typecheck`, then `/comment-audit`, `/accessibility` (the combobox) and `/react-best-practices`. Rails review: not applicable, no server change.
- [ ] `/browser-check` in Chrome: every *(UI)* criterion in the ticket, by mouse and by keyboard.
- [ ] Docs: `CLAUDE.md` Adding a page gains a sixth step, "add it to search's Go to list"; the Species doc gains the local search and its key; the v2 search doc's note names what replaced it. Prototype: its "Spaces" group is renamed "Rooms", and its "Planned" tag and unbuilt entries are noted as later steps; before and after shown to Rob.
- [ ] `./scripts/lint.sh` last, then the commits: Add a space from anywhere; the saved-species search; the search dialog; the bar's button; docs.
- [ ] `/code-review high` and the reuse check by name. Then merge the layer below, re-run the checks, push, and open the PR on `ticket-124-shell` with pictures: the bar, the dialog empty, the dialog with a query.

## Self-Review

- **Spec coverage:** §6.3 is Tasks 2 to 4, §8.4 Task 2, §11 step 3 Tasks 1, 2 and 5. Every acceptance criterion in the ticket has a test or a browser check.
- **Where the prototype and the ticket differ:** the prototype calls the group "Spaces" and lists "Rooms", "Write a journal entry", "Ask Plant Doctor" and "Show me around". The approved ticket and design doc say "Rooms" and leave the rest to the steps that build those screens.
- **A change outside this feature:** `Dialog` returns focus to text fields for every dialog. Its tests cover both.

## Decided

- **Enter with nothing highlighted** (Rob, 23 December): once something is typed, Enter opens the top result; with an empty field it does nothing.

## Changes of route while building

- **A failed group's "Try again" is a row, not a button.** A listbox may hold only groups and options, and as a row the arrow keys reach it. Choosing it leaves the search open, and it isn't counted as a result.
- **The shortcut is ⌘K on a Mac and Ctrl K elsewhere, not both everywhere.** Ctrl K on a Mac deletes to the end of the line in a text field. The ticket says "Ctrl+K off the Mac".
- **One hook holds "open" for both new dialogs:** `hooks/useDialogState.ts`. The two contexts would otherwise have been copies.
- **Room rows use a glyph per room type** (`getSpaceGlyph`), as the prototype does. Plants share one glyph until their shapes are drawn.
- **Test records** the three new test files share are in `tests/helpers/records.ts`.
- **Every dialog's height is animated, in `Dialog` itself** (Rob, 23 December: shared, not built per dialog). `ui/AnimatedHeight` and `hooks/useHeightObserver.ts` are new; `WizardTransition` measures with the same hook. Rows and group labels fade in.
- **"Search all species" is the last row, under Actions** (Rob, 23 December), not the end of the Species group. Above Go to and Actions, it was what Down and Enter opened for "add a space". Enter with nothing highlighted takes the top row, and pressed before the top group has loaded it waits for it.
- **The results can take 70% of the window's height, not half** (Rob saw it, 23 December). At half, the opening view stopped just under the "Actions" label, so the two actions looked missing. The end of the list also fades, so a cut-off list shows there is more.
- **Two files moved:** the entries list is `utils/searchEntries.ts`, because a hook and the main menu read it too, and `SearchInput` is in `components/form/`, because search and Find a plant share it.
- **Fixes the pre-review found outside the search dialog:** a menu closes when focus leaves it; the focus trap ignores controls with `tabindex="-1"`; House's scroll to one room is no longer undone by the layout; search and Add a space close when the page changes or the session ends; adding a space refreshes the species grouped by space.
