# Space Actions From One Context, and a Prop-Drilling Check: Implementation Plan

> **For agentic workers:** built inline with superpowers:executing-plans, manual flow. After Rob approves this plan: Tasks 1 to 3 straight through, the browser check, then **stop and show Rob**. Tests (Task 4) and the rest of the gate only after his OK. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A room's ⋮ asks a context for Edit, Archive and Delete, so nothing between Home and the menu carries them. The journal's "It didn't rain here" gets the same treatment. A new check in `npm run lint` fails when a prop passes through two components that don't use it.

**Architecture:** `SpaceActionsProvider` takes over what Home owns today: the dialog target, the awaited archive with its toasts, and the two dialogs. `UndoRainProvider` does the same for the journal's confirm. Each serves actions only, through a hook that throws outside its provider. The check parses the client with Babel, works out for each component which props it only hands on, and follows those across files.

**Tech Stack:** React 19 with the Compiler, Babel (`@babel/core`, already used by `check/react-compiler.mjs`), Vitest, Playwright. No server change, no new package.

**Ticket:** [TICKET-148](../../tickets/v3/TICKET-148.html). **Spec:** none; the ticket is the brief. **Design:** no visual change, so the prototype is not touched.

**Branch:** `ticket-148-space-actions-context`, off `main` once TICKET-147 (#250) is in. Its own PR to `main`. **Gate:** standard.

## What the check found (29 December 2026)

A prototype of the check over 234 components (it runs in about a quarter of a second):

| Chain | Outcome |
|---|---|
| Home → House → RoomLabel → SpaceMenu, for edit, archive and delete (3) | `SpaceActionsContext` (Task 1) |
| Home → SimpleView → Room → SpaceMenu, for edit, archive and delete (3) | `SpaceActionsContext` (Task 1) |
| Entries → Timeline → DayGroup → Entry: `onUndoRain` | `UndoRainContext` (Task 2) |
| Entries → CalendarBody → WeekAgenda → Entry: `onUndoRain` | `UndoRainContext` (Task 2) |
| Entries → DayDetailSurface → DayDetail → Entry: `onUndoRain` | `UndoRainContext` (Task 2) |
| The delete dialogs → TypedConfirmInput → TextInput → FormField: `label` | Not drilling: form primitives wrapping each other. Exempt with `components/form/` |

The journal is not a screen the house stack (138, 139) rebuilds, so it is cleaned up here and needs no `carried-forward.md` row. TICKET-147's `onPlantMenuElement` passes through one component (Room), which the rule allows.

## Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| Where the space provider sits | In Home, round its whole body | Home is the only consumer, and the room and plant levels will be inside it. Outside `renderBody()`, so an open dialog survives the body changing |
| Names | `useSpaceActions()` gives `editSpace(space)`, `archiveSpace(space)`, `deleteSpace(space)` | `delete` is a reserved word, and the full names read by themselves at a call site |
| How the archive toast knows the view | `<SpaceActionsProvider listsArchived={!isHouse}>` | It says the fact the toast depends on (are archived spaces on this screen?), not which view it is. It is read when Archive is chosen, as today |
| The journal's action | `UndoRainProvider` inside `Entries`, with `onAsk` closing the day popover first; `useUndoRain()` gives `askToUndoRain(entry)` | The popover and the confirm would fight over Tab (`Entries.tsx:119`). The provider owns the confirm's state |
| A rain row outside the journal | The button becomes its own small component, drawn only for a rain row, and that is what calls the hook | Onboarding's sample journal draws `DayGroup` with no provider (`Step6Journal.tsx:100`); it has no rain rows, so it never reaches the hook |
| Babel, not the TypeScript compiler the ticket names | `@babel/core`'s parser and scope tracking | The installed TypeScript 7 ships no JavaScript API (`ts.createProgram` is undefined). Babel resolves bindings, which is what the check needs |
| What counts as "doesn't use it" | Every reference only hands the value to a component: `prop={value}`, a spread, an object that is only spread, or `(x) => value(x)` with the same arguments | An arrow that adds or changes an argument is doing something with it. The last form is there so wrapping a callback doesn't hide a chain |
| What ends a chain | Being used, reaching an HTML element, or reaching a primitive in `components/ui/` or `components/form/`. `ref`, `key` and `children` are never followed | Handing `label` or `scheme` to a primitive is using it. Counting `ui/` adds seven chains, all of them this |
| A justified exception | `// prop-drilling-ignore <prop>: <reason>` on the line above the component that starts the chain. One without a reason, or that no longer matches a chain, fails | Works as `biome-ignore` does, and can't go stale. None is needed today |

**Settled with Rob, 29 December 2026:** `components/form/` ends a chain as `components/ui/` does, which the ticket doesn't say. Form primitives wrapping each other are not app data being passed down.

## Global Constraints

- The same dialogs, toasts and focus as today, on both views and in the journal. No visual change.
- Archive stays awaited (`mutateAsync`), not `mutate`'s callbacks: those run only for the latest call, so archiving a second room would lose the first one's answer.
- A dialog renders only once something was opened, and takes its record as a required prop.
- Contexts serve actions only, no changing state. No hand-written memoisation.
- Focus after archiving or deleting still follows `useRoomChanges`.
- No new test before Rob has confirmed the behaviour; existing tests get the provider they need as soon as they would throw without it.

## Review Focus

- Archiving two rooms one after the other: each gets its own toast.
- The view switched while an archive is on its way: the toast is worded for the view it was asked from, as today.
- Deleting the last room from the house: the dialog closes and focus reaches the empty Simple view's heading.
- "It didn't rain here" from the day popover: the popover closes, then the confirm opens and holds focus.
- Closing one day's confirm while it is saving, then opening another's: the first answer doesn't close the second.

## File Structure

| File | Job |
|---|---|
| `src/context/SpaceActionsContext.tsx` (create) | The provider: dialog target, archive and its toasts, the two dialogs |
| `src/hooks/useSpaceActions.ts` (create) | Reads the context; throws outside the provider |
| `src/context/UndoRainContext.tsx`, `src/hooks/useUndoRain.ts` (create) | The same for the journal's confirm |
| `src/components/spaces/SpaceMenu.tsx` | Calls the hook; loses its three action props |
| `src/pages/Home.tsx`, `components/House.tsx`, `house/RoomLabel.tsx`, `home/SimpleView.tsx`, `home/Room.tsx` | Lose the three props; Home wraps its body in the provider |
| `src/components/journal/Entries.tsx`, `Timeline.tsx`, `DayGroup.tsx`, `WeekAgenda.tsx`, `Entry.tsx`, `calendar/DayDetail.tsx`, `entries/CalendarBody.tsx`, `entries/DayDetailSurface.tsx` | Lose `onUndoRain`; Entries wraps its content in the provider |
| `scripts/check/prop-drilling.mjs`, `prop-drilling.d.mts` (create) | The check |
| `package.json`, `lefthook.yml` | `lint:prop-drilling` in `lint` and `lint:fix`; a pre-commit job |
| `CLAUDE.md`, `README.md`, the ticket, the shell, house and journal design docs | The rule, its tooling row, the custom checks list |

## Tasks

### Task 1: Space actions

**Interfaces, produced:**

```ts
// context/SpaceActionsContext.tsx
type SpaceActions = { editSpace(space: Space): void; archiveSpace(space: Space): Promise<void>; deleteSpace(space: Space): void }
SpaceActionsProvider({ listsArchived, children }: { listsArchived: boolean; children: ReactNode })
// hooks/useSpaceActions.ts
useSpaceActions(): SpaceActions   // throws 'useSpaceActions must be used inside a <SpaceActionsProvider>'
```

- [ ] Move Home's `spaceDialog`, `archive` and `renderSpaceDialogs` into the provider with their comments; it reads `useSpaces`, `useUpdateSpace`, `useArchiveSpace` and `useToast` itself.
- [ ] `SpaceMenu` calls the hook; the five components lose the props.

**Check:** `git grep "onEditSpace\|onArchiveSpace\|onDeleteSpace" client/src` finds nothing; typecheck; `Home.test.tsx`; `House.test.tsx` with a stand-in provider.

### Task 2: Undoing a rainy day

**Interfaces, produced:**

```ts
// context/UndoRainContext.tsx
UndoRainProvider({ onAsk, children }: { onAsk: () => void; children: ReactNode })
// hooks/useUndoRain.ts
useUndoRain(): { askToUndoRain(entry: RainJournalEntry): void }
```

- [ ] Move `rainDayToUndo`, its open and close, and `UndoRainDayDialog` out of `Entries` into the provider; the row's button becomes `UndoRainButton` in `Entry.tsx`; the six components between lose the prop.

**Check:** `git grep onUndoRain client/src` finds nothing; typecheck; the journal's tests and `Step6Journal`'s.

### Task 3: The check

**Interfaces, produced:** `findPropDrilling(files: { path: string; source: string }[]): { filename: string; line: number; message: string }[]`, so its test can hand it source text.

- [ ] Write it from the prototype: components and their exports (default, named, `Object.assign` compounds, `memo` / `forwardRef`), relative imports, destructured props and rest props.
- [ ] The message names the chain and the way out: `Home → House → RoomLabel → SpaceMenu: onEditSpace passes through House and RoomLabel, which don't use it. Use a context (CLAUDE.md "Prop drilling")`.
- [ ] Wire it into `lint`, `lint:fix` and lefthook.
- [ ] Prove it: it lists the nine chains with Tasks 1 and 2 stashed away in a copy of `main`, and nothing on this branch.

**Then, in Chrome (throwaway account, its own tab):** the three space actions on both views and the Review Focus lines, by mouse and keyboard; the rain undo from List, Week and the Month popover. **Stop: show Rob.**

### Task 4: Tests (after Rob's OK)

- [ ] `tests/context/SpaceActionsContext.test.tsx`: each action opens or does the right thing; both toast wordings; a refusal shows the server's words; two archives, two toasts.
- [ ] `tests/hooks/useSpaceActions.test.tsx`, `useUndoRain.test.tsx`: throw outside the provider, naming it.
- [ ] `tests/components/spaces/SpaceMenu.test.tsx`: each entry calls its action with the space.
- [ ] `tests/context/UndoRainContext.test.tsx`: asking calls `onAsk` first and opens the confirm; a late answer closes only its own.
- [ ] `tests/scripts/check/prop-drilling.test.ts`: a two-component chain fails and is named; renamed, spread, object-spread and same-argument-arrow forms fail; across files; one component passes; a used prop passes; an arrow that adds an argument passes; `ui/` and `form/` end a chain; an ignore needs a reason and a live chain.

### Task 5: Docs, gate, PR

- [ ] `CLAUDE.md`: "Prop drilling" next to "Components" (the ticket's wording, plus what counts as using a prop and the ignore comment), and the tooling row. `README.md`: the custom checks list and the lint and pre-commit lines. The ticket: "Where this fits" (built before 138), Babel, the plan's link. `/sync-tech-design-doc`: shell doc §6 and house doc §6.11 (Home owned the space dialogs), journal doc (the undo).
- [ ] Gate: tests and typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices`, the reuse check, `/browser-check`, `./scripts/lint.sh` last, commits, `/code-review high` and narrow follow-ups, PR (`## Screenshots`: none, no visual change).

**Commits:** this plan and the ticket; the space actions; the rain undo; the check with its rule and docs; each with its tests.

## Risks

- **Who re-renders.** The provider's state changes when a dialog opens. Its value holds only functions, which the Compiler keeps stable, so menus should not re-render; checked with the profiler on a full house.
- **The check misses what it can't read:** a component that takes `props` whole, a value passed inside an object that is also used, a component chosen at run time. It never guesses, so these pass. The rule's text says it is a floor, not proof.
- **TICKET-138 and 139 change Home next.** They start from this branch's Home, which is about 60 lines shorter.

## Changed during the build

- **A second sign, also enforced.** Rob asked that anything passed too far or duplicated be promoted to a context. The check now also fails a value that reaches one component by two routes, each through a component that doesn't use it. "Built twice" stays a review call. The rule in `CLAUDE.md` lists all three, and what is not a context (server data, the address, focus).
- **The check starts where a value is given.** The prototype started at each component and worked out who had given it the prop, and the review kept finding ways that guess went wrong. It now starts wherever a component gives a child a value of its own and walks down, so each chain has one start.
- **One written exception.** That half found onboarding's Back, handed to six wizard steps that pass it to `WizardActions`. Each step taking its own Back is how a wizard step is written, and onboarding is replaced in the setup step.
- **The context's value had to be held still.** Calling `spaceDialog.open()` tied it to the whole dialog object, so every menu re-rendered as a dialog opened. The functions are now taken out by name.
- **`ToastContext` had the same fault,** older than this ticket: every toast re-rendered everything that can fire one, these menus included. Its functions are now made once. Its own commit.
- **A flaky browser check, fixed here.** `expectReachable` wanted 100% of a control in view, and browsers scroll in whole pixels, so content of a fractional height could end half a pixel short. It failed on #250 depending on which of twelve tied plants came first. It now allows less than a pixel. Its own commit.
