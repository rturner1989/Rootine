# A Room Opened and Left: Implementation Plan

> **For agentic workers:** built inline with superpowers:executing-plans, manual flow: Tasks 1 to 7 straight through, then **stop and show Rob**. Tests (Task 8) and the gate (Task 9) only after his OK. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A room opens in place from the house, its details beside it, and every way out works.

**Architecture:** The open room is `space_id` in Home's address. `useHouseView` reads and judges it, `useHouseSteps` turns a change of view into three steps, and the stage moves toward whatever it is told to show. The scene builds everything it needs with the house: one tween slides the rooms apart, raises the back walls and blends the camera, and the other rooms are then hidden by layer. `RoomDetails` is made of the Simple view's pieces.

**Tech Stack:** React 19 with the Compiler, React Router, Motion, three.js 0.187, Vitest, Playwright. No server change, no new package, no new query.

**Ticket:** [TICKET-151](../../tickets/v3/TICKET-151.html). **Spec:** [The room level](../../tech-design-docs/v3/2026-12-31-room-level.md) §6.1 to 6.4, 6.7, 6.9 to 6.15, §7, §8.1 to 8.3, 8.5, 8.8, 8.12, 8.13, §10 (by section, and step 2). **Design:** the private prototype's room view for the page; the 3D test's room list for the scene.

**Branch:** `ticket-151-room-opened`, off `ticket-150-plant-actions-context`. Stack 2 of 4. **Gate:** standard.

## Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| The mark on a history entry | `{ fromHouse: true }`: the entry before this one is where the person came from, so the way out is Back. Put on a room opened from the house and on the skip link's entry. Dropping `view` drops it | One meaning for both; `Welcome.tsx:90` already keeps `fromWizard` the same way |
| The quick look's set of keys | Stays | §10 leaves it open, and it has no sideways step |
| When a room is judged | As soon as the rooms have loaded; a plant still waits for the first frame | The scene needs the room before its first frame, or a reload replays the break-apart |
| The three steps | Move from `Home.tsx` to `hooks/useHouseSteps.ts`, for a plant and a room alike | Home is 448 lines, and the sequence can then be tested with fake timers |
| The report that the house is whole | `onHouseWhole` replaces `onHeroHome` | Both mean "the house's own elements may return"; two would have to be combined in Home |
| One tween, `apart` | Room places, wall rise and camera are all worked out from it | A turn back half way retargets one value, and nothing falls out of step |
| The camera | Keeps looking at the house's centre; the room is a third framing | The view has no perspective, so the framing alone moves it |
| How far rooms slide | The test's 9.2m a room, or more when the canvas is taller | At the test's distance a neighbour would still show here, and vanish when it is hidden |
| A raised wall's far post | If a neighbour took that post away, the raised part has a whole one from the floor | §10 wants a post at both ends, and the post belongs to the neighbour (`plan.ts:428`) |
| Room to quick look, room to another room, and back | The canvas fades (`swap`) | §6.1 for the first. A step between rooms is TICKET-153's; search can already ask for one |
| Lighting the room on return | Only when its name button matches `:focus-visible` | The browser already knows whether the keyboard was used, browser Back included |
| Back chip and focus | Takes it when the view opened on a Home already on screen, with no dialog open. After a load, focus stays on the page | §6.12 |
| A press that closes a menu | Chooses nothing in the drawing: no room, plant or plot | Noted at `pointerdown`, before the menu hears `mousedown` (`Popover.tsx:174`) |
| Is something open above the page | `isDialogOpen()` and `isOverlayOpen()` (a menu too) in `utils/focus.ts` | Escape, the press rule and ⌘K ask it. `AppLayout`'s lint exception goes |
| The name of "+n more" | "+3 more need care in Living Room, open the room" | It is now a stop, and a name must contain the words on screen |
| How the details arrive | They rise 10px as they fade in, as the prototype's room view does; the quick look keeps its slide from the right | Rob, 1 January 2027: match the prototype. He judges it once built, in Task 7 |

## Global Constraints

- The page never scrolls at room level; tiles scroll inside the details. Side padding and scrollbar together stay within 24px.
- Left block: 41% of the page column, at most 600px, rounded down. Its first 84px stays empty. The room is framed between 25% and 92.5% of the block, centred in its height.
- Tokens: house elements `standard`; what arrives on the page `large`; what the scene moves `expressive`. Reduced motion snaps moves, and fades still fade.
- Nothing is built or compiled as a room opens. The number of lights never changes. The full house stays under 400 pieces.
- Three.js stays in `scene/`; rules both sides need are plain functions in `utils/house/`.
- Elements are reached by ref; only `utils/focus.ts` searches the page. No hand-written memo.
- Copy, exactly: "Back to the house"; "All quiet in here. Everyone is looked after."; "No plants in this room yet. Use Add a plant, top right."; "Loading this room's plants…".
- Until TICKET-152 the room draws the plants the house was drawing, with no callouts or tags.

## Review Focus

1. Back pressed half way through the break-apart: the rooms turn round from where they are, and the house's elements return once (Task 4).
2. The open room archived in another tab while a dialog is open: the room leaves, and focus stays in the dialog (Task 5).
3. Leaving a room, then browser Forward: the room opens again, and its back chip still leads to the house (Task 1).
4. The window resized while a room is open: the room is framed again in the new block, the others still hidden (Task 4).
5. A plant watered from its tile while the room is open: its posture eases, and no hidden room reappears (Task 4).

## File Structure

**Create**

| File | Job |
|---|---|
| `client/src/utils/house/layout.ts` | The left block's sums, for the page and the scene |
| `client/src/utils/home/roomWords.ts` | A room's facts line and summary, from `home/Room.tsx:23` |
| `client/src/hooks/useHouseSteps.ts` | The three steps in and out |
| `client/src/hooks/useLevelEscape.ts` | Escape for both levels |
| `client/src/hooks/useShowsWeather.ts` | Whether the weather pill shows |
| `client/src/components/house/RoomDetails.tsx` | The right-hand side of an open room |
| `client/src/scene/house/list.ts` | Where rooms stand when apart, and how far the walls have risen |
| `client/src/scene/layers.ts` | Draw or leave out an object's meshes and lines, never its lights |

**Modify:** `utils/house/{view,rooms}.ts`, `utils/home/view.ts`, `utils/focus.ts`, `hooks/useHouseView.ts`, `pages/Home.tsx`, `components/House.tsx`, `components/house/{RoomLabel,DetailsColumn}.tsx`, `components/home/{Room,HouseSkeleton,StandInNotice}.tsx`, `components/topBar/MainMenu.tsx`, `components/TopBar.tsx`, `layouts/AppLayout.tsx`, `scene/stage.ts`, `scene/house/{plan,builder,seeThrough}.ts`, `globals.css`.

**Reused as they are:** `PlantTile` (`home/PlantTile.tsx`), `SpaceMenu`, `Action variant="quiet"`, `Heading variant="display-lg"`, `plant-tile-grid` (`globals.css:1025`), `keepElement`, `viewFor` (`scene/view.ts:42`), `swap` (`stage.ts:1036`), `createTween`, `wallAroundDoorway` (`plan.ts:173`), `merged` (`builder.ts`).

### Task 1: The address

**Files:** `utils/house/view.ts`, `utils/house/layout.ts`, `utils/home/view.ts`, `hooks/useHouseView.ts`

**Interfaces, produced:**

```ts
// utils/house/view.ts
type HouseView = { kind: 'house' } | { kind: 'plant'; plantId: number } | { kind: 'room'; roomId: number }
judgeView(view: HouseView, plants: Plant[], roomIds: number[]): HouseView
FROM_HOUSE: { fromHouse: true }
isFromHouse(entryState: unknown): boolean
// utils/house/layout.ts
RAIL_PX = 84; LEFT_BLOCK_CSS: string
leftBlockWidth(columnWidth: number): number
roomFrame(columnWidth: number): { leftClear: number; rightClear: number }
// utils/home/view.ts
listForNow(view: HouseView): string              // replaces LIST_FOR_NOW; keeps an open room
withoutPlace(search: URLSearchParams): string    // drops view and space_id
// hooks/useHouseView.ts: Options gains roomIds: number[] | null and roomButtons; the result gains
asked: HouseView                                 // before it is judged; replaces wantedPlantId
```

- [ ] `readView` reads `plant_id` first, then a digits-only `space_id`. `viewSearch` writes either and drops the other.
- [ ] Opening a room pushes with the mark. An entry just added (`useNavigationType()` is `PUSH`) that names a room, while this Home was showing the whole house, is replaced by the same address with the mark. One reached by Back or Forward keeps what it had.
- [ ] `closeView` at a room goes back when the entry is marked, else replaces with `/`. The guard against a second close covers both levels.
- [ ] A bad id is dropped once the rooms have loaded. A room that was on show and has gone calls `closeView` instead: one trigger, never both.
- [ ] Focus on the way out: what opened the room, if it is still there; else the room's name button; else, for a room that has gone, the page's heading.
- [ ] `LEFT_BLOCK_CSS` is `round(down, min(41%, 600px), 1px)`, so the page needs no measuring.

**Check, in Chrome:** the address and Back for each row of §6.1's tables, once Task 5 draws them.

### Task 2: The room's details

**Files:** `utils/home/roomWords.ts`, `utils/house/rooms.ts`, `RoomDetails.tsx`, `DetailsColumn.tsx`, `home/Room.tsx`, `HouseSkeleton.tsx`

**Interfaces, produced:**

```ts
roomFacts(space: Space, plantCount: number): string
waitingLine(waiting: Plant[]): string                    // "Monty and Fern are waiting on you."
HouseRoom.plantCount: number                             // every plant in the room, drawn or not
RoomDetails({ room }: { room: HomeRoom })
DetailsColumn({ variant: 'plant' | 'room', takesFocus, label, onClose, children })
HouseSkeleton.RoomDetails()
```

- [ ] Top to bottom, as the prototype's markup: the facts eyebrow over the name (`h1`, `display-lg`, `tabIndex={-1}`, wraps anywhere); beside them Add a plant and ⋮; the summary (Fraunces italic, 21px, line height 1.35, `coral-deep` when plants wait, `emerald` when not) in a polite live region; then the tiles, which scroll. 12px between rows.
- [ ] An empty room has no summary. It shows its line in 14px italic `ink-soft`.
- [ ] Tiles are `PlantTile` in `homeRooms` order, with the room's heading as `roomHeadingRef`. That alone gives the focus rules of §6.11: a tile that leaves holding focus sends it to the heading (`PlantTile.tsx:73`).
- [ ] The grid keeps 4px on the left for the tiles' shadow and nothing on the right, which leaves 20px for a scrollbar at 1024 and 1920.
- [ ] `DetailsColumn` keeps the chip for both variants. `plant` slides in from the right as today; `room` rises 10px (`large`, `enter`), only fades under reduced motion, starts at the left block's edge and fills the height. Its own Escape handler goes (Task 5).
- [ ] Skeleton: lines of 10 by 180, 46 by 260 and 20 by 360px, then four 236px blocks in the tile grid. No rail tiles.

**Check, in Chrome:** beside the prototype at 1440: an empty room, one plant, twelve plants, a forty-letter name.

### Task 3: A house that can come apart

**Files:** `scene/house/{list,plan,builder,seeThrough}.ts`, `scene/layers.ts`

**Interfaces, produced:**

```ts
// scene/house/list.ts
LIST_STEP = 9.2; WALLS_RISE_AT = 0.55
separation(apart: number): number                        // smoothstep, as the test
wallRise(apart: number): number                          // 0 until WALLS_RISE_AT, 1 at the end
listedCorner(opened: Vector3, stepsAlong: number, step: number): Vector3
// scene/layers.ts
SHOWN_LAYER = 0                                          // from seeThrough.ts
setDrawn(object: Object3D, isDrawn: boolean): void
// plan.ts / builder.ts
PlannedRoom.raised: Group                                // empty outdoors, and where both back walls stand full
BuiltRoom.raised: Group
RAISED_TRAVEL: number                                    // FULL_HEIGHT + SLAB + 0.05
```

- [ ] `raised` holds, for each back wall that is a stub: the wall from 0.45m to 2.6m round its doorway with the room's own paint, a door frame, and the pictures `buildParts` leaves off a low wall. Each face is 0.005m inside the stub's, as in the test.
- [ ] Posts at all three back corners reach the tallest wall they will meet: an upper part over a post the room owns, a whole post where a neighbour owns it.
- [ ] `merged` turns it into at most one mesh and one line object, left out by layer from the start. The opening from the shut house must not show it.
- [ ] Hanging pictures are decided once: on the wall when it stands full, else in `raised`, never both.

**Check:** the builder's piece count on the full house, expected near 301, against 400.

### Task 4: The stage opens a room

**Files:** `scene/stage.ts`

**Interfaces, produced:**

```ts
type FocusView = { kind: 'house' } | { kind: 'plant'; plantId: number } | { kind: 'room'; roomId: number }
// StageOptions
onChooseRoom: (roomId: number) => void
onRoomArrived: (roomId: number) => void
onHouseWhole: () => void                                 // replaces onHeroHome
```

- [ ] `focus` with a room: turn and tilt go home, pointing and light are let go, and `apart` runs to 1 on `expressive`. Before the first frame, or under reduced motion, it snaps.
- [ ] Each frame sets every room's group position from `separation`, and the opened room's `raised` height from `wallRise`. The step is `LIST_STEP`, or what puts a neighbour outside the framing if that is more.
- [ ] Points are read through the room's group: the label's, each plant's top and foot, and the hero's place.
- [ ] `frameHouse` also works out the room's framing: `viewFor` on the room's own box with `roomFrame(size.x)`. `viewBetween` blends from the whole house by `behind` or by `apart`; the two are never both above 0.
- [ ] The sun's centre and reach blend to the room's. The plot goes as it does for a plant.
- [ ] At the end of the move: every other room is left out with `setDrawn` and its lamps are held at 0; then `onRoomArrived`, once the canvas is showing. Leaving draws them again before the first frame of the move.
- [ ] They are left out again after a posture change and after a plant arrives or goes, since new meshes start on the default layer (the trap at `stage.ts:367`).
- [ ] At room level the plants, `nearestPlant`, the room groups and the floor fallback answer for the opened room only. Pointing lights nothing and shows a hand over a plant. A click on a plant reports it; anything else does nothing. Nothing answers while the rooms move.
- [ ] On the whole house, a click on a room reports `onChooseRoom`, after the plant and plot checks.
- [ ] Between a room and a plant, or two rooms, `swap` runs and the wanted view is applied unseen. A rebuild while a room is open keeps it open. If the open room is no longer among them, the fade ends on the whole (or shut) house and reports `onHouseWhole`.

**Check, in Chrome:** the move beside the 3D test, from a front, a middle and a back room, a garden and a balcony; from a turned and tilted house; Back half way; a resize; water a plant from its tile.

### Task 5: Home runs the steps

**Files:** `useHouseSteps.ts`, `useLevelEscape.ts`, `Home.tsx`, `House.tsx`, `RoomLabel.tsx`, `utils/focus.ts`, `AppLayout.tsx`, `globals.css`

**Interfaces, produced:**

```ts
useHouseSteps({ view, isHouse, hasDrawn, isReducedMotion }): {
  stageView: HouseView; detailsView: HouseView; isDisplayHidden: boolean; isHouseSettled: boolean
  onRoomArrived: (roomId: number) => void; onHouseWhole: () => void
}
useLevelEscape(regionRef: RefObject<HTMLElement | null>, isOpen: boolean, onLeave: () => void): void
// utils/focus.ts
isPage(target: EventTarget | null): boolean              // body or <main>
isDialogOpen(): boolean
isOverlayOpen(): boolean
// RoomLabel gains
onOpen: (roomId: number) => void
onNameElement: (roomId: number, element: HTMLElement | null) => void
```

- [ ] Steps: elements fade for `standard`, then the stage is told, then the details. A room's wait for `onRoomArrived`; a plant's keep their timer. With no first frame yet, the stage is told at once and the page's elements never show.
- [ ] A load at a room's address shows the room skeleton in place of the headline, cards and bare rooms, with its `Skeleton.Status` beside the canvas, until the room arrives.
- [ ] `useLevelEscape` listens on the document. While capturing it notes whether anything is open above the page, because a menu may be gone by the time the event comes back up. It leaves only if nothing was, the event was not already handled or a repeat, and it began in Home's region or on the page itself. The quick look uses it too.
- [ ] The label's name and "+n more" are unstyled `Action`s round today's `Badge`s, which keeps their look. The name reads "Open Living Room, 4 plants · Bright light · average humidity, 2 need care". The invisible slot stays hidden from everyone.
- [ ] At room level: the canvas is named "Living Room, 4 plants"; labels are inert; lighting on pointing and focus on a new room are quiet. A plant chosen in the drawing goes to its page.
- [ ] Home adds each navigation's key to `arrivals` while a room shows, so a Simple view standing in for a lost drawing does not scroll.
- [ ] `AppLayout`'s ⌘K asks `isDialogOpen()`, and its `biome-ignore` goes.

**Check, in Chrome:** each way in and out by mouse and by keyboard, where focus lands each time, reduced motion, a reload with and without the 3D code cached.

### Task 6: What else meets a room's address

**Files:** `House.tsx`, `StandInNotice.tsx`, `MainMenu.tsx`, `TopBar.tsx`, `useShowsWeather.ts`, `stage.ts`

- [ ] The skip link goes to `listForNow(view)` with the mark. `StandInNotice` takes `onBack`: Home goes back when the entry is marked, else replaces the address without `view`.
- [ ] The menu's switch of view, on Home, drops the room. Going to the house it drops it before saving, or the room would open unasked. Going to the Simple view it drops it after, so the room does not close on the way out, and a failed save leaves it open.
- [ ] The weather pill shows on `/` unless the house is the view on screen and the address names an indoor room. It reads the spaces list `AppLayout` already loads.
- [ ] On a turned and tilted house, look for stacked callouts cut off under the title while the labels are open here. If one is, hold the stack below `topClear - LABEL_HEADROOM_PX`.

**Check, in Chrome:** the breadcrumb from a plant's page, a room chosen in search from the house and from another room, `/house?space_id=…`, no 3D, the Simple view saved.

### Task 7: Browser check, speed, and stop

- [ ] `/browser-check` on a throwaway account: the ticket's *(UI)* rows at the five widths in frames, never resizing the window; a window 600px tall; each §10 "Step 2" line.
- [ ] Speed on the full house (twelve rooms, two outdoor, every place filled): frames a second through opening and leaving, three runs each, measured as the house was. Under 60 comes to Rob before anything is traded away.
- [ ] **Stop.** Show Rob each screen and how it works. Fix what he finds until he says it is right.

### Task 8: Tests

- [ ] `tests/utils/house/view.test.ts`, `layout.test.ts`: every address case; the block and column counts of §10's table at all six windows.
- [ ] `tests/hooks/useHouseView.test.tsx`: marked by opening and by search; not marked from a quick look, another page or Back; Forward after leaving keeps the mark; plant page → breadcrumb → Home → Back → back chip gives the house; a bad id replaced; a room that goes leaves once, and takes no focus out of an open dialog.
- [ ] `tests/hooks/useHouseSteps.test.tsx`, `useLevelEscape.test.tsx`, `useShowsWeather.test.tsx`: order, a turn back at each step, no first frame; Escape yields to a menu, dialog and search, and is ignored from the top bar.
- [ ] `tests/utils/home/{roomWords,view}.test.ts`, `tests/utils/focus.test.ts`; `tests/components/house/{RoomDetails,RoomLabel,DetailsColumn}.test.tsx`; `tests/components/home/{HouseSkeleton,StandInNotice}.test.tsx`; the main menu's.
- [ ] `tests/scene/house/list.test.ts`, `plan.test.ts`, `builder.test.ts`, `tests/scene/layers.test.ts`: the list; raised walls and posts for a corner, an edge and a middle room; pictures once; the piece cap.
- [ ] `tests/scene/stage.test.ts`: one room drawn at the end and the same number of lights; still so after a resize, a posture change and a new plant; a click outside the room does nothing; points follow a moved room; Back half way reports whole once; the open room removed; a snap before the first frame.
- [ ] `tests/components/House.test.tsx:302`: `space_id` now opens the room. A press that closes a menu opens nothing. The drawing lost in a room: the notice has focus, no scroll.
- [ ] `tests/pages/house.spec.ts:159`: the new Tab stops. New: open and leave by keyboard; browser Back (the test that holds the new rule); a reload; care from a tile; archive refused, then done; the skip link and back.
- [ ] `tests/pages/overflow.spec.ts`: the room level at every width with a long name, twelve plants, and no plants.

### Task 9: Docs, gate, PR

- [ ] `CLAUDE.md`: §8.13's second row under "v3 design", word for word; "There are three" lookup exceptions become two; the quick look's Escape. Room level doc: step 2 as built. House doc: §6.4's card, its labels, and `onHeroHome`. Shell doc: the notice's way back, the menu's switch, the weather pill. `/sync-tech-design-doc` on all three.
- [ ] The prototype changes only if Rob changes something in Task 7, with before and after shown to him.
- [ ] Gate in order: `./scripts/run_tests.sh` and typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices` (Rails review not needed: no backend change), the reuse check, `./scripts/lint.sh`, commits on Rob's word, `/code-review high` against TICKET-150's branch, narrow follow-ups, screenshots (house before, room after; an empty room; 1024 and 1920), then the PR on `ticket-150-plant-actions-context`, "Stack: 2 of 4", with the speed numbers.

**Commits:** this plan; the address and the left block; rooms that come apart; the stage opens a room; the room's details; Home's steps, labels and Escape; what else meets the address; tests go with the code they cover; docs.

## Changed during the build

- **Focus on the way out has its own hook, `hooks/useHouseFocus.ts`.** It needs to know the house is whole, which the steps work out from the view, so it could not stay in `useHouseView`.
- **The scene has one clipping plane, at the underside of the floor**, as the 3D test has. Without it the door frames hung below the room while the walls rose. It is there from the start, so nothing recompiles.
- **The list link's address is left for the Simple view to arrive at.** The house is still on the page as the two views cross over, and was marking it as already gone to, so the list stayed at the top instead of going to the room.
- **The walls run on a clock of their own** (Rob's local check). Tied to the rooms' slide, as in Task 2, they shot up in the last part of it, and on the way out dropped in the first 150ms, because the app's easing is front-loaded and the 3D test's is not. Now they are a second `expressive` tween: opening, it starts once the rooms are 85% apart (`ROOMS_CLEAR_AT`); leaving, the walls go first and the rooms close once they are half down (`WALLS_LOW_AT`). `wallRise` is gone.
- **A room asked for while the house is still opening waits for it.** Going to a room from search straight after signing in left the shut house standing beside the room's details.
- **A slow frame could strand the move** (found by the browser tests). When one frame outlasted the walls' tween nothing asked for the next, so the house never closed. The stage now keeps drawing when a frame has started the next part of the move.
- **Many waiting plants could push the tiles out of reach** (found by the layout test). The summary stops at three lines, the tiles always keep a tile's height, and in a very short window the whole details column scrolls.
- **From the reviews:** the label's name and "+n more" gained a 24px press area; Add a plant and ⋮ beside a room's name became `RoomActions`, shared by both views; the slide's curve uses three.js's own `smoothstep`.
- **From the pre-review:** leaving a room's address before the first frame brings the title, cards and labels straight back (no drawing would have reported it); a dialog on its way out no longer counts as modal, so a room chosen in search takes focus under reduced motion too; the menu's switch no longer pulls someone back to Home once they have moved on; the weather pill waits to know the room.

## Risks

- **`stage.ts` is 1,457 lines** and gains a third state. The sums go in `list.ts` and `layers.ts`; splitting the rest is not part of this ticket.
- **Speed:** every room is drawn and its shadow redrawn while the rooms move. If it slips, the shadow's redraw rate is the first thing to offer Rob.
- **Hiding by layer fails silently.** A mesh made later shows through, and a light left off changes the light count. Both are pinned by stage tests.
- **Two effects reading one address** (the mark, the clean-up) could replace each other's entry. They live in one hook, and a room's entry is either marked, dropped or closed, decided in one place.
- **Raised walls start below the floor.** The test hides that; here the canvas is taller. If a wall's foot shows, it is clipped by rising later, and Rob sees it in Task 7.
- **TICKET-140** changes the same framing code. Whichever lands second merges the other.
