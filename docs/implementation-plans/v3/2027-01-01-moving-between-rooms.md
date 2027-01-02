# Moving Between Rooms: Implementation Plan

> **For agentic workers:** built inline with superpowers:executing-plans, manual flow: Tasks 1 to 7 straight through, then **stop and show Rob**. Tests (Task 8) and the gate (Task 9) only after his OK. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** With a room open, a person steps to another by the rail, the stepper, the wheel or the arrow keys, and steps in from the house by wheel or arrow down.

**Architecture:** A step changes the address in place, and everything follows from it. The stage lays the rooms on a line and moves the camera along it, drawing only the room left and the room arriving. One new component, `RoomLevel`, holds what stays put through a step (back chip, rail, stepper, the spoken line) and swaps the details inside it. What the wheel and keys mean is worked out by plain functions with no page in them.

**Tech Stack:** React 19 with the Compiler, React Router, Motion, three.js 0.187, Vitest, Playwright. No server change, no new package, no new query key.

**Ticket:** [TICKET-153](../../tickets/v3/TICKET-153.html). **Spec:** [The room level](../../tech-design-docs/v3/2026-12-31-room-level.md) §6.1, 6.2, 6.5, 6.6, 6.10, 6.12 to 6.15, §8.3, 8.5, 8.7, 8.8, 8.12, 8.13, §10 (by section, and step 4). **Design:** the private prototype's room view for the rail and stepper; the 3D test for the step and the wheel's pause.

**Branch:** `ticket-153-moving-between-rooms`, off `ticket-152-room-plants`. Stack 4 of 4. **Gate:** standard.

## Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| How a flick's run-on is told from a new push | **Proposed from Rob's recorded flicks, 1 January 2027.** After a step, the wheel steps again on a new push: the turn reverses, or its size, having fallen to 70% of its peak or less, climbs to 1.5 times its lowest. Not within 300ms of the last step. A turn that never falls away steps every 900ms. Sizes are averaged over 60ms | His run-on fades for up to 1.5 seconds and hardly ever leaves the 140ms of quiet the 3D test waits for. Its rule missed quick flicks and took one step from run-on alone; this one gave one step for each flick, and the same answer with the numbers moved either way |
| The same, over a list | A list that took the gesture keeps it until 140ms of quiet, new pushes included | Flicking down a long room must not run on into the next one |
| When the details change | At once, as the camera sets off, crossing in a fade | Waiting for the camera leaves half a second of blank column at every step |
| What stays through a step | Back chip, rail and stepper, in `RoomLevel` | Today the whole column is keyed by room, so a step would rebuild the back chip and give it focus |
| A jump to a far room | The camera always travels one room's distance, in the direction of the house order | Only two rooms are drawn, so a long journey would cross empty space |
| A step during a step | The camera turns from where it is toward the newest room | "The latest address wins; no step is queued" |
| A step while the house is still coming apart | The line holds every room in its true place, and the camera goes along it as the rooms part | No fade, no wait |
| Leaving during a step | The step lands first, then the walls sink and the house closes | The rooms then close from their true places |
| The arriving room's walls | Up already, as in the 3D test; its remaining plants grow in once it lands | The held-plants rule of TICKET-152, unchanged |
| The rail's names | The 10px eyebrow, two lines at most, then cut short. Side padding drops from 2px to nothing | Measured: "Bathroom" is 71px and the tile then has 73. Only "Conservatory" (100) and "Greenhouse" (84) are cut, and at the prototype's 9px they would be too |
| A short window | The room keeps clear of 40px at the top and bottom alike | The stepper fits under it, and the room moves in no window tall enough today |
| A button at its limit | `ActionIcon` gains `isAtLimit`; the turn buttons use it too | The stepper is the second place that needs it |
| Searching for the room already open | The same address replaces the entry and keeps its mark | No second entry, and the Simple view still scrolls back to the room |
| Which archive toast | The provider is told the view, and asks the query cache at that moment whether other rooms remain | Reading the list as state would give every menu a new context value (`SpaceActionsContext.test.tsx` counts renders) |

**Visual decisions, for the prototype:** the 10px name; the archive toast's words on its screen, which still differ from its own decision 96. The room pictures and the unavailable look are in its log already.

## Global Constraints

- A gesture is a run of wheel events less than 140ms apart. Under 8 units is ignored. What a gesture does first, scroll or step, is all it does; one that steps does so again only by the rule above.
- ⌘ or Ctrl held, a pinch and a sideways wheel are neither acted on nor cancelled. A menu, dialog, search or text field keeps its own keys.
- Stepping replaces the history entry and passes its mark on. Going in adds one.
- `expressive` for the camera, `large` for the details changing. Under reduced motion the camera snaps and the fade stays.
- Words: "Room 3 of 5"; spoken, "Bedroom, room 3 of 5"; "{Name} archived. Its history is kept. Open any room to restore it from Archived."
- House order is the order rooms were added (`utils/house/rooms.ts`), never Home's own list, which puts rooms needing care first.
- The number of lights never changes; a room is left out by layer. Three.js stays in `scene/`. No hand-written memo, no page lookups.

## Review Focus

1. The pointer over the last row of tiles: a flick that reaches the end of the list must stop there, not go on into the next room (Task 3).
2. Three quick rail presses, then Back: the whole house, with every room drawn and in place (Tasks 2 and 4).
3. Focus on a tile's Water button when the wheel steps: it goes to the new room's heading, not to the page (Task 4).
4. A room added, or one archived on another device, in the middle of a step: the right room ends up open, under "Room n of m" that matches (Tasks 2 and 6).
5. Archived restored down to none: focus on Add space, not on a tile that is fading out (Task 6).

## File Structure

| File | Change |
|---|---|
| `client/src/utils/house/stepping.ts` | **Create.** The table of §6.6 and the reading of a wheel gesture |
| `client/src/hooks/useLevelWheel.ts` | **Create.** Hears the wheel on Home's house region |
| `client/src/hooks/useLevelKeys.ts` | `useLevelEscape.ts` renamed, with the arrow keys |
| `client/src/hooks/useHouseView.ts` | `stepTo`, `enter`; Home's other hooks follow |
| `client/src/hooks/useHouseSteps.ts` | Room to room: the details change at once |
| `client/src/hooks/useAddedRoom.ts` | **Create.** A room added with one open is opened as its dialog closes |
| `client/src/scene/house/line.ts` | `list.ts` renamed and extended: where rooms and camera stand on the line |
| `client/src/scene/stage.ts`, `client/src/utils/house/layout.ts` | The step; the 40px kept clear |
| `client/src/components/house/RoomLevel.tsx`, `Rail.tsx`, `Stepper.tsx`, `BackChip.tsx` | **Create** |
| `client/src/components/house/DetailsColumn.tsx` | The quick look's alone again |
| `client/src/components/home/HouseSkeleton.tsx`, `client/src/globals.css` | Rail tiles in the skeleton; `rail-tile` |
| `client/src/components/ui/ActionIcon.tsx`, `components/house/TurnButtons.tsx` | `isAtLimit` |
| `client/src/utils/house/roomPictures.ts`, `client/src/scene/picturePage.ts`, `client/scripts/plant/render-pictures.mjs`, `client/public/plants/` | Eight room pictures, 178 in all |
| `client/src/context/SpaceActionsContext.tsx`, `client/src/hooks/useSearchGroups.ts`, `client/src/pages/Home.tsx` | The toast, Rooms in search, and the joins |

**Reused as they are:** `ArchivedSpacesDialog` and Home's state for it, `useAddSpace`, `useRoomChanges`, `roomFacts`, `keepElement` and `keepNewest`, `isOverlayOpen` and `isFocusWaitingIn` (`utils/focus.ts`), `FADE` and `COLLAPSE`, `dashed-add`, `buildHouse` for a picture of one room.

### Task 1: What the wheel means

**Files:** `utils/house/stepping.ts`

**Interfaces, produced:**

```ts
type Level = { kind: 'house' } | { kind: 'room'; index: number } | { kind: 'closed' }
type Move = { kind: 'open'; index: number } | { kind: 'leave' } | { kind: 'nothing' }
moveFor(level: Level, direction: -1 | 1, roomCount: number): Move

type WheelTurn = { at: number; deltaX: number; deltaY: number; isHeld: boolean; canScroll: boolean }
readTurn(before: Gesture | null, turn: WheelTurn): { gesture: Gesture | null; act: 'scroll' | 'step' | 'swallow' | 'ignore' }
```

- [x] **Before the code:** the rule above goes into doc §6.6 and §10, in place of "never steps again" and the plain 900ms. Rob's recording is kept as test data beside the test.
- [x] `moveFor` is the table: in from the house at the first room, out of it from the first room, nothing at either end or while closed (a quick look, the opening, loading).
- [x] `readTurn` decides by the gesture's first move of any size: a list that can still scroll takes it, else 8 units step it. Everything after a step is `swallow` until the gesture ends or may step again.

**Check:** the recorded flicks give one step each. A steady one-way turn and a mouse wheel are not in the recording, so they are tested with made-up turns and tried by Rob in Task 7.

### Task 2: The camera goes along the line

**Files:** `scene/house/line.ts`, `scene/stage.ts`, `utils/house/layout.ts`

- [x] `focus` from one room to another moves instead of fading. The opened room holds the corner it stands in; the other stands one place before or after it; an `along` tween carries the camera between them in `expressive`. A new step starts from wherever `along` is.
- [x] Both rooms are drawn, lit, with raised walls, until `along` lands. Then the line is laid afresh round the new room, which nobody can see, and the other is left out.
- [x] `isRoomComing` and `isRoomReady` count a step under way, so plants are held, and tags and picking wait, as on opening.
- [x] `turnTheMove` closes the house only once a step has landed. Between a quick look and a room the canvas still fades.
- [x] The sun follows the camera along the line. Whether its box must widen for two rooms is judged by eye: shadows must not pop at the edge.
- [x] `roomFrame` keeps 40px clear at top and bottom.

**Check, in Chrome, beside the 3D test:** next, previous, first to last, three quick steps, back the way it came half way, Escape mid-step, a step while the house comes apart, indoor to garden, reduced motion.

### Task 3: Wheel and keys

**Files:** `hooks/useLevelWheel.ts`, `hooks/useLevelKeys.ts`, `hooks/useHouseView.ts`

**Interfaces, produced:**

```ts
useLevelWheel(regionRef: RefObject<HTMLElement | null>, onTurn: (direction: -1 | 1) => void): void
useLevelKeys(regionRef, { isOpen, onLeave, onTurn }: { isOpen: boolean; onLeave: () => void; onTurn: (direction: -1 | 1) => void }): void
HouseViewControl.stepTo(roomId: number): void   // replaces, keeps the mark, forgets the opener
HouseViewControl.enter(roomId: number): void    // adds an entry with no opener
```

- [x] The wheel is heard on the region with `{ passive: false }`. Whether a list can still scroll is read from the event's own path, up to the region.
- [x] Every vertical event that is not a scroll is cancelled from the gesture's first, however small: Chrome stops letting later ones be cancelled once the first has gone by.
- [x] Arrow keys follow Escape's rules for where they are heard. A held key acts on its first press only. In a list that can still scroll, the key is left to the browser.
- [x] One `turn(direction)` in Home asks `moveFor` and calls `enter`, `stepTo` or `closeView`.

**Check, in Chrome:** every row of both tables, by wheel and by key; with ⌘K, a menu and a dialog open; ⌘-wheel still zooms the page.

### Task 4: The room level on the page

**Files:** `RoomLevel.tsx`, `BackChip.tsx`, `Stepper.tsx`, `DetailsColumn.tsx`, `useHouseSteps.ts`, `ActionIcon.tsx`, `TurnButtons.tsx`, `Home.tsx`

**Interfaces, produced:**

```ts
RoomLevel({ ref, rooms, openRoomId, headingRef, takesFocus, onStep, onLeave, onOpenArchived, children })
Stepper({ index, count, onStep }: { index: number; count: number; onStep: (direction: -1 | 1) => void })
```

- [x] Order: back chip, rail, stepper, details. The details are `children`, keyed by room, so the lit plant is not handed through a component that ignores it.
- [x] `useHouseSteps` shows the next room's details at once when a room's details are already showing; otherwise they wait for the scene, as today.
- [x] Focus stays where it is. If it was in the details that left, it goes to the new room's heading.
- [x] One polite live line, silent when a room is opened, says "Bedroom, room 3 of 5" on a step only. A room added or renamed does not repeat it.
- [x] The stepper stands under the room: centred on the strip the room is framed in, 35.8% of the block's width below the middle, and never below the bottom edge.

**Check, in Chrome:** by keyboard, with the announcement read from the page; after a step, Back, back chip and Escape, each with focus on the last room's name.

### Task 5: Room pictures

**Files:** `roomPictures.ts`, `picturePage.ts`, `render-pictures.mjs`, `utils/house/rooms.ts`, `public/plants/`

**Interfaces, produced:**

```ts
ROOM_KINDS: readonly RoomKind[]                 // RoomKind is now read from it
roomPictureName(kind: RoomKind): string         // room-living
roomPictureUrl(kind: RoomKind): string
```

- [x] One frame for all eight, 200 by 160 saved for 50 by 40 drawn: a house of one room, no plants, no plot, sunny light, back walls full height. The script fails if one touches its edge.
- [x] `/pictures.html?view=rooms` shows them large and at the rail's size. `npm run pictures` rewrites the fingerprint; the 170 others must come out unchanged.

**Check:** the sheet, looked over at 50 by 40, where kinds must be told apart.

### Task 6: The rail, Add space and Archived

**Files:** `Rail.tsx`, `HouseSkeleton.tsx`, `globals.css`, `useAddedRoom.ts`, `SpaceActionsContext.tsx`, `Home.tsx`

**Interfaces, produced:**

```ts
Rail({ rooms, openRoomId, onStep, onOpenArchived }: {
  rooms: HouseRoom[]; openRoomId: number
  onStep: (roomId: number) => void; onOpenArchived: () => void
})
useAddedRoom({ isRoomOpen, roomIds, onAdded }): void
SpaceActionsProvider({ view }: { view: 'house' | 'simple' })
```

- [x] A `nav` named "Rooms", 84px wide, from 44px down to the bottom. Add space stays on top; the rooms and Archived scroll under it, with the scrollbar hidden. The open room's tile is scrolled into the list, never the page, and has `aria-current`.
- [x] A tile's name for screen readers is the room, its facts line and "needs care". The dot is 9px, coral with a `coral-edge` rim. Tiles open and close with `COLLAPSE`; Archived is there only when its count is above none.
- [x] A room added while one is open opens as Add a space closes, replacing the entry; one that was restored does not. Under "Add a plant" focus stays in that dialog.
- [x] After the last restore, a frame after the dialog hands focus back, focus goes to Add space.
- [x] The three toasts: the Simple view's, the house's with rooms left, the house's with none.

**Check, in Chrome:** one room, twelve rooms at a 600px tall window, a 40-letter name; add from the rail and from search; restore one of two, then the last; archive from the house, from an open room, and the last room.

### Task 7: Search, then browser check, speed, and stop

- [x] Go to › Rooms, after Home as in the prototype, opens the first room in house order. Built in `useSearchGroups` rather than listed in `PAGES`, which the main menu shares; absent with no rooms.
- [x] `/browser-check` on a throwaway account: the ticket's *(UI)* rows with a mouse wheel, a trackpad and the keyboard, at the five widths in frames, never resizing the window; each §10 step 4 line. Real trackpad flicks are Rob's to make: the browser tool sends wheel events with no run-on.
- [x] Speed on the full house, every place filled: frames a second through a step, next door and far, three runs each. Under 60 comes to Rob before anything is traded away.
- [x] **Stop.** Show Rob each screen and how it works. Fix what he finds until he says it is right.

### Task 8: Tests

- [x] `tests/utils/house/stepping.test.ts`: both tables row by row; the recorded flicks; scroll then end of list; a mouse's even notches; a sideways, held and tiny turn.
- [x] `tests/scene/house/line.test.ts`, `tests/scene/stage.test.ts`: two rooms drawn during a step and one after; retarget, far jump, leaving mid-step, a step while coming apart; plants held until it lands; the light count and piece cap unchanged; reduced motion.
- [x] `tests/hooks/`: `useLevelWheel` (cancels from the first event, leaves what it ignores), `useLevelKeys`, `useHouseView` (replace, mark kept, opener forgotten), `useHouseSteps`, `useAddedRoom`, `useSearchGroups` (Rooms; the room already open).
- [x] `tests/components/house/`: `Rail`, `Stepper`, `RoomLevel` (one announcement, focus in the details that left), `BackChip`, `DetailsColumn`; `ActionIcon`; `SpaceActionsContext` (three toasts, no extra renders); `tests/utils/plant/pictures.test.ts` (178).
- [x] `tests/pages/house.spec.ts`: three steps by each means, then Back, chip and Escape; a wheel over tiles that scroll; add from the rail; the last restore. `search.spec.ts`: Rooms. `overflow.spec.ts`: twelve rooms in the rail at every width and at 600px tall.

### Task 9: Docs, gate, PR

- [x] Room level doc: step 4 as built, the flick rule in §10, moved line references. House doc: the wheel, keys and toast. Shell doc: search. `carried-forward.md`: the wheel and keys pattern stays, with its files named. `/sync-tech-design-doc` on the three.
- [x] `CLAUDE.md`: the wheel line of "v3 design"; "Plant pictures", its tooling row and `?view=rooms`; the `isAtLimit` prop in "Icon-only buttons". README counts checked.
- [x] The prototype: the two visual decisions above and whatever Rob changes in Task 7, with before and after shown to him.
- [x] Gate in order: `./scripts/run_tests.sh` and typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices` (Rails review not needed: no backend change), the reuse check, `./scripts/lint.sh`, commits on Rob's word, `/code-review high` against TICKET-152's branch, narrow follow-ups, screenshots (a room before and after, the rail with twelve rooms), then the PR on `ticket-152-room-plants`, "Stack: 4 of 4", with the speed numbers.

**Commits:** this plan; what the wheel means; the stage's step; the room pictures; the room level, rail and stepper; wheel and keys; adding, archiving and restoring; search; docs. Tests go with the code they cover.

## Changed while building

Small changes of route. The first three came from Rob's check on 1 January 2027.

- **The next room's details:** the first build waited for the scene between rooms, so the details vanished and came back. `useHouseSteps` now waits only for the first room.
- **Which way a room comes from** was read from the model, which puts the outdoor rooms last, so some steps ran backwards. The stage now keeps house order.
- **The rail** comes in from its edge, its names take one line, its tiles are one height, and the open room's frame slides between them.
- **After the last restore,** focus is passed on as the tile leaves, not a frame after the dialog closes.
- **The open tile's focus ring** stands 2px inside its frame: the accessibility review found the two ran together.
- **Search's box** is 73vh at most, not 70: Rooms is one more row, and the last action fell under the edge in a laptop's window.
- **An empty room** shows the app's empty state in place of one line of text, and the button beside the name waits for the first plant (Rob, 2 January 2027). It belongs to TICKET-151's page, and is changed here because that layer is finished.

## Risks

- **The flick rule is a judgement on real hands.** One Mac's trackpad is measured, and no mouse. The numbers sit together in `stepping.ts`, so another device is a change of number.
- **Arrow keys in a long rail scroll it before they step,** as the table says of any list. With twelve rooms and focus on a rail tile, arrow down scrolls first. Rob judges it in Task 7.
- **`stage.ts` is 1,777 lines.** The line's sums go in `line.ts`; splitting the rest is not this ticket's.
- **The pictures may not read at 50 by 40.** If kinds look alike, the frame moves closer before anything else changes.
