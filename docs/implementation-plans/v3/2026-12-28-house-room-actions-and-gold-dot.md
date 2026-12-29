# The House: Room Actions and the Gold Dot: Implementation Plan

> **For agentic workers:** built with superpowers:executing-plans, straight through to the pull request once Rob approved this plan; he reviews the PR. Stop only for a decision this plan, the doc and the prototype don't settle. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The house can do to a room everything the Simple view can (Add a plant, Edit, Archive, Delete, Add a space from an empty plot, "+n more"), and one pot wears a gold dot for the medal picked on the Milestones card, which needs each milestone to carry `plant_id`.

**Architecture:** The server adds one key to `Achievement#as_json`, and the client schema follows in the same pull request. Home becomes the owner of what both views share: the edit-space and delete-space dialogs, archiving with its toast, and the picked medal. The room label becomes a Badge with real buttons beside it (a Menu shared with the Simple view's room heading); the plot is a dashed outline drawn in the scene with a page button the stage places; the gold dot is one more mark inside a plant's label, so the stage needs no new mark of its own. "Which rooms came or went" is one small hook both views use, each with its own rule for where focus lands.

**Tech Stack:** Rails 8 (one model method), three.js 0.187.0 (the plot's outline), React 19 with the Compiler, Zod, Vitest, Playwright. No endpoint, no new query key, no cache key bump.

**Ticket:** [TICKET-136](../../tickets/v3/TICKET-136.html). **Spec:** [The 3D house](../../tech-design-docs/v3/2026-12-24-three-js-house.md) §6.2, §6.4, §6.6, §6.8, §6.11, §7, §9.9, §9.11, §9.12, §10.1, "Step 4" in §11. **Design:** the private v3 prototype (Home in the house view: a lit room's label with its +, ⋮ and "+n more"; the dashed plot; the Milestones note; the gold dot), "Prototype: crowded house". The paper copy has none of the three new marks; its lighting and dimming stay the reference for how they sit in the house.

**Branch:** `ticket-136-room-actions`, off `main` (133 to 135 are merged, so this is the bottom of what is left of the stack: 1 of 4, then 137, 138, 139). **Gate:** heavy (a server change): full gate with `/dhh-rails-reviewer`, full regression walk.

## Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| Where the shared room actions live | Home owns the edit-space and delete-space dialogs **and** `archiveSpace(space)`, and hands both views `onEditSpace`, `onArchiveSpace`, `onDeleteSpace`. The archive's success toast is chosen by the view showing: the Simple view's words as today; the house's "{Name} archived" with meta "Its history is kept." | Archiving is the same mutation and refusal toast from both views; only the success toast differs, and Home knows the view. One copy, not two. The ticket left archiving in the Simple view; this is the smaller split |
| The room's menu | New `components/spaces/SpaceMenu.tsx`: `Menu` with Edit space, Archive space, divider, Delete space (danger), taking `label`, `onEdit`, `onArchive`, `onDelete`, trigger `scheme`/`size`, `onOpenChange`. `home/Room.tsx` and the room label both render it | Second user of `Room.tsx:93`'s entries: shared, not copied (ticket) |
| Keeping a room lit while its menu is open | `ui/Menu` gains an optional `onOpenChange(open)`. The house keeps `menuRoomId`; while it is set, pointer leave, blur and pointing elsewhere don't change the lit room | The panel is a portal, outside the label, so "focus is inside" and "pointer is over" both go false the moment it opens (ticket's portal note) |
| Noticing rooms that came or went | `hooks/useRoomChanges(roomIds, onChange)`: keeps the last list in a ref, compares in an effect, calls `onChange({ added, removed, hadNone })` through `useEffectEvent`; silent on the first render | The Add a space dialog reports nothing back. `hadNone` is TICKET-138's "a first room was added" |
| The Simple view's focus rule after a delete | Its `removedIdsRef` and the delete dialog's `onDeleted` hook are replaced by `useRoomChanges`: a removed room whose section holds focus, or with focus lost, sends focus to the page heading, exactly as today. Restore and a plant's move keep their own code | Once the delete dialog lives in Home it can't feed a ref inside the Simple view. The rule (focus lost or in that room) is unchanged, so a room removed elsewhere while focus is outside it still moves nothing |
| `isFocusLostOrIn` | Moves from `SimpleView.tsx:51` to `utils/focus.ts` unchanged (focus on `<main>` stays someone's own choice, as `Home.test.tsx` pins) | Second user, the house |
| Focus on the house afterwards | Removed room: to the page heading if focus is lost or was in its label. Added room: to its Add a plant if focus is lost or on the plot. Cancel or Save: Dialog already returns it to the ⋮ | §11 Step 4 |
| The room label | `RoomLabel` becomes: the name and count as a `Badge` (`variant="tag"`, new `scheme="paper"`: `bg-paper shadow-warm-sm text-ink-soft`), then "+n more", then Add a plant, then the ⋮, in the prototype's order. The badge stays `aria-hidden` (the buttons and the plant group carry the room's name) | Settled with Rob 28 Dec. Prototype's markup order (`V3.src.html:273`) |
| Add a plant on the label | `ActionIcon` `faPlus`, `size="xs"` (20px drawn, 24px hit), `scheme="overlay"` (opaque paper), label "Add a plant to Living Room" | Settled 24 Dec: an existing scheme, no new one. So the prototype's dashed edge is not drawn; the prototype is updated to match (Task 1). The ⋮ beside it is `Menu.Trigger` at the same `size="xs"` and `scheme="overlay"`, so the two read as a pair (Rob, 28 Dec) |
| When the label shows | Whole label: while its room is lit (`data-lit`), anything in it has focus, or its menu is open. A coral "+n more" shows on its own at the label's spot at all other times, greyed rooms included | Settled 24 Dec: "shows by itself when the room is not pointed at" |
| "+n more" on a room | `HouseRoom` gains `moreDue: number` (plants due beyond the five a room draws). A count, not a link: `on-coral` on `coral`, "+3 more", `aria-hidden`, with the number in the room's group name ("Living Room, 8 plants need care, and 3 more not shown") | Rob, 28 Dec: nothing on the house sends a person away to the Simple view. The card listing those plants arrives on the right with TICKET-137's quick look column |
| Next few days' "+n more" | Unchanged: plain text in both views | Rob, 28 Dec, as above; TICKET-137 makes it open the same card for that day's plants |
| The house's archive toast | "{Name} archived" · "Its history is kept.", no action | Rob, 28 Dec, replacing 24 Dec's "View archived": the toast doesn't send a person away. Restore stays on the Simple view until the room level |
| A room in the address on the house | The house reads `space_id` on each navigation (`location.key`, as `SimpleView.tsx:86`), lights that room and focuses its Add a plant. An id that names no room on the house does nothing | §7; TICKET-135 left it for this ticket |
| The plot's outline | Drawn in the scene: a dashed line round the cell (`LineDashedMaterial`, `control-edge`) over a paper fill at 45%, both from `scene/colours.ts`. It turns with the house, sits behind walls in front of it, and its box joins what `frameHouse` fits. Hovering its button, or the plot in the drawing, turns it to mint and `emerald`, as the prototype's hover does | A page SVG would draw over walls in front of it and not turn. The colours already exist as tokens |
| The plot's button | A page element the stage places at the cell's centre: `Action variant="unstyled"` pill, "+ Add a space", the prototype's `hm-plot-label` (11px, 800, uppercase, 0.08em, `emerald`). It opens `useAddSpace`. A click on the plot in the drawing does the same (the stage reports `onChoosePlot`) | The prototype's whole diamond is the target; the button gives it a keyboard stop |
| Where the plot stands | `scene/house/plan.ts` gains `plotCell(rooms): { column, row }`: the first free indoor cell (`indoor.length % columns !== 0`); a full grid, beside the back row (`column = columns, row = 0`); no indoor room, the cell behind the outdoor rows (`column 0, row -1`) | §6.11, §11. With no indoor room the outdoor rows start at row 0, so "where the house would be" is the row behind them |
| The gold dot | Drawn inside the picked plant's `PlantLabel` as one more `aria-hidden` span beside the care ring (11px, `sunshine` with a 1.5px `sunshine-deep` inset edge and a 1.5px `paper` outer ring, at the pot's foot on its right, `--to-base` and `--ring-width`). Home passes the house `dotPlantId` and `dotPulse` (a count that goes up on each choice); the span is keyed on it, so `medal-earned`'s three rings replay, and none under reduced motion | Every drawn plant already has a label the stage places at its pot, so the dot costs the stage nothing |
| The dot in a greyed room | A dimmed label fades its callout, stem and ring as today; the dot stays at 35% and grey, as the prototype's `.hm-potmedal` | The prototype dims, it doesn't hide. `house-label`'s `[data-dimmed]` rule moves from the wrapper to its children, the dot excepted |
| The picked medal | Home holds `pickedMilestoneId` and the pulse count. `utils/home/milestones.ts`: `pickedMilestone(achievements, pickedId)` (the newest of the twelve shown until another is picked) and `milestoneNote(achievement, drawn?)`. `Milestones` takes `picked`, `onPick` and, on the house only, `drawnPlants: Map<number, string>` (id to nickname) | Lifted to the nearest parent of the card and the house (ticket) |
| The note | Simple view unchanged ("{when} · Monty" / "· for the whole house"). House: no `plant_id`, "· for the whole house"; plant drawn, "· look for the gold dot on Monty's pot"; otherwise the date alone | Prototype's `medalNote` (`V3.src.html:3017`); "drawn" replaces its "first eight in the room" now only due plants are drawn |
| The house's skip link | Takes the `skip-link` utility, keeping its colours, position and fade | `carried-forward.md`'s last row: both tickets have merged, so the one touching `House.tsx` takes it. One line; its row is deleted |

## Global Constraints

- One pull request; the server commit first. `plant_id` is `.nullable()`, never `.optional()`.
- No endpoint. Archiving stays `POST /spaces/:space_id/archive`. No new query key; deleting a plant or space already refreshes milestones (`usePlants.ts:114`, `useSpaces.ts:108`).
- The scene lives in a ref touched in effects and handlers only; the room list's previous value is read in an effect, never in render. Positions never pass through React state. No file outside `scene/` imports three.js.
- Text on coral is `on-coral`; nothing is `text-coral`. Buttons over the drawing take Action's ring as the turn buttons and callouts do; a coral fill passes `darkFill="coral"`.
- Icon-only buttons are `ActionIcon`; the ⋮ is `Menu.Trigger`'s default. Every target reaches 24px.
- No emoji; nothing moves on hover; nothing appears or leaves without a transition (labels fade on `quick`, the house's new plan on `large`, the plot's hover on `quick`).
- The Simple view behaves as today: same forms, typed-name guard, toast, and focus after archive, delete, restore and a move.
- Home without `view=house` is the Simple view.
- Tests are written at sign-off (Task 7). Commits come after the gate, one per logical change.

## Review Focus

- A delete started from the house that fails: the dialog stays open with its message, the room stays, and focus stays in the dialog (Task 3).
- The plants list refetching with the room's menu open: the menu stays open and the room stays lit, because labels are keyed and the menu's state is the label's (Task 4).
- Archiving the room whose plant wears the gold dot: the dot goes with the room, no error, and the note falls back to the date alone (Task 6).
- `space_id` naming an archived room, or arriving while the house is still loading its 3D code: nothing is lit and nothing throws; it is honoured once the label exists (Task 4).
- A room added from ⌘K's Add a space while focus is in the cards: focus stays where it is (Task 5).

## File Structure

**Server, in `api/`:** `app/models/achievement.rb` (`plant_id`, in `as_json`); tests in `test/models/achievement_test.rb`, `test/controllers/api/v1/achievements_controller_test.rb:22`, `.../achievements/unseen_controller_test.rb`, `test/channels/achievements_channel_test.rb`.

**Create, in `client/`:**

| File | Job |
|---|---|
| `src/components/spaces/SpaceMenu.tsx` | A space's ⋮ menu, used by the Simple view's room heading and the house's room label |
| `src/components/house/Plot.tsx` | The plot's button |
| `src/hooks/useRoomChanges.ts` | Which rooms came or went since the last render |
| `src/utils/focus.ts` | `isFocusLostOrIn` (moved) |
| `src/utils/home/milestones.ts` | The picked medal and its note |

**Modify:** `src/types/achievement.ts`, `src/pages/Home.tsx`, `src/components/home/{SimpleView,Room,Milestones,NextFewDays}.tsx`, `src/components/spaces/ArchivedSpaces.tsx`, `src/components/House.tsx`, `src/components/house/{RoomLabel,PlantLabel}.tsx`, `src/components/ui/{Menu,Badge}.tsx`, `src/utils/house/rooms.ts` (`moreDue`), `src/scene/house/plan.ts` (`plotCell`), `src/scene/house/builder.ts` (the plot's outline, findable), `src/scene/stage.ts` (fit the plot, place its button, hover and click it), `src/scene/colours.ts` if a plot colour is missing, `src/globals.css` (the dot, the dimmed rule, the plot label), `tests/fixtures/api/achievements-unseen.json`.

**Reused as they are:** `SpaceFormDialog`, `DeleteSpaceDialog`, `useAddSpace`, `useAddPlant`, `useArchiveSpace`, `useUpdateSpace`, `formatSpaceName`, `ToastContext`'s `action`, `medal-earned`, `PAGE_HEADING_ID`.

---

### Task 1: The prototype follows the settled decisions

- [ ] Patch the prototype for what Rob settled on 24 and 28 Dec that it doesn't show yet: the coral "+n more" alone at rest; the room's name and count as the tag badge; Add a plant without its dashed edge (overlay paper disc); the house's archive toast "{Name} archived. Its history is kept."; the ⋮ matching the +; nothing on the house linking to the Simple view ("+n more" a count, Next few days' "+n more" plain text). Decision log entry for each.
- [ ] Before and after pictures of the house view to Rob; build and smoke checks pass.

### Task 2: `plant_id`, server and schema

**Interfaces, produced:** `Achievement#plant_id: Integer | nil`; `achievementSchema.plant_id: z.number().nullable()`.

- [ ] `plant_id` returns `source_id` when `source_type == Plant.name`, else nil; `as_json` gains `plant_id: plant_id` (no ternary in the hash: `Plantcare/TernaryInLiteral`).
- [ ] Schema, fixture and the four client tests that build a milestone by hand gain the key.

**Check:** `./scripts/run_tests.sh api`; `GET /api/v1/achievements` in the console shows `plant_id` on every milestone.

### Task 3: Home owns the space dialogs and archiving

**Interfaces, produced:**

```ts
// utils/focus.ts
isFocusLostOrIn(...places: (Element | null)[]): boolean
// hooks/useRoomChanges.ts
useRoomChanges(roomIds: number[], onChange: (change: { added: number[]; removed: number[]; hadNone: boolean }) => void): void
// SimpleView / House props
onEditSpace: (space: Space) => void; onArchiveSpace: (space: Space) => void; onDeleteSpace: (space: Space) => void
// components/spaces/SpaceMenu.tsx
SpaceMenu({ label, onEdit, onArchive, onDelete, scheme?, size?, onOpenChange? })
// ui/Menu
MenuProps.onOpenChange?: (open: boolean) => void
```

- [ ] Move the two dialogs and `archive` from `SimpleView.tsx:154`, `:225`, `:235` into Home, with the same keyed open/close pattern (`SimpleView.tsx:65`). `existingNames` comes from Home's spaces.
- [ ] The Simple view: `useRoomChanges` replaces `removedIdsRef`; restore and the plant move stay as they are. `Room.tsx` renders `SpaceMenu`.

**Check, in Chrome, Simple view:** edit, archive (refused with plants, and empty), delete (typed name, failure), restore, a plant moved: each as before, focus included.

### Task 4: The room label and the house's own rules

**Files:** `House.tsx`, `house/RoomLabel.tsx`, `ui/Badge.tsx`, `utils/house/rooms.ts`, `ArchivedSpaces.tsx`, `NextFewDays.tsx`, `globals.css`

**Interfaces, produced:** `HouseRoom.moreDue: number`; `House` props gain `onEditSpace`, `onArchiveSpace`, `onDeleteSpace`, `dotPlantId: number | null`, `dotPulse: number`; `RoomLabel` props gain the three space actions, `onFocus(roomId)`, `onBlur`, `onMenuOpen(roomId | null)`, `onAddPlantElement(roomId, element)`.

- [ ] Read the prototype's label markup and styles (`V3.src.html:273`, `.hm-labmore`, `.hm-quickadd`, `.hm-labmenu`) before the JSX.
- [ ] The label as in the decisions; its buttons light their room on focus; the menu holds it lit; the coral "+n more" shows alone at rest.
- [ ] `space_id` on the house; the house's archive toast; Headline already leaves Add a space out (`Home.tsx:78`).
- [ ] The skip link onto `skip-link`.

**Check, in Chrome, house:** every action from a label by mouse and keyboard, the edit changing name and furniture without a reload, archive both ways, delete and its failure, focus afterwards, "+n more" on a throwaway room with nine due, `space_id`.

### Task 5: The empty plot

**Files:** `scene/house/plan.ts`, `scene/house/builder.ts`, `scene/stage.ts`, `components/house/Plot.tsx`, `House.tsx`

**Interfaces, produced:**

```ts
plotCell(rooms: HouseRoom[]): { column: number; row: number }   // plan.ts
// HouseModel gains plot: { centre: Vector3; box: Box3; setHovered(isHovered: boolean): void }
// StageOptions gains onChoosePlot: () => void; Stage gains placePlot(element: HTMLElement | null): void, hoverPlot(isHovered: boolean): void
```

- [ ] The outline and fill built with the house, freed with it, greyed like the floor when another room is lit; its box joins `drawnBoxes` for fitting.
- [ ] The button placed at the cell's centre; after the last room's labels and before the move buttons in the tab order. A click on the plot in the drawing (within the 5px click slop) calls `onChoosePlot`.
- [ ] After a room is added, focus to its Add a plant when focus is on the plot or lost.

**Check, in Chrome:** three, four and outdoor-only houses; the plot fitted at 1024 and 2560; hover by pointer and focus; Add a space, save, focus on the new room's +; frames a second through a turn, against the 120 measured in TICKET-135.

### Task 6: The gold dot and the note

**Files:** `utils/home/milestones.ts`, `Milestones.tsx`, `Home.tsx`, `House.tsx`, `house/PlantLabel.tsx`, `globals.css`

**Interfaces, produced:**

```ts
pickedMilestone(achievements: Achievement[], pickedId: number | null): Achievement | null
milestoneNote(achievement: Achievement, drawn?: Map<number, string>): string   // without the date
// Milestones props: picked, onPick(id), drawnPlants?
// PlantLabel props: hasDot: boolean, dotPulse: number
```

- [ ] The dot on the picked medal's plant when that plant is drawn; a `plant_id` not in the plant list dots nothing.
- [ ] A choice moves the dot and pulses it; the first, newest medal is dotted without a pulse.
- [ ] The dimmed rule moved to the label's children, the dot at 35% and grey.

**Check, in Chrome:** a throwaway account with a plant due and a milestone made for it in the console (Rob, 24 Dec: not the sweep); choose medals; "First plant added"; delete the dotted plant; reduced motion.

### Task 7: Tests

- [ ] Server: `plant_id` for `plant_anniversary`, `first_measurement`, `first_new_leaf`, null for the rest, in `as_json`; the index key list (`achievements_controller_test.rb:22`); unseen; the update; the broadcast; another person's milestone still a 404.
- [ ] `tests/scene/house/plan.test.ts`: `plotCell` for three, four, one and no indoor rooms.
- [ ] `tests/utils/house/rooms.test.ts`: `moreDue` with more than five due and with exactly five.
- [ ] `tests/utils/home/milestones.test.ts`: newest by default; a picked id; the three house notes and the Simple view note.
- [ ] `tests/hooks/useRoomChanges.test.tsx`: silent first render; added; removed; `hadNone`.
- [ ] `tests/scene/stage.test.ts`: the plot's box is part of the fit; destroy still leaves nothing.
- [ ] `tests/components/home/Milestones.test.tsx`: reports a pick; Simple view note unchanged. `SpaceMenu`: entries and order. `House.test.tsx`: `space_id`, the menu holding the light, focus after removal, the dot on the right label.
- [ ] `tests/pages/Home.test.tsx`: dialogs from the Simple view open and save as before; focus after archive, delete, restore, move; headline's Add a space only on the Simple view.
- [ ] `tests/pages/house.spec.ts`: Tab order (a room's actions, then its plants; plot; move buttons); an empty room by Tab; the ⋮ by keyboard; archive and focus to the heading; Cancel back to the ⋮; a room's "+n more" as a count in its group's name.
- [ ] `tests/pages/overflow.spec.ts`: the house with a lit room's label and actions, a coral "+n more", and the plot, at every width.

### Task 8: Docs, gate, PR

- [ ] `/sync-tech-design-doc` on the house doc (Step 4 as built: the plot in the scene, archiving in Home, the dot in the label), the shell doc (who owns the space dialogs), the as-built achievements doc (`plant_id` in its payload and "same as_json"); `carried-forward.md` (the skip-link row deleted; the gold dot and archived-spaces rows kept); README shipped list. Check `CLAUDE.md`'s line references that moved (`SimpleView`, `Room`, the Cards and Dialogs sections); no standard changes.
- [ ] Gate: tests and typecheck, `/comment-audit`, `/dhh-rails-reviewer`, `/accessibility`, `/react-best-practices`, reuse check, `/browser-check` (every room action from both views, the plot, "+n more", the gold dot, plus a full regression walk), `./scripts/lint.sh` last, commits, `/code-review high origin/main...ticket-136-room-actions` and narrow follow-ups, screenshots (the label before and after; the plot; the Milestones note), merge `origin/main`, PR on `main`, "Stack: 1 of 4". No merge without Rob's word.

**Commits:** this plan; `plant_id` on the server; the schema and its fixtures; shared room actions in Home (dialogs, archive, `SpaceMenu`, `useRoomChanges`); the room label and the house's rules; the plot; the gold dot; docs.

## Risks

- **Moving the delete rule onto a list comparison** could move focus when a room vanishes for another reason (another tab). The rule only acts when focus is lost or inside that room, which is today's condition; `Home.test.tsx` pins archive, delete, restore and move.
- **The menu's portal and the house's pointer leave.** Moving to the panel fires `pointerleave` on the house; the `menuRoomId` guard must win, or the room greys under its own menu. Covered in `House.test.tsx` and by hand.
- **The plot widens the fit.** A full four-room house gains a column's width beside the back row, so every room draws a little smaller. If Rob finds it too small at 1024, the plot moves to the front, which goes back to him.
- **A dashed line in three.js** needs `computeLineDistances` after each build, and dashes don't scale with the fit. If they read badly at the smallest fit, the dash length follows the frame's scale.
- **No development data for the dot or for "+n more".** Both are checked on a throwaway account (nine due plants in one room; one milestone made in the console), torn down after.

## Changed during the build

- **Nothing on the house sends a person away to the Simple view** (Rob, 28 Dec: "simple view is the alternative to the 3d house. if we have to navigate away then we are doing it wrong"). A room's "+n more" is a count, with the number in the room's group name; Next few days' "+n more" stays plain text; the house's archive toast has no View archived. The card listing a room's or a day's plants that are not drawn opens on the right with TICKET-137's quick look column, written into that ticket. The prototype follows. The skip link stays: it is for keyboard and screen-reader users.
- **Five a room, five a row** (Rob, 28 and 29 Dec): a room on the house draws at most five plants due (`SHOWN_PER_ROOM`; its eight places stay for the scene), and every Next few days row shows five, so the card and the drawing count alike. The card was six for Today and four for the rest; the house drew eight.
- **The five drawn are the five that need care most** (Rob, 29 Dec): most days late first (`daysLate`), then placed in the order they were added.
- **The label's parts are small cards** (Rob, 29 Dec): the name badge, + and ⋮ take a `paper-edge` rim and `shadow-warm-md` (Badge's paper scheme; `ON_DRAWING` on the buttons), so they read as solid over the paper-coloured drawing, and the label stands above the plants' marks (`z-30`). Its count includes the plants not drawn ("Living Room · 9" beside "+4 more"), and "+n more" comes last, after the actions.
- **The label is one bar** (Rob, 29 Dec): while it shows, the gaps between its parts and its name take the pointer too, so nothing falls through to the room behind; it lets go with the parts. The lone pill's slot is measured in exact pixels, so the gaps either side of it match.
- **A label lingers 300ms after its room unlights, and pointing at it relights the room** (Rob, 29 Dec: reaching the + and ⋮ crossed the next room, which lit and hid the label).
- **The lone "+n more" slides into its slot** when the label shows (Rob, 29 Dec), one pill on `quick`, at once under reduced motion. Badge gained a `ref` for it.
- **A resting "+n more" is its own pill centred on the room's label point** (Rob saw it read as the neighbouring room's while it kept its place in the hidden row).
- **The ⋮ on a room's label matches its +** (Rob, 28 Dec): the same `xs` size and `overlay` look. Prototype updated.
- **The plot stays pale while a room is lit**, as the prototype's does, so its materials are left out of the greying.
- **A room added from the plot takes focus once the Add a space dialog closes.** The dialog shows "added" before closing, so the room arrives while focus is still inside it; the house remembers the room and moves focus when the dialog hands it back to the plot.
- **Arriving at `space_id` waits for the first frame**, so the focused button's tooltip opens beside it and the room lights once the stage exists.
- **`useDialogTarget`** (a dialog opened on one record, keyed, closing only its own opening) holds the pattern the Simple view's plant dialogs and Home's space dialogs now share.
- **`isFocusLostOrIn` moved unchanged**: treating focus on `<main>` as lost broke the pinned "someone who clicked elsewhere" case.
- **Refs, not page lookups (Rob, 29 December 2026).** The house focused the page heading with `getElementById`, and the dialogs were handed `dialog?.plant ?? null`. Home now holds a ref to the heading and passes the house and the Simple view a callback to focus it; each dialog pair renders only once something was opened, and gets its record as a real value. The lookups that were on `main` before this stack are TICKET-147. The plant and space dialogs now take their record as required, so their null checks went too.
