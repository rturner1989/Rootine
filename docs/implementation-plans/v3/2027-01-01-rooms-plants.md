# The Room's Plants: Implementation Plan

> **For agentic workers:** built inline with superpowers:executing-plans, manual flow: Tasks 1 to 5 straight through, then **stop and show Rob**. Tests (Task 6) and the gate (Task 7) only after his OK. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An open room draws up to eight of its plants, tags them, and lights a tile and its plant together.

**Architecture:** `houseRooms` is told which room is open and gives that room up to eight plants. The stage already grows plants in and out in place; while a room opens it holds the new ones until the walls are up. Each drawn plant gets a page element that the stage places, holding its tag, ring and gold dot. Home holds which plant is lit and tells both sides.

**Tech Stack:** React 19 with the Compiler, Motion, three.js 0.187, Vitest, Playwright. No server change, no new package, no new query.

**Ticket:** [TICKET-152](../../tickets/v3/TICKET-152.html). **Spec:** [The room level](../../tech-design-docs/v3/2026-12-31-room-level.md) §6.4 (steps 2 and 3), 6.8, 6.9, 6.12, 6.15, §8.4, 8.12, §10 (by section, and step 3). **Design:** the private prototype's room view for the tile; the 3D test's room list for the tags and the glow.

**Branch:** `ticket-152-room-plants`, off `ticket-151-room-opened`. Stack 3 of 4. **Gate:** standard.

## Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| Where "which plant is lit" lives | `Home.tsx`, not `House.tsx` as the ticket says | The tiles are drawn by Home (`Home.tsx:404`), beside the house and not inside it, so Home is the nearest parent of both |
| What re-renders on a hover | Home, the house and the room's tiles, once per change of plant and never per pointer move | The ticket wants only the two that care. The Compiler skips the rest of Home; Task 5 measures it |
| Who holds the new plants back | The stage, until the walls are up | It alone knows when they are. A new plan (a room added or gone) is never held |
| When the extra plants go | As the walls sink, on the same `expressive` clock | The house is whole as soon as it is today |
| When tags show | The stage marks a tag placed once the room stands alone, its walls are up and its plants have grown | "Tags arrive last", with no timer in React to keep in step |
| Ring and gold dot in a room | In the same element as the tag, so they arrive with it | On the house they already leave with the callouts |
| Strips that hide a label | In a room, the left block after the rail's 84px | The house hides any label left of its cards (`stage.ts`, `write`), which is where a room stands |
| Which tags stack | All of them with four or fewer plants; none with more | With more, only one shows, and a hidden tag must not push it up |
| The tag's look | The test's: paper pill, 9px, weight 800, capitals, name in `ink`, state in its `HEALTH_LOOK` colour, no stem | On how the scene looks the test wins |
| A tile lit from outside | `data-lit` on the tile, beside `:hover` in `plant-tile` | Same shadow layers in the same order, so the edge fades |
| Focus in a tile | Lights its plant only when `:focus-visible` | A mouse press leaves focus behind; its glow would stay after the pointer has gone. Whichever moved last decides, as on the house |
| `houseRooms`' third argument | Becomes `{ keepPlantId, openRoomId }` | The ticket asks for both to read clearly at the call site |

## Global Constraints

- Eight places a room; five on the house. Past eight: needing care first, most days late first, then the rest by date added.
- Tags: every plant when the room draws four or fewer, else only the one pointed at. "Needs care" is a non-empty `care_due`; a watering left to the rain is not in it.
- `quick` for the glow and the tags, `expressive` for plants growing. Under reduced motion plants and tags are simply there; fades still fade.
- The drawing takes no focus. Tags are `aria-hidden` and let the pointer through. Nothing moves or lifts on hover.
- Piece cap 400 with every place filled. The number of lights never changes. Three.js stays in `scene/`.
- No hand-written memo, no page lookups, no new context.

## Review Focus

1. Back pressed while the walls rise: the held plants never appear, and the house has its five (Task 2).
2. A plant watered from its tile while others still grow: it eases, none restarts or jumps (Task 2).
3. The lit plant is deleted, or leaves the eight: no glow is left, and no other tile lights (Task 4).
4. A room reopened after leaving with the pointer on a tile: nothing is lit (Task 4).
5. A tag at the left edge of the block at 1024px: whole, and clear of the rail's strip (Task 3).

## File Structure

| File | Change |
|---|---|
| `client/src/utils/house/rooms.ts` | The one rule, told the open room |
| `client/src/utils/house/layout.ts` | `RAIL_PX = 84`, a comment there today |
| `client/src/scene/stage.ts` | Holds new plants, lights one plant, reports the plant pointed at, places tags |
| `client/src/scene/house/builder.ts` | Says whether rooms still fit its plan |
| `client/src/components/house/PlantTag.tsx` | **Create.** One plant's tag, with its ring and dot |
| `client/src/components/house/PotMarks.tsx` | **Create.** The ring and gold dot, out of `PlantLabel.tsx:62-68`, for both |
| `client/src/components/house/PlantLabel.tsx` | Uses `PotMarks` |
| `client/src/components/home/PlantTile.tsx`, `client/src/globals.css` | `isLit`, `onLight`; `plant-tile`, `plant-tag` |
| `client/src/components/house/RoomDetails.tsx`, `client/src/components/House.tsx`, `client/src/pages/Home.tsx` | Carry the lit plant |

**Reused as they are:** `glow.ts` (`setGlowing` takes any object, so the file the ticket lists needs no change), `stackCallouts` (`labels.ts:7`), `HEALTH_LOOK` (`utils/plant/health.ts:5`), `keepElement`, the `house-label` utility, the builder's growing and shrinking (`builder.ts`, `update` and `pose`), `leftBlockWidth` (`utils/house/layout.ts:14`), the page a plant's click opens (`House.tsx`, `choosePlant`).

### Task 1: Who is drawn

**Files:** `utils/house/rooms.ts`, `pages/Home.tsx`

**Interfaces, produced:**

```ts
PLACES_PER_ROOM = 8
MOST_TAGS = 4
houseRooms(spaces: Space[], plants: Plant[], drawn?: { keepPlantId?: number | null; openRoomId?: number | null }): HouseRoom[]
```

- [ ] The open room: plants due by `byCareNeeded` then `byAdded`, then the rest by `byAdded`, cut at `PLACES_PER_ROOM`, and returned by `byAdded` as today. It ignores `keepPlantId`, so it never sends a ninth. Every other room is unchanged, `needCare` and `moreDue` too.
- [ ] Home passes `openRoomId` from `stageView`, so the eight are asked for as the move starts, and are there from the first frame after a reload.

**Check:** a room of 12 in the console and on screen: 3 due, then 10 due.

### Task 2: Plants grow in last

**Files:** `scene/stage.ts`, `scene/house/builder.ts`, `components/House.tsx`

**Interfaces, produced:**

```ts
HouseModel.fits(rooms: HouseRoom[]): boolean     // same plan, so update() will do
```

- [ ] `show` while a room is opening (`focused` is a room, and `apart` or a wall still to rise is short of 1): a new plan goes through at once; anything else waits in `latestRooms`. `drawHouse` shows it on the frame the walls are up.
- [ ] House runs its `focus` effect before its `show` effect, so the stage knows the room is opening before it is handed the eight.
- [ ] Leaving holds nothing: the extras shrink as the walls sink.
- [ ] Once the room is ready, the stage asks again what a still pointer is over.

**Check, in Chrome:** open and leave a room of 8, of 12 and a garden; Back half way; water a plant from its tile during the growth; reduced motion.

### Task 3: Tags, ring and dot

**Files:** `PlantTag.tsx`, `PotMarks.tsx`, `PlantLabel.tsx`, `House.tsx`, `stage.ts`, `globals.css`

**Interfaces, produced:**

```ts
PotMarks({ needsCare, hasDot, dotPulse }: { needsCare: boolean; hasDot: boolean; dotPulse: number })
PlantTag({ plant, isShown, hasDot, onElement }: {
  plant: Plant; isShown: boolean; hasDot: boolean
  onElement: (plantId: number, element: HTMLElement | null) => void
})
Labels = { rooms: Map<number, HTMLElement>; plants: Map<number, HTMLElement>; tags: Map<number, HTMLElement> }
```

- [ ] House draws the open room's tags in a layer of their own, `aria-hidden`, while the room's details show (`isRoomShown`, from Home). The layer leaves in `quick`, before the scene moves.
- [ ] `isShown` is "four or fewer drawn, or this one is lit". The ring and dot show either way. The dot does not pulse in a room: the pulse answers a press on the medal.
- [ ] The stage places tags as it does callouts, 20px apart when stacked, between 84px and the left block's edge, and marks one placed only when the room is ready. One placed stays placed through later changes.
- [ ] A name too long for the block is cut with an ellipsis at 220px, as a callout's is.

**Check, in Chrome, beside the 3D test:** rooms of 0, 3, 6 and 12; two tags that would overlap; a 40-letter name at 1024px; a medal's plant; a plant left to the rain.

### Task 4: A tile and its plant light together

**Files:** `PlantTile.tsx`, `RoomDetails.tsx`, `Home.tsx`, `House.tsx`, `stage.ts`, `globals.css`

**Interfaces, produced:**

```ts
// PlantTile and RoomDetails; on the tile both are optional, as the Simple view lights nothing
isLit?: boolean
onLight?: (plantId: number | null) => void
// RoomDetails and House
litPlantId: number | null
onLight: (plantId: number | null) => void
// Stage
lightPlant: (plantId: number | null) => void
```

- [ ] The tile reports on pointer enter and leave, and on `:focus-visible` arriving in it and leaving it, its menu included.
- [ ] In an open room the stage reports the plant under the pointer through `onPoint`, with no room, so no room lights.
- [ ] `lightPlant` moves the glow at once and fades it only when nothing is lit, in `quick`. Lighting a room takes the glow back. A plant that is not drawn gets none.
- [ ] Home forgets the lit plant when the room's details go.

**Check, in Chrome:** point at a tile, a plant, a tile past the eight; Tab through a room; click Water, then move away; delete the lit plant.

### Task 5: Browser check, speed, and stop

- [ ] `/browser-check` on a throwaway account: the ticket's *(UI)* rows in rooms of 0, 3, 6 and 12, at the five widths in frames, never resizing the window; each §10 "Step 3" line.
- [ ] Speed on the full house, every place filled: frames a second opening and leaving, three runs each. And the first opening in a house where nothing is due, where a plant's materials are drawn for the first time. Under 60 comes to Rob before anything is traded away.
- [ ] The cost of one hover change in the React Profiler, in a room of 12.
- [ ] **Stop.** Show Rob each screen and how it works. Fix what he finds until he says it is right.

### Task 6: Tests

- [ ] `tests/utils/house/rooms.test.ts`: §10's table for §6.8, row by row; the other rooms keep five; never nine; a plant left to the rain is not due; every room kind has eight places (`tests/scene/house/`).
- [ ] `tests/scene/house/builder.test.ts`: `fits`; five, then eight, then five again with no new plan, each kept plant in its place, under the piece cap with the raised walls.
- [ ] `tests/scene/stage.test.ts`: plants held until the walls are up, and not after Back; a new plan is not held; new plants in the open room drawn, other rooms still out; the glow on one plant, through a posture change, gone with the plant; the plant reported once; tags placed only when ready, inside the block, stacked with four, not with five.
- [ ] `tests/components/house/{PlantTag,PotMarks,PlantLabel,RoomDetails}.test.tsx`, `tests/components/home/PlantTile.test.tsx`, `tests/components/House.test.tsx`: when a tag shows; a ring only when care is due; lit by pointer and keyboard, not by a mouse press's focus; nothing in the drawing takes focus; the drawing's name.
- [ ] `tests/pages/house.spec.ts`: Tab reaches each plant of a room once; water from a tile and its ring goes. `tests/pages/overflow.spec.ts`: a room of four with long names at every width.

### Task 7: Docs, gate, PR

- [ ] Room level doc: step 3 as built, and §8.4's line reference. House doc: §6.4 and the callouts say "on the house" where a room now differs. `/sync-tech-design-doc` on both. `CLAUDE.md`: nothing expected; checked again at the end.
- [ ] The prototype changes only if Rob changes something in Task 5, with before and after shown to him.
- [ ] Gate in order: `./scripts/run_tests.sh` and typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices` (Rails review not needed: no backend change), the reuse check, `./scripts/lint.sh`, commits on Rob's word, `/code-review high` against TICKET-151's branch, narrow follow-ups, screenshots (a room before and after, a tile and plant lit), then the PR on `ticket-151-room-opened`, "Stack: 3 of 4", with the speed numbers.

**Commits:** this plan; who is drawn; the stage holds, lights and tags; tags, ring and dot on the page; the tile and its plant; tests go with the code they cover; docs.

## Changed during the build

- **`PotRing`, not `PotMarks`.** Sharing both marks sent the medal's pulse through two components that did not use it, which the prop-drilling check fails. The ring alone is shared, and fades out once its plant is cared for; each label draws its own dot.
- **From the pre-review:** a tile whose plant is not drawn leaves nothing glowing; a still pointer is asked again after going straight to another room; a tag fades out with its plant.
- **`onLight(plantId, isLit)`, not `onLight(plantId | null)`.** The drawing reports the pointer leaving after the tile has reported it arriving, so a bare `null` put out the new light. Letting go now names the plant, and only that plant's light goes out.
- **In a room the lit plant decides a tile's green edge, not hover.** Once a plant is watered its tile moves away and another slides under the still pointer: both showed green. `data-lit` is now true or false in a room, and hover counts only where nothing sets it.
- **A tag stops 8px short of the details.** At 1024 and 1200px a long one touched the first tile.
- **Focus leaving a tile puts nothing out while the pointer is on it.** Opening its ⋮ with the mouse moves focus to the menu's panel, drawn outside the tile, and the light went out under the pointer.

## Risks

- **New plants are built as they grow in,** up to eight at once, where TICKET-151 built nothing during a move. The walls are still by then, so a slow frame costs least there. If the first one stutters, the plants' materials are compiled after the house's first frame.
- **Two effects in House change order** (`focus` before `show`). A room that arrives and is opened in the same update is covered by the fade to a new plan; a test holds it.
- **A tag raised above another has no stem** to say whose it is. Rare with four plants; Rob judges it in Task 5.
