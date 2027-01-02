# The 3D house

**Author:** Rob · **Date:** 2026-12-24 · **Status:** Draft
**Ticket(s):** TICKET-133 to TICKET-139

> **Skimming, or checking whether this affects something else?** Read 1, 5 and 7.
> **Building or reviewing?** Read 6, 9, 10 and 11.

## 1. Outline

**What we have now.** Home is the Simple view for everyone: rooms with plant tiles. A saved choice of "house" does nothing yet, tiles have no picture of the plant, and the app has no 3D code.

**What we want to achieve.** Home opens as a house a person can look into: their rooms, their plants standing in the posture of their health, the ones that need care called out, and a plant watered without leaving the house. A browser that cannot draw it gets the Simple view, which gains a picture of each plant.

**How we're doing it.**

- The house is plain three.js in a new `scene/` folder, behind one React component. Someone on the Simple view never downloads it.
- The 3D test's model code is converted to TypeScript; the code that ran it is rewritten as one scene object.
- Everything a person reads or presses is a page element over the drawing, so keyboard and screen readers use ordinary buttons.
- House level only. A room cannot be opened yet; the scene is built so those levels can follow.
- **Rough size:** the biggest v3 step so far, larger than the shell and Simple view together, worked inline, a ticket at a time. Nothing has to land first.

**Wondering what else this touches?** §7: the Simple view's tiles and states, the menu, search, every existing Home test, the milestones list.

## 2. Links

| What         | Link |
| ------------ | ---- |
| Scope source | Step 4 of the v3 build order, the rows of `carried-forward.md` that name the house, and the product decisions of 24 December 2026, recorded here |
| Designs      | The private v3 prototype (link held locally), updated on 24 December 2026 for this doc: its flat house is repainted in the paper look, with pictures of the 3D plant models. Turning and light can only be seen in the 3D test |
| Visual decisions made here | All in the prototype: the room label's menu and "+n more"; turn buttons; the gold dot's rule; the shut house opening after signing in; "Back to the house"; every plant on the house a button (only plants that need care are drawn, TICKET-135); rooms in the order added |
| 3D test      | The second three.js trial, in its paper look: a throwaway copy outside the repository, which the house is converted from. Its switches as Rob signed them off: four rooms, balcony and garden, Fit it all in, stub inner walls, gap doorways, a lamp in every room, quarter turn, colour, shapes by category, sample plants, smoother and contact shading off, sunny, one wall per room. Where this doc and the test differ on how the house looks or moves, the test wins |
| Earlier docs | [Shell and Simple view](2026-12-23-shell-and-simple-view.md), [Server foundations](2026-12-21-server-foundations.md) |

## 3. Definitions

| Term | Meaning |
| ---- | ------- |
| House view, Simple view | The two ways Home shows rooms and plants. `home_view` on the user saves which one a person wants: `house` (the default) or `simple`. |
| 3D available | The browser gives a WebGL2 drawing context, checked on a throwaway canvas with no 3D code loaded. |
| Standing in | The Simple view shown although the saved view is House. The saved view does not change. |
| Paper look | The house, its rooms and its plants look like cut and folded card: flat colours from the app, square-cut furniture, pale cut edges, creased leaves, terracotta pots. |
| Shape, nature | A species' `shape` (one of eight forms) and `personality` (one of five). The server sends both; the client does not read `shape` yet. |
| Needs care | A plant whose `care_due` is not empty. A watering left to the rain is not in it. |

## 4. Scope

### In scope

- **Home's view:** which view shows, the Simple view standing in, its notice, the menu, the skip link.
- **The page:** no scrolling, cards on the left.
- **The house:** rooms from real spaces, furniture by kind, outdoor spaces, the empty plot.
- **Plants:** places, shape, posture from health and nature, plants beyond the places.
- **Pointing and labels:** hover and focus, room label, callouts, coral ring, gold dot.
- **Moving the view:** turning, reset, a big house shown closer.
- **Keyboard and screen readers.**
- **Quick look,** one plant brought forward from the house: state, narrator's line, photo, Water, Feed, Water anyway, Open its page.
- **Room actions:** Add a plant; Edit, Archive and Delete space; Add a space.
- **The shut house,** a drawing of the house closed up: the opening after signing in, no rooms, failed.
- **Plant pictures,** rendered from the models, on the Simple view's tiles.
- **Server:** which plant a milestone belongs to.

### Out of scope

Each is also a row in `carried-forward.md`, against the doc that picks it up.

- **Opening a room.** Built since, with the wheel and the arrow keys: room level doc §6.2, §6.6.
- **Weather as lighting,** the sky's colour and falling rain. The house is always sunny. Setup and arrival, which also settles whether rain falls.
- **The new-leaf question and Looks wrong** in the quick look. Plant level; neither is shown before.
- **Growth shown as size.** A plant's size comes from its place. Plant level.
- **The shut house on signed-out pages,** the not-found page and the setup card. Setup and arrival.
- **Own furniture for hallway, conservatory, patio and greenhouse,** which borrow the nearest set.
- **Archived spaces on a house with rooms.** Built since: they are on an open room's rail (room level doc §6.10). The house with no rooms offers them too (§6.12).
- **Floors.** Liked, not needed yet: an extension after the house.

## 5. What we're building

**The house view of Home:** a person's rooms and plants as a paper model they can point at, turn and care for, with the Simple view standing in wherever it cannot be drawn.

**Changed interfaces** (each milestone gains `plant_id`; §9.9, §10)

- `GET /api/v1/achievements`
- `GET /api/v1/achievements/unseen`
- `PATCH /api/v1/achievements/:id`
- The achievements channel

**Other changes**

- **Home** shows the house when the saved view is House and the browser can draw it (§6.1).
- **Simple view:** a picture on every tile, the shut house on two states, a notice (§6.1, §6.12, §6.13).
- **Menu:** gains "Try the house again" while a failure stands (§6.1).
- **Address:** Home reads `view` (§6.1), and the plant or room its path names (§6.9; room level doc §6.1).
- **New code:** a `scene/` folder for 3D, a lint rule around it, `three` as a dependency (§9.1).
- **New files:** 170 pictures in `client/public/` (§9.7); the room level adds eight.
- **Client schemas** gain `shape`, `photo` and `plant_id`, each with its first reader.

## 6. Front-end considerations

### 6.1 Which view Home shows

- **Design:** the prototype's "Prototype: 3D unavailable" mode, its skip link and its "Back to the house" line.
- **What:** One rule, `homeShows` (`client/src/utils/home/view.ts`), which Home and the page layout both ask through `useHomeView`. The first row that matches decides:

  | Saved view | This visit | Home shows |
  |---|---|---|
  | Simple | any | Simple view. No 3D code is loaded. |
  | House | a failure stands: no 3D, the 3D code failed to load, or the drawing was lost | Simple view, with the reason and "Try the house again" |
  | House | the address has `view=simple` | Simple view, with "Back to the house" |
  | House | otherwise | The house |

  - **The list, when asked for,** lives in the address, so browser Back returns to the house. The skip link goes there; nothing else on the house does (Rob, 28 December 2026: the Simple view is the other way of seeing Home, not where the house sends someone for more).
  - **A failure** is remembered until a reload, signing out, or "Try the house again" working, so Home does not retry on every visit.
  - **Changing view on an open page** goes in steps, so what both views share never leaves (Rob, 31 December 2026): what only the old view has fades out, the cards travel to their side, what only the new view has fades in, 300 ms each, and the house's labels and turn buttons follow 150 ms behind. It is the browser's own view transition; one without it changes over at once. The shut house does not close or open for it.
  - **The notice** is one line above the rooms: what happened, that the home view is still House, and the button. Its wording and the finer rules are in §11.
- **Menu:** the view entry reads and saves as today. While a failure stands and House is the saved view, "Try the house again" is added under it, so a browser that never has 3D can still save the Simple view.
- **Why:** The view is the person's setting; nothing changes it for them. One slot serves every reason.

### 6.2 The page

- **Design:** the prototype's Home in the house view.
- **What:** In the house view Home never scrolls. The headline is on top; under it the house fills the window, with Next few days and Milestones in a column on its left that scrolls by itself.
  - The headline and cards are the Simple view's, without the headline's "Add a space" button: the house has its empty plot (§6.11). A chip in Next few days opens the quick look here, not the plant's page.
  - The first stop in the house is a link shown on focus, "Skip the drawing: list rooms and plants".
- **Why:** The mouse belongs to the model, so nothing may scroll under it. The cards sit left because a plant's details arrive on the right.

### 6.3 Rooms

- **Design:** the prototype's house; the 3D test for the layout.
- **What:** Every space that is not archived is a room of the same size.
  - **Order:** by the date the space was added. Today's lists are sorted by category then name (`api/app/controllers/api/v1/spaces_controller.rb:14`) and Home's by need (`client/src/utils/home/rooms.ts:16`); the house uses neither.
  - **Indoor rooms** fill a grid from the back, as square as it can be: its columns are the square root of the room count, rounded up. Inner walls are short, with gaps for doorways; outer walls are full at the back and low at the front.
  - **Outdoor spaces** sit in rows at the front, as wide as the house and at least two across, never walled, with a door gap where the house meets them.
  - **Kind:** the space's category decides indoor or outdoor, and its icon picks the furniture. Couch, bed, kitchen, bath, and desk or study have their own; every other indoor room is a plain room. Outdoors, balcony and patio are a balcony and the rest a garden. The table is in §11.
  - **An empty room** is drawn with its furniture and no plants.
  - **A changing house reshuffles.** The 5th, 10th and 17th indoor room adds a column, and archiving or deleting a room moves up the ones after it. The house fades to its new plan.
- **Why by date added:** a room that moved after a watering or rename could not be learned.
- **Why accept the reshuffle:** a fixed-width grid never moves a room, but makes a big house a corridor.

### 6.4 Plants

- **Design:** the 3D test's plants in the paper look.
- **What:** The house draws only the plants that need care now (care in `care_due`), so it reads as what to do today; Next few days lists what is coming, and the room list shows every plant (Rob, 26 December 2026). A room has eight places (tuned by eye), on its furniture first and then along its front edge, and draws at most five plants, in its first places (Rob, 29 December 2026: eight read as crowded): the five most days late, since a person acts on what they see (ties by name, as Next few days breaks them, so a rename can change which), placed in the order they were added. A plant that comes due grows into the first free place; one that is watered, moved or deleted shrinks out of its own, and the others keep theirs, so a watering never redraws the house. A room opened on its own draws up to eight, those that need nothing included (room level doc §6.8).
  - **More than five due:** the ones due later are not drawn. The room label counts every plant in the room that needs care, drawn or not ("Living Room · 8"), and adds "+3 more" after its actions, in coral since every one of them needs care (Rob, 29 December 2026). It stands by itself when the room is not pointed at, and the group of the room's plant buttons says it in words ("…, 3 not shown"). Pressed, it opens that room, as the label's name does (room level doc §6.2); it never leaves the house. They still count in the headline and Next few days.
  - **Shape** is the species' `shape`. A plant with no species is drawn `leafy` and `chill`.
  - **Posture** comes from health state: upright when thriving, leaning when watchful, drooping when thirsty, collapsed with dry leaves when struggling, a new shoot when recovering. Nature scales the droop, up to the model's full collapse and no further, and adds its own touch. Dry leaves and the new shoot always show in full, so a stoic plant that is struggling never looks thriving:

    | Nature | Droop | Its own touch |
    |---|---|---|
    | dramatic | 1.35× | drops a piece of its own kind beside the pot when thirsty or struggling: a leaf, a blade (rosette, strappy), a leaf ball (tree) or its dry tip (cactus) |
    | needy | 1× | leans 0.3 radians toward the front-left: half toward the viewer and half across, so it shows as a tilt rather than being foreshortened away |
    | chill | 0.7× | none |
    | prickly | 0.3× | none |
    | stoic | 0.15× | one leaf yellows at thirsty, a state early |

  - Thriving looks the same for every nature. Nature is new work on the models; the numbers are a starting point, tuned by eye.
  - **Tuned by eye with Rob, 26 December 2026:** recovering droops 0.1, not 0.25, so it reads as on the mend rather than as watchful. A droop is drawn on a curve (droop to the power 0.6), so watchful's 0.2 shows at tile size and the full collapse stays where it was; tree, fern, trailing and bushy collapse further than in the test, and trailing is drawn a third larger.
- **Limits:** places are not stored. While the house is open, a plant keeps its place as others come and go; after a reload, the plants due are placed again in the order they were added, so one may stand in a different place than before.
- **Why a fixed order:** the prototype drew the first four plants plus any that needed care, so plants appeared and vanished as they were watered.

### 6.5 Pointing at a room

- **Design:** the prototype's house, point at a room.
- **What:** At rest the whole house is lit, lamps on. Pointing at a room or anything in it, or moving keyboard focus into it, turns every other room dark grey with its lamps out. The room keeps its colour and gains a green glow round its outline, and its label (§6.6).
  - Callouts in the other rooms fade out. Moving between rooms crossfades, and the glow moves to the new room at once. The house dims more slowly than a room lights, so crossing it reads calm, and comes back up as slowly when the pointer leaves the house; there is no separate pause. The pointer is a hand over any room. All of this is the 3D test's.
  - Whichever of the pointer and keyboard focus moved last decides which room is lit, so a pointer left resting on one room cannot fade the room a keyboard user has tabbed into.

### 6.6 Labels, callouts and marks

- **Design:** the prototype's house labels, with the changes of §6.11.
- **What:** All are page elements placed over the drawing.

  | Element | Shows | Reads |
  |---|---|---|
  | Room label | on hover or focus of its room | "Living Room · 2" (the plants that need care, drawn or not; the name alone when none), its actions (§6.11), then "+n more"; name and actions are small paper cards with a rim and a lift, above the plants' marks |
  | Callout | always, on every drawn plant | who and what: "Monty · 2 days overdue" |
  | Coral ring | under a plant that needs care | a slow pulse at the pot's base |
  | Gold dot | on a pot, by the rule below | a small gold disc |

  - **Every drawn plant has a button** that opens its quick look: its callout. The plant itself answers the mouse through the canvas. A room's buttons are a screen-reader group, "Living Room, 2 plants need care", or "Living Room, 8 plants need care, 3 not shown" when some are not drawn. Since the room level, the label's name and "+n more" are buttons too, and open the room.
  - **A callout is coral** for a care past its day and paper for one due today. Callouts never cover one another: close ones stack upward and a long name is cut short. They paint from the highest on screen down, so a stem or a shadow falls behind any callout below it. One with keyboard focus is lifted above them all, so its own stem can cross a callout below it until focus moves. Wording in §11.
  - **Gold dot:** one pot at a time has it: the pot of the medal picked on the Milestones card, which is the newest until another is chosen. Choosing a medal moves the dot and pulses it.
- **Why callouts are the buttons:** boxes over plants standing side by side would overlap.
- **Why one dot:** every plant earns a 30-day anniversary, so "any milestone, ever" dots every pot within a month, and so does "any of the twelve on the card" in a small home. One dot always says something, with no timer.

### 6.7 Turning and tilting

- **Design:** the 3D test. The prototype gains the turn buttons with this doc.
- **What:** Dragging across turns the whole house, to about 33° either side of where it starts; dragging up and down tilts it, from a steep view over the house (0.6 radians from straight down) to a little lower than home (1.1). These are the 3D test's limits.
  - Icon buttons at the bottom right, in a group named "Move the house": turn left, turn right, tilt to look from above, tilt to look from the side, and reset view once the house has been moved, last as in the prototype. A button at its limit is marked unavailable, not removed. When reset view goes, focus moves to turn left.
  - **Every house is fitted whole,** however many rooms ("Fit it all in", Rob's switch in the 3D test), framed from the home angle. A turned or tilted house may reach the canvas's edge; it is not re-fitted as it moves (tried in TICKET-135 and turned down). Nothing slides.
- **Why:** past 33° the low front walls would have to swap sides. Tilt has a keyboard path through its buttons. Panning, zoom and a full turn are TICKET-140.

### 6.8 Keyboard and screen readers

- **What:** The drawing is a picture named "Your house" and cannot take focus. The stops, in order: the cards; then, in the house, the skip link; room by room in the house's order, each room's actions and then its plants; the empty plot; the move buttons.
  - A room's actions and every drawn plant's button stay in the tab order whether or not they are showing. Focus shows them and lights their room; a focused label is kept inside the drawing.
  - Enter or Space on a plant opens the quick look; Escape closes it, with focus anywhere in the house or on the page itself (room level doc §6.12).
- **Why always in the tab order:** an empty room has nothing else to focus, and Tab must be able to leave a lit room.

### 6.9 Quick look

- **Design:** the prototype's quick look, without Looks wrong and the new-leaf question.
- **What:** Choosing a plant on the house, or a chip in Next few days, brings it forward: the plant stands large on the left in its colours, the house shrinks back grey behind it, and its details arrive on the right. The headline, cards, labels and turn buttons go.
  - **The move (Rob, 29 December 2026, from the prototype):** the house shrinks a little (to 0.82) toward its back corner and washes out grey and light into the paper, its lamps still on; the plant leaves its place for a spot just outside the house's front-right side and is drawn 3.1 m tall whatever its size in the room, keeping its colour within its own outline. The plant and its words read as one group: the camera draws the plant about 0.62 of the canvas tall, its right edge 32px from the words and level with them, and the house falls behind it, up and to the left, as a pale backdrop that may run off the edges. The details column is the right 54%, its words starting after a 312px gap. The canvas covers the whole column, title band included, and never changes size: at rest the house keeps clear of the title (`clearTop`) as it does of the cards, and while a plant is forward it takes the whole height.
  - **In three steps (Rob, 29 December 2026):** the display elements (title, Next few days, Milestones, the room labels, the move buttons) fade out while the house holds still; then the house moves and the plant comes forward; then the details slide in from the right. Back runs the other way: the details slide out to the right, the house and plant return, and the display elements fade back once the stage says the plant is home. Focus returns to what opened the view only then, since the plant buttons are inert until it. While it stands forward the drawing picks nothing, and a click on it goes back. Rob may rework this screen later.
  - **It shows:** the back chip, top left; a state line; the nickname; "species · room · Dramatic by nature"; the plant's photo; the narrator's line; Water and Feed (§6.10); "Open Monty's page".
  - **The photo** is the plant's `photo`: the person's latest of it, else the species picture, captioned as which.
  - **The narrator's line** is one of 25 sentences, one per nature and state; a plant left to the rain has its own. They live in the client, in `personality/`, for the plant level to reuse.
  - **It lives in the address** as `/plants/7/summary`, so Back closes it and a reload keeps it. The plant's page is `/plants/7`, which care reminders link to. It was `/?plant_id=7` until TICKET-154. The finer rules are in §11.
  - **Focus** moves to the back chip on opening and returns to what opened it on closing, or to the plant's button if that has gone.
  - A plant that is not drawn (§6.4) still has a quick look: for the visit it is drawn in its room, in place of nothing, and comes forward like any other.
  - **"+n more"** shows its plants where they belong (Rob, 29 December 2026, after trying a card on the right and a list in the left card): a Next few days row opens in place (§7), and a room's "+n more" opens that room, as clicking the room does (room level doc §6.2).
- **Why in the address:** Back is the natural way out of a view that arrives in place.

### 6.10 Care from the quick look

- **Design:** the prototype's quick look, its care tools.
- **What:** Built like care from a tile (shell doc §6.10): the same save, the same wait for the refreshed plant, the same toasts and Retry. What differs:
  - Both buttons always show. One whose care is due is filled, with a coral flag, "overdue" or "due today". For a plant left to the rain, Water reads "Water anyway", unfilled.
  - A care logged here leaves its button off, reading done, until the quick look closes. Unlike a tile's, the button stays on screen, and a care log cannot be deleted.
  - After a save the narrator's line becomes a reaction line for that nature and care, sent with the care log as its `narration` (server foundations §8.3), a field nothing has written yet. Care from a tile sends the same line.
  - The plant eases to its new posture when the refreshed data arrives.

### 6.11 Room actions on the house

- **Design:** the prototype's room label, changed here: its bin becomes a ⋮ menu.
- **What:** A room's label carries "Add a plant" and a ⋮ menu: Edit space, Archive space, Delete space. They are the Simple view's (`client/src/components/home/RoomActions.tsx`) and open the same dialogs.
  - **Archiving** from the house ends in "{Name} archived. Its history is kept.", with no link: while the house has rooms, Restore stays on the Simple view until the room level brings archived spaces to the house. Archiving the last room leaves the shut house, which offers them itself (§6.12).
  - **As built (step 4):** a room's label is one bar: while it shows, the whole bar (gaps and name included) belongs to its room, it stays up and takes the pointer for 300ms after its room stops being lit, and pointing at it lights its room again: the way to its + and ⋮ often crosses the next room. A room's coral "+n more" is one pill: at rest it stands centred on the label's point, and as the label shows it slides into its slot in the row on `quick` (it moves at once under reduced motion). The three actions, their dialogs and the archive toast belong to `SpaceActionsProvider`, which Home puts round both views and each ⋮ asks directly (TICKET-148); each view keeps its own rule for where focus lands. The ⋮ is the same small paper disc as Add a plant, the room's name a paper tag badge, cut short past 220px. The plot's dashed outline is drawn in the scene and stays pale while a room is lit, as the prototype's does; its button is placed like a label, and the plot itself answers the pointer by the floor cell it covers. A room added from the plot takes focus once the Add a space dialog closes, and `space_id` waited for the first frame (since the room level it opens the room). The gold dot is a mark inside the picked plant's label, beside its ring; in a room that is not lit it dims to 35% and greys rather than fading out.
  - **The empty plot** is a dashed outline labelled "Add a space". It stands in the grid's free cell when there is one, and otherwise beside the back row, outside the grid. It marks the action, not where the next room will land.
- **Why the menu:** the prototype offered only add and delete, by mouse only, so the most destructive action was the easiest to reach.

### 6.12 The shut house

- **Design:** the prototype's shut house and its opening, on Home only.
- **What:**

  | Home is | House view | Simple view |
  |---|---|---|
  | loading | Home's skeleton in the house's shape: the cards, and bare pale rooms where the house will be; then the house fades in | its skeleton, as today |
  | shown straight after signing in, when a new account finishes setup, or after a first room is added | the opening: the shut house lifts away and the rooms drop in one after another | nothing new |
  | without rooms | the shut house, lights on, beside "Nobody's moved in yet" | a picture of it, beside the same words |
  | failed to load | the shut house, lights off, beside "The house would not open" | a picture of it, lights off |

  - After signing in, the shut house stands while Home loads, as its picture until the 3D code arrives, and then opens. On any other load, a reload included, the open house simply fades in.
  - The opening lasts about a second and a half at most, however many rooms there are, and any key or press finishes it. With reduced motion it is a fade.
  - **As built (step 6):**
    - **How the house stands** is one value Home works out from its lists and hands to the drawing: loading, shut with lights on, shut with lights off, opening or open (`client/src/utils/house/standing.ts`, `client/src/hooks/useHouseStanding.ts`).
    - **A first room** waits for its dialog, and for Add a plant if that follows, to close before the house opens. Focus then goes to that room's Add a plant, unless it has moved on.
    - **Archived spaces** are a button, "Archived spaces · 2", beside Add your first space, in one row (at 1024px, next to Home's cards, the picture shrinks to keep it so). It opens a dialog with a Restore for each. The dialog stays open after a restore and closes itself with the last one, and the house opens once it has closed. The Simple view has the same two buttons; once it has rooms, the archived one sits under them.
    - **An ordinary load** shows skeleton lines for the headline as well as the cards. After signing in the headline's space is kept but empty.
    - **The words** arrive beside the shut house; the headline and cards fade in as the opening starts, and the labels, plot and move buttons once it has ended.
- **Why only after signing in:** the opening is the arrival. Played on every load it would stand between a person and their plants.

### 6.13 Plant pictures on the Simple view

- **Design:** the prototype's tiles.
- **What:** Every tile gains a picture of its plant above the name: the model of its shape, in the posture of its state and nature, rendered ahead of time to a file (§9.7). The dashed Add a space tile and the skeleton grow to match.
- **Why files:** the Simple view must work with no 3D, and a plant then looks the same on a tile as in the house.

### 6.14 Motion

- **What:** Moves in the scene take their time and easing from the app's motion tokens.

  | Move | Token |
  |---|---|
  | hover dimming; labels and callouts fading | `quick` |
  | the house fading in, or to a new plan; its labels and turn buttons following it in; each step as Home's views change places (§6.1) | `large` |
  | a plant coming forward, the house shrinking back, a posture change, a turn step, reset view, the shut house lifting away | `expressive` |
  | a room dropping in | `expressive`, each room after the one before (§6.12) |

  - Motion that follows the hand (the view sliding after the pointer, a drag) is not timed; it has its own named constants.
  - **Reduced motion,** followed live: positions, sizes and postures snap; colour still fades; the coral ring and the callouts' bob stop.
- **Why:** the 3D test eased everything by its own numbers, so a label and the room under it could drift apart.

## 7. Impact on other areas

**Other screens in this app**

- **Simple view:** tiles are taller by their picture. Its edit-space and delete-space dialogs move up to Home (since TICKET-148, to `SpaceActionsProvider`) so both views open them. It gains the notice and the shut-house pictures.
- **Next few days:** each row shows at most five plants, as many as a room on the house draws, so the card and the drawing count alike (Rob, 29 December 2026; it was six for today and four for the rest). Its "+n more" opens the row in place, on both views: the extra chips arrive one after another (45ms apart) and the card's height follows, and "Show fewer" folds them back the other way round, a little quicker. The link waits at the end of the row until the last chip has arrived or gone.
- **Search everything:** choosing a room goes to `/spaces/…`, which in the house view opens that room (room level doc §6.1). Until the room level it lit the room and focused its Add a plant.
- **Photos:** adding or deleting a plant's photo now refreshes the plant lists, since the quick look draws `photo`. Today it refreshes photos and the journal (`client/src/hooks/usePhotos.ts:70`).

**Other clients of the same data**

- **The Milestones card, the unseen splash and the achievements channel** receive `plant_id`.

**Existing data and users**

- **Everyone whose saved view is House gets the house** with the last ticket: seven of eight development users, and every new account.
- **Browser tests that reach Home** sign up a new account, which would land on the house, so they save the Simple view first.

## 8. Open questions

| # | Question | Who or what answers it | Blocks |
| --- | --- | --- | --- |
| 1 | How does the house run on a weaker machine than the one it was measured on? | A measurement on one, once Rob has one to hand | Nothing. The limits of §9.5 hold until then |

## 9. Technical highlights and justifications

### 9.1 3D code has one home and three doors

- **What:** A new top-level folder, `client/src/scene/`, holds plain TypeScript and is the only code that imports three.js. It imports no React, components, hooks or API code.
  - **Three doors in:** the house component in `client/src/components/house/`, by a dynamic import; the development-only picture page (§9.7); the scene's own tests. A lint rule of its own refuses three.js, and `scene/`, anywhere else.
  - **Rules both sides need** (the order of rooms, who stands where, kind from icon, a picture's name) are plain functions in `utils/`, with no 3D in them.
- **Why a new folder:** it is not components (no React, and plain `.ts` files are refused there) and not `utils/`, which any page may import. One wrong import would put three.js, about 160 kB compressed, in front of everyone.
- **Why a rule of its own:** the project's import rule is set per folder, and a folder's own setting replaces the general one, which would leave `hooks/` and `utils/` open.

### 9.2 The 3D test is converted, not copied

- **What:** Its model code converts to TypeScript nearly as it is: the grid plan, furniture, plant shapes, the paper look, the greying and the glow. The file that ran it is rewritten (§9.3), and its page elements become React components. Its switches for trying looks, soft contact shading, weather and frame statistics are left behind. No lint exemptions.
- **Why plain three.js:** the scene is built in one go from a room list and leans on merged pieces, patched shaders and labels placed on every frame, none of which gets simpler written as React elements.
- **Why rewrite the rest:** it cannot be mounted. It removes no listener, leaks materials on every rebuild and sizes itself to the window.
### 9.3 One scene object: created, given data, destroyed

- **What:** Create it on a canvas. Give it the rooms, the plants and what to show. Destroy it, which stops drawing and frees everything it made.
  - **Two layers.** A builder turns data into the model, with no renderer and no page, so it runs in tests. A stage owns the renderer, the loop, the listeners and the size, and is the only part that needs 3D.
  - **React owns what is shown:** loading, open, empty or failed; which room is lit; which plant is forward; how far the house is turned. These are ids and plain values held by the house component or the address, never 3D objects. The scene is told, and moves toward it.
  - **The scene reports back:** the pointer is over this room or plant, this plant was chosen, what the canvas now shows (the shut house or the rooms), the opening has finished, the drawing was lost.
  - **New data updates in place.** Only a change to which rooms exist, or who stands where, replans the house, keeping the turn and whatever is forward.
  - **One canvas for the whole visit.** The house component is mounted once and stays through loading, the opening, no rooms and failed.
- **Why:** levels held as ids survive a refetch and a replan, and the room and plant levels add things to show without changing how the scene is driven.
- **For the later levels:** parts a later level moves by themselves (a room's own walls) stay separate pieces. A level is a state of Home's address, as the quick look is: a page of its own would destroy the scene.

### 9.4 Labels are page elements the scene places

- **What:** React renders each label once. The scene is handed the elements and writes their positions as it draws; positions never pass through React state.
- **Why:** real buttons bring focus, screen-reader names and the app's fonts. Re-rendering React on every frame of a turn would not hold 60 frames a second.

### 9.5 Limits

- **What:**
  - **Draw only when something changed.** A still house costs nothing. The coral ring and the callouts' bob are page elements, outside the canvas.
  - **Fewer pieces.** A room's still parts merge into a few, and a plant is one or two. A test caps the count.
  - **As built in step 2:** a room is four pieces (its still parts as one mesh with a group per material, their cut edges, its walls, their cut edges) and a plant two (pot, leaves with any dropped piece). The full house is 276 meshes and line objects, under a cap of 400, and 705 draws a frame with the shadow pass, against the 3D test's 2,018. On the measuring laptop it held 120 frames a second redrawing every frame, shadows included, with a real lamp in every room; the 3D code downloads as 148 kB compressed.
  - **Built and measured for** twelve rooms and two outdoor spaces with every place filled, 112 plants. A bigger house opens; it is not measured.
  - **As built in step 3:** on the full house (14 rooms, 115 plants) a turn step and a crossfade between rooms held 120 frames a second; the first room lighting held 114, with one 26 ms frame. Picking costs well under a millisecond a pointer move.
  - **Target:** 60 frames a second while something moves on that house.
  - **When frames run slow** the drawn resolution steps down, twice (to 75%, then 50%), then shadows go. The app never switches to the Simple view for slowness, and never steps back up while that house stands.
  - **Slow, as built in step 7** (`client/src/scene/pace.ts`): over 30 moving frames the middle wait is over 20 ms, and then the middle of five drawings, timed until the graphics card has finished, is over a sixtieth of a second. The waits alone would blame a browser that holds every page at 30 frames a second to save power.
  - **As measured in step 7** on the full house (14 rooms, 112 plants all overdue, 70 drawn; an M4 Pro laptop on battery, 120 Hz): turning 119 frames a second, pointing from room to room 119, opening the quick look 120, closing it 117; the longest frame was 35 ms, pointing.
  - **Download:** about 180 kB compressed, three.js included.
- **Why:** the 3D test held 120 frames a second at twelve rooms and 52 plants on one fast laptop with little to spare, drawing over 1,700 pieces on every frame. Soft contact shading cost several frames' worth by itself and stays off.

### 9.6 Loading the 3D code, and losing it

- **What:** The house component is on the page from Home's first render, and asks for the 3D code then, beside Home's data. A retry is asked for by Home (`client/src/hooks/useHouseRetry.ts`), which changes view only once the code is in.
  - **Three failures** end at the Simple view standing in (§6.1): no 3D; the code fails to arrive or to start; the drawing is lost.
  - **What Home and the menu both read** (the failure, and that the person has just signed in) is state in one place above the pages, cleared on signing out.
- **Why not React's lazy loading:** it remembers a failed import, so a retry would need a reload.

### 9.7 Pictures are rendered by a hand-run script and committed

- **What:** A script opens a page that exists only in development, renders each picture with the plant models and the light the house uses, and writes the files to `client/public/plants/`.
  - **170 pictures:** each of the eight shapes thriving; each shape in the other four states for each of the five natures; the shut house lit and unlit. The same script draws the rail's eight rooms (room level doc §8.7).
  - A picture is found from shape, state and nature alone; a test fails if any combination has no file. Every plant is framed the same way, so a droop shows as a droop.
  - **As built:** WebP at 360 by 420 (a tile draws 90 by 105), about 940 kB for the 168 plant pictures. Every address carries a fingerprint of the files (`?v=`), which the script writes to `client/src/utils/plant/pictureVersion.ts`, so a re-rendered picture gets past the browser's cache. The script is `npm run pictures` (`client/scripts/plant/render-pictures.mjs`); the page it draws is `client/pictures.html`, which also shows the states alone at `?view=states`. It stops without writing if a picture touches its frame. The shut house's two pictures are 600 square (a page draws them at 300) and are shown alone at `?view=house`; the scene lays its model over the picture from the same frame, `SHUT_FRAME`.
  - It is run when a model changes, in a headless browser that draws in software.
- **Why by hand, and committed:** pictures change only when a model changes, and a changed picture in a pull request can be looked at.

### 9.8 Scene colours mirror the app's tokens

- **What:** Every scene colour is a named value in one file. Where the app has a token, the scene uses its value. The paper-only colours, about twenty (terracotta, soil, the woods, grass, the pale cut edge, each room's accent wall), become tokens too. A test reads the stylesheet and fails if the two drift.
  - **As built in step 1:** the plants' and the light's eleven, as `--scene-*` in one block of `globals.css`; the leaves use the app's `leaf`, `leaf-deep` and `lime`. The walls', furniture's, rooms' and cut edge's colours arrive with step 2, their first user.
- **Why:** three.js cannot read a stylesheet where the tests and the picture script run. The motion tokens are kept in two places the same way.

### 9.9 A milestone says which plant it is about

- **What:** Each milestone the server sends gains `plant_id`: the plant it was earned for, or null. It is stored as the milestone's source and not sent today (`api/app/models/achievement.rb:131`).
- **Why:** the gold dot needs the plant. The label keeps only a nickname, which need not be unique.

### 9.10 How it is tested

- **What:**
  - **Without a browser:** the shared rules of §9.1, posture numbers, which view Home shows; on the server, `plant_id`.
  - **The scene without a graphics card:** the builder makes a house from sample data, and is checked for what is in it, for updating in place and for the cap on pieces. The stage runs with a stand-in renderer, to show that destroying it leaves nothing behind.
  - **CI draws the house.** Its headless Chromium gives WebGL2 and draws in software: `house.spec.ts` ran there on TICKET-134's pull request with none of its tests skipped, so the house's browser tests run in CI, not only on a developer's machine.
  - **In a browser, through the buttons over the canvas:** keyboard to a plant, quick look, Water, the callout goes; the turn buttons; no 3D; the code blocked, then let through; the drawing lost mid-visit; the cards staying in sight while the views change places. The layout check gains the house and the quick look.
  - **By hand, with Rob:** the look at each ticket, with before and after pictures; speed, measured on the full house, numbers in the pull request; one pass with a screen reader at the labels ticket.
- **No picture-comparison tests.** CI draws in software and a laptop on its graphics card; the two never match.

### 9.11 Release order

- **What:** Seven tickets. Until the last, Home stayed the Simple view unless the address asked for the house (`view=house`, removed in step 7). Steps 1 and 6 change the Simple view on purpose. A step that changes a standard lands that change in `CLAUDE.md` with it (§9.13).
  1. **Plant models and pictures.** The `scene/` folder and its lint rule, colours, the paper materials, the eight shapes with postures, the picture script and files, the picture on tiles.
  2. **The house, standing still.** The scene object; rooms and plants from real data; drawing on change; the page.
  3. **Pointing, labels and moving the view.** Hover and focus, labels, callouts, turning, the big house, keyboard order.
  4. **Room actions and the gold dot.** Add a plant, the ⋮ menu, the empty plot, "+n more"; `plant_id`, server and client in one pull request.
  5. **Quick look.** The view, narrator's lines, care, the photo, the address.
  6. **The shut house.** Its model and pictures, the opening, the loading skeleton, no rooms, failed.
  7. **The house becomes Home.** The view rule, standing in, the menu, stepping down when slow, browser tests moved to the Simple view.
- **Why this order:** three.js comes in with the smallest thing that uses it. Nobody is given a house they cannot care for plants in.

### 9.12 Conventions the build follows

The project's standards (`CLAUDE.md`), as they stood on this doc's date, where this build could drift.

- **The server owns calculations.** The house reads `health_state`, `care_due`, `left_to_rain`, the two `days_until_*` and `shape`. Kind, places, posture numbers and narrator's lines are presentation.
- **REST actions only.** This build adds no endpoint. Should a ticket need one, it is a standard action on a resource, nested where scoped, never a custom action (`Plantcare/CrudControllerActions`).
- **No new query key.** The house reads the lists Home already loads, and the tile's care hook is shared, not copied (`client/src/hooks/useCare.ts`).
- **Schemas say what arrives.** `shape` is a closed list mirroring the server's eight, required on a saved species only. `photo` and `plant_id` are nullable, not optional.
- **Reuse before building.** Room actions, dialogs, headline, cards, and a tile's state words and care line are the Simple view's; a second user moves each to where both reach it.
- **v3 screen rules:** no emoji; no control moves on hover; views arrive in place; one back chip, top left; nothing appears or leaves without a transition.
- **A callout keeps its shadow at rest,** an exception to "buttons are flat at rest": it is a label standing over the drawing, drawn as the prototype draws it (`shadow-warm-md`), not a button in the page.
- **Colour contrast:** coral text is `coral-deep`. The ring under a pot is a soft coral wash with no edge, as the prototype draws it: decoration beside a callout that carries the words. Buttons over the drawing take the two-band focus ring, since the room behind can be dark grey.
- **Render reads only props, state and context.** The scene lives in a ref touched only in effects and handlers. What is remembered across pages (§9.6) is state, never a module variable.
- **Docs in the same branch:** this doc, the shell doc and the as-built achievements doc at each ticket; `carried-forward.md`; `CLAUDE.md`; the README.

### 9.13 Standards this build changes

Each lands in `CLAUDE.md` with the step that makes it true.

| Standard | Change | Step |
|---|---|---|
| Client directory layout | gains `scene/`, with its reason | 1 |
| Enforced by tooling | a row for the import rule of §9.1; the picture page as a named entry of the unused-code check | 1 |
| Colours | the scene's colour file mirrors the tokens, held by a test | 1 |
| Tests | the scene is tested without a graphics card; no picture comparisons | 1 |
| Motion | scene moves use the tokens; motion that follows the hand has named constants in one scene file | 3 |
| Prefetch | adds a plant's details when its quick look opens | 5 |
| Loading states | the house view's status line sits beside the house, not round it; after signing in, the shut house stands in for the skeleton | 6 |
| v3 design | the wheel does nothing on the house until the room level (it steps through the rooms now: room level doc §8.13) | 7 |

**First of their kind,** listed in `carried-forward.md`: pictures rendered by a hand-run script and committed; one view standing in for another for a visit.

## 10. APIs

### 10.1 Milestones

#### `GET /api/v1/achievements`, `GET /api/v1/achievements/unseen`, `PATCH /api/v1/achievements/:id`, the achievements channel: Changed

- **Access:** unchanged.
- **Response:** each milestone gains `plant_id`. The list and the unseen queue wrap milestones in `achievements`, the update in `achievement`, and the channel sends one bare; the milestone's own shape is the same in all four.
  - The id of the plant it was earned for: plant anniversaries, first measurement, first new leaf.
  - Null for every other kind.
  - Deleting a plant deletes its milestones. The plant list and the milestones list can still be of different ages, so the client ignores an id it cannot find.
- **Errors, side effects:** unchanged.

<details>
<summary>Example response</summary>

```json
{
  "achievements": [
    {
      "id": 1071,
      "kind": "first_measurement",
      "label": "First measurement of Monty",
      "emoji": "📏",
      "earned_at": "2026-12-22T18:04:11.555Z",
      "seen_at": null,
      "metadata": { "plant_nickname": "Monty" },
      "plant_id": 3
    },
    {
      "id": 1064,
      "kind": "first_plant",
      "label": "First plant added",
      "emoji": "🌱",
      "earned_at": "2026-11-12T14:56:50.214Z",
      "seen_at": null,
      "metadata": {},
      "plant_id": null
    }
  ]
}
```

</details>

### Unchanged but relied on

Each is a standard action on a resource; archiving is the create of a space's `archive`.

- `GET /api/v1/plants`, `GET /api/v1/spaces`: everything the house draws. Each plant's `species.shape`, `species.personality` and `photo` are already sent.
- `POST /api/v1/plants/:plant_id/care_logs`: care from the quick look and from a tile, sent with `care_type` and `narration`.
- `POST /api/v1/spaces`, `PATCH` and `DELETE /api/v1/spaces/:id`, `POST /api/v1/spaces/:space_id/archive`, `POST /api/v1/plants`: room actions.
- `GET /api/v1/plants/:id`: prefetched when a quick look opens.
- `PATCH /api/v1/profile` with `user[home_view]`: the menu's switch.

## 11. Notes for the tickets

Finer points for whoever builds each slice, grouped by the steps of §9.11. Each ticket rereads its slice against the code. "The test" below is the 3D test.

**Where the 3D test and the prototype's decision log disagreed, the newer wins:**

  - a plant comes forward and the house greys behind it; the house does not slide left and fade;
  - the paper look replaces pale oak floors and soft furniture;
  - a square-ish grid with outdoor spaces in front, not three fixed columns;
  - only plants that need care are drawn, each with its callout as a button;
  - about 33° of turn each side, not a quarter turn;
  - every house is fitted whole, as the 3D test's "Fit it all in".


### Step 1: plant models and pictures

- **Lint rule (§9.1):** `client/biome.json` has two import rules in three override blocks, and a block's options replace the general ones. Hold the wall with a plugin keyed on the file name, as the motion rule is (`client/biome-plugins/motion-tokens.grit`), and check it sees a dynamic `import()` and an `import type`.
- **Unused-code check:** in this step the picture page is the only user of `scene/` outside tests, and the check's second pass looks only at what production reaches. Name the page as a production entry in `client/knip.json`. Say where the page lives, for example a second HTML file at the client's root.
- **Materials and light:** the test builds its shared materials when the file is imported, and a second set per plant in the house; its greying values and glow targets are also made once per file. In the app they belong to a scene, so destroying it frees them. The plants' and pots' paper materials and the sunny light arrive in this step, or every picture is rendered again at step 2. Plants and pots carry no cut-edge lines in the test; those are on walls and furniture, and arrive with them. The sunny values are the ones in the test's weather file, which overrode those in its look file on every frame.
- **Pictures (§9.7):** start from the test's `pictures-page.js`, added on 24 December 2026: it frames every plant the same, uses the house's sunny light and resets both greying values, at 240 by 280, doubled. The older `picture.js` zooms to fit each plant, which hides a droop, lights it differently from the house, and resets only one greying value. The folder shares its first word with the plant page's address, which is harmless: a picture's address ends in a file name. The shut house's two pictures sit beside the plants'. Decide the format and the size, and how a re-rendered picture gets past the browser's cache. Tuning a posture by eye renders its pictures again.
- **Tiles (§6.13):** nickname truncation and the 176px column are unchanged. The tile, the dashed tile (`client/src/components/home/SimpleView.tsx:185`) and the skeleton (`client/src/components/home/HomeSkeleton.tsx:28`) move off 150px together.
- **Test fixtures:** `tests/helpers/records.ts` and, under `tests/fixtures/api/`, `plants-index.json`, `species-search.json`, `species-browse.json` and `species-grouped.json` have no `shape`. Eleven unit test files also build a species by hand.
- **Colours (§9.8):** `client/src/globals.css` declares most colours twice already, in its theme block and in a mirror below it (five have no mirror). Scene-only colours are plain custom properties in one named block, so they make no Tailwind classes; one becomes a theme colour the day a page element needs it.
- **Built, 26 December 2026:** the wall is `client/biome-plugins/scene-wall.grit`, proved on a plain, sub-path, type-only, side-effect and re-exported import, an inline `import()` type and a dynamic `import()` in quotes and backticks. Pictures are framed at 0.9m either side (the test's 0.74 cut off a drooping leafy and every fern) and drawn at 180 by 210, doubled. Tiles, the dashed tile and the skeleton are 248px: the prototype's 236 did not hold the picture, the three lines and the action row with the same padding top and bottom; the tile itself is a minimum, so enlarged text can grow it. The picture sits above the tile's link, beside the ⋮, so the link never runs under the menu button.
- **Nature in posture (§6.4):** the test's droop runs from 0 to 1 by state: thriving 0, watchful 0.2, thirsty 0.55, struggling 0.95, recovering 0.25. It has no nature. With the starting multipliers, dramatic and struggling passes 1 and is capped there; prickly and thirsty comes to 0.17, under plain watchful, which is the character but must still read as thirsty by eye. The prototype's multipliers were written for other base numbers.
- **Pinned to three's inner workings:** the greying replaces a named piece of three.js's own shader. Pin the version.

### Step 2: the house, standing still

- **Sizing:** the test reads the window's size everywhere. The scene sizes from its canvas, and labels are placed against the canvas.
- **Shadows:** redrawn only when something moved. The light follows the turn, so they redraw through a turn. A big house used a larger shadow map in the test. Its `blurSamples` setting has no effect with the shadow type it uses.
- **Lamps:** every room has a real light in the test, so a twelve-room house works out fourteen for each pixel, and a change of room count recompiles every material during the fade. Try lamps that glow without lighting, by eye with Rob.
- **Not drawing (§9.5):** nothing is drawn while the tab is hidden or the canvas has no size, as under the min-width notice. The canvas is see-through, so the page's own background is behind the house; the greying fades toward it.
- **Reduced motion** is read by the house component and handed to the scene, which is outside the app's motion config.
- **Pieces (§9.5):** the test's plant is four to six objects, and every edged mesh adds a line object. State the cap as a number of meshes and line objects in the model for the full house. Say how a posture change redraws a merged plant.
- **Page (§6.2):** a page whose root has `min-h-0` is bounded by the layout, as Journal is. The page slides in with a transform; the canvas must size after it settles.
- **Order (§6.3):** `created_at` then `id`, for rooms and for plants, compared as moments in time and not as text. `GET /plants` has no stated order. An archived space holds no plants: it must be empty to be archived, and a plant cannot be moved into one.
- **Places (§6.4):** the test has three to five places per kind, 31 in all, so about half of the eight a room are new. Along the front edge they must keep clear of the doorway gaps: the test leaves the last 1.2m of each wall free. The speed target is measured with all of them filled.
- **Kind (§6.3):** an icon may be null or an empty string.

  | Indoor icon | Kind | | Outdoor icon | Kind |
  |---|---|---|---|---|
  | couch | living room | | balcony, patio | balcony |
  | bed | bedroom | | any other, or none | garden |
  | kitchen | kitchen | | | |
  | bath | bathroom | | | |
  | desk, study | office | | | |
  | any other, or none | plain room | | | |

### Step 3: pointing, labels and moving the view

- **Callout wording (§6.6),** first row that matches, reading only care that is in `care_due`:

  | The plant | Callout | Colour |
  |---|---|---|
  | has a care past its day | "Monty · 2 days overdue" (the most days late) | coral |
  | water and feed due today | "Fern · water and feed today" | paper, `sunshine-deep` text |
  | water due today | "Sansa · water today" | the same |
  | feed due today | "Basil · feed today" | the same |

- **Names and hidden labels (§6.6, §6.8):** a plant button's name for screen readers is the plant, its state and the callout's words. A label whose plant is off the canvas is hidden but still takes focus, which shows it inside the drawing; labels leave the tab order only while the quick look is open. "Focus goes to a room" means its Add a plant button.
- **A big house (§6.7):** built as Fit it all in (Rob's switch in the 3D test): every house is fitted whole from the home angle and nothing slides. The plot, when TICKET-136 adds it, joins what is fitted.
- **Picking:** the test casts a ray every frame even when the pointer is still. Cast when the pointer or the view moves.
- **Labels (§9.4):** the test throws its labels away and rebuilds them after every care, which drops focus. Labels are keyed by plant and room and stay. The position the scene writes goes on a plain wrapper, with the bob and the fades inside it; a label is hidden until first placed.
- **Layout check:** it fails when two controls overlap, when one runs past the page or is cut off, and waits for five still frames. It runs with reduced motion, so the ring and bob are already still. Decide whether the house joins its long-names test.
- **Turn buttons:** in the second test their wrapper covered the back chip's corner. Buttons at a limit use `aria-disabled`.
- **Hover pause (§6.5):** the prototype waits 80ms between rooms and 420ms on leaving. Timers, so plain numbers.
- **Easing:** the scene needs to work out the tokens' easing curves for itself. The 3D test's feel is the reference: each move is tuned by eye with Rob once it runs on the tokens.
- **Global keys:** the test took the arrow keys and the wheel for the whole window. The house heard neither until the room level, which hears both for Home's house region alone (room level doc §8.5). ⌘K (`client/src/layouts/AppLayout.tsx:173`) and focus on a change of page (`:214`) must keep working.

### Step 4: room actions and the gold dot

- **Focus (§6.11):** after a room is archived or deleted, to the page's heading; after one is added, to that room. With no indoor room, the plot stands where the house would.
- **Dialogs:** two contexts hold the dialogs' state (`SpaceActionsContext`, and since TICKET-150 `PlantActionsContext`). The Simple view moves focus after an archive, delete or restore (`client/src/components/home/SimpleView.tsx:84`) and after a move (`:107`), through maps of the rooms, headings and menu buttons it holds refs to (TICKET-147). The house opens only edit space and delete space; Add a plant and Add a space are already app-wide. Each view keeps its own rule for where focus lands. The Add a space dialog reports nothing back, so "focus to the new room" and "a first room was added" come from comparing the room list.
- **Headline:** the house view already leaves its Add a space button out (`hasAddSpace`, TICKET-135); this step adds the plot that takes its place.
- **Milestones card:** it shows twelve (`client/src/components/home/Milestones.tsx:15`) and keeps the chosen medal to itself; the choice moves up to Home, so the house can dot that medal's pot. A medal that is not about a plant, or whose plant is not drawn, dots nothing. Its note says "look for the gold dot on Monty's pot" only when that plant is drawn.
- **One pull request for `plant_id` (§9.11):** server commit first. A client that expects the field fails against a server that does not send it, so the two ship together; a tab left open on the old client drops the field unread.
- **`plant_id`:** the source is stored by type and id; send the id only when the type is a plant, from a method on the model (a choice written inside the hash trips a lint rule). The channel sends the same shape (`api/app/models/achievement.rb:147`). It changes the server test that pins the key list, `tests/fixtures/api/achievements-unseen.json`, and every test that builds a milestone by hand.
- **Checking it by eye:** development data has no milestone that belongs to a plant.
- **Archive toast (§6.11):** "{Name} archived. Its history is kept." The Simple view adds "Restore it from Archived spaces.", and a house with rooms left "Open any room to restore it from Archived." It no longer says "under the rooms": with the last room gone, the button stands beside the shut house instead (`client/src/context/SpaceActionsContext.tsx`).
- **"+n more":** a count, not a stop in the tab order, until the room level made it a button that opens the room; the number is in the room's group name. Settled by Rob on 28 December 2026, replacing the link to the Simple view this note first described.

### Step 5: quick look

- **"+n more" (Rob, 29 December 2026):** a list card for the plants not drawn was built and dropped the same day: on the right it made a third column (about 200px of house at 1024px), and in the left card it gave the two "+n more"s different results. Now a Next few days row opens in place, and a room's "+n more" opens that room (room level).

- **Address:**

  | Case | What happens |
  |---|---|
  | opening | adds a history entry |
  | the back chip, Escape, a click on the greyed house | goes back, when the quick look was opened here; otherwise replaces the address |
  | `/plants/7/summary` while the Simple view shows | ignored: the list, from the top |
  | a chip pressed before the house is drawn | the quick look opens once it is |

- **Judging the id:** once the plants have loaded and the house is drawn; one that is not the person's plant gives `/`. So does a room's address that names no room on the house, once the rooms have loaded (room level doc §10).
- **Focus on closing:** to what opened it; if that has gone, to the plant's button; if the plant is not drawn, to the page's heading.
- **Wording (§6.9):** the state line names each care by itself, "Struggling · water 2 days overdue · feed in 9 days", and, for a held one, what the app's care line already says ("skipping water · rain expected"); it is built from the `days_until_*` fields, as the app's care line is (`client/src/utils/care/status.ts:40`), and says "overdue" for a late feed where the prototype says "due today". The where line: "Swiss cheese plant · Living Room · Dramatic by nature"; with no species, the room alone. The photo's caption: "Your photo" or "Species photo". The rain line: "Out in the rain, which is doing your job for you today."
- **Narrator's lines:** the line for a needy plant that is struggling says "a long two days"; the number is dropped ("It has been a long wait."). The longest reaction line is 62 characters against a limit of 255.
- **Care hook (§6.10):** `useCare` (it was `useTileCare`), shared by tiles and the quick look. Its Retry runs the save again from the toast, so the narration travels with the call. `logCare` takes an `onLogged` callback that runs once the care is logged, after a Retry from the toast too, so the quick look shows it done only after a save (a Retry pressed after the quick look was closed and opened again for the same plant is a known gap). The reaction line stays until the quick look closes.
- **Feed:** a plant never fed has no feed date, so Feed never shows as due; the prototype's "does not take feed" line is left out.
- **A plant deleted elsewhere** while its quick look is open: it closes.
- **Prefetch:** called on the query client directly, since the prefetch hook returns handlers for an element.
- **Photo:** a species picture may be served from its source at its own size, and can be an expired link. Show nothing if it fails to load. Both photo writes need the plant lists refreshed (`client/src/hooks/usePhotos.ts:70`, `:82`).

### Step 6: the shut house

- **The shut house's model** is new, made by eye with Rob.
- **Taking over from the picture (§6.12):** the camera has no perspective, so the model's size on screen is known. Frame the picture to match; a short crossfade covers what is left.
- **Status:** the skeleton kit's region wraps what it announces and is removed when loading ends, which would take the canvas with it. The status line sits beside the house, not round it.
- **When the opening plays:** after every sign-in, when a new account finishes setup and reaches Home, and after a first room is added. "Just signed in" is used up the first time Home shows, so an account whose setup ends on another page gets the opening when it first reaches Home. It never plays on a reload, on coming back to Home, or on switching to the house from the menu. The first-run reveal (the fade and welcome toast a new account gets on first reaching Home) must not stack with it.
- **Checking it in this step:** until step 7 the house shows only when the address asks, and typing an address is a reload, which forgets that someone has just signed in. In this step the opening is checked through a first room being added; after sign-in is checked in step 7.
- **Empty with archived spaces:** both views show the button and its dialog (§6.12). Settled by Rob on 30 December 2026, replacing a list opened in place on the Simple view and a link to it from the house.
- **Offline at load:** rooms, plants and the 3D code can all fail together. One state shows, "The house would not open", and its Try again retries all three.

### Step 7: the house becomes Home

- **Notice wording (§6.1),** each ending "Your home view is still set to House.":

  | Reason | Opens with | Button |
  |---|---|---|
  | No 3D | "**The house can't be drawn here.** This browser isn't giving us 3D graphics, so this is the simple view for now." | Try the house again |
  | Code failed to load | "**The house would not load.** This is the simple view for now." | Try the house again |
  | Drawing lost | "**The house stopped drawing.** This is the simple view for now." | Try the house again |
  | Asked for | "**This is the simple view for now.**" | Back to the house |

- **As built:** `view=house` is gone and means nothing. The sections above are what shipped, with these details.
- **The finer rules of §6.1:** "asked for" lasts while the address carries `view=simple`: "Back to the house", the logo and every other link to Home leave it. Try the house again checks for 3D and loads the code afresh; when it works, `view` leaves the address; pressed from another page, it goes Home first. No notice shows while rooms and plants are loading or have failed to load; that state's own Try again retries the 3D code too.
- **The notice** is announced when it appears, and takes focus when the drawing is lost mid-visit. Try the house again shows it is busy, and a toast says so when it fails again: "The house still can't be drawn here." or "The house still would not load." "Back to the house" goes back when the skip link brought the person here; otherwise it drops `view` and keeps the room (room level doc §6.1). It was a plain link to Home until then.
- **Retrying a failed load:** Chromium asks for the file again. Safari keeps a failed fetch for the life of the page, so the second toast carries a "Reload" button. The page is never reloaded unasked: offline, that would swap a working list for the browser's error page (Rob, 31 December 2026).
- **Menu toast** (`client/src/components/topBar/MainMenu.tsx`): saving House now says "Saved. Home will open as the house." Where the house cannot be drawn, saving House cannot promise it: "Saved. The house will open when it can be drawn." That is judged when the switch is pressed, by running the check for 3D there and then, not only from a remembered failure: someone on the Simple view has had no check, and a reload forgets a failure.
- **Tests:** a new account gets `house` from the column's default, so `registerUser` (`client/tests/helpers/onboarding.ts`) saves the Simple view unless a spec asks for the house.
- **Losing the drawing:** the test reloaded the page. Here the scene reports it and Home shows the Simple view.
- **Focus after a change of view:** the skip link, "Back to the house" and a retry that works all swap what is on the page, and focus goes to the page's heading. A lost drawing is the exception: focus goes to the notice. Focus that is still somewhere of its own, in a dialog say, is left alone.
- **Content security policy:** the app has none yet. The house needs nothing beyond its own scripts and images.
- **Me:** the current Me page does not show the home view. Its note for a visit without 3D is that page's own step.
