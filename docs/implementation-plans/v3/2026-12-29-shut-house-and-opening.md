# The Shut House and Its Opening: Implementation Plan

> **For agentic workers:** built inline with superpowers:executing-plans once Rob approves this plan. Two stops: **Task 1 ends with Rob agreeing the model's shape**, before anything is built on it or rendered; **Task 6 ends with Rob's local check**, before any test is written. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The house gets a shut form, lights on or off, for when there is nothing to show: while Home loads after signing in, with no rooms, and when Home failed to load. It opens once on arrival: the shut house lifts away and the rooms drop in.

**Architecture:** Home works out one value, how the house is standing (`loading`, `shut-lit`, `shut-unlit`, `opening`, `open`), and hands it to the house component, which is now mounted for the whole visit with its one canvas. The stage draws whichever it is told. The shut house stands in a slot, an ordinary page element: the rendered picture sits in it, and the stage fits the model to the same rectangle, so one can fade into the other. "Has just arrived" lives in a visit context above the router.

**Tech Stack:** three.js 0.187.0, React 19 with the Compiler, Motion, TanStack Query, Vitest, Playwright. No server change.

**Ticket:** [TICKET-138](../../tickets/v3/TICKET-138.html), with its "Settled with Rob, 24 December" notes. **Spec:** [The 3D house](../../tech-design-docs/v3/2026-12-24-three-js-house.md) §6.12, §6.14, §9.3, §9.6, §9.7, §9.13 (step 6 row), "Step 6" in §11. **Design:** the private v3 prototype: Home with no rooms, loading and failed, and signing in for the opening. The 3D paper copy has no shut house, so it settles only the paper look.

**Branch:** `ticket-138-shut-house`, off `main`. Stack 1 of 2 (then TICKET-139); its PR's base is `main`. **Gate:** standard.

## Where the ticket no longer fits

| The ticket says | Now | This plan |
|---|---|---|
| The house with no rooms says "2 archived spaces" with "View archived", a link to the Simple view | Nothing on the house links to the Simple view but the skip link (Rob, 28 Dec) | **Changed at Rob's local check, 30 Dec.** `ArchivedSpaces` becomes a button, beside Add your first space in both views and under the Simple view's rooms, which opens `ArchivedSpacesDialog`, as adding a space opens a dialog. It stays open after a restore, closes itself with the last one, and the shut house waits for it before opening. The house with rooms still lists none: that stays with the room level |
| The skeleton has the headline and the cards; the prototype's has only the cards | Without the headline's space the cards jump down as data lands (`CLAUDE.md`, "Loading states") | **Needs Rob's yes.** An ordinary load shows skeleton lines for the headline, as the Simple view's does. After signing in the space is kept but empty, as settled |
| "Just signed in" is set by logging in and registering | A reload part-way through setup forgets it, and that person would finish setup to no opening, against the "when it plays" table | Finishing setup sets it too (`pages/Welcome.tsx`, `handleFinish`) |
| The opening waits for the Add a space dialog to close | That dialog's "Add a plant" opens another dialog in its place | It waits until neither is open |
| Today's failed state is a centred `ErrorState` | The prototype has the picture beside an eyebrow, "Something went wrong", the title, the sentence and Try again | Built as the prototype, in both views. `ErrorState` stays as it is for other pages |
| The house component is in `components/house/`; `Home.tsx:50`, `:52` | It is `components/House.tsx`, drawn only once rooms exist (`Home.tsx`, `renderHouse`); the states are in `renderBody` | Line numbers here are from `main` at cd6d960a |

## Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| The model | One room's footprint (4 by 4 m), walls 2.4 m, a pitched roof with its ridge at 3.9 m. Front left: a wooden door with a knob, 1.05 by 1.5 m. Front right, under the gable: a four-pane window, 1.45 by 0.9 m, 1.1 m up. Paper walls, mint roof, pale cut edges, a soft ground shadow. Worked out from the prototype's drawing; tuned by eye in Task 1 | The prototype is what a person sees |
| Lights | The window's pane only: mustard and glowing when lit, a pale grey (`--scene-window-dark`, the prototype's `#d9d2c2`) when not. No lamp inside | Ticket: the same model with a different window, not a second light |
| Matching picture and model | `SHUT_FRAME` (scene): the piece of the world a picture shows. The picture page renders it; the stage works out the view that lays the same frame on the slot's rectangle | One set of numbers, so they can't drift |
| Picture to model | The canvas fades in over the picture (`large`); the picture goes once the canvas is fully in | Fading both at once would dip in the middle |
| The opening while the camera differs | The camera goes straight to the open house's view. The shut model is rescaled and moved on the ground so it covers the same pixels, then lifts | The view for 12 rooms is far wider than for the shut house, and no camera move is wanted |
| Timings | Lift: 0 to 0.5 s (`expressive`, exit curve). First room starts at 0.25 s; each takes 0.5 s (`expressive`, enter curve), dropping 0.8 m. Gap: 0.14 s, or `0.75 / (rooms - 1)` when that is less. One room ends at 0.75 s, six at 1.45 s, seven or more at 1.5 s | The cap holds for any count; the gap is the prototype's |
| A room fading in as it drops | Each room gets its own see-through copies of its materials for the length of the opening, then its shared ones back | Rooms share materials, so one can't fade alone otherwise |
| Rooms waiting their turn | Their meshes are hidden, never their lamps. The rooms are compiled (`renderer.compile`) while the shut house still stands, before the clock starts | Changing the number of lights makes three.js rebuild every material, a stutter for each room |
| Finishing early | `keydown` and `pointerdown` on the window, only while opening, never cancelled. The stage ignores the press that ended the opening | ⌘K and Tab still work; the press doesn't also open a plant |
| Reduced motion | The canvas fades out, changes and fades in, as a replan does (`stage.ts`, `replan`) | Nothing moves; already there |
| When the headline and cards arrive | They fade in as the opening starts. Labels, plot and move buttons follow once it has ended | As the prototype; labels are placed on rooms that must have landed |
| The Simple view and 3D failing | If the 3D code fails, Home becomes the Simple view, whose failed state looks the same. Try again there refetches both lists and lets the house mount afresh | "One state shows, and its Try again retries all three", with no retry path of its own |
| A failed first load after signing in | The arrival is kept, so a Try again that works opens the house | It is still the first look after signing in |
| Focus after a first room | To that room's Add a plant once open, if nothing else has taken focus. After signing in focus is left alone | As a room added from the plot does today |

## Global Constraints

- No new request, query key or endpoint.
- The canvas is one element through loading, shut, opening, open, no rooms and failed.
- The opening is never longer than 1.5 s, however many rooms. Durations and easings come from `DURATION` and `EASE`.
- It plays after a sign-in, after setup, and when a first room arrives. Never on a reload, on coming back to Home, or on switching to the house.
- Nothing appears or leaves without a transition. No emoji. Nothing moves on hover.
- The status line sits beside the house, never round it. The drawing and pictures say nothing to a screen reader while shut.
- Refs, not lookups. The visit context's value holds still. No storage read or module variable in render.
- Colours: scene colours in `colours.ts` and `globals.css` together; page colours from tokens.
- Words, exactly: "Nobody's moved in *yet*"; on the house "Add your first space and the house opens up so you can see inside. Every space you add after that becomes another room."; on the Simple view its sentence of today; "The house would not *open*", "We could not load your rooms and plants. Nothing is lost. Try again in a moment."; status "Opening the house…". No full stop after a title, as the app's have none today.

## Review Focus

- Leaving Home, or losing the drawing, during the opening: the welcome toast still comes, once (Task 3).
- A refetch landing mid-opening with a different set of rooms: the opening finishes at once, then the house replans; no room is left see-through or hidden (Task 2).
- The window resized, or a hidden tab shown again, while shut or opening: the model stays on its slot, and the opening ends (Task 2).
- The last room deleted, then a first room added, in one visit: shut, then opens again, on the same canvas (Task 5).
- Signing in to an account with no rooms: the shut house simply stays and its words arrive; the first room then opens it (Task 5).

## File Structure

**Create, in `client/`:**

| File | Job |
|---|---|
| `src/scene/house/shut.ts` | The shut house's model, its lights, `SHUT_FRAME` |
| `src/scene/house/opening.ts` | The opening's timings, and posing the lift and each room at a moment |
| `src/utils/house/standing.ts` | `HouseStanding`, and the rule that works it out |
| `src/utils/house/shutPictures.ts` | The two pictures' names and addresses |
| `src/context/VisitContext.tsx`, `src/hooks/useVisit.ts` | What a visit remembers above the pages |
| `src/hooks/useHouseStanding.ts` | Home's standing: arrival, first room, waiting for dialogs |
| `src/components/home/ShutHouse.tsx` | The slot with its picture, beside a heading, words and actions; both views, both states |
| `src/components/home/HomeFailed.tsx` | "The house would not open", which gives Try again focus |
| `src/components/home/NoRooms.tsx` | "Nobody's moved in yet", for both views |
| `src/components/home/HouseSkeleton.tsx` | The cards' skeleton, the headline's lines and the bare rooms |
| `public/plants/house-lit.webp`, `house-unlit.webp` | The pictures |

**Modify:** `src/scene/stage.ts`, `view.ts`, `light.ts`, `motion.ts`, `colours.ts`, `picturePage.ts`, `house/materials.ts`; `scripts/plant/render-pictures.mjs`; `src/components/House.tsx`, `home/SimpleView.tsx`, `ui/Skeleton.tsx`; `src/pages/Home.tsx`, `Welcome.tsx`; `src/context/AuthContext.tsx`; `src/layouts/AppLayout.tsx`; `src/hooks/useRoomChanges.ts`; `src/App.tsx`; `src/globals.css`.

**Reused as they are:** `paper()` (`scene/materials.ts:27`), `withEdges` (`scene/house/furniture.ts:33`), `easeCurve` (`scene/motion.ts:12`), `Skeleton`, `FADE` (`utils/motion.ts`), `Heading`, `Emphasis`.

## Tasks

### Task 1: The model, for Rob's eye

**Interfaces, produced:**

```ts
// scene/house/shut.ts
export const SHUT_FRAME: { halfWidth: number; halfHeight: number; lookAt: Vector3 }  // square
export type ShutModel = { object: Group; setLit(isLit: boolean): void; setShown(share: number): void; dispose(): void }
export function createShutHouse(): ShutModel
// scene/light.ts, moved out of stage.ts so the picture page has the same shadow
export function castShadows(sun: DirectionalLight): void
export function createGround(): { mesh: Mesh; dispose(): void }
```

- [x] Add `windowDark` to `COLOURS` and `--scene-window-dark: #d9d2c2` to the scene block in `globals.css`.
- [x] Build the model at the sizes above, standing on y = 0 and centred on the origin.
- [x] Move the sun's shadow settings and the ground plane from `stage.ts` into `light.ts`; the stage uses them unchanged.
- [x] `picturePage.ts`: `?view=house` draws the model lit and unlit, side by side, large and at 300 px.

**Check:** typecheck; `tests/scene` still passes; `/?view=house` looks unchanged.

**STOP: show Rob the model, lit and unlit, at `localhost:5173/pictures.html?view=house`, beside the prototype's drawing. Change it until he agrees the shape. Nothing below starts before that.**

### Task 2: Pictures, and the stage

**Interfaces, produced:**

```ts
// utils/house/standing.ts
export type HouseStanding = 'loading' | 'shut-lit' | 'shut-unlit' | 'opening' | 'open'
// utils/house/shutPictures.ts
export const SHUT_PICTURES: { lit: 'house-lit'; unlit: 'house-unlit' }
export function shutPictureUrl(isLit: boolean): string        // carries ?v= as pictureUrl does
// scene/view.ts
export type Slot = { left: number; top: number; width: number; height: number }  // px, within the canvas
export function viewForSlot(frame: Extent, slot: Slot, canvas: { width: number; height: number }): View
// scene/house/opening.ts
export const LONGEST_OPENING = 1.5
export function openingTimes(roomCount: number): { lift: Span; rooms: Span[]; total: number }  // Span = { start; length }, seconds
// scene/stage.ts: Stage gains
stand(standing: HouseStanding): void
placeShut(slot: Slot | null): void
finishOpening(): void
// StageOptions: onFirstFrame becomes
onDrawn(drawn: 'shut' | 'house'): void   // each time what the canvas shows becomes one or the other
onOpened(): void                         // once per opening, finished early or not
```

- [x] The picture page adds the two pictures to `plantPictures` at 600 by 600; the script's count becomes 170. Run `npm run pictures`. The 168 plant files must not change: if any do, stop and find out why.
- [x] The stage draws nothing for `loading`; the shut house on its slot for `shut-*`; the rooms for `open`. Between two of these the canvas fades as a replan does; `shut-lit` to `shut-unlit` changes only the window, through the same fade.
- [x] `opening`: if the shut house is not on the canvas yet, draw it and let the canvas fade in; compile the rooms; then run the clock and report `onOpened`.
- [x] `show(rooms)` that needs a replan while opening finishes the opening first. Pointing, dragging and choosing do nothing unless `open`.
- [x] `destroy` frees the shut model and any see-through copies.

**Check:** a scratch call in the console steps through all five standings at 1, 4 and 12 rooms; the picture and model line up when swapped by hand.

### Task 3: The visit

**Interfaces, produced:**

```ts
// context/VisitContext.tsx, provider placed between ToastProvider and AuthProvider in App.tsx
type Visit = {
  hasJustArrived: boolean
  isHouseOpening: boolean                    // the shut house is standing for an arrival, or opening
  arrive(): void
  spendArrival(): void
  setHouseOpening(isOpening: boolean): void
  forget(): void                             // both false
}
// hooks/useVisit.ts
export function useVisit(): Visit            // throws outside the provider
```

- [x] `openSession` and `Welcome`'s `handleFinish` call `arrive`; `clearAccountData` calls `forget`. `restoreSessionOnLoad` calls neither.
- [x] `utils/house/view.ts` gains `asksForHouse(search: URLSearchParams): boolean`, used by Home and AppLayout. TICKET-139 replaces its inside with the saved view.
- [x] `AppLayout`: an arrival on `/` that asks for the house gets no first-run fade, and its welcome toast waits until `isHouseOpening` is false again. Everyone else gets both as today, Find a plant after setup included.

**Check:** `/` after sign-up still fades in once with one toast.

### Task 4: What stands beside the house

**Interfaces, produced:**

```ts
// components/home/ShutHouse.tsx
{ isLit: boolean; hasPicture?: boolean; slotRef?: Ref<HTMLDivElement>; children?: ReactNode }
// components/home/HomeFailed.tsx
{ onRetry(): void; headingRef: Ref<HTMLHeadingElement> }
// components/home/HouseSkeleton.tsx: HouseSkeleton.Headline, HouseSkeleton.Cards, HouseSkeleton.Rooms
// ui/Skeleton.tsx: Skeleton.Status({ label }), taken out of Region, which now uses it
```

- [x] `ShutHouse`: a 300 px square slot (smaller where there isn't room), a 56 px gap, words at most 360 px wide, centred as a group. The picture is decoration (`alt=""`); without it the layout holds.
- [x] `HouseSkeleton.Rooms`: four bare rooms in a diamond, the prototype's three shapes each, in `paper-deep` and `paper-edge`, breathing slowly through one `@utility` that stops under reduced motion.
- [x] `SimpleView`: `renderEmpty` puts its heading, words and button in `ShutHouse`, lit. Home's failed state on the Simple view is `HomeFailed`.

**Check:** on `/`, no rooms and a blocked `/api/v1/plants` show the pictures at 1024 and 1920; Try again has focus.

### Task 5: Home and the house component

**Interfaces, produced:**

```ts
// hooks/useHouseStanding.ts
useHouseStanding({ isHouse, hasFailed, roomCount, isRestoring }: { isHouse: boolean; hasFailed: boolean; roomCount: number | null; isRestoring: boolean }):
  { standing: HouseStanding; isArrival: boolean; onOpened(): void }
// hooks/useRoomChanges.ts: roomIds may be null, "not known yet"; the first known list is never a change
// components/House.tsx: rooms may be empty; gains standing, slotRef, onShutDrawn, onOpened
```

The rule, first match wins (an opening is *due* after an arrival, or when a known list of rooms goes from none to some; leaving the house cancels it):

| Lists | Opening due | Standing |
|---|---|---|
| failed | any | `shut-unlit` |
| not in yet | yes | `shut-lit` |
| not in yet | no | `loading` |
| no rooms | any (an arrival's is dropped) | `shut-lit` |
| rooms | yes, a dialog still open | `shut-lit`, its words still beside it |
| rooms | yes | `opening` |
| rooms | no | `open` |

- [x] Home mounts `House` whenever the address asks for it and 3D has not failed. The title block, cards, `ShutHouse`, skeleton and status line are its siblings in one tree.
- [x] The slot is measured in `House`, against its canvas, and again when either changes size. After signing in it is centred in the space right of the cards; with no rooms or failed it sits beside the words.
- [x] The bare rooms stay until the house is drawn, so slow 3D code never leaves a gap.
- [x] While not `open`: labels, plot, move buttons and the skip link are hidden and `inert`; an address naming a plant or room waits for the house, as now.
- [x] Home's own `useRoomChanges` rule goes: `House` stays mounted now and moves focus itself.
- [x] `isHouseOpening` is set while an arrival's house is shut or opening, and cleared on opened, no rooms, failed or leaving.

**Check:** typecheck, `npm run lint` (prop drilling, compiler, lookups).

### Task 6: Seen in Chrome, then Rob

- [x] A throwaway account in its own `localhost` tab; deleted after. `/?view=house`: reload with rooms; no rooms; first room by Done and by Add a plant; second room; archive the last and restore it; a blocked plants request, then Try again; a key, a click and ⌘K mid-opening; reduced motion; the five widths. `/`: no rooms, failed. Record the opening as a GIF.
- [x] After sign-in and after setup cannot be reached in the browser until TICKET-139 (typing the address is a reload). For a look now, `asksForHouse` is made to answer yes on this machine only, and put back.
- [x] Frame rate of the opening on 12 rooms with every place filled.
- [x] The prototype: both rendered pictures take the place of its flat shut house; the Simple view gains the picture on "Nobody's moved in yet" and on failed; skeleton lines for the headline; Archived spaces on the empty house; its decision log. Before and after shown to Rob.

**STOP: show Rob the screens and how they work. Fix until he says so.**

### Task 7: Tests (after Rob's OK)

- [x] `tests/scene/house/shut.test.ts`: lit and unlit differ only in the window; no light in it; everything inside `SHUT_FRAME`; `dispose` frees it.
- [x] `tests/scene/house/opening.test.ts`: `openingTimes(1).total` is 0.75; for 1, 12 and 30 rooms the total is at most 1.5 and rooms start in order.
- [x] `tests/scene/view.test.ts`: `viewForSlot` puts the frame's corners on the slot's.
- [x] `tests/scene/stage.test.ts`: `loading` draws nothing; the opening reports once, also when finished early or replanned; materials are the shared ones after; a press that ends it chooses nothing; reduced motion moves nothing; a still shut house draws no frames.
- [x] `tests/utils/house/standing.test.ts`, `tests/hooks/useHouseStanding.test.tsx`: each row of the table; a second room opens nothing; Strict Mode still opens.
- [x] `tests/context/VisitContext.test.tsx`, `AuthContext.test.tsx`: true after log in and register; false after a restore, a page restored by Back, and signing out; the value holds still.
- [x] `tests/pages/Home.test.tsx`: the same canvas element through loading, opening, last room deleted and failed; the status line comes and goes and never holds the canvas; picture before code, model after; the opening only once lists and code are in; it waits for both dialogs; one Try again asks for all three; a room restored from the archived spaces' dialog opens the house once it closes. `ArchivedSpaces.test.tsx` and `ArchivedSpacesDialog.test.tsx`: the button's count; staying open after a restore, focus on the next row, closing with the last; a failed restore can be tried again. `Home.test.tsx` and `home.spec.ts` restore through the dialog. `Welcome.test.tsx`: finishing sets the arrival.
- [x] `tests/layouts/AppLayout.test.tsx`: no fade with an opening; the toast after it, once, and also when Home is left mid-way.
- [x] `tests/components/home/`: `ShutHouse`, `HomeFailed`, `HouseSkeleton`. `tests/utils/plant/pictures.test.ts`: 170 files, none missing or left over.
- [x] `tests/pages/overflow.spec.ts`: no rooms and failed, both views, five widths. `house.spec.ts`: a first room opens the house; a key finishes it.

### Task 8: Docs, gate, PR

- [x] `CLAUDE.md`: "Loading states" gains the status line beside the house and the shut house standing in after a sign-in; the plant pictures paragraph and its tooling row say 170.
- [x] House doc: §4 and §6.11 (archived spaces on the empty house), §6.12 as built, §9.3, §9.7, §11 step 6. Shell doc §6 (Home's failed and no-rooms states). `carried-forward.md`: the shut-house and archived rows; "Patterns to promote" if the visit context earns one.
- [x] The ticket: "Where this fits" (133 to 137 done, this one, then 139), "Stack: 1 of 2", the archived-spaces wording, this plan's link.
- [ ] Gate: tests and typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices` (`/dhh-rails-reviewer` n/a: no Rails), the reuse check, `/browser-check`, `./scripts/lint.sh` last, commits, `/code-review high` and narrow follow-ups until clean, PR with before and after images.

**Commits:** the plan and ticket; the model and pictures; the stage; the visit; the states in both views; Home and the opening; docs. Each with its tests.

## Changed on the way

- **The hook takes a count of rooms**, not their ids, and is told when the archived spaces' dialog is open.
- **Archived spaces became a dialog** at Rob's local check (first table).
- **Two faults the tests found, both fixed.** When the opening ended while the shut house's button was still fading out (reduced motion, or a key), focus was lost with the button instead of going to the new room: `House` is now handed that block (`shutRef`) and treats focus inside it as waiting. And while the cards' skeleton faded out, the page had the cards' landmark twice: the leaving one is hidden from screen readers.
- **`NoRooms`** (`components/home/`) holds "Nobody's moved in yet" for both views. It and `HomeFailed` are the words alone, inside `ShutHouse`, which Home gives the slot directly. The views had a copy each. Its two buttons stand in one row (Rob, 30 Dec). Where the cards leave little room, the picture shrinks rather than the row breaking.
- **One size for flat buttons** (Rob, 30 Dec). `flat-primary` was 14px beside `flat`'s and `quiet`'s 13px. It is 13px now, which also takes the tiles' Water and Feed and Home's Try again down a pixel.
- **What the review found, all fixed with a test each.** Arriving to no rooms left the drawing where it stood while loading, because only the words beside it had changed (`besideShut` now has the place measured again). A failed arrival kept the cards' skeleton and "Opening the house…". The skip link waited for the drawing. The archive message said "under the rooms" when there were none. Two restores at once could drop focus. The archived spaces' dialog opened by itself on coming back to the house.

## Risks

- **See-through paper shows its far side.** A lifting house or a fading room may show inner faces. If it looks wrong, the piece fades late and quickly, or only moves. Judged by eye in Task 6.
- **A stutter as the opening starts**, from compiling the rooms' materials. The shut house is still then, so a short wait is hidden; measured in Task 6.
- **Shadows can't fade.** A room's ground shadow appears with it. It is 13% dark; if it shows, shadows switch on when a room lands.
- **`Home.tsx` is already long.** The new state lives in a hook and the new markup in components. If Home still grows past about 450 lines, its house view moves to a component of its own, and Rob hears first.
- **TICKET-139 builds on this:** `asksForHouse`, the visit context and the Simple view standing in are its starting points.
