# The House: the Quick Look and the Plant List: Implementation Plan

> **For agentic workers:** built with superpowers:executing-plans, straight through to the pull request once Rob approves this plan; he reviews the PR. Stop only for a decision this plan, the doc and the prototype don't settle (above all a visual one, which also goes into the prototype). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A plant chosen on the house (its callout, the plant in the drawing, or its chip in Next few days) comes forward large and in colour while the house shrinks back grey, and its details arrive on the right with Water and Feed. A room's or a day's "+n more" opens a card there listing the plants not drawn. Both live in the address, so Back closes them.

**Architecture:** Home reads `plant_id` and `more` from the address and tells the house what is in front, as ids. The house renders the quick look or the plant list in its details column and tells the stage "this plant is forward" or "step back for a card". The stage converts the paper copy's plant-forward code onto its own tweens: the house shrinks toward its back corner and greys, the plant leaves its place and grows on a stage in front, the camera looks between the two. The narrator's lines move into `personality/`; care runs through the tile's hook, renamed and given the narration to send.

**Tech Stack:** three.js 0.187.0, React 19 with the Compiler, TanStack Query, Zod, Vitest, Playwright. No server change: `narration` is permitted on care logs (`care_log.rb:37`) and `photo` is on every plant (`plant.rb:313`).

**Ticket:** [TICKET-137](../../tickets/v3/TICKET-137.html), its "Settled with Rob" notes of 24 and 28 December. **Spec:** [The 3D house](../../tech-design-docs/v3/2026-12-24-three-js-house.md) §6.2, §6.4, §6.8, §6.9, §6.10, §6.14, §7, §9.3, §9.12, §9.13 (Prefetch row), "Step 5" in §11. **Design:** the private v3 prototype (the quick look; the plant list card, drawn and agreed 29 Dec); the 3D paper copy's `main.js` (`poseRoomsAndPlants`, `moveRooms`, `viewWanted`) and `plantPage.js` for the forward move and the lines.

**Branch:** `ticket-137-quick-look`, off `ticket-136-room-actions`. Stack 2 of 4; its PR's base is TICKET-136's branch. **Gate:** standard (UI behaviour; no server change).

## Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| What the stage is told | `stage.focus(view)` with `view` one of `{ kind: 'house' }`, `{ kind: 'plant', plantId }`, `{ kind: 'list' }`. Plant: that plant forward, the house shrunk and grey. List: the house shrunk and grey with no plant forward | §9.3: React owns what is shown, as ids. The card steps the house back as the quick look does (Rob, 29 Dec) |
| The forward move | The paper copy's: the house scales to 0.5 toward its back corner, the plant leaves its place for a stage point in front (`house size × 0.5 + 1`), grows to a hero scale tuned by eye, keeps its colour while the rest greys fully and the lamps go out; the camera looks between house and plant, shifted so the plant sits left of the details column. One tween, `expressive`; snaps under reduced motion, colour still fades | The paper copy is the house reference; motion on the tokens (§6.14) |
| A plant that is not drawn | The builder makes a model for it on request (`model.addVisitor(plant)`), placed on the stage point at once and faded in over `large`; freed when the quick look closes | §6.9: "it arrives with a fade" |
| The address | `plant_id=3` for the quick look; `more=space-7` or `more=day-overdue` / `more=day-0` (the Next few days row key) for the plant list. Opening either from the house pushes a history entry and drops `space_id`; a row in the list pushes the plant over the list, so Back returns to the list | §11 Step 5's table; Back is the way out of a view that arrives in place |
| Who judges the address | Home, once plants have loaded and the house has drawn: an id not in the person's plants, a space not on the house, or a day row that no longer has more, is removed with `replace` | §11: "judged once the plants have loaded and the house is drawn" |
| Closing | The back chip, Escape and a click on the greyed house call one `closeView()`: `navigate(-1)` when this view was opened here in this visit (Home remembers the history keys it pushed, in a ref), else `replace` without the param | §11's table, which wants a reload or a pasted address to replace: a flag in `location.state` would survive a reload |
| Where the views live | `components/house/QuickLook.tsx`, `components/house/PlantList.tsx`, both in a details column `components/house/DetailsColumn.tsx` that owns the back chip (top left, "← Back to the house"), Escape and focus. The house fades its labels, callouts, plot and move buttons, and Home hides the headline and cards | One back chip, top left, at every level (v3 rules) |
| The narrator's lines | `personality/narrator.ts`: `LINES` (25, by nature then state, the needy struggling one "Every frond is stretched your way. It has been a long wait." as settled), `RAIN_LINE`, `REACTIONS` (water and feed by nature), `narratorLine(plant)`, `reactionLine(plant, careType)`. A plant with no species reads as chill | Copied from the prototype / paper copy table; settled 24 Dec |
| The state and where lines | `utils/care/status.ts` gains `stateLine(plant)` ("Struggling · water 2 days overdue · feed in 9 days"; held water "skipping water · rain expected"; never fed leaves feed out; a plant with no watering date is the state word alone) and `whereLine(plant)` ("Swiss cheese plant · Living Room · Dramatic by nature"; no species, the room alone) | Beside `careLine` (`status.ts:40`), from the server's fields; settled 24 Dec |
| The care hook | `useTileCare` becomes `useCare(plant)`; `logCare(careType, narration?)` puts `narration` into the save, so Retry sends it again. `CareLogWriteData` gains `narration?: string` | §11 Step 5; one hook, two users |
| Done buttons | The quick look remembers which cares it logged (`loggedHere`); such a button reads "Watered" or "Fed" with a tick, unfilled and off, until the quick look closes; the narrator's line becomes the reaction line and stays | Settled 24 Dec |
| The room's "+n more" | Becomes a button again (the lone pill, keeping the slide), named "Show the 4 more in Living Room"; it opens the list. Next few days' "+n more" on the house becomes a button too; on the Simple view it stays text | The card is how nothing leaves the house (Rob, 28 Dec) |
| Prefetch | Opening a quick look calls `queryClient.prefetchQuery(plantQuery(id))`; the CLAUDE.md Prefetch list gains it | §9.13 Prefetch row; the hook form returns element handlers |
| Photo | `plantSchema` gains `photo: z.object({ source: z.enum(['own', 'species']), url: z.string() }).nullable()`; both photo writes also invalidate `queryKeys.plants.all`; the quick look shows nothing when the picture fails to load | §7, §11 |

## Global Constraints

- No server change; no new query key; no new endpoint.
- Positions never pass through React state; the scene is told ids. No file outside `scene/` imports three.js.
- One back chip, top left. Views arrive in place; nothing appears or leaves without a transition: the forward move and posture changes on `expressive`, labels fading on `quick`, a visitor plant fading in on `large`. Reduced motion snaps positions and sizes; colour still fades.
- Third person always: the narrator speaks about the plant, never as it. No emoji.
- Coral text is `coral-deep`; the due flag is text on coral (`on-coral`). Buttons over the drawing take Action's ring.
- The Simple view is unchanged except that a tile's care sends the reaction line as `narration`. `plant_id` and `more` are ignored there.
- Tests at sign-off (Task 7). Commits after the gate, one per logical change.

## Review Focus

- A reload on `?view=house&plant_id=3`: the quick look opens once the house is drawn, and Back leaves the page rather than revealing the house (Task 4).
- A care whose refreshed plant moves it out of "due" while the quick look is open: the button stays done and the line stays the reaction; the plant eases to its new posture (Task 5).
- The plant deleted in another tab while its quick look is open: the view closes, focus goes to the heading (Task 4).
- Opening a plant from the list, then Back: the list is back, with focus on that plant's row (Task 6).
- Escape while a menu, dialog or search is open above the quick look: they close first; the quick look stays (Task 3).

## File Structure

**Create, in `client/`:**

| File | Job |
|---|---|
| `src/personality/narrator.ts` | The 25 lines, the rain line, the 10 reactions, and the two pickers |
| `src/components/house/DetailsColumn.tsx` | The right-hand column: back chip, Escape, focus in and out, the arriving fade |
| `src/components/house/QuickLook.tsx` | A plant's details and its care |
| `src/components/house/PlantList.tsx` | The plants not drawn in a room or a day row, each opening its quick look |
| `src/hooks/useCare.ts` | Renamed from `useTileCare.ts`, with the narration |
| `src/utils/house/view.ts` | Reading and writing `plant_id` and `more`; judging them against the plants and rooms |

**Modify:** `src/scene/stage.ts` (`focus`, the hero, the camera framing, a click on the greyed house), `src/scene/house/builder.ts` (`addVisitor`), `src/components/House.tsx`, `src/pages/Home.tsx`, `src/components/house/RoomLabel.tsx` ("+n more" a button), `src/components/home/NextFewDays.tsx` (`onMore` on the house), `src/components/home/PlantChip.tsx` (`onOpen` on the house), `src/components/home/PlantTile.tsx` (reaction line), `src/utils/care/status.ts`, `src/types/plant.ts`, `src/hooks/usePlants.ts`, `src/hooks/usePhotos.ts`, `src/globals.css` (the columns' arriving fade if a utility is needed), `CLAUDE.md` (Prefetch list), the house doc, the shell doc, `carried-forward.md`.

**Reused:** `careLine` and `daysLate` (`utils/care/`), `HEALTH_LOOK` for the state word (`utils/plant/health.ts`), `plantQuery` (`usePlants.ts:42`), `formatSpaceName`, the tile's care feedback (`logWithFeedback`), `Heading` display variant, `Action`/`ActionIcon`, `TRANSITION` tokens, the stage's tweens (`scene/motion.ts`).

---

### Task 1: The prototype follows the settled quick look decisions

- [ ] Patch the prototype's quick look for the four settled 24 Dec points: the done button ("Watered ✓", unfilled, off until it closes), the needy struggling line, the state word alone with no watering date, the held watering "skipping water · rain expected". Decision log entries. Before and after pictures to Rob.

### Task 2: Words: narrator, state line, where line

**Interfaces, produced:**

```ts
// personality/narrator.ts
narratorLine(plant: Plant): string
reactionLine(plant: Plant, careType: CareType): string
// utils/care/status.ts
stateLine(plant: Plant): string
whereLine(plant: Plant): string
```

- [ ] Copy the 25 lines, the rain line and the 10 reactions from the prototype's `LINES` and `REACT` (the paper copy's `plantPage.js` holds the same), with the settled needy line.

### Task 3: The details column, the quick look, the plant list

**Files:** `DetailsColumn.tsx`, `QuickLook.tsx`, `PlantList.tsx`, `useCare.ts`, `PlantTile.tsx`, `types/plant.ts`, `usePlants.ts`, `usePhotos.ts`

**Interfaces, produced:**

```ts
DetailsColumn({ title, onClose, returnFocusTo, children })
QuickLook({ plant, onClose })
PlantList({ title, eyebrow, plants: Plant[], onOpen: (plantId) => void, onClose })
useCare(plant): { logCare(careType, narration?): void; isOff(careType): boolean; isLogging(careType): boolean }
```

- [ ] Read the prototype's quick look and list markup and styles before the JSX (`V3.src` / published `V3.dc.html`: the `hs.picked` dialog, `.hm-tool`, `.hm-tool-flag`, `.hm-plantlist`, `.hm-listrow`).
- [ ] Quick look top to bottom as §6.9; the photo (`photo.source` "own" → "Your photo", else "Species photo"; `onError` hides it); the narrator's line in a polite live region; Water and Feed by §6.10 and the settled done state; "Open Monty's page".
- [ ] Escape closes the column only when nothing above it is open (the menu, a dialog, search).

**Check, in Chrome:** each state line case on the throwaway account; Water with the network on and off; the done button; a photo added and deleted.

### Task 4: The address and Home

**Files:** `utils/house/view.ts`, `Home.tsx`, `House.tsx`, `PlantChip.tsx`, `NextFewDays.tsx`, `RoomLabel.tsx`

**Interfaces, produced:**

```ts
type HouseView = { kind: 'house' } | { kind: 'plant'; plantId: number } | { kind: 'list'; list: { kind: 'space'; spaceId: number } | { kind: 'day'; row: RowKey } }
readView(search: URLSearchParams): HouseView
viewSearch(current: URLSearchParams, view: HouseView): URLSearchParams   // drops space_id when opening
judgeView(view: HouseView, plants: Plant[], rooms: HouseRoom[]): HouseView   // the house when it names nothing real
```

- [ ] Home reads the view, judges it once plants and the first frame are in, and removes a bad one with `replace`. It hides the headline and cards while a view is open (fading, `standard`).
- [ ] The house's callout, the plant in the drawing, a chip on the house, a room's or a day's "+n more" all open through one `openView(view)` in Home; the Simple view's chips and tiles keep opening the page.
- [ ] Focus on closing: what opened it; if gone, the plant's button; if the plant is not drawn, the page heading.

**Check, in Chrome:** Back, reload, a pasted address, a bad id, `plant_id` on the Simple view, a chip pressed before the house is drawn.

### Task 5: The scene brings a plant forward

**Files:** `scene/stage.ts`, `scene/house/builder.ts`

**Interfaces, produced:**

```ts
type FocusView = { kind: 'house' } | { kind: 'plant'; plantId: number } | { kind: 'list' }
Stage.focus(view: FocusView): void
Stage.showVisitor(plant: HousePlant | null): void   // a plant the house does not draw, for its quick look
StageOptions.onChooseBack: () => void              // a click on the greyed house
HouseModel.addVisitor(plant: HousePlant): BuiltPlant; HouseModel.removeVisitor(): void
```

- [ ] One `forward` tween (0 to 1, `expressive`): house scale 1 → 0.5 toward its back corner, the hero from its place to the stage point and from its place's scale to the hero scale, greying to full and lamps out for everything but the hero, the camera framing between them with the plant left of the details column. A list view runs the same tween with no hero.
- [ ] Posture changes on the hero ease as today. Picking is off while a view is open, except a click anywhere on the canvas, which reports `onChooseBack`.
- [ ] Reduced motion: the tween snaps; greying still fades.

**Check, in Chrome:** the move against the paper copy (forward and back), a plant beyond its room's places, frames a second through the move on the full house against 60.

### Task 6: The plant list

- [ ] A room's list: its plants due beyond those drawn, by `byCareNeeded`; a day's list: that row's chips beyond five. Each row a button: name and what is due (coral when late), opening that plant's quick look over the list. Eyebrow and heading as the prototype ("Living Room · needs care", "4 more in Living Room"; "Today · next few days", "1 more for today").
- [ ] An empty list (everything cared for meanwhile) closes, as a deleted plant does.

### Task 7: Tests

- [ ] `tests/personality/narrator.test.ts`: every nature and state has a line, every nature both reactions, none over 255 characters, no species reads as chill, the rain line.
- [ ] `tests/utils/care/status.test.ts`: every state line case in the ticket; the where line with and without a species.
- [ ] `tests/utils/house/view.test.ts`: reading, writing (drops `space_id`), judging each bad case.
- [ ] `tests/hooks/useCare.test.tsx`: narration sent, and sent again on Retry; tile behaviour unchanged.
- [ ] `tests/components/house/QuickLook.test.tsx`, `PlantList.test.tsx`, `DetailsColumn.test.tsx`: content, photo caption and failure, due flags, "Water anyway", done state, Escape yielding to a menu, focus in and out.
- [ ] `tests/scene/stage.test.ts`: `focus` draws for `expressive` and stops; a visitor is made and freed; destroy still leaves nothing.
- [ ] `tests/pages/Home.test.tsx`: the address rules, the headline and cards hidden while a view is open, Simple view ignores both params.
- [ ] `tests/pages/house.spec.ts`: keyboard to a plant, Enter, Water, the callout goes after closing; Back and reload; the list from a room's "+n more" and Back from a plant to the list.
- [ ] `tests/pages/overflow.spec.ts`: the quick look and the plant list at every width with a long nickname.

### Task 8: Docs, gate, PR

- [ ] `CLAUDE.md` Prefetch list: a plant's details when its quick look opens. House doc step 5 as built; shell doc (the care hook's name, a tile's narration); `carried-forward.md` (the narrator's line row: the quick look and tiles now write it; the prefetch row; the photo row). `/sync-tech-design-doc` on the house doc.
- [ ] Gate: tests and typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices`, reuse check, `/browser-check` (the quick look by mouse and keyboard, care with the care log's narration checked in the console, the address cases, the list, plus a regression walk of Home in both views and the plant page), `./scripts/lint.sh` last, commits, `/code-review high origin/ticket-136-room-actions...ticket-137-quick-look` and narrow follow-ups, screenshots (the house before; the quick look after for a plant due, one left to the rain and one just watered; the list), merge `origin/main` and TICKET-136's branch, PR on TICKET-136's branch, "Stack: 2 of 4". No merge without Rob's word.

**Commits:** this plan; the narrator's lines and the state and where lines; the care hook with narration (and the tile using it); the photo field and its refresh; the scene's forward move; the quick look, the list and the address; docs.

## Risks

- **The forward move and the greying share the stage's tweens** with lighting and posture. One more tween in the same loop; if a frame budget slips on the full house, the hero's shadow is the first thing to drop, and that comes to Rob.
- **A visitor model** for a plant not drawn adds geometry while the quick look is open; it is freed on close and checked by the stage test.
- **Escape ordering** with portalled menus and dialogs: the column listens on its own element, not `window`, and ignores Escape when the event came from inside a dialog or menu.
- **History** after a reload: "opened here" is remembered in Home's memory, which a reload clears, so a reloaded or pasted view closes by replacing, as the ticket asks.

## Changed during the build

- **No visitor model.** A plant that is not drawn is kept drawn in its room for the visit (`houseRooms(spaces, plants, keepPlantId)`), so it comes forward like any other and the scene makes no extra geometry. The risk above about a visitor model no longer applies.
- **One tween became two.** `behind` (the house shrinking and greying, the camera) and `forward` (the plant coming out) run together on `expressive`; a list moves only `behind`.
- **The hero's size is the paper copy's rule,** 3.1 m tall whatever the plant's size (`HERO_HEIGHT` in `scene/house/builder.ts`), and its colour is kept within its own outline, measured each frame, not within a fixed reach.
- **The list remembers its row.** Going back from a plant to its list puts focus on that plant's row (`returnPlantId` from `useHouseView`); the column focuses its back chip only when what it holds has not taken focus.
- **`logCare` resolves whether the care was logged,** so the quick look shows "Watered ✓" only after a save.
- **The list scrolls inside its card** when a long Next few days row would be taller than the house, since the house page never scrolls.
- **Address and focus live in `hooks/useHouseView.ts`,** not in Home itself, so Home stays a layout.
- **After the pre-review:** a plant going back eases home (it snapped before), and stays drawn until the stage says it is there (`onHeroHome`), so a plant kept only for its visit no longer vanishes at the stage point. Closing goes back only over history entries this visit pushed (by `location.key`), so a reloaded list closes in place. The view holds still while Home slides out. Under reduced motion the house returns to full size at once. The lone "+n more" shows at rest again, its care buttons respect a care still saving, and a room reached by `space_id` no longer takes focus back when a view closes.
- **The plant list card was dropped (Rob, 29 December 2026, after his local check).** A card on the right made a third column, and a list in the left card gave the two "+n more"s different results. Now a Next few days row opens in place (its extra chips arriving one after another, the link waiting at the end), and a room's "+n more" stays a count until the room level opens that room (`carried-forward.md`). The `more` address, the list card, its focus handling and the stage's list framing went with it.
- **The quick look's look, from Rob's local check:** the house shrinks to 0.82 and washes out light (no darkening, lamps on), the headline steps out of the way (now a fade, below), the details column is 54% with its words after a 312px gap, and the plant (about 0.62 of the canvas tall) stands beside the words with the house behind it, up and to the left. The Back chip is a small version of the top bar's flat button (`Action variant="flat-sm"`), so it hovers the same way. The room label's parts are all 20px tall.
- **Refs, not page lookups (Rob, 29 December 2026).** Focus return found a plant's button by `[data-plant-button]` and the details column by `closest()`. Home now keeps a map of the plant buttons, filled through each label button's ref, and a set of the details columns on the page (one may still be fading out as the next arrives; each adds and removes only itself), and hands both to `useHouseView` with the heading's focus callback. The Next few days toggle is named by its visible words plus a hidden "for overdue" (WCAG 2.5.3).
- **Known limit:** reopening the same plant within its column's 150ms exit fade reuses the leaving column, so its mount effect doesn't run and focus doesn't move to the back chip. It takes a keypress inside the fade, out of reach for a person.
- **The transition in three steps (Rob, 29 December 2026, after his review):** closing the headline's space made the canvas taller mid-move, which jumped the house and pushed the back chip up. Now the canvas covers the whole column and never resizes (the framing learnt `clearTop`, the twin of `clearLeft`), and Home runs the steps in order: display elements fade (200ms), then the stage moves (500ms), then the details slide in from the right; back the other way, the display elements returning on `onHeroHome`. `useHouseView` returns focus only once the house has settled (`isHouseSettled`), so focus no longer drops to the page while the plant buttons are still inert. While the display elements leave, focus sits on the page for about 0.7s until the back chip takes it.
- **After the transition's reviews:** the sequence starts over whenever the house isn't showing; the drawing and the plot pick nothing during the fade; a second plant's details wait for their own move (`detailsPlantId`); labels stop and clip a little above the house's space (`LABEL_HEADROOM_PX`, shared from `utils/house/view.ts`); a click in the drawing is no opener, so going back puts focus on the plant's button. **Known limit:** a callout stacked two or three high just under the title may have its top clipped at that line; not seen yet, check when the room level reworks the labels.
