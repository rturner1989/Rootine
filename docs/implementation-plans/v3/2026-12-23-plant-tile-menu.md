# Plant Tile Menu Implementation Plan

> **For agentic workers:** built inline, task by task, with superpowers:executing-plans: the tasks share three files. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A plant can be edited, moved to another room or deleted from its tile in Home's Simple view.

**Architecture:** `SimpleView` already owns one dialog at a time for rooms; that state widens to cover plants. The tile and the room only report what was chosen. Both plant dialogs are the ones the plant page uses, each with one new optional callback, so the caller decides what happens next.

**Tech Stack:** React, TanStack Query, Motion. No server change, no new package.

**Ticket:** [TICKET-132](../../tickets/v3/TICKET-132.html). **Spec:** [v3 shell and the Simple view](../../tech-design-docs/v3/2026-12-23-shell-and-simple-view.md) §4 and §6.9. **Design:** the private v3 prototype (link held locally), Simple view, the ⋮ on any plant.

**Branch:** `ticket-132-plant-tile-menu`, off `main`.

## Found while reading the code

- **After a delete, focus mostly works already.** The dialog hands focus back to the tile's ⋮, then the refreshed list removes the tile, and `PlantTile.tsx:67` moves focus to the room's heading. A test pins it; no new code.
- **After a move it goes to the wrong room.** The same effect sends focus to the heading of the room the plant left. That is the one piece of new focus code.
- **The ⋮ does not fit beside the name.** On a 176px tile it would cover the end of the name, and the layout check would report two overlapping controls. So the tile's content starts 16px lower and names keep their full width. The tile becomes 150px high instead of 134px, and so do the two things drawn to match it.

**Found in review, after the build:**

- A save or delete dismissed while in flight closed whichever dialog was open when its answer came, losing what was typed there. `closeDialog` now closes only the dialog it was handed to. Room dialogs had the same fault.
- A moved plant could take focus long after the save. The wait now ends with the person's next key or press, and focus is only taken from the moved tile or the heading it left behind. The page scrolls to the plant only for someone on the keyboard, and a form dismissed while saving never starts the wait.

## Global Constraints

- `ui/Menu` with its default trigger, no `icon`. Entries: Edit plant (`faPenToSquare`), a divider, Delete plant (`faTrashCan`, `danger`), the plant page's icons.
- The menu's label is "`<nickname>` actions".
- One dialog of each kind for the page, never one per tile.
- No hand-written memoisation, no new query key, no new invalidation.
- Commits come after the full gate, one per logical change.

## Review Focus

- A menu press must not reach the link stretched under it (Task 2).
- Moving a room's only plant: the old tile is still fading out while the new one is in the other room, so the ⋮ is looked for inside the new room, not by an id on the page (Task 3).
- The rooms list can refresh before the plants list, so focus waits until the plant is listed in its new room (Task 3).
- Someone who has already moved on, say to search, keeps their focus (Task 3).
- Two plants opened one after the other: the second form shows the second plant (Task 2).

## File Structure

**Modify:** `client/src/components/plants/DeletePlantDialog.tsx`, `plants/EditPlantDialog.tsx`, `home/PlantTile.tsx`, `home/Room.tsx`, `home/SimpleView.tsx`, `home/HomeSkeleton.tsx`, `client/src/pages/Plant.tsx`; the tests named below; the design doc and `carried-forward.md`.

**Create, delete:** nothing.

---

### Task 1: The dialogs tell their caller

**Files:** `DeletePlantDialog.tsx`, `EditPlantDialog.tsx`, `pages/Plant.tsx:344`.

**Produces:** `onDeleted?: (plant: Plant) => void` and `onSaved?: (plant: Plant) => void`, the second with the server's answer.

- [ ] `DeletePlantDialog` drops `useNavigate` and calls `onDeleted` after its toast, in the shape of `DeleteSpaceDialog.tsx:35`. `EditPlantDialog` calls `onSaved` just before `onClose`.
- [ ] The plant page passes `onDeleted={() => navigate('/')}`.

**Tests:** `DeletePlantDialog.test.tsx`: on success it calls `onDeleted` with the plant and stays on the same address; on failure it calls neither callback and the dialog stays open. `Plant.test.tsx`: a delete there ends on Home. `EditPlantDialog.test.tsx`: `onSaved` gets the saved plant.

### Task 2: The menu on the tile

**Files:** `PlantTile.tsx`, `Room.tsx`, `SimpleView.tsx`, `HomeSkeleton.tsx`.

**Produces:** `PlantTile` props `onEdit(plant)` and `onDelete(plant)`; `Room` props `onEditPlant` and `onDeletePlant`.

- [ ] The menu goes in an `absolute top-1 right-1` box after the link and before the care buttons, so Tab goes plant, menu, care. The tile's top padding becomes `pt-8`.
- [ ] `h-[134px]` becomes `h-[150px]` on the dashed Add a space (`SimpleView.tsx:134`) and on the skeleton's tiles (`HomeSkeleton.tsx:28`). The skeleton's `w-[134px]` is a button's width and stays.
- [ ] `SimpleView`'s dialog state becomes a union: a room dialog with its `space`, or a plant dialog with its `plant`, sharing `isOpen` and `key`. Both plant dialogs render beside the space ones, keyed the same way, and get no `onDeleteRequest`, so the form has no second Delete.

**Tests** (`Home.test.tsx`, a new "a plant's menu" group): choosing Edit plant opens the form with that plant's name and no Delete link, and the address stays `/`; opening a second plant shows the second plant's name; each button is named after its plant; the tile's link and care buttons still work. `home.spec.ts` expects a tile with nothing due to have no buttons: it now has exactly one, the menu.

### Task 3: Where the keyboard goes

**Files:** `SimpleView.tsx`, `PlantTile.tsx:67`.

- [ ] Write the four tests first and see which fail:
  - after a delete, focus is on the room's heading, and the history has no new entry;
  - after Cancel, on the tile's ⋮;
  - after a move, on the ⋮ of the tile in its new room, also when it was the old room's only plant;
  - after a move, focus that has gone elsewhere is left alone.
- [ ] `SimpleView` remembers a saved plant whose room changed, beside `restoredIdRef`. Once `rooms` lists it in the new room, it focuses that tile's menu button, found inside that room's section by `data-plant-id` on the tile. Only if focus is on nothing or still in the room it left.
- [ ] `PlantTile`'s cleanup focuses the old heading only if focus is on nothing by then, so the two can't fight whichever runs first.

### Task 4: Layout check, docs and the gate

- [ ] `overflow.spec.ts`: the long-name test already opens Home at all five widths with a 60-letter plant, so it now checks the ⋮ too. Add "edit a plant" and "delete a plant" to the menus and dialogs test, which needs a plant in its account first.
- [ ] Design doc §4 and §6.9: the tile's menu, the 150px size, and why the Simple view manages plants. `carried-forward.md`: the Add a space row says 150px; a new row for the house's doc covers the paper look decided on 23 December, and whether the room view's tiles get this menu.
- [ ] Gate: `./scripts/run_tests.sh client` and typecheck, `/comment-audit`, `/accessibility` and `/react-best-practices`, `/browser-check`, `./scripts/lint.sh` last, `/code-review high` with the reuse check, PR on `main`.

## Risks

- **If the list refreshes before the delete's answer arrives,** the tile is gone while the dialog is still open, and focus goes to the page instead of the room's heading. Deleting a room has the same limit today. It is rare and nothing is lost, so it is left.
- **A plant already deleted on another device** makes the delete fail with "Couldn't delete that plant", as on the plant page. The next refresh takes the tile away.
- **PR #226 is open** and changes the tile's hover in `globals.css`. This work does not touch that file, so the two can merge in either order.
