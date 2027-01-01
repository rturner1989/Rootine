# Plant Actions From One Context: Implementation Plan

> **For agentic workers:** built inline with superpowers:executing-plans, manual flow: Task 1 and the browser check, then **stop and show Rob**. Tasks 2 and 3 only after his OK. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tile asks one owner to edit or delete its plant, wherever the tile is drawn. Nothing a person sees changes.

**Architecture:** `PlantActionsProvider` takes the dialog target and the two dialogs from the Simple view, and sits round both of Home's views. It also tells a view about a move at the moment its dialog saves it. The Simple view keeps the wait that follows, and where focus lands.

**Tech Stack:** React 19 with the Compiler, TanStack Query, Vitest. No server change, no new package.

**Ticket:** [TICKET-150](../../tickets/v3/TICKET-150.html). **Spec:** [The room level](../../tech-design-docs/v3/2026-12-31-room-level.md) §6.11, §8.6, §8.12, §8.13, §10. **Design:** no visual change; the prototype is not touched.

**Branch:** `ticket-150-plant-actions-context`, off `main`. Stack 1 of 4. **Gate:** standard.

## Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| Names | `editPlant`, `deletePlant`, and `listenForMoves(listener)`, which returns the function that stops listening | The first two match `editSpace` and `deleteSpace`; an effect can return the third's result as its cleanup |
| No `useEffectEvent`, which the ticket suggests | The listener is the state setter itself | It only records the move. The effect that waits reads the rooms, as today |
| A plant's form open as Home changes view | It stays, with what was typed. Today it goes with the Simple view | It follows from where the provider sits, and a room's form already does it. Seen when the browser's Back returns to the house, or a try brings it back. **The one difference in behaviour** |
| Where the focus tests go | `tests/pages/Home.test.tsx:706`, not `tests/components/home/` | The existing ones are there; they need the whole page |

## Global Constraints

- The context's edit dialog has no Delete button (no `onDeleteRequest`).
- A move is reported only when the save changed the room and the dialog was not dismissed first. Plants are never compared between renders.
- The value holds functions only; `open` and `close` are taken out of `useDialogTarget` by name.
- `pages/Plant.tsx` and `SpaceActionsContext.tsx` are not touched. No `prop-drilling-ignore`.

## Review Focus

- A form dismissed while saving, then another plant's opened: the first answer neither closes the second nor reports a move.
- Home changing view with a form open: the form and its words stay.
- A view that has gone is not told about a later move.
- Strict Mode's second run of the effect: one move is heard once.
- A save in the same room reports nothing, and focus returns to the tile's ⋮.

## Tasks

### Task 1: The context, and the Simple view on it

**Files, in `client/src/`:** create `context/PlantActionsContext.tsx`, `hooks/usePlantActions.ts`; modify `pages/Home.tsx`, `components/home/SimpleView.tsx`, `Room.tsx`, `PlantTile.tsx`.

**Interfaces, produced:**

```ts
export type MovedPlant = { plantId: number; fromSpaceId: number; toSpaceId: number }
export type PlantActions = {
  editPlant: (plant: Plant) => void
  deletePlant: (plant: Plant) => void
  listenForMoves: (listener: (moved: MovedPlant) => void) => () => void
}
PlantActionsProvider({ children }: { children: ReactNode })
usePlantActions(): PlantActions   // throws 'usePlantActions must be used inside a <PlantActionsProvider>'
```

- [x] The provider and hook, shaped like the space ones. Listeners are a `Set` in a ref, called in `onSaved`, before the dialog closes, so the wait starts in the same render as today.
- [x] Home puts it inside `SpaceActionsProvider`. The tile's menu calls it; the room and the Simple view lose the props, the dialog state and both dialogs.
- [x] The Simple view listens in an effect: `listenForMoves(setMovedPlant)`. Its two effects that follow a move (`SimpleView.tsx:110`, `:130`) stay as they are.

**Check:** `git grep "onEditPlant\|onDeletePlant\|plantDialog" client/src` finds nothing; typecheck; `npm run lint`; `Home.test.tsx` passes unchanged.

**Then, in Chrome, by keyboard on the Simple view:** Edit plant saved, cancelled and moved; Delete plant confirmed and cancelled; the tile and its menu beside the prototype's. **Stop: show Rob.**

### Task 2: Tests

`tests/context/PlantActionsContext.test.tsx`:

- [x] Edit opens on the plant asked for, then on the next one, with no "Delete plant" button; Delete asks before any request is sent.
- [x] A saved move calls the listener once, in Strict Mode too, with `{ plantId: 1, fromSpaceId: 2, toSpaceId: 1 }`.
- [x] No call for a save in the same room, a form dismissed before its answer, or a listener that has unmounted.
- [x] Opening and closing either dialog renders no tile again.

`tests/hooks/usePlantActions.test.tsx`: gives the provider's value; throws outside it, naming it.

`tests/pages/Home.test.tsx`:

- [x] Saved in the same room, and Delete cancelled: focus on that tile's ⋮.
- [x] The test that a click or the wheel ends the wait gains a key press.
- [x] A plant moved on its own page, then back to Home: focus stays on `<main>` once the list shows it in its new room.
- [x] From `/?view=simple` to `/` with the form open: it is still there with what was typed.

### Task 3: Docs, gate, PR

- [ ] `CLAUDE.md` "Prop drilling" names the context and its render-count test. The ticket links this plan. `/sync-tech-design-doc`: the room level doc (and the line references tickets 151 to 153 read), the shell doc ("keeps its plant dialogs"), the house doc's references into these files.
- [ ] The standard gate, lint last, commit on Rob's word, `/code-review high`, PR. No Rails, so no DHH review. No visual change, so no screenshots.

**Commits:** this plan; the context with its tests, rule and docs.

## Risks

- **An unsteady value** would render every tile as a dialog opens; the render count shows it.
- **Order at the save:** the move must be heard before the dialog hands focus back. The existing test "follows a plant the list had already moved" fails if that changes.

## Changed during the build

- **The dialogs are drawn in the provider's JSX, not by a `renderDialogs()` as the space ones are.** The render count found every tile rendering as a dialog opened: a function called in render that reaches a ref stops the Compiler holding anything else that uses the ref still, and `listenForMoves` changed on every render.
