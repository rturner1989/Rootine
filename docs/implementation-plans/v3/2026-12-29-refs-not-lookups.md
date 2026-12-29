# Elements Through Refs, Not Page Lookups: Implementation Plan

> **For agentic workers:** built inline with superpowers:executing-plans, manual flow. After Rob approves this plan: Tasks 1 to 4 straight through, the browser check, then **stop and show Rob** how focus behaves. Tests (Task 5) and the rest of the gate only after his OK. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No component or hook finds an element by searching the page. The Simple view, the search field, search everything, the achievement splash and Dialog reach elements through refs or one helper, and a lint rule fails the build on a new lookup.

**Architecture:** The Simple view keeps three maps of elements, filled by callback refs as the house's labels are (`House.tsx:54` `keep()`): its own room wrappers, each room's heading, each tile's menu button. A room owns its heading's ref and hands it to its tiles. The two page-level questions that have no owner in the tree ("focus the page's main area") move into `utils/focus.ts`, the one file besides `main.tsx` and `scene/` the rule lets search the document.

**Tech Stack:** React 19 with the Compiler (callback refs with cleanup, `ref` as a prop), Biome GritQL plugin, Vitest, Playwright. No server change.

**Ticket:** [TICKET-147](../../tickets/v3/TICKET-147.html). **Spec:** none; the ticket is the brief. **Design:** no visual change, so the prototype is not touched.

**Branch:** `ticket-147-refs-not-lookups`, off `main` (00c1d1eb). Its own PR to `main`, not part of the house stack. **Gate:** standard.

## What the search found (main, 29 December 2026)

`git grep` over `client/src` for `document.getElementById`, `querySelector(All)`, `getElementsBy…`, `.closest(` and `parentElement`:

| Site | What it does | Outcome |
|---|---|---|
| `home/SimpleView.tsx:28`, `:34`, `:111` | Room heading by id; its `section` by `closest` | Ref maps (Task 1) |
| `home/SimpleView.tsx:39` | A tile's menu button by selector | Ref map (Task 1) |
| `home/PlantTile.tsx:73` | `closest('section')` then `querySelector('h2')` | The room's heading ref, handed down (Task 1) |
| `form/SearchInput.tsx:28` | Its own input by id | Ref (Task 2) |
| `search/SearchDialog.tsx:54` | Highlighted option by id, to scroll | The list scrolls its own highlighted row (Task 2) |
| `AchievementSplash.tsx:44`, `ui/Dialog.tsx:60` | The page's `<main>`, two different selectors | `focusMain()` in `utils/focus.ts` (Task 3) |
| `ui/Dialog.tsx:48`, `:50` | The button of the menu focus sits in | **Stays**, `biome-ignore` with its reason. Not dead: ⌘K over an open menu reaches it (`home.spec.ts:216`) |
| `layouts/AppLayout.tsx:175` | Is any dialog open | **Stays**, `biome-ignore` with its reason |
| `main.tsx:6` | `#root` | Allowed by the rule |
| `ui/Tooltip.tsx:72`, `:106`, `:119` | `anchorRef.current.parentElement` | **Stays.** One step to the element it was dropped into is Tooltip's contract (`Tooltip.tsx:8`); the rule's text will say so |
| `house/RoomLabel.tsx:69` | `row.parentElement`, the component's own root | Inside its own element; fine as it is |
| `scene/` | No lookups at all | Exemption kept: it is not React and owns its canvas |

## Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| Whose refs | SimpleView holds `roomElements` (the `motion.div` it draws round each room), `roomHeadings` and `plantMenus`. Room owns `headingRef` and reports the heading up | A leaving room is still fading inside SimpleView's own wrapper, so "was focus in it" needs no trip into Room |
| The key for a tile's menu | `` `${plant.space_id}:${plant.id}` `` | A moved plant's old tile can still be fading in its old room while the new one mounts; one key per plant would let the old tile's cleanup delete the new entry |
| How a tile reaches its room's heading | `roomHeadingRef: RefObject<HTMLHeadingElement \| null>` from Room | Read in the tile's layout cleanup; a ref object is stable, where a callback would need an Effect Event called after unmount |
| How a menu's button gets out | `Menu.Trigger` gains `onElement?: (element: HTMLButtonElement \| null) => void`, called from the same callback ref that fills Menu's own `triggerRef` | The name RoomLabel already uses (`onElement`, `onAddPlantElement`) |
| `keep()` | Moves from `House.tsx:54` to `utils/keepElement.ts`, generic over the key; House uses it too | Second use (CLAUDE.md "Extract as you go") |
| SearchInput's ref | `const fieldRef = inputRef ?? ownRef` | It already takes an optional `inputRef`; no ref merging needed |
| Search everything's scroll | `Results` holds a ref on the highlighted row and scrolls it into view in an effect on `highlightedId` | The id only changes on an arrow key, so it scrolls exactly when it does today |
| The two justified sites | `biome-ignore` at the site, as the ticket says, not moved into `utils/focus.ts` | The reason sits beside the code that needs it |
| `data-plant-id` on a tile | Removed | Only the old selector read it |

**Settled with Rob, 29 December 2026:** the lint rule also fails on every `.closest(`. A tool cannot tell climbing out of a component from climbing inside it, so a climb that stays inside takes a `biome-ignore` with that reason. One is left after the cleanup, `Dialog.tsx:48`.

## Global Constraints

- Focus, scroll and the moved-plant hand-off behave exactly as today. No visual change.
- Render reads no ref: maps are read in effects and handlers only.
- `roomHeadingId` and `PAGE_HEADING_ID` stay (`aria-labelledby`, the skip link).
- No hand-written `useCallback`; a callback ref's identity is the Compiler's job.
- No new test before Rob has confirmed the behaviour. The existing suite is run during the build as a safety net.

## Review Focus

- A plant moved out of a room it leaves empty: focus lands on its menu in the new room, not the fading old tile.
- The last plant of a room deleted from its focused tile: focus reaches that room's heading.
- A room archived with focus inside it, still fading: focus goes to the page heading; a click elsewhere first is left alone.
- Clearing the field keeps focus in it, with an outer `inputRef` (search everything) and without (Find a plant).
- ⌘K over an open tile menu, then Escape: focus returns to the menu's button.

## File Structure

| File | Job |
|---|---|
| `src/utils/keepElement.ts` (create) | `keepElement(map, key, element)`: set on mount, delete on unmount |
| `src/components/home/SimpleView.tsx` | The three maps; `goToRoom`, the removed-room check and the moved-plant effect read them |
| `src/components/home/Room.tsx` | Owns `headingRef`; reports it; hands it and the menu callback to tiles |
| `src/components/home/PlantTile.tsx` | Reports its menu button; focuses `roomHeadingRef` when deleted |
| `src/components/ui/Menu.tsx` | `Menu.Trigger` `onElement` |
| `src/components/House.tsx` | Uses `keepElement` |
| `src/components/form/SearchInput.tsx`, `search/Results.tsx`, `search/SearchDialog.tsx` | Own refs |
| `src/utils/focus.ts`, `ui/Dialog.tsx`, `AchievementSplash.tsx`, `layouts/AppLayout.tsx` | `focusMain()`; the two kept sites get their reasons |
| `biome-plugins/no-document-lookup.grit`, `biome.json` | The rule |
| `CLAUDE.md`, `README.md`, `docs/tickets/v3/TICKET-147.html` | Rule, tooling row, count, "Where this fits" |

## Tasks

### Task 1: The Simple view

**Interfaces, produced:**

```ts
// utils/keepElement.ts
keepElement<Key>(elements: Map<Key, HTMLElement>, key: Key, element: HTMLElement | null): void
// ui/Menu.tsx
MenuTriggerProps.onElement?: (element: HTMLButtonElement | null) => void
// home/Room.tsx
RoomProps.onHeadingElement: (spaceId: number, element: HTMLElement | null) => void
RoomProps.onPlantMenuElement: (plant: Plant, element: HTMLElement | null) => void
// home/PlantTile.tsx
PlantTileProps.onMenuElement: (plant: Plant, element: HTMLElement | null) => void
PlantTileProps.roomHeadingRef: RefObject<HTMLHeadingElement | null>
```

- [ ] `keepElement`, and House's four `keep…` functions call it.
- [ ] SimpleView: the maps, `goToRoom(spaceId)` inside the component, `isFocusLostOrIn(roomElements.get(id) ?? null)`, the moved-plant effect reading `plantMenus` and `roomHeadings`. The three module functions at `:27` to `:40` go.
- [ ] Room and PlantTile as above; `data-plant-id` goes.

**Check:** `npm run typecheck`; `npx vitest run tests/pages/Home.test.tsx tests/components/House.test.tsx tests/components/ui/Menu.test.tsx` still green.

### Task 2: Search

- [ ] SearchInput's own ref; `Results` scrolls its highlighted row; `SearchDialog.highlight` loses the lookup.

**Check:** `npx vitest run tests/components/form/SearchInput.test.tsx tests/components/search`.

### Task 3: The page's main area

**Interfaces, produced:** `focusMain(): void` in `utils/focus.ts` (`document.querySelector('main')?.focus()`; every layout has one `<main>`).

- [ ] Dialog's `returnFocus` and the splash's cleanup call it. `Dialog.tsx:48`–`:50` and `AppLayout.tsx:175` keep their lookups under a `biome-ignore lint/plugin:` with the reason.

**Check:** `npx vitest run tests/components/ui/Dialog.test.tsx tests/components/AchievementSplash.test.tsx tests/utils/focus.test.ts`.

### Task 4: The rule

- [ ] `no-document-lookup.grit`: a `JsStaticMemberExpression` ending `document.getElementById | querySelector | querySelectorAll | getElementsBy…`, or ending `.closest`, in files matching `.*/src/.*` but not `src/main.tsx`, `src/utils/focus.ts`, `src/scene/`. Registered in `biome.json`.
- [ ] Prove it: a temporary `src/components/Lookup.tsx` with `document.getElementById('x')` fails `npx @biomejs/biome check`, and `someRef.current.querySelector('a')` in it passes; delete the file.
- [ ] `git grep "document\.\(getElementById\|querySelector\)" client/src` lists only `main.tsx`, `utils/focus.ts`, `Dialog.tsx:50`, `AppLayout.tsx:175`.

**Then, in Chrome (throwaway account, its own tab):** each Review Focus line and each (UI) criterion in the ticket, by keyboard and by mouse. **Stop: show Rob.**

### Task 5: Tests (after Rob's OK)

- [ ] `tests/utils/keepElement.test.ts`: set, replace, delete.
- [ ] `tests/components/ui/Menu.test.tsx`: `onElement` is given the button, then `null` on unmount; the menu still opens and returns focus.
- [ ] `tests/utils/focus.test.ts`: `focusMain` focuses `<main>`, and does nothing without one.
- [ ] `tests/components/form/SearchInput.test.tsx`: clearing keeps focus, with and without `inputRef`.
- [ ] `tests/components/search/SearchDialog.test.tsx`: an arrow key calls `scrollIntoView` on the highlighted row only.
- [ ] `tests/pages/Home.test.tsx`: the Review Focus lines not already pinned at `:684`, `:716`, `:877`, `:907`, `:924`, `:934`, `:949` (the emptied room on a move; the last plant deleted).
- [ ] `tests/components/AchievementSplash.test.tsx`: dismissing focuses main.

### Task 6: Docs, gate, PR

- [ ] `CLAUDE.md`: the rule under "Components" (the ticket's wording, plus Tooltip's one step to its parent as the named exception) and an "Enforced by tooling" row. `README.md`: nineteen GritQL plugins. The ticket: "Where this fits" (built before 138, off `main`) and the link to this plan. `/sync-tech-design-doc` on the shell and Simple view doc; grep `docs/` for the removed names.
- [ ] Gate: tests and typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices`, the reuse check, `/browser-check`, `./scripts/lint.sh` last, commits, `/code-review high` and narrow follow-ups, PR (`## Screenshots`: none, no visual change).

**Commits:** this plan and the ticket; the Simple view on refs (with `keepElement` and `Menu.Trigger`); search; `focusMain`; the rule with `CLAUDE.md` and README; tests with the change each covers.

## Risks

- **A map read before it is filled.** Refs attach in the commit, before any effect, and every read is in an effect or handler. The moved-plant effect is the one to watch in Chrome.
- **StrictMode** attaches, detaches and re-attaches each callback ref; `keepElement` ends with the element set either way.
- **TICKET-148 edits the same three Simple view files.** It is built after this merges, so it starts from these props; the two new ones pass through Room once, inside its rule.

## Changed during the build

- **Three exceptions, not two.** With `.closest(` in the rule, `Dialog.tsx` carries two (`:50` and `:53`, both finding the button of the menu focus sits in) beside the one in `AppLayout.tsx`.
- **`goToRoom` became `goTo(heading)`,** a function outside the component that is given the element, so the effects that call it depend on nothing the component makes.
- **Fewer new tests.** The room the plant leaves empty was already pinned in `Home.test.tsx` ("the only one in its room"), and the splash's focus on closing in `AchievementSplash.test.tsx`. Added: the last plant deleted, the field with its parent's ref, `Menu.Trigger`'s `onElement`, the scrolled row, `focusMain` and `keepElement`.
