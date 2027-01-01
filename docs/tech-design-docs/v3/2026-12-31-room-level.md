# The room level

**Author:** Rob · **Date:** 2026-12-31 · **Status:** Draft
**Ticket(s):** None yet

> **Skimming, or checking whether this affects something else?** Read 1, 5 and 7.
> **Building or reviewing?** Read 6, 8, 9 and 10.

## 1. Outline

**What we have now.** Home's house view has one level: the whole house, which draws only the plants that need care, and a quick look at one of them. A room cannot be opened. A room's coral "+n more" is a count, a house with rooms has no way to restore an archived space, and the wheel and arrow keys do nothing.

**What we want to achieve.** A person opens a room and the house breaks apart around it: the room stands alone with every plant in it, a tile for each beside it, and the room's own actions. They step from room to room without going back to the house, and the browser's Back button, a reload and a link to the room all behave.

**How we're doing it.**

- A room is a state of Home's address, as the quick look is. Going in adds a history entry; stepping sideways replaces it.
- The scene follows the 3D test: rooms separate, back walls rise, the camera frames one room. The page follows the prototype.
- The room's details are the Simple view's room: the same tile, facts line and actions. Plant edit and delete move into a context.
- No server change.
- **Rough size:** about half of the house step, four tickets worked inline. Most of it is the scene: rooms that move, walls that rise, a third framing. Nothing has to land first.

**Wondering what else this touches?** §7: the house's labels and `space_id`, the quick look's back chip and Escape, the Simple view's plant dialogs, search, the weather pill, the archive toast, TICKET-140 and TICKET-141.

## 2. Links

| What | Link |
| ---- | ---- |
| Scope source | Step 5 of the v3 build order, the rows of `carried-forward.md` that name the room level, and the decisions of 31 December 2026, recorded here |
| Designs | The private v3 prototype (link held locally): its room view, decision log and gap list. Its house and rooms are a flat stand-in for the 3D ones |
| Visual decisions made here | All in the prototype: a room's tiles carry the Simple view's menu and Water anyway; the rail's Archived tile opens the dialog; the stepper marks its limit; the room view's widths below 1512px; an empty room has no summary line. In its decision log only: the archive toast's words, and the rail's pictures, for which its flat box stands in |
| 3D test | The second three.js trial in its paper look, outside the repository: "the test" below. Where this doc and the test differ on how the scene looks or moves, the test wins |
| Earlier docs | [The 3D house](2026-12-24-three-js-house.md), [Shell and Simple view](2026-12-23-shell-and-simple-view.md), [Server foundations](2026-12-21-server-foundations.md) |

## 3. Definitions

| Term | Meaning |
| ---- | ------- |
| Level | What Home's house view shows: the whole house, or one room. The plant level is the next doc. |
| Room, space | One thing. The data and the actions say space ("Add a space"); the house and this view say room. |
| House order | Rooms by the date they were added, then id (`client/src/utils/house/rooms.ts`). The house's tab order uses it already. |
| Needs care | A plant whose `care_due` is not empty. A watering left to the rain is not in it. |

## 4. Scope

### In scope

- **The address:** a room open, history, reload, a room that is not there.
- **Getting in and out:** a click on a room, its label, "+n more", wheel, arrow keys, back chip, Escape, browser Back.
- **The scene:** rooms separating, walls rising, framing, stepping, light, every plant in the room.
- **The page:** left block and details at every width, rail, stepper, back chip.
- **The room's details:** facts line, name, summary, Add a plant, menu, tiles, empty room.
- **Plants in the room:** who is drawn, tags, ring, gold dot, the link between a tile and its plant.
- **Room and plant actions:** edit, archive, delete, archived spaces, the plant actions context.
- **Keyboard, screen readers, reduced motion, loading, no 3D.**
- **Search and the weather pill.**

### Out of scope

Each is a row in `carried-forward.md`.

- **A plant opening in place from a room.** A tile and a plant in the drawing open the current plant page; the plant level, the next step, replaces that (Rob, 31 December 2026).
- **The journal beside a room,** its chip and prefetching it. The journal has no room filter and no in-place view yet. Journal.
- **The guided setup's "Getting around" step.** Setup and arrival.
- **Furniture for the five borrowed kinds of room.** TICKET-141 (§8.11).
- **Zoom, pan and a full turn.** TICKET-140 (§8.11).
- **Drawing a ninth plant.** A room has eight places (§6.8).

## 5. What we're building

**The room level of Home's house view:** one room opened from the house, with its plants, its tiles and its actions, and a way to step to the next.

**New and changed interfaces:** none. Every request it makes exists (§9).

**Other changes**

- **Address:** on the house, `space_id` means a room is open (§6.1).
- **House level:** a room, its label's name and its "+n more" open the room; the wheel and arrow keys step in (§6.2).
- **Scene:** a third thing to show, rooms that move, walls that rise, one room drawn (§6.4, §8.1 to §8.3).
- **New page elements:** rail, stepper, the room's details, plant tags (§6.5 to §6.8).
- **Plant actions** become a context round both of Home's views (§6.11, §8.6).
- **Archived spaces** open from the rail (§6.10).
- **Search** gains Go to › Rooms; **the weather pill** hides in an indoor room (§6.14).
- **New files:** eight room pictures (§8.7).
- **Standards:** four `CLAUDE.md` changes (§8.13).

## 6. Front-end considerations

### 6.1 A room lives in the address

- **What:** `/?space_id=3`. What it means depends on which view Home shows:

  | Home shows | `space_id` means |
  |---|---|
  | The house | that room is open |
  | The Simple view, for any reason | arrive at that room: scroll to it and focus its heading, once per navigation, as today |

  On the house:

  | Case | What happens |
  |---|---|
  | Opening a room from the house | adds a history entry |
  | Stepping to another room | replaces the entry |
  | Back chip, Escape, wheel or arrow up on the first room | goes back, when the room was opened from the house; otherwise replaces the address with `/` |
  | Browser Back | leaves the room for wherever the person was: the house, when they opened it here |
  | Reload | the room, arriving without the break-apart (§6.13) |
  | A room chosen in search, or reached by a link | a new entry; Back returns to where the person was. Opened from the house only if the whole house was showing, no room or quick look open: then the back chip goes back. Otherwise it replaces |
  | An id that is not a room of theirs on the house (archived, deleted, someone else's, not a number) | dropped from the address once the rooms have loaded; the house shows |
  | `plant_id` as well | the quick look shows and `space_id` is dropped, as opening a quick look drops it today |
  | The open room is archived or deleted, here or in another tab | leaves as the back chip does; the canvas fades to the whole house, and focus goes to the page's heading once it is back (§8.1) |
  | Between a quick look and a room, either way (search with a quick look open, then Back) | no move joins the two: the canvas fades and the new view arrives as after a load |

  Changing view with a room in the address:

  | Case | What happens |
  |---|---|
  | The skip link, from an open room | the Simple view at that room: `view=simple` joins `space_id`, a new entry |
  | That Simple view's "Back to the house" | goes back, when the skip link brought the person here, so the room is as it was left; otherwise drops `view` alone. Today it goes to `/` (`client/src/components/home/StandInNotice.tsx:33`) |
  | The main menu's switch of view, on Home | drops `space_id`, replacing the entry: the other view starts fresh |
  | A room's link opened while signed out | the whole house: signing in does not keep the address (§8.8) |

- **Why the address:** Back is the natural way out of a view that arrives in place, and the same address works on the Simple view, which already shows every room.
- **Why stepping replaces:** the wheel can pass several rooms in a few seconds. Back, the back chip and Escape then all mean "up one level".
- **Why the switch drops the room:** a room reached on the Simple view would otherwise open unasked on switching to the house.
- **What this fixes:** on the house, Back to an earlier room's address does nothing today (`client/src/components/House.tsx:309`).

### 6.2 Getting in and out

- **Design:** the prototype's house, its room labels and its room view.
- **What:** From the house, a room opens by:

  | Way in | Detail |
  |---|---|
  | A click on the room | floor, walls or furniture. A plant still opens its quick look, and the plot Add a space |
  | The label's name | now a button: "Open Living Room, 4 plants · Bright light · average humidity, 2 need care". Its Add a plant and ⋮ stay beside it |
  | "+n more" | now a button that opens the room, where every plant has a tile |
  | Wheel down, or arrow down | the first room in house order, whichever room the pointer is over |

  The ways out are §6.1's; the back chip, top left, reads "Back to the house". A click on the drawing outside the opened room does nothing, as in the prototype.
  - **Focus** goes to the back chip on the way in. On the way out it lands on what opened the room; after a step, or when no control opened it (the wheel, a click on the drawing, a reload, a link), on the name button of the room that was open last.
  - **A turned or tilted house** swings home as the room opens, and is at its home angle on return, as in the test.
- **Why the first room:** the prototype and the test both do it, and a wheel has no target.

### 6.3 The page at room level

- **Design:** the prototype's room view. Its sizes are the design: rail to 84px, the room between 150px and 555px, details from 600px. On a 1512px window that is the room in just over a quarter of the width and the tiles in about 60%.
- **What:** The headline, the cards, the house's labels, the plot and the move buttons go, as for the quick look. What takes their place:
  - **The left block,** the rail and the room, is 41% of the page column, rounded down to a whole pixel, and never more than 600px. Its first 84px is the rail. The room is framed between 25% and 92.5% of the block, centred in its height, with the stepper under it.
  - **The details** take everything to the right of the block: heading, then tiles in as many 176px columns as fit.

  | Window | Left block | Details | Tile columns |
  |---|---|---|---|
  | 1024 | 400px | 576px | 3 |
  | 1200 | 472px | 680px | 3 |
  | 1440 | 570px | 822px | 4 |
  | 1512 | 600px | 864px | 4 |
  | 1920, 2560 | 600px | 952px | 5 |

  - From 1512px up this is the prototype exactly, and the page column stops at 1600px.
  - **The details keep their side padding, and any scrollbar, to 24px in all.** The column counts above have that much to spare; at 1024 and 1920 nothing more.
  - **Nothing scrolls the page.** The tiles scroll inside the details and the rooms inside the rail.
- **Why shrink below 1512:** at a fixed 600px the tiles get two columns at most at 1024, and three at 1200 only with no padding at all. The prototype's house already shrinks at those widths; its room view was never tried there.

### 6.4 The move

- **Design:** the 3D test's room list.
- **What:** In three steps, as the quick look opens:
  1. The headline, cards, labels and move buttons fade while the house holds still.
  2. The house breaks apart. Every room slides off along the line toward the viewer, in house order, taking its own walls, posts, furniture, lamp and plants; nothing sinks or fades as they go. The camera frames the opened room in the left block. Once the rooms are clear of each other its back walls rise to full height, and its plants that the house was not drawing grow into their places (§6.8).
  3. The back chip, rail, stepper and details arrive, then the plant tags.

  Leaving runs the other way, and the house's own elements return once the scene says it is whole.
  - **At room level** the room is fully lit, its lamp on, and nothing dims. The house cannot be turned or tilted.
  - **The room's shell,** as in the test: its two back walls at full height, and low front walls only where it stood on the house's outer edge. Where it had a neighbour in front, that side is open. An outdoor room has no walls, so nothing rises.
  - **No part of another room shows** beside the opened one (§8.3).
- **Why three steps:** the test starts everything at once. The quick look was rebuilt as three steps and signed off, and a second way of leaving the house should move like the first. Each step is tuned by eye with Rob.

### 6.5 The rail and the stepper

- **Design:** the prototype's rail and stepper: Add space pinned on top, a tile for each room with a coral dot when it needs care, Archived last, "Room 2 of 5" under the room.
- **What:** As drawn there, in house order. What the build settles:
  - **A room's tile shows a picture of that kind of room** (§8.7), where the prototype has the same flat box for every room. It tells rooms apart when their names are cut short at 84px.
  - **The rail is a navigation region named "Rooms".** The open room is marked as the current one, and a tile's name for screen readers is the room, its facts line and "needs care".
  - **A stepper button at its end is marked unavailable,** as the turn buttons are. Previous on the first room does not leave for the house.
  - **The open room's tile is kept in sight** as the rail scrolls.

### 6.6 Moving between rooms

- **Design:** the prototype's wheel and keys, with the test's pause between steps.
- **What:** Four ways, all the same step: a rail tile, the stepper, the wheel, the up and down arrow keys. The camera travels to the next room; the details change with a fade.

  | Wheel or arrow, with the pointer or focus | What happens |
  |---|---|
  | over the cards on the house, or the tiles or rail in a room, while that list can still scroll that way | the list scrolls |
  | over a list at its end | a new gesture steps; one that began by scrolling never does, however long it runs |
  | on the house, down | the first room opens |
  | on the house, up | nothing |
  | in the first room, up | back to the house |
  | in the last room, down | nothing |
  | with ⌘ or Ctrl held, a pinch, or a sideways wheel | nothing: left for TICKET-140 |
  | in a text field, an open menu, a dialog or search | nothing here; they keep their own keys |
  | while the quick look is open, or the house is opening | nothing |

  - **A gesture** is a run of wheel events less than 140ms apart. What it does first, scroll or step, is all it does. A flick is one step: the run-on a trackpad sends after the fingers lift, each event smaller than the last, never steps again. A wheel kept turning steps again every 900ms, as in the test. Movements under 8 units are ignored, also as there.
  - **A held arrow key** steps once.
  - **Reduced motion** changes how a step looks, never whether it works.

### 6.7 The room's details

- **Design:** the prototype's room view, right-hand side.
- **What:** Built from the Simple view's room (`client/src/components/home/Room.tsx`): the same facts line, summary rule, Add a plant, ⋮ menu, tile and tile order. What differs:
  - **The name** is the large display heading.
  - **The summary** is 21px, as the prototype's lead lines are; the Simple view's is 17px. For a room with nothing waiting it reads "All quiet in here. Everyone is looked after."; the Simple view's stops at the first sentence. With plants waiting it is the same: "Monty and Fern are waiting on you."
  - **An empty room** has no summary, as in the Simple view, and says "No plants in this room yet. Use Add a plant, top right." It has no drawing: the room itself stands beside it.

### 6.8 Plants in the room

- **Design:** the prototype's room drawing; the test for the plants.
- **What:** The room draws every plant in it, healthy ones too, up to its eight places.

  | The room has | Drawn | Not drawn |
  |---|---|---|
  | no plants | its furniture | |
  | 3 plants, none needing care | all 3, each with its tag | |
  | 6 plants, 2 needing care | all 6; a ring under the 2; tags on hover | |
  | 12 plants, 3 needing care | those 3, then the 5 added first | 4, which have tiles |
  | 12 plants, 10 needing care | the 8 most days late | 4: 2 with coral tiles and their care buttons, 2 that need nothing |

  - **Past eight,** plants that need care come first, the most days late first, then the rest in the order they were added: the house's rule, since a person acts on what they see. It runs on each refresh, so in a room of twelve a plant just watered may give its place to one still waiting. Its tile stays.
  - **A plant keeps its place** while others come and go, as on the house. The ones the house was drawing stay where they stood; the rest grow into the free places.
  - **Tag:** the plant's name and its state in a word, in the state's colour. Every plant shows its tag when the room draws four or fewer; with more, only the one pointed at.
  - **Ring and gold dot** follow the house's rules: a coral ring under a plant that needs care, and the gold dot on the pot of the medal picked on the Milestones card, when that plant is drawn here. A watering left to the rain, with nothing else due, has no ring.
  - **A tile and its plant light together.** Pointing at a tile, or moving keyboard focus into it, puts the green glow round its plant; pointing at the plant gives its tile the emerald edge a hovered tile has. Nothing moves.
  - **A click on a plant** opens its page, as its tile does.

### 6.9 Tiles

- **Design:** the prototype's room tiles, changed here: they gain the Simple view's ⋮ and Water anyway.
- **What:** The Simple view's tile, whole (`client/src/components/home/PlantTile.tsx`), in the Simple view's order: its picture, state, care line and care buttons, Water anyway, ⋮ and coral edge. Care from it is the Simple view's (shell doc §6.10); the plant in the drawing eases to its new posture and loses its ring when the refreshed plant arrives.
  - **It opens the plant's page,** leaving Home. Browser Back returns to this room.
- **Why one tile:** the prototype's room tiles were drawn before the menu and Water anyway were decided for the Simple view, and two tiles for one plant would be two components to keep in step.
- **Why the old page:** the plant level is the next step and replaces it; a quick look from a room would be built to be thrown away.

### 6.10 Room actions and archived spaces

- **Design:** the prototype's room heading and rail; its Archived tile opens the dialog, not the list it still drew.
- **What:** The heading's ⋮ is the same menu as on the house and the Simple view, through the same context.

  | Action | In the open room |
  |---|---|
  | Edit space | the room stays open |
  | Archive space | refused while it has plants, in the server's words; otherwise the room is left for the house (§6.1), with the toast |
  | Delete space | after its confirm, typed when the room has plants, the room is left for the house |
  | Add a space, from the rail, or from search with a room open | once the dialog closes, the new room opens, replacing the entry. From the whole house it stays on the house, as the plot's does |
  | Archived, on the rail | opens the archived spaces dialog. A restored room joins the house and the rail, and the open room stays. The dialog closes itself with the last one, as today |

  - **The archive toast** on the house, at either level, while rooms remain: "{Name} archived. Its history is kept. Open any room to restore it from Archived." The rail, where Archived sits, shows only inside a room.
  - **Archiving or deleting the last room** leaves the shut house, which offers archived spaces itself; that toast keeps today's words.
  - **Open to rain** is already in the edit dialog, for outdoor spaces.
- **Why a dialog:** restoring and adding a space open the same way everywhere (prototype decision 98).

### 6.11 Plant actions

- **What:** A tile's Edit plant and Delete plant ask a context, which owns the two dialogs and what they say when they finish. Home puts it round both views. Each view keeps its own rule for where focus lands:

  | After | Simple view, as today | Room level |
  |---|---|---|
  | Edit, saved or cancelled | the tile's ⋮ | the tile's ⋮ |
  | Edit that moves the plant to another room | that tile's ⋮ in its new room | the room's heading; the tile has gone |
  | Delete | the room's heading | the room's heading |

  - **The Simple view follows a moved plant only when this dialog saved the move and was not dismissed,** as today (§8.6).
  - A plant moved out of the open room shrinks out of the drawing; the room stays open.
- **Why a context:** with a second view inside Home opening the same two dialogs, the action would be built twice (`CLAUDE.md`, "Prop drilling"). The current plant page keeps its own until the plant level replaces it.

### 6.12 Keyboard and screen readers

- **What:** The stops at room level, in order: the skip link, which shows the Simple view at this room, whose way back returns here (§6.1); the back chip; the rail; the stepper; then the details (Add a plant, ⋮, and each tile's link, care buttons and ⋮).
  - **The drawing is a picture** named for the room, "Living Room, 4 plants". Its plants answer the mouse and take no focus: the tiles reach every plant, and a second set of stops would read each one twice.
  - **A change of room is announced:** "Bedroom, room 3 of 5". Focus stays on the control that was pressed; if it was inside the room that left, it goes to the new room's heading.
  - **Escape and the arrow keys** work with focus anywhere in Home's house region, or on the page itself, as straight after a load, a return from a plant's page or a click on the drawing. Not from the top bar. A menu, a dialog or search takes them first. The quick look's Escape gains the same.
  - **The summary line** is read when it changes.

### 6.13 Loading, no 3D, reduced motion

- **Design:** the prototype's room skeleton.
- **What:** Opening a room, or stepping, loads nothing: Home's lists hold every room and plant. The cases that differ:

  | Case | What shows |
  |---|---|
  | Home loads with a room in the address | a skeleton in the room view's shape: rail tiles, heading lines, four tile blocks, "Loading this room's plants…". Then the room fades in where it stands apart; the break-apart is not replayed |
  | The house cannot be drawn | the Simple view stands in and arrives at that room |
  | The house stops drawing while a room is open | the Simple view stands in. Its notice takes focus, as today, unless a dialog is open; the page does not scroll to the room. "Try the house again" returns to it |
  | Saved view is Simple | the Simple view, at that room. It has no single-room mode: every room is already on the page |
  | Reduced motion | rooms, camera, walls and plants snap to place; fades still fade; the ring stops |

### 6.14 Search and the weather pill

- **What:**
  - **Search everything** gains "Rooms" under Go to, which opens the first room in house order. It is absent with no rooms. A room in the results opens that room. Both use the address of §6.1, so on the Simple view they arrive at the room's heading.
  - **The weather pill** shows on Home as today, except while the house shows an indoor room. In an outdoor room, and on the Simple view whatever the address, it stays.
- **Why:** weather shows where it has a purpose: the house and outdoor spaces (prototype decision 14).

### 6.15 Motion

- **What:**

  | Move | Token |
  |---|---|
  | the tile and plant lighting together; tags | `quick` |
  | the house's elements fading out and back | `standard` |
  | the details, rail, back chip and stepper arriving; the room fading in after a load; a change of room's details | `large` |
  | rooms separating and closing, the camera, walls rising and sinking, a step to another room, plants growing in and shrinking out | `expressive` |

  The wheel's pause is a timer, so plain numbers.

## 7. Impact on other areas

**Other screens in this app**

- **The house:** a click on a room now does something. The label's name and "+n more" become buttons: one more stop a room, two where "+n more" shows. The wheel and arrow keys act (§6.6).
- **`space_id` on the house** used to light a room and focus its Add a plant; it now opens the room. That changes where four things land: search's room results, the redirect from `/house?space_id=…`, and the plant page's breadcrumb and room link (`client/src/pages/Plant.tsx:250`, `client/src/components/plants/CareView.tsx:206`). Adding a room from the plot does not use the address, and stays on the house.
- **The quick look:** its back chip becomes the one both levels use, and Escape works with focus anywhere (§6.12).
- **The Simple view:** its plant dialogs move to the context; nothing a person sees changes. Its "Back to the house" returns to a room that was open (§6.1).
- **The main menu:** its switch of view drops a room from Home's address (§6.1; `client/src/components/topBar/MainMenu.tsx:42`).
- **The top bar:** the weather pill reads which room is open (§6.14).
- **The current plant page:** Back from it returns to the room it was opened from.
- **The archive toast** gains a last sentence on the house (§6.10).

**Other work**

- **TICKET-140 and TICKET-141:** §8.11.
- **Tests:** the house's Tab order gains a stop a room, two where "+n more" shows (`client/tests/pages/house.spec.ts:159`), and `space_id` focusing Add a plant is pinned in `client/tests/components/House.test.tsx:302`.

**Existing data and users**

- None. No request, field or stored value changes.

## 8. Technical highlights and justifications

### 8.1 A room is one more thing to show

- **What:** The two matching types that say what stands in front of the house gain a room: the address's (`client/src/utils/house/view.ts:5`) and the scene's (`client/src/scene/stage.ts:99`). Each is now the house, a plant, or a room by id. React still owns it: Home reads the room from the address and tells the scene, which moves toward it.
  - **The scene gains three reports** (`client/src/scene/stage.ts:107`): a room was clicked; the opened room has arrived, which the details wait for; the house is whole again, which its own elements, and any focus going to them, wait for.
  - **When the opened room goes** (archived, deleted) no closing move can run: the canvas fades to the whole house, or the shut one, and "whole" is reported then.
  - **"Opened from the house"** (§6.1) is state on the history entry, and every replace on Home passes it on. Home puts it there: search navigates with no state (`client/src/hooks/useSearchGroups.ts:101`), so a new entry for a room that arrives while the whole house shows is replaced with the same address and the mark. Only an entry just added: one reached by Back or Forward keeps what it had, or an unmarked room returned to from the house would send the back chip out of Home. A set of entry keys held in Home, as the quick look has (`client/src/hooks/useHouseView.ts:64`), would not do: a replaced entry has a new key, and Home is rebuilt on every return from a plant's page.
  - **Rules both sides need** are plain functions in `utils/house/`, with no 3D in them: house order, who is drawn, the left block's width.
- **Why:** it is how the house doc left it (§9.3): a level is a state of Home's address, held as an id, so it survives a refetch and a change of rooms.

### 8.2 Rooms that move, walls that rise

- **What:** Three changes to the model the house built.
  - **A room carries its own points.** Its label point and each plant's top and foot are fixed in the house's space today. They are read through the room's group instead, so tags, picking and the glow are right wherever a room stands.
  - **Every back wall that is a short stub on the house has an upper part,** and so has the corner post between two of them, built with the house and hidden until its room opens. The pictures the house leaves off low walls ride on it. Outer back walls are full height already.
  - **A list plan beside the grid plan:** where each room stands when apart. The opened room stays where it is; the others are spaced along the line toward the viewer, by their place in house order.
- **Why built with the house:** the test's one slow frame came as it stepped into a room. Here nothing is made at that moment.
- **Why the walls are ready for this:** each room's walls are already merged apart from its furniture (`client/src/scene/house/builder.ts:23`), and a shared wall already belongs to the room it is the back wall of (`client/src/scene/house/plan.ts:428`). So a shared front wall leaves with the neighbour, and an outer front wall stays as the low stub it is.

### 8.3 Only the opened room is drawn

- **What:** Once the move has ended, the opened room is the only one drawn: the others are not in the picture and their lamps are out. During a step, the room being left and the one arriving are drawn. The sun and the shadow follow the opened room.
  - **A room is left out without being removed,** its lamps kept at nothing: a change in the number of lights makes three.js rebuild every material, the slow frame §8.2 avoids.
- **Why:** the test keeps neighbours out of sight by distance alone, which holds at its one framing. Here the room is drawn smaller in a taller view, so a neighbour could show above or below. Not drawing them is certain, and makes the room level cheaper than the house.

### 8.4 Who is drawn is one rule

- **What:** The function that picks a room's plants for the house (`client/src/utils/house/rooms.ts:58`) is told which room is open. That room gets up to eight by the rule of §6.8; every other room keeps the house's rule, the five most days late among those needing care. The scene draws whatever it is given and already grows plants in and out without rebuilding.
- **Why:** one owner for the rule, tested without a browser. Leaving a room gives the house back its five by the same call.

### 8.5 Keys and wheel belong to Home's house region

- **What:** The wheel is listened for on the element that holds the drawing and what stands over it, and can cancel what it ignores, so the rest of a gesture that stepped does not scroll the next room's tiles.
  - **Keys cannot be heard there:** a key starts at whatever has focus, and after a load or a click on the drawing that is the page itself: the body, or `<main>`, where the app puts focus after a change of page (`client/src/layouts/AppLayout.tsx:227`). They are heard on the document while the house shows, and acted on only when they began inside the region or on one of those two, with no menu, dialog or search open.
  - **The rule of §6.6 is a plain function:** given the level, where the event began, whether a list there can still scroll, and what the gesture has done so far, it answers scroll, step, leave or nothing.
- **Why:** the test took both for the whole window with no conditions, which would break ⌘K, menus and every other page. A function can be tested row by row against the table.
- **First of its kind:** listed in `carried-forward.md`, to become a standard when the plant level steps plant to plant.

### 8.6 Plant actions are a context

- **What:** Built like the space actions (`client/src/context/SpaceActionsContext.tsx`): it serves edit this plant and delete this plant, and draws the dialogs itself, so opening one re-renders nobody. A test counts renders.
  - **It also reports the move its own edit dialog just saved,** unless that dialog was dismissed (`client/src/components/home/SimpleView.tsx:217`): a third steady function lets a view listen for it. The Simple view hears at the moment of the save, follows that plant and no other, and stops waiting at the person's next press, key or wheel, as today (`client/src/components/home/SimpleView.tsx:131`).
  - **Plants are not compared between renders.** That would also see a move made on the plant's page or another device, when the stale list refetches with focus on the page, and send focus to a tile nobody asked for.
  - **A delete, and a plant leaving the open room, need no report:** a tile that leaves holding focus sends it to its room's heading (`client/src/components/home/PlantTile.tsx:73`).
- **Why:** §6.11. The Simple view hands both functions through its room component today, which only passes them on.

### 8.7 Room pictures come from the picture script

- **What:** The script that renders the plant pictures also renders one picture for each kind of room the house can furnish: eight today. The rail draws them at 50 by 40. They sit beside the plant pictures, share their fingerprint, and the same test fails on a missing or extra file.
- **Why:** the rail must look the same with no 3D, and a kind's furniture changes only when its model does. TICKET-141's five kinds each add a picture.

### 8.8 Limits

- **What:**
  - **Speed:** 60 frames a second through the break-apart and a step on the full house (twelve rooms, two outdoor spaces, every place filled), measured as the house was. While rooms move, every room is drawn and the shadow redraws each frame.
  - **Pieces:** upper walls add at most two objects a room. The cap on the full house (400; 277 today) holds.
  - **A change of rooms while one is open** rebuilds the house as today and keeps that room open.
  - **No address survives signing in,** a room's included: a signed-out visit loses it (`client/src/components/ProtectedRoute.tsx:27`) and signing in lands on `/`. Listed in `carried-forward.md`.
  - **Not measured:** a weaker machine, as for the house.

### 8.9 How it is tested

- **What:**
  - **Without a browser:** the address's view rule, house order, who is drawn, the left block's sums, and the wheel and key rule row by row.
  - **The scene without a graphics card:** the list plan, a moved room's points, upper walls, the piece cap, one room drawn at room level.
  - **In a browser:** a room opened, stepped and left by keyboard with focus back where it was; browser Back and a reload; a wheel step; care from a tile; the open room archived; no 3D, and the drawing lost, at a room's address.
  - **The layout check** gains the room level at its five widths: a long room name, twelve plants, an empty room.
  - **By hand, with Rob:** each move by eye, before and after pictures, and speed, with numbers in the pull request.

### 8.10 Release order

- **What:** Four tickets, each leaving the app whole.
  1. **Plant actions as a context.** Nothing a person sees changes.
  2. **A room opened and left.** The address; the click, the label and "+n more"; back chip, Escape, browser Back; the break-apart, rising walls and framing; the room's details and tiles; loading and standing in; the weather pill. Until step 3 the room draws the plants the house was drawing, without their callouts, and a click on one opens its page.
  3. **The room's plants.** Every plant drawn, tags, ring, gold dot, the tile and plant lighting together.
  4. **Moving between rooms.** Rail and room pictures, stepper, wheel and arrow keys, Add space, Archived and its toast, search.
- **Why this order:** after step 2 a room can be opened, cared for and left. Step 1 is first so its tiles arrive with their menu.

### 8.11 Where TICKET-140 and TICKET-141 touch this

- **TICKET-140** (zoom, pan, a full turn): this build leaves ⌘-wheel and pinch unused for it and takes the plain wheel, as that ticket expects. Its walls that follow the camera can use the upper wall parts of §8.2. Both change the scene's framing code, so whichever lands second merges the other.
- **TICKET-141** (furniture for five more kinds): a borrowed set is plainer at room size than on the house, so it is worth building soon after. Each new kind adds a rail picture; nothing here waits for it.

### 8.12 Conventions the build follows

The project's standards (`CLAUDE.md`), as they stood on this doc's date, where this build could drift.

- **The server owns calculations.** The rail's dot, the summary and the ring read `care_due`; state reads `health_state`; a held watering reads `left_to_rain`. Order and who is drawn are presentation.
- **No new query key and no fetch.** The room level reads the lists Home loads; the Archived tile's count reads the list its dialog uses.
- **Reuse before building.** The tile, facts line, summary rule, Add a plant, space menu, archived dialog and care hook are the Simple view's. The back chip is the quick look's.
- **Elements through refs** (`no-document-lookup`). Home keeps maps of the rail's and the room's tiles; the key listener knows its region by a ref and the page through `utils/focus.ts`.
- **Buttons.** A rail tile is an `unstyled` Action, a tile and not a pill (`one-button-look`); the stepper's arrows are `ActionIcon`.
- **Colour contrast.** The rail's coral dot carries meaning, so it has its `coral-edge` rim and "needs care" in the tile's name.
- **Scene rules.** Everything 3D stays behind the scene wall (`scene-wall`); moves are tweens on the motion tokens (`motion-tokens`); no new scene colour.
- **Docs in the same branch:** this doc, the house doc, the shell doc, `carried-forward.md`, `CLAUDE.md`, the README's counts.

### 8.13 Standards this build changes

Agreed by Rob on 31 December 2026. Each lands in `CLAUDE.md` with the step that makes it true.

| Standard | Change | Step |
|---|---|---|
| Prop drilling | names the plant actions context beside the space one, with its render-count test | 1 |
| v3 design, new rule | "A level of Home (room, plant) is a state of its address, never a route: a page of its own would destroy the scene. Going in adds a history entry; moving sideways replaces it; the back chip and Escape go up one level, and browser Back returns to where the person was." Held by the view rule's tests and a Back test in `house.spec.ts`; no lint can see it | 2 |
| Plant pictures | the section and its test cover the room pictures; "pictures rendered by a hand-run script and committed" has left `carried-forward.md`'s patterns with this doc | 4 |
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

### Step 1: plant actions as a context

- The Simple view holds the two dialogs' state and passes `onEditPlant` and `onDeletePlant` through its room to the tile (`client/src/components/home/SimpleView.tsx:181`, `:205`). The prop-drilling check should pass with no ignore once the tile asks the context.
- The edit dialog offers Delete from inside itself on the plant page (`client/src/pages/Plant.tsx:337`); the context's edit does the same or leaves it out, whichever the Simple view does today.
- A dialog asks for the data that adds to its height before it opens (`CLAUDE.md`, "Dialogs").
- The dialog's "was it dismissed" answer moves into the provider with the dialogs (`client/src/components/home/SimpleView.tsx:217`); the wait for the moved tile, and what ends it, stay in the view.

### Step 2: a room opened and left

- **The address rule** lives beside the quick look's (`client/src/utils/house/view.ts:26`): `plant_id` is read first. Whether the quick look's own "opened here" moves onto the history entry too is the builder's call; it has no sideways step, so its set of keys works.
- **`space_id` no longer means arrive, on the house** (`client/src/components/House.tsx:308`). The once-per-navigation set stays in Home (`client/src/pages/Home.tsx:60`): the Simple view still arrives by it. The house keeps adding each navigation's key once its room shows, steps included; that is what stops a Simple view standing in for a lost house from scrolling to the room and taking focus out of an open dialog.
- **Arriving without the break-apart:** the address's view answers "house" until the house has drawn, which would replay the move. The scene needs the room before its first frame.
- **Back from a plant's page** arrives as any page does, with focus on the page; it does not return to the tile.
- **A press that closes an open menu** only closes it; it must not also open the room under the pointer.
- **The tile gains two things** for step 3: it says when it is pointed at or holds focus, and it can be given its emerald edge from outside, which only its own hover does today (`client/src/globals.css`, `plant-tile`).
- **Back chip and Escape** leave the details column (`client/src/components/house/DetailsColumn.tsx:39`, `:55`); its words are fixed as "Back to the house" today, which is right for both levels until the plant level.
- **Focus on return** lights the room it lands in, since focus on a label does. After a click on the back chip that would leave the house dimmed round one room until the pointer moves; light it only when the room was left by keyboard.
- **Framing:** the view sum fits any box with strips kept clear on the left, right and top (`client/src/scene/view.ts:42`); the room's strip is §6.3's. The camera looks at the whole house's centre today, and the view blends between two framings only.
- **The headline** leaves at room level, so the room view has the page's full height. The room's name is the page's top-level heading while a room is open: the headline is inert then, as for the quick look (`client/src/pages/Home.tsx:288`), so nothing else is. The quick look's own name stays second-level until the plant level rebuilds it.
- **The skeleton** needs the house view's status line beside the canvas, not round it, as the house's has.
- **Stacked callouts under the title,** left unchecked by the house's quick look ticket: check a turned and tilted house while the labels are open here, and clamp the stacked height if a top is cut.
- **The weather pill** is drawn by the top bar for `/` (`client/src/components/TopBar.tsx:26`).
- **Leaving rooms out** (§8.3): three.js picks by layer, not by whether a thing is shown, so hide by layer, and keep the nearest-plant test to the opened room.
  - Put meshes and lines on the hidden layer, never a room's whole group: three.js also leaves out a light that is off the camera's layer, which changes the light count.
  - Hide again after a posture change or a plant arriving: new meshes start on the default layer, the trap the glow already has (`client/src/scene/stage.ts:367`).
  - Picking falls back to the floor under the pointer (`client/src/scene/stage.ts:781`); keep that to the opened room too, or a click on empty drawing opens a room that is not shown.
- **The open room archived or deleted** has one trigger. The address's own clean-up (`client/src/hooks/useHouseView.ts:101`) would replace the address first, where §6.1 wants the back chip's way out.
- **House-level effects stay quiet at room level:** pointing at the drawing lights a room and dims the rest (`client/src/components/House.tsx:297`), and a newly added room takes focus on its label, which is inert here (`client/src/components/House.tsx:344`).
- **Corner posts:** raise each post to its tallest wall, as the test does, the ones at the far ends of a raised back wall included; §8.2 names only the post between two walls.
- **The house doc's §6.4** still says "+n more" opens a card, against its own later line and this doc; correct it in this step's sync.
- **A short window:** the view sum keeps no strip clear at the bottom (`client/src/scene/view.ts:42`); check the room and the stepper under it.
- **The prototype's stage** is `max(540px, window − 128px)` tall, which scrolls the page in a short window. Here the rail and tiles shrink instead.

### Step 3: the room's plants

- **Tags** are page elements the scene places, as callouts are, hidden from screen readers and stacked by the callouts' rule so two never cover each other. A plant with no care due has no label element today (`client/src/components/house/PlantLabel.tsx:51`).
- **The glow** goes round a room today; here it goes round one plant.
- **Places after a reload in a room:** plants stand in the order they were added, so back on the house one that needs care may not be in the first places. The house doc already allows that after a reload.
- **The ninth plant** is skipped without a word by the builder (`client/src/scene/house/builder.ts:195`); the rule of §8.4 never sends one.
- **The prototype** lists a plant's tile as a button and the plant as another. Only the tile takes focus (§6.12).

### Step 4: moving between rooms

- **Go to › Rooms** is not a page: its address is worked out from the first room, so it is not in the list the main menu shares (`client/src/utils/searchEntries.ts`).
- **The rail's name** is 9px in the prototype; the app's smallest label is the 10px eyebrow. Use the eyebrow unless it cannot fit.
- **The archive toast** takes its last sentence from a flag Home passes (`client/src/pages/Home.tsx:436`); the house now lists archived spaces too, in the rail.
- **Events from a dialog** reach Home's React handlers though the dialog is drawn elsewhere, so decide by the page's elements, not React's tree (§8.5). A held arrow key repeats; step on the first press only.
- **The stepper's words** are "Room 3 of 5"; the announcement of §6.12 adds the name, "Bedroom, room 3 of 5". One live line says it, not both.
- **A hard flick on a trackpad** sends events for over a second. Try one in the test before building, and settle with Rob how fading is told (§6.6).
- **Input during a move:** the break-apart takes about a second and a turning wheel steps again at 900ms. The latest address wins and the move retargets; no step is queued.
- **Restoring the last archived space** removes the rail's Archived tile, which opened the dialog: focus goes to the rail's Add space.
- **Searching for the room already open** must not add a second entry for it.
- **Add a space's own "Add a plant" button,** from the rail: it opens Add a plant as Add a space closes, so the new room opens under a dialog. Focus stays in that dialog, as the house does for the plot; the back chip does not take it.
- **Room pictures:** frame each kind the same way, empty of plants, in the house's sunny light, back walls at full height.
