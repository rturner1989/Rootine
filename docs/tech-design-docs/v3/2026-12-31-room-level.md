# The room level

**Author:** Rob · **Date:** 2026-12-31 · **Status:** Draft
**Ticket(s):** TICKET-150 to TICKET-153

> **Skimming, or checking whether this affects something else?** Read 1, 5 and 7.
> **Building or reviewing?** Read 6, 8, 9 and 10.

## 1. Outline

**What we have now.** Home's house view shows the whole house, with only the plants that need care, and a quick look at one of them. A room cannot be opened: "+n more" is a count, a house with rooms cannot restore an archived space, and the wheel and arrow keys do nothing.

**What we want to achieve.** A person opens a room and the house breaks apart around it: the room stands alone with every plant in it, a tile for each beside it, and its own actions. They step from room to room, and the browser's Back button, a reload and a link to the room all behave.

**How we're doing it.**

- A room has its own address, `/spaces/3`, drawn by the same Home as `/`. Going in adds a history entry; stepping sideways replaces it.
- The scene follows the 3D test: rooms separate, back walls rise, the camera frames one room. The page follows the prototype.
- The room's details are the Simple view's room: the same tile, facts line and actions. Plant edit and delete move into a context.
- No server change.
- **Rough size:** about half of the house step, most of it in the scene. Nothing has to land first.

## 2. Links

| What | Link |
| ---- | ---- |
| Scope source | Step 5 of the v3 build order, the `carried-forward.md` rows naming the room level, and Rob's decisions of 31 December 2026 and 1 January 2027 |
| Designs | The private v3 prototype (link held locally): its room view, decision log and gap list. Its house and rooms are a flat stand-in for the 3D ones |
| Visual decisions made here | In the prototype: tiles with the Simple view's menu and Water anyway; Archived opening the dialog; the stepper's limit; widths below 1512px; an empty room's empty state, with no summary. In its decision log only: the archive toast's words and the rail's pictures |
| 3D test | The second three.js trial in its paper look, outside the repository: "the test" below. Where this doc and the test differ on how the scene looks or moves, the test wins |
| Earlier docs | [The 3D house](2026-12-24-three-js-house.md), [Shell and Simple view](2026-12-23-shell-and-simple-view.md), [Server foundations](2026-12-21-server-foundations.md) |

## 3. Definitions

| Term | Meaning |
| ---- | ------- |
| Level | What Home's house view shows: the whole house, or one room. |
| Room, space | One thing. The data and the actions say space ("Add a space"); the house and this view say room. |
| House order | Rooms by the date they were added, then id (`client/src/utils/house/rooms.ts`). |
| Needs care | A plant whose `care_due` is not empty. A watering left to the rain is not in it. |

## 4. Scope

### In scope

- **The address and the ways in and out:** click, label, "+n more", wheel, arrow keys, back chip, Escape, browser Back, reload.
- **The scene:** rooms separating, walls rising, framing, stepping, every plant in the room, tags, ring, gold dot.
- **The page:** left block and details at every width, rail, stepper, tiles, empty room.
- **Actions:** room edit, archive and delete, archived spaces, the plant actions context.
- **Keyboard, screen readers, reduced motion, loading, no 3D, search, the weather pill.**

### Out of scope

Each is a row in `carried-forward.md`.

- **A plant opening in place from a room.** Tiles and drawn plants open the current plant page until the plant level, the next step (Rob, 31 December 2026).
- **The journal beside a room,** and prefetching it: it has no room filter or in-place view yet. Journal.
- **The guided setup's "Getting around" step.** Setup and arrival.
- **Furniture for the five borrowed kinds of room.** TICKET-141 (§8.11).
- **Zoom, pan and a full turn.** TICKET-140 (§8.11).
- **Drawing a ninth plant.** A room has eight places (§6.8).

## 5. What we're building

**The room level of Home's house view:** one room opened from the house, with its plants, its tiles and its actions, and a way to step to the next.

**New and changed interfaces:** none. Every request it makes exists (§9).

**Other changes**

- **Address:** on the house, `/spaces/3` means a room is open (§6.1); a room, its label and "+n more" open it (§6.2).
- **Scene:** a third thing to show, rooms that move, walls that rise, one room drawn (§6.4, §8.1 to §8.3).
- **Page:** rail, stepper, the room's details, plant tags (§6.5 to §6.8); archived spaces open from the rail (§6.10).
- **Plant actions** become a context round both of Home's views (§6.11, §8.6).
- **Search** gains Go to › Rooms; **the weather pill** hides in an indoor room (§6.14).
- **New files:** eight room pictures (§8.7). **Standards:** four `CLAUDE.md` changes (§8.13).

## 6. Front-end considerations

Each section's edge cases and finer mechanics are in §10, under its number.

### 6.1 A room lives in the address

- **What:** `/spaces/3`. On the house it means that room is open. On the Simple view, shown for any reason, it means arrive at that room, as today.

  | Case, on the house | What happens |
  |---|---|
  | Opening a room from the house | adds a history entry |
  | Stepping to another room | replaces the entry |
  | Back chip, Escape, wheel or arrow up on the first room | goes back, when the room was opened from the house; otherwise replaces the address with `/` |
  | Browser Back | returns to where the person was |
  | A room chosen in search, or reached by a link | a new entry. It counts as opened from the house only if the whole house was showing, with no room or quick look open |
  | The main menu's switch of view, on Home | goes to `/`, replacing the entry: the other view starts fresh |

- **Why the address:** Back is the natural way out of a view that arrives in place, and the same address works on the Simple view, which already shows every room.
- **One page, three kinds of address:** the same mounted Home draws `/`, `/spaces/3` and a plant's quick look, `/plants/7/summary` (house doc §6.9), so nothing that treats a new path as a new page (the slide, focus, closing dialogs) acts between them.
- **Why a path:** Rob's choice, 2 January 2027; both were queries until TICKET-154.
- **Why stepping replaces:** the wheel can pass several rooms in a few seconds. Back, the back chip and Escape then all mean "up one level".
- **Why the switch drops the room:** a room reached on the Simple view would otherwise open unasked on switching to the house.

### 6.2 Getting in and out

- **Design:** the prototype's house, its room labels and its room view.
- **What:** From the house, a room opens by a click on it (floor, walls or furniture; a plant still opens its quick look, and the plot Add a space), by its label's name and its "+n more", which become buttons, and by wheel or arrow down, which opens the first room in house order. The ways out are §6.1's; the back chip reads "Back to the house".
  - **Focus** goes to the back chip on the way in. On the way out it lands on what opened the room; after a step, or when no control opened it, on the name button of the room that was open last.
- **Why the first room:** the prototype and the test both do it, and a wheel has no target.

### 6.3 The page at room level

- **Design:** the prototype's room view. Its sizes are the design: rail to 84px, the room between 150px and 555px, details from 600px.
- **What:** The headline, the cards, the house's labels, the plot and the move buttons go, as for the quick look. In their place:
  - **The left block,** the rail and the room, is 41% of the page column, never more than 600px. Its first 84px is the rail; the stepper sits under the room.
  - **The details** take the rest: heading, then tiles in as many 176px columns as fit: three at 1024 and 1200, four at 1440 and 1512, five from 1920.
  - **Nothing scrolls the page.** The tiles scroll inside the details and the rooms inside the rail.
- **Why shrink below 1512:** at a fixed 600px the tiles get two columns at most at 1024. From 1512 up this is the prototype exactly; its room view was never tried below.

### 6.4 The move

- **Design:** the 3D test's room list.
- **What:** In three steps, as the quick look opens:
  1. The headline, cards, labels and move buttons fade while the house holds still.
  2. The house breaks apart: the other rooms slide off toward the viewer, in house order, whole. The camera frames the opened room in the left block. Once the rooms are clear its back walls rise to full height and its other plants grow in (§6.8).
  3. The back chip, rail, stepper and details arrive, then the plant tags.

  Leaving runs the other way, and the house's own elements return once the scene says it is whole.
  - **At room level** the room is fully lit and nothing dims; the house cannot be turned or tilted. No part of another room shows (§8.3).
- **Why three steps, where the test starts everything at once:** the quick look was rebuilt as three steps and signed off, and a second way of leaving the house should move like the first.

### 6.5 The rail and the stepper

- **Design:** the prototype's rail and stepper: Add space pinned on top, a tile for each room with a coral dot when it needs care, Archived last, the open room's frame sliding from tile to tile, "Room 2 of 5" under the room.
- **What:** As drawn there, in house order. What the build settles:
  - **A room's tile shows a picture of that kind of room** (§8.7), where the prototype has the same flat box for every room: it tells rooms apart when names are cut short.
  - **A stepper button at its end is marked unavailable,** as the turn buttons are. Previous on the first room does not leave for the house.

### 6.6 Moving between rooms

- **Design:** the prototype's wheel and keys, with the test's pause between steps.
- **What:** Four ways, all the same step: a rail tile, the stepper, the wheel, the up and down arrow keys. The camera travels to the next room; the details change with a fade.

  | Wheel or arrow, with the pointer or focus | What happens |
  |---|---|
  | over a list that can still scroll that way (the house's cards, a room's tiles or rail) | the list scrolls |
  | over a list at its end | a new gesture steps; one that began by scrolling never does |
  | on the house (no quick look), down | the first room opens |
  | in the first room, up | back to the house |
  | on the house, up; in the last room, down | nothing |

  - **A gesture** is a run of wheel events close together; what it does first, scroll or step, is all it does. One push is one step: a second flick steps again at once, the run-on after a flick never does, and a wheel kept turning steps again after a pause. A held arrow key steps once.

### 6.7 The room's details

- **Design:** the prototype's room view, right-hand side.
- **What:** Built from the Simple view's room (`client/src/components/home/Room.tsx`): the same facts line, summary rule, Add a plant, ⋮ menu, tile and tile order. What differs:
  - **The name** is the large display heading.
  - **The summary** is 21px, as the prototype's lead lines are. For a room with nothing waiting it reads "All quiet in here. Everyone is looked after."; the Simple view's stops at the first sentence.
  - **An empty room** has no summary, as in the Simple view, and shows the app's empty state in the middle of the column: a plant's picture, "No plants in here yet", the Simple view's line about the room, and a green Add a plant. The one beside the name is hidden until there is a plant.

### 6.8 Plants in the room

- **Design:** the prototype's room drawing; the test for the plants.
- **What:** The room draws every plant in it, healthy ones too, up to its eight places.
  - **Past eight,** plants that need care come first, the most days late first, then the rest in the order they were added: the house's rule, since a person acts on what they see. Every plant has a tile either way.
  - **Tag:** the plant's name and its state in a word, in the state's colour. Every plant shows its tag when the room draws four or fewer; with more, only the one pointed at.
  - **Ring and gold dot** follow the house's rules: a coral ring under a plant that needs care, the gold dot on the picked medal's plant.
  - **A tile and its plant light together.** Pointing at a tile, or moving keyboard focus into it, puts the green glow round its plant; pointing at the plant gives its tile the emerald edge a hovered tile has. Nothing moves.

### 6.9 Tiles

- **Design:** the prototype's room tiles, changed here: they gain the Simple view's ⋮ and Water anyway.
- **What:** The Simple view's tile, whole (`client/src/components/home/PlantTile.tsx`), in the Simple view's order. Care from it is the Simple view's (shell doc §6.10); the plant in the drawing eases to its new posture and loses its ring when the refreshed plant arrives. It opens the plant's page (`/spaces/3/plants/7`), leaving Home; Back returns here.
- **Why one tile:** two tiles for one plant would be two components to keep in step.
- **Why the old page:** the plant level is the next step and replaces it; a quick look from a room would be built to be thrown away.

### 6.10 Room actions and archived spaces

- **Design:** the prototype's room heading and rail; its Archived tile opens the dialog.
- **What:** The heading's ⋮ is the same menu as on the house and the Simple view, through the same context.

  | Action | In the open room |
  |---|---|
  | Archive space | refused while it has plants, in the server's words; otherwise the canvas fades to the house, with the toast |
  | Delete space | after its confirm, the same fade |
  | Add a space, from the rail, or from search with a room open | the new room opens, replacing the entry |
  | Archived, on the rail | opens the archived spaces dialog. A restored room joins the house and the rail, and the open room stays |

  - **The archive toast** on the house, while rooms remain: "{Name} archived. Its history is kept. Open any room to restore it from Archived."
- **Why a dialog:** restoring and adding a space open the same way everywhere (prototype decision 98).

### 6.11 Plant actions

- **What:** A tile's Edit plant and Delete plant ask a context, which owns the two dialogs and what they say when they finish. Home puts it round both views. Each view keeps its own rule for where focus lands:

  | After | Simple view, as today | Room level |
  |---|---|---|
  | Edit, saved or cancelled | the tile's ⋮ | the tile's ⋮ |
  | Edit that moves the plant to another room | that tile's ⋮ in its new room | the room's heading; the tile has gone |
  | Delete | the room's heading | the room's heading |

  - A plant moved out of the open room shrinks out of the drawing; the room stays open.
- **Why a context:** a second view opening the same two dialogs would build the action twice (`CLAUDE.md`, "Prop drilling"). The current plant page keeps its own until the plant level.

### 6.12 Keyboard and screen readers

- **What:** The stops at room level, in order: the skip link; the back chip; the rail; the stepper; then the details (Add a plant, ⋮, and each tile's link, care buttons and ⋮; in an empty room, ⋮ and then the empty state's Add a plant).
  - **The drawing is a picture** named for the room, "Living Room, 4 plants". Its plants answer the mouse and take no focus: the tiles reach every plant.
  - **A change of room is announced:** "Bedroom, room 3 of 5". Focus stays on the control that was pressed; if it was inside the room that left, it goes to the new room's heading.
  - **Escape and the arrow keys** work with focus anywhere in Home's house region or on the page itself, not from the top bar. A menu, a dialog or search takes them first. The quick look's Escape gains the same.

### 6.13 Loading, no 3D, reduced motion

- **Design:** the prototype's room skeleton.
- **What:** Opening a room, or stepping, loads nothing: Home's lists hold every room and plant.

  | Case | What shows |
  |---|---|
  | Home loads with a room in the address | a skeleton in the room view's shape, "Loading this room's plants…"; then the room fades in where it stands apart, with no break-apart |
  | The house cannot be drawn, or the saved view is Simple | the Simple view, at that room; if lost mid-visit, without scrolling |
  | Reduced motion | rooms, camera, walls and plants snap to place; fades still fade; the ring stops |

### 6.14 Search and the weather pill

- **What:**
  - **Search everything** gains "Rooms" under Go to, which opens the first room in house order and is absent with no rooms. A room in the results opens that room.
  - **The weather pill** shows on Home as today, except while the house shows an indoor room.
- **Why:** weather shows where it has a purpose: the house and outdoor spaces (prototype decision 14).

### 6.15 Motion

- **What:** Every move takes a motion token: `quick` for the glow and the tags, `standard` for the house's elements fading, `large` for what arrives on the page, `expressive` for everything the scene moves. The wheel's pause is a timer, so plain numbers.

## 7. Impact on other areas

**Other screens in this app**

- **The house:** a click on a room, its label's name and "+n more" now open it, and the wheel and arrow keys act (§6.6).
- **A room's address on the house** used to light a room and focus its Add a plant; it now opens the room. That changes where four things land: search's room results, the redirect from `/house?space_id=…`, and the plant page's breadcrumb and room link.
- **The quick look:** its back chip becomes the one both levels use, and Escape works with focus anywhere (§6.12).
- **The Simple view:** its plant dialogs move to the context; nothing a person sees changes. Reached by the skip link, its "Back to the house" returns to a room that was open.
- **The main menu:** its switch of view drops a room or a plant from Home's address (§6.1).
- **The top bar and the archive toast:** §6.14, §6.10.

**Other work**

- **TICKET-140 and TICKET-141:** §8.11.

**Existing data and users**

- None. No request, field or stored value changes.

## 8. Technical highlights and justifications

### 8.1 A room is one more thing to show

- **What:** The two matching types that say what stands in front of the house gain a room: the address's (`client/src/utils/house/view.ts:7`) and the scene's (`client/src/scene/stage.ts:131`). React still owns it: Home reads the room from the address and tells the scene, which moves toward it.
  - **The scene gains three reports** (`client/src/scene/stage.ts:141`): a room was clicked; the opened room has arrived, which the details wait for; the house is whole again, which its own elements wait for.
  - **"Opened from the house"** (§6.1) is state on the history entry, put there by Home and passed on by every replace.
  - **Rules both sides need** are plain functions in `utils/house/`, with no 3D in them: house order, who is drawn, the left block's width.
- **Why:** it is how the house doc left it (§9.3): a level is a state of Home's address, held as an id, so it survives a refetch and a change of rooms.

### 8.2 Rooms that move, walls that rise

- **What:** Three changes to the model the house built.
  - **A room carries its own points,** read through its group, so tags, picking and the glow are right wherever it stands.
  - **Every back wall that is a short stub on the house has an upper part,** built with the house and hidden until its room opens.
  - **A list plan beside the grid plan:** the opened room stays where it is; the others are spaced along the line toward the viewer, in house order.
- **Why built with the house:** the test's one slow frame came as it stepped into a room. Here nothing is made at that moment.

### 8.3 Only the opened room is drawn

- **What:** Once the move has ended, the opened room is the only one drawn, the others hidden, never removed, and the sun and the shadow follow it. During a step, the room being left and the one arriving are drawn.
- **Why:** the test hides neighbours by distance, which holds only at its one framing. Not drawing them is certain, and cheaper than the house.

### 8.4 Who is drawn is one rule

- **What:** The function that picks a room's plants for the house (`client/src/utils/house/rooms.ts:86`) is told which room is open. That room gets up to eight by the rule of §6.8; every other room keeps the house's five. The scene draws whatever it is given and already grows plants in and out without rebuilding.
- **Why:** one owner for the rule, tested without a browser.

### 8.5 Keys and wheel belong to Home's house region

- **What:** The wheel is listened for on the element that holds the drawing and what stands over it. Keys are heard on the document while the house shows, and acted on only when they began in that region or on the page itself, with no menu, dialog or search open. The rule of §6.6 is a plain function that answers scroll, step, leave or nothing.
- **Why:** the test took both for the whole window with no conditions, which would break ⌘K, menus and every other page.
- **First of its kind:** listed in `carried-forward.md`, to become a standard when the plant level steps plant to plant.

### 8.6 Plant actions are a context

- **What:** Built like the space actions (`client/src/context/SpaceActionsContext.tsx`): it serves edit this plant and delete this plant, and draws the dialogs itself, so opening one re-renders nobody. A test counts renders. It also reports the move its own edit dialog saved, unless dismissed, so the Simple view follows that plant and no other; plants are never compared between renders.
- **Why:** §6.11. The Simple view handed both functions through its room component, which only passed them on.

### 8.7 Room pictures come from the picture script

- **What:** The script that renders the plant pictures also renders one picture for each kind of room the house can furnish: eight today. They sit beside the plant pictures, share their fingerprint, and the same test fails on a missing or extra file.
- **Why:** the rail must look the same with no 3D, and a kind's furniture changes only when its model does.

### 8.8 Limits

- **What:**
  - **Speed:** 60 frames a second through the break-apart and a step on the full house, measured as the house was.
  - **Pieces:** upper walls add at most two objects a room. The cap on the full house (400; 277 today) holds.
  - **A change of rooms while one is open** rebuilds the house as today and keeps that room open.
  - **No address survives signing in,** a room's included. Listed in `carried-forward.md`.
  - **Not measured:** a weaker machine, as for the house.

### 8.9 How it is tested

- **What:** The rules of §6.1, §6.3, §6.6 and §6.8 are plain functions, tested row by row without a browser; the scene without a graphics card, as the house is. Browser tests, the layout check at five widths and the moves judged by eye with Rob are listed in §10.

### 8.10 Release order

- **What:** Four tickets, each leaving the app whole.
  1. **Plant actions as a context.** Nothing a person sees changes.
  2. **A room opened and left.** The address; every way in and out but the wheel and arrow keys; the move; the details and tiles; loading and standing in; the weather pill. Until step 3 the room draws the plants the house was drawing, without their callouts.
  3. **The room's plants.** Every plant drawn, tags, ring, gold dot, the tile and plant lighting together.
  4. **Moving between rooms.** Rail and room pictures, stepper, wheel and arrow keys, Add space, Archived and its toast, search.
- **Why this order:** after step 2 a room can be opened, cared for and left. Step 1 is first so its tiles arrive with their menu.

### 8.11 Where TICKET-140 and TICKET-141 touch this

- **TICKET-140** (zoom, pan, a full turn): this build leaves ⌘-wheel and pinch unused for it and takes the plain wheel, as that ticket expects. Its walls that follow the camera can use the upper wall parts of §8.2. Both change the scene's framing code, so whichever lands second merges the other.
- **TICKET-141** (furniture for five more kinds): a borrowed set is plainer at room size than on the house, so it is worth building soon after. Each new kind adds a rail picture; nothing here waits for it.

### 8.12 Conventions the build follows

The project's standards (`CLAUDE.md`), as they stood on this doc's date, where this build could drift.

- **The server owns calculations.** Dot, summary and ring read `care_due`; state reads `health_state`; a held watering reads `left_to_rain`. Order and who is drawn are presentation.
- **No new query key and no fetch:** the room level reads the lists Home loads.
- **Reuse before building.** Tile, facts line, summary rule, Add a plant, space menu, archived dialog and care hook are the Simple view's; the back chip is the quick look's.
- **Elements through refs** (`no-document-lookup`): maps of the rail's and the room's tiles; the key listener knows its region by a ref.
- **Buttons.** A rail tile is an `unstyled` Action (`one-button-look`); the stepper's arrows are `ActionIcon`.
- **Colour contrast.** The rail's coral dot has its `coral-edge` rim and "needs care" in the tile's name.
- **Scene rules.** 3D stays behind the scene wall (`scene-wall`); moves are tweens on the motion tokens (`motion-tokens`); no new scene colour.
- **Docs in the same branch:** this doc, the house doc, the shell doc, `carried-forward.md`, `CLAUDE.md`, the README's counts.

### 8.13 Standards this build changes

Agreed by Rob on 31 December 2026. Each lands in `CLAUDE.md` with the step that makes it true.

| Standard | Change | Step |
|---|---|---|
| Prop drilling | names the plant actions context beside the space one, with its render-count test | 1 |
| v3 design, new rule | "A level of Home (room, plant) may have a path of its own, never a page of its own", with the history rules of §6.1. What holds it is listed there. Until 2 January 2027 it said "never a route" | 2, TICKET-154 |
| Plant pictures | the section and its test cover the room pictures | 4 |
| v3 design, the wheel | "does nothing on the house until the room level is built" becomes: the wheel steps house to rooms and room to room; ⌘-wheel and pinch are left alone | 4 |

## 9. APIs

No interface is new or changed.

### Unchanged but relied on

- `GET /api/v1/plants`, `GET /api/v1/spaces`: every room and plant, loaded by Home. `GET /api/v1/spaces?scope=archived`: the Archived tile's count and the dialog.
- `POST /api/v1/plants/:plant_id/care_logs`: care from a tile, with `care_type` and `narration`.
- `POST /api/v1/plants`, `PATCH` and `DELETE /api/v1/plants/:id`: Add a plant; Edit plant, which also moves it; Delete plant.
- `POST /api/v1/spaces`, `PATCH` and `DELETE /api/v1/spaces/:id`, `POST` and `DELETE /api/v1/spaces/:space_id/archive`: room actions and restore. Archiving a room with plants answers 422 with the message the toast shows.
- `GET /api/v1/plants/:id`: prefetched from a tile, as on the Simple view.
- `GET /api/v1/spaces/presets`: Add a space. `GET /api/v1/achievements`: the gold dot.
- `GET /api/v1/weather`: the pill.

## 10. Notes for the tickets

Finer points for whoever builds each slice, by the steps of §8.10. Each ticket rereads its slice against the code, the prototype's source and the test.

### Edge cases and mechanics, by section

Part of the design, and as settled as sections 6 and 8: kept here so those read in one sitting. A ticket that builds a section builds these with it.

**§6.1 The address**

| Case | What happens |
|---|---|
| The Simple view at a room's address | scrolls to that room and focuses its heading, once per navigation, as today |
| Reload | the room, arriving without the break-apart (§6.13) |
| An id that is not a room of theirs, on the house (archived, deleted, someone else's, not a number) | dropped once the rooms have loaded; the house shows |
| `/?space_id=3` or `/?plant_id=7`, an old link | goes on to `/spaces/3` or `/plants/7/summary`, replacing the entry and keeping the rest of the query; with both, the plant wins |
| The open room is archived or deleted, here or in another tab | leaves as the back chip does; the canvas fades to the whole house and focus goes to the page's heading (§8.1) |
| Between a quick look and a room, either way | no joined move: the canvas fades and the new view arrives as after a load |
| The skip link, from an open room | the Simple view at that room, `/spaces/3?view=simple`, a new entry |
| That Simple view's "Back to the house" | goes back, when the skip link brought the person here; otherwise drops `view` alone. Today it goes to `/` |
| A room's link opened while signed out | the whole house: signing in does not keep the address (§8.8) |

- On the house, Back to an earlier room's address did nothing before; the address rule fixed that.

**§3 and §4**

- The house's tab order uses house order already.
- The journal's chip beside a room is out of scope with the journal itself.

**§6.2 Getting in and out**

- The label's name button reads "Open Living Room, 4 plants · Bright light · average humidity, 2 need care". Its Add a plant and ⋮ stay beside it.
- Wheel or arrow down opens the first room whichever room the pointer is over.
- A click on the drawing outside the opened room does nothing, as in the prototype.
- The back chip is top left, as at every level.
- "No control opened it" covers the wheel, a click on the drawing, a reload and a link.
- A turned or tilted house swings home as the room opens, and is at its home angle on return, as in the test.

**§6.3 The page at room level**

- The left block is rounded down to a whole pixel. The room is framed between 25% and 92.5% of the block, centred in its height.

  | Window | Left block | Details | Tile columns |
  |---|---|---|---|
  | 1024 | 400px | 576px | 3 |
  | 1200 | 472px | 680px | 3 |
  | 1440 | 570px | 822px | 4 |
  | 1512 | 600px | 864px | 4 |
  | 1920, 2560 | 600px | 952px | 5 |

- From 1512px up this is the prototype exactly, and the page column stops at 1600px.
- The details keep their side padding, and any scrollbar, to 24px in all. The column counts above have that much to spare; at 1024 and 1920 nothing more.
- At a fixed 600px, three columns would fit at 1200 only with no padding at all. The prototype's house already shrinks at those widths.

**§6.4 The move**

- Each other room slides off taking its own walls, posts, furniture, lamp and plants; nothing sinks or fades as they go. The opened room's lamp is on.
- The room's shell, as in the test: its two back walls at full height, and low front walls only where it stood on the house's outer edge. Where it had a neighbour in front, that side is open. An outdoor room has no walls, so nothing rises.
- The plants that grow in are the ones the house was not drawing.
- The test starts everything at once; the three steps are this build's, each tuned by eye with Rob.

**§6.5 The rail and the stepper**

- The rail is a navigation region named "Rooms". The open room is marked as the current one, and a tile's name for screen readers is the room, its facts line and "needs care".
- The open room's tile is kept in sight as the rail scrolls.
- Names take one line and are cut short at the rail's 84px, so every tile is the same height (Rob, 1 January 2027: a name over two lines made its tile taller).

**§6.6 Moving between rooms**

| Wheel or arrow | What happens |
|---|---|
| with ⌘ or Ctrl held, a pinch, or a sideways wheel | nothing: left for TICKET-140 |
| in a text field, an open menu, a dialog or search | nothing here; they keep their own keys |
| while the quick look is open, or the house is opening | nothing |

- A gesture is a run of wheel events less than 140ms apart. One that began by scrolling never steps, however long it runs.
- Reduced motion changes how a step looks, never whether it works.
- **One push is one step** (settled with Rob from his own recorded flicks, 1 January 2027). A trackpad goes on sending for up to 1.5 seconds after the fingers lift, ever smaller, and people flick again before it ends, so the 140ms of quiet the test waits for hardly ever comes. Within one gesture that steps, the wheel steps again when:

  | The turn | Steps again |
  |---|---|
  | reverses | at once |
  | has fallen to 70% of its peak or less, then climbs to 1.5 times its lowest, and by 8 units | at once: a new push |
  | is not fading | every 900ms, as in the test |

  Never within 300ms of the last step. Sizes are averaged over 60ms. Movements under 8 units are ignored, as in the test.
- A list that took the gesture keeps it until the 140ms of quiet, new pushes included, so flicking down a long room does not run on into the next.

**§6.7 The room's details**

- The Simple view's summary is 17px and is hidden for an empty room (`client/src/components/home/Room.tsx:67`). With plants waiting the room's summary is the Simple view's: "Monty and Fern are waiting on you."
- An empty room's picture is a plant, not the Simple view's drawing of a room: the room itself stands beside it. Once the first plant is added focus goes to the room's name, as the button that opened the dialog has gone.

**§6.8 Plants in the room**

| The room has | Drawn | Not drawn |
|---|---|---|
| no plants | its furniture | |
| 3 plants, none needing care | all 3, each with its tag | |
| 6 plants, 2 needing care | all 6; a ring under the 2; tags on hover | |
| 12 plants, 3 needing care | those 3, then the 5 added first | 4, which have tiles |
| 12 plants, 10 needing care | the 8 most days late | 4: 2 with coral tiles and their care buttons, 2 that need nothing |

- The rule runs on each refresh, so in a room of twelve a plant just watered may give its place to one still waiting. Its tile stays.
- A plant keeps its place while others come and go, as on the house. The ones the house was drawing stay where they stood; the rest grow into the free places.
- A click on a plant in the drawing opens its page, as its tile does.
- The gold dot is on the pot of the medal picked on the Milestones card, when that plant is drawn here. A watering left to the rain, with nothing else due, has no ring.

**§6.9 Tiles**

- The tile carries its picture, state, care line and care buttons, Water anyway, ⋮ and coral edge. The prototype's room tiles were drawn before the menu and Water anyway were decided for the Simple view.

**§6.10 Room actions and archived spaces**

- Edit space: the room stays open.
- Delete space's confirm is typed when the room has plants.
- Add a space opens the new room once its dialog closes. From the whole house it stays on the house, as the plot's does.
- The archived spaces dialog closes itself with the last one, as today.
- The archive toast is the same at either level: the rail, where Archived sits, shows only inside a room.
- Archiving or deleting the last room leaves the shut house, which offers archived spaces itself; that toast keeps today's words.
- Open to rain is already in the edit dialog, for outdoor spaces.
- The prototype's Archived tile opens the dialog, not the list it once drew.

**§6.11 Plant actions**

- The Simple view follows a moved plant only when the context's dialog saved the move and was not dismissed, as today (§8.6, below).
- A plant's dialog stays open, with what was typed, when Home changes view, as a room's does (Rob, 1 January 2027).

**§6.12 Keyboard and screen readers**

- The skip link shows the Simple view at this room, and its way back returns here (§6.1, above).
- A second set of stops on the drawing's plants would read each one twice.
- "The page itself" is where focus sits straight after a load, a return from a plant's page or a click on the drawing.
- The summary line is read when it changes.

**§6.13 Loading, no 3D, reduced motion**

- The skeleton is rail tiles, heading lines and four tile blocks.
- The house stops drawing while a room is open: the Simple view stands in. Its notice takes focus, as today, unless a dialog is open; the page does not scroll to the room. "Try the house again" returns to it.
- The Simple view has no single-room mode: every room is already on its page.

**§6.14 Search and the weather pill**

- Go to › Rooms and a room in the results use the address of §6.1, so on the Simple view they arrive at the room's heading.
- The weather pill stays in an outdoor room, and on the Simple view whatever the address.

**§6.15 Motion**

| Move | Token |
|---|---|
| the tile and plant lighting together; tags | `quick` |
| the house's elements fading out and back | `standard` |
| the details, rail, back chip and stepper arriving; the room fading in after a load; a change of room's details | `large` |
| rooms separating and closing, the camera, walls rising and sinking, a step to another room, plants growing in and shrinking out | `expressive` |

**§7 Impact**

- The plant page's breadcrumb and room link are `client/src/pages/Plant.tsx:261` and `client/src/components/plants/CareView.tsx:207`; the main menu's switch is `client/src/components/topBar/MainMenu.tsx:50`.
- On the house, the label's name and "+n more" add one stop a room, two where "+n more" shows.
- Adding a room from the plot does not use the address, and stays on the house.
- Back from the current plant page returns to the room it was opened from.

**§8.1 A room is one more thing to show**

- Each of the two types is now the house, a plant, or a room by id. Focus going to the house's own elements waits for "whole" too.
- When the opened room goes (archived, deleted) no closing move can run: the canvas fades to the whole house, or the shut one, and "whole" is reported then.
- "Opened from the house" is put on the entry by Home, since search navigates with no state (`client/src/hooks/useSearchGroups.ts:99`): a room's entry just added while the whole house shows is replaced with the same address and the mark. One reached by Back or Forward keeps what it had, or an unmarked room returned to from the house would send the back chip out of Home. The quick look's set of entry keys (`client/src/hooks/useHouseView.ts:61`) would not do: a replaced entry has a new key, and Home is rebuilt on every return from a plant's page.

**§8.2 Rooms that move, walls that rise**

- A room's label point and each plant's top and foot are fixed in the house's space today.
- The corner post between two raised walls has an upper part too. The pictures the house leaves off low walls ride on the upper part. Outer back walls are full height already.
- The walls are ready for this: each room's walls are already merged apart from its furniture (`client/src/scene/house/builder.ts:24`), and a shared wall already belongs to the room it is the back wall of (`client/src/scene/house/plan.ts:542`). So a shared front wall leaves with the neighbour, and an outer front wall stays as the low stub it is.

**§8.3 Only the opened room is drawn**

- The other rooms are not in the picture and their lamps are out. A room is left out without being removed, its lamps kept at nothing: a change in the number of lights makes three.js rebuild every material, the slow frame §8.2 avoids.

- Here the room is drawn smaller in a taller view than the test's, so a neighbour could show above or below.

**§8.4 Who is drawn is one rule**

- Every other room keeps the five most days late among those needing care. Leaving a room gives the house back its five by the same call.

**§8.5 Keys and wheel**

- The wheel's listener can cancel what it ignores, so the rest of a gesture that stepped does not scroll the next room's tiles.
- Keys cannot be heard on the region: a key starts at whatever has focus, and after a load or a click on the drawing that is the page itself: the body, or `<main>`, where the app puts focus after a change of page (`client/src/layouts/AppLayout.tsx:228`).
- The function is given the level, where the event began, whether a list there can still scroll, and what the gesture has done so far.

**§8.6 Plant actions are a context**

- It reports the move its own edit dialog just saved, unless that dialog was dismissed (`client/src/context/PlantActionsContext.tsx:45`): a third steady function, `listenForMoves`, lets a view listen for it. The Simple view hears at the moment of the save, follows that plant and no other, and stops waiting at the person's next press, key or wheel, as before (`client/src/components/home/SimpleView.tsx:131`).
- Plants are not compared between renders. That would also see a move made on the plant's page or another device, when the stale list refetches with focus on the page, and send focus to a tile nobody asked for.
- A delete, and a plant leaving the open room, need no report: a tile that leaves holding focus sends it to its room's heading (`client/src/components/home/PlantTile.tsx:78`).

**§8.7 to §8.12**

- The rail draws room pictures at 50 by 40. TICKET-141's five kinds each add one.
- Speed is measured on the full house: twelve rooms, two outdoor spaces, every place filled. While rooms move, every room is drawn and the shadow redraws each frame.
- A signed-out visit loses its address (`client/src/components/ProtectedRoute.tsx:27`) and signing in lands on `/` (`client/src/pages/auth/Login.tsx:24`).
- From step 2 on, a click on a plant the room draws opens its page.
- The Archived tile's count reads the list its dialog uses. The key listener reaches the page through `utils/focus.ts`.
- The pattern "pictures rendered by a hand-run script and committed" has left `carried-forward.md`'s list with this doc: the Plant pictures standard covers it (§8.13).

### Tests, by kind

- **Without a browser:** the address's view rule, house order, who is drawn, the left block's sums, and the wheel and key rule row by row.
- **The scene without a graphics card:** the list plan, a moved room's points, upper walls, the piece cap, one room drawn at room level.
- **In a browser:** a room opened, stepped and left by keyboard with focus back where it was; browser Back and a reload; a wheel step; care from a tile; the open room archived; no 3D, and the drawing lost, at a room's address.
- **The layout check** gains the room level at its five widths: a long room name, twelve plants, an empty room.
- **By hand, with Rob:** each move by eye, before and after pictures, and speed, with numbers in the pull request.

### Step 1: plant actions as a context

- **As built (TICKET-150):** the tile asks `usePlantActions()` (`client/src/components/home/PlantTile.tsx:52`) for `editPlant` and `deletePlant`; the provider is `client/src/context/PlantActionsContext.tsx`, mounted in Home (`client/src/pages/Home.tsx:540`). The prop-drilling check passes with no ignore.
- The edit dialog offers Delete from inside itself on the plant page (`client/src/pages/Plant.tsx:349`); the context's edit leaves it out, as the Simple view's did.
- A dialog asks for the data that adds to its height before it opens (`CLAUDE.md`, "Dialogs").
- The dialog's "was it dismissed" answer is the provider's, with the dialogs; the wait for the moved tile, and what ends it, stay in the view (`client/src/components/home/SimpleView.tsx:108`, `:127`).

### Step 2: a room opened and left

**As built (TICKET-151).**

- **The address** is read and judged in `client/src/hooks/useHouseView.ts`, with its plain rules in `client/src/utils/house/view.ts`. The mark is `{ fromHouse: true }` on the history entry; the skip link's entry carries it too. The quick look keeps its set of entry keys.
- **The three steps** are `client/src/hooks/useHouseSteps.ts`, for a plant and a room alike; **focus on the way out** is `client/src/hooks/useHouseFocus.ts`, and lights the room only when the keyboard was used; **Escape** is `client/src/hooks/useLevelKeys.ts`, for both levels.
- **When a room is judged:** as soon as the rooms have loaded, since the scene needs it before its first frame. A plant still waits for that frame.
- **A room asked for while the house is opening** after signing in waits until it has opened.
- **Arriving:** the Simple view still arrives by Home's once-per-navigation set. The house adds each address it shows to that set, except one that asks for the list, so a Simple view standing in for a lost house neither scrolls nor takes focus.
- **Back from a plant's page** arrives as any page does, with focus on the page.
- **A press that closes an open menu** only closes it: nothing under it in the drawing is chosen.
- **The walls have a clock of their own** (Rob, 1 January 2027). Opening, they rise once the rooms are 85% apart; leaving, they sink first, and the rooms close once they are half down. Both are `expressive`. Tied to the rooms' slide they shot up at its end.
- **The scene is cut at the underside of the floor,** as in the 3D test, or door frames hang below the room while the walls rise. The cut is there from the start, so nothing recompiles.
- **Leaving rooms out** (§8.3) is by layer, and only meshes and lines are moved: a light off the camera's layer changes the light count. New meshes start on the default layer, so the hiding runs again after a posture change or an arriving plant. Picking keeps to the opened room, the floor included.
- **Corner posts** rise to their tallest wall, the ones at the far ends of a raised back wall included. Where a neighbour took the post away, the raised part has a whole one.
- **The details:** the summary stops at three lines, as it names every plant waiting and could push the tiles out of reach. A tile's height is always kept for the tiles; in a window too short for that the whole details column scrolls, never the page.
- **The label:** its name and "+n more" are buttons that open the room, each pressable over 24px of height. "+n more" is named "+3 more need care in Living Room, open the room".
- **The room's heading row** (Add a plant and ⋮) is `client/src/components/home/RoomActions.tsx`, shared with the Simple view.
- **The details' arrival:** they rise 10px as they fade in, as the prototype's do; the quick look keeps its slide.

### Step 3: the room's plants

- **As built (TICKET-152).** Who is drawn: `houseRooms(spaces, plants, { keepPlantId, openRoomId })`. An open room takes no notice of a plant brought forward, so it never draws a ninth.
- **The plants a room gains grow in last,** once its walls are up. The scene is told of the view before the rooms, and holds rooms handed to it while one opens; a change that needs a new plan goes through at once. Left before then, they never grow.
- **Tags** (`client/src/components/house/PlantTag.tsx`) are page elements the scene places, as callouts are, hidden from screen readers, each carrying the ring and gold dot too. They show once every plant has grown in, and stay through later changes; a ring fades once its plant is cared for, and a tag when its plant goes. Four stack by the callouts' rule, 20px apart; past four only one shows, so none moves. They keep between the rail's 84px and 8px short of the details. A raised tag has no stem, as in the 3D test.
- **What is lit** is held by Home, which draws both sides. A tile reports the pointer, and focus only when the keyboard would show it, so a press does not hold the light. Focus leaving puts nothing out while the pointer is still on the tile: its menu opens outside it. Each side lets go of its own plant alone: the drawing can say the pointer has left after the tile has said it arrived.
- **In a room the lit plant decides a tile's emerald edge, not hover.** A tile that slides under a still pointer as another is watered would light beside it. In the Simple view hover still decides.
- **The glow** goes round one thing at a time, a room or a plant. A plant with a tile but no place in the drawing has none.
- **Places after a reload in a room:** plants stand in the order they were added, so back on the house one that needs care may not be in the first places. The house doc already allows that after a reload.

### Step 4: moving between rooms

**As built (TICKET-153).**

- **Rooms in a line.** The opened room is the anchor and the camera goes along a line from it (`client/src/scene/house/line.ts`). Once the rooms are apart, the one arriving is given the next place, however far off it is in the house, so a step is always one place long. When the camera lands, the line is laid again round the new room, which nobody can see. A step asked for while the house comes apart uses the room's own place; one left part way lands first, then the house closes.
- **Which way a room comes from** follows house order, as the rail does: from below going on, from above going back. The model cannot say: it builds the indoor rooms before the outdoor ones.
- **The details change as the drawing sets off,** not as it lands. They wait only for the first room to stand alone (`client/src/hooks/useHouseSteps.ts`).
- **The page** is `client/src/components/house/RoomLevel.tsx`: the back chip, rail and stepper stay while the details beside them change, so a pressed control keeps focus. `DetailsColumn` is the quick look's alone again, and both use `BackChip`.
- **The rail** (`client/src/components/house/Rail.tsx`): tiles are 72px, with names in 11px normal case on one line; the prototype's 9px is under the app's smallest label, and the eyebrow's capitals cut "Greenhouse" short. The open room's frame slides between tiles in the camera's 500ms. The rail comes in from its own edge with the first room's details (Rob, 1 January 2027).
- **The stepper** stands under the room, and in a short window on the bottom edge. The view keeps 40px clear above and below the room for it (`roomFrame`, `client/src/utils/house/layout.ts`). At an end it uses `ActionIcon`'s `isAtLimit`, as the turn buttons do.
- **The wheel and the keys:** the rules are `client/src/utils/house/stepping.ts`, tested against Rob's recorded flicks; the listeners are `useLevelWheel.ts` and `useLevelKeys.ts` in `client/src/hooks/`. A latest address wins and the move retargets; no step is queued.
- **Go to › Rooms** is not in the list the main menu shares (`client/src/utils/searchEntries.ts`): its address is worked out from the first room. Choosing the room already open adds no second entry.
- **The archive toast** says "Restore it from Archived spaces." in the Simple view, "Open any room to restore it from Archived." on a house with rooms left, and nothing more with none left, where the button stands beside the shut house.
- **Restoring the last archived space** takes the Archived tile away, so focus goes to Add space.
- **A room added from the rail** opens once Add a space has closed (`client/src/hooks/useAddedRoom.ts`), under Add a plant if that was chosen; focus stays in that dialog. Limit: if the new list arrives only after the dialog has closed, the room is on the rail but is not opened.
- **Room pictures** are 50 by 40 on the rail, rendered at four times that: each kind empty, in the house's sunny light, back walls at full height (`?view=rooms` on the picture page).
- **Seen and accepted:** for the half second of a step, the rooms are cut in a straight line at the top and bottom of the drawing.
- **Speed,** twelve rooms and 96 plants, eight steps, three runs: 120 frames a second, 95% of frames under 9.2ms, the slowest 16.1ms.
