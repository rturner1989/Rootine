# The House: Pointing, Labels and Turning: Implementation Plan

> **For agentic workers:** built inline with Rob, task by task, with superpowers:executing-plans. He looks at each task before the next starts, and says yes before each commit. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The house answers: pointing or tabbing lights a room and greys the rest, every drawn plant wears a callout or a name tag that is a real button, and the house turns by drag or by three buttons, a big one shown closer and sliding to what is pointed at or focused.

**Architecture:** React renders every label once, keyed by its room or plant, as ordinary page elements over the canvas; the stage writes only where each sits, as it draws. The stage gains pointing (a raycast on pointer moves only), lighting (the 3D test's greying shader and glow, owned per scene), and the view (turn limits, steps, reset, the big house's slide). Every timed move runs through one motion file that works the app's easing curves out from `utils/motion.ts`. The house component holds what is shown as plain values (the lit room, how far turned) and decides whether pointer or focus moved last.

**Tech Stack:** three.js 0.187.0, React 19 with the Compiler, `useEffectEvent`, FontAwesome through `ActionIcon`, Vitest, Playwright. No server change, no new query key.

**Ticket:** [TICKET-135](../../tickets/v3/TICKET-135.html). **Spec:** [The 3D house](../../tech-design-docs/v3/2026-12-24-three-js-house.md) §6.5 to §6.8, §6.14, §9.4, §9.5, §9.10, §9.12, the Motion row of §9.13, "Step 3" in §11. **Design:** the private v3 prototype (Home in the house view: a lit room, the label, callouts, name tag, coral ring, turn buttons; "Prototype: crowded house"), and the 3D test for turning, the slide and the light.

**Branch:** `ticket-135-pointing-and-labels`, off `ticket-134-house-standing-still`. Stack 3 of 7; its PR's base is TICKET-134's branch. **Gate:** standard.

## Decisions this plan makes

| Question | Decision | Why |
|---|---|---|
| What the scene is told about labels | `stage.placeLabels({ rooms: Map<id, HTMLElement>, plants: Map<id, HTMLElement> })`, handed again whenever React's set of labels changes. The stage writes `transform` on each wrapper and toggles `data-placed`, `data-off-canvas` and `data-dimmed` on it | Positions never pass through React (§9.4). Attributes rather than classes, so the stage never fights React's `className` |
| How "who moved last" is decided | The house component keeps `{ source: 'pointer' \| 'focus', roomId, plantId }`. A pointer move reported by the stage, or a focus event on a label, replaces it; the lit room follows it after the prototype's pauses (80ms between rooms, 420ms on leaving) | One value in one place, which the scene is told and never asks about |
| The lighting crossfade | Two lit slots in the greying shader, as in the 3D test: the room coming on and the room going off, each with an amount the motion file tweens over `quick` | The test's look, on the tokens instead of chased values |
| What greyed rooms fade toward | `paper` (`#fbf8f1`), a scene colour from the app's token, tuned by eye with Rob | The canvas is see-through and the page behind it is a pale gradient with lines; one flat colour has to stand in for it in the shader |
| Turning | No OrbitControls. A drag turns the camera round the house's centre at a named rate, clamped to ±0.58 radians (about 33°); it never tilts. A press that moves less than 5px is a click | OrbitControls tilts, listens to the wheel and the arrow keys, and damps forever; the house wants none of those |
| Turn steps and reset | A step is 0.3 radians, tweened over `expressive`, as is reset. Turn left and right are disabled (`aria-disabled`) within 0.01 radians of a limit | The 3D test's step, to tune by eye |
| A big house | Its rooms are drawn at the scale a four-room house gets; if the plan (outdoor rows, the widest turn, and room for TICKET-136's plot) is still bigger than the canvas, the view slides toward the pointer or the focused room, clamped on every resize | §6.7 |
| A posture change | Eases over `expressive` by redrawing the plant's leaves at an in-between droop each frame; dry leaves, the shoot and the dropped piece switch at the end | The plant is two meshes, so a redraw per frame for one plant is cheap |
| Where the new utilities live | `utils/house/` becomes a folder: `rooms.ts` (today's `utils/house.ts`, now also carrying each room's display name and full plant count, and each plant's care fields) and `callout.ts` (callout words and colour, a plant button's name). The state words move from the tile to `utils/plant/health.ts` | The folder rule: a second file on a subject makes the folder |
| The components | `components/house/RoomLabel.tsx`, `PlantLabel.tsx` (callout or name tag, and the ring), `TurnButtons.tsx`. `components/House.tsx` stays the one door into `scene/` and renders them | The Journal's shape; children never import `scene/` |
| Screen-reader grouping | Each room's plant buttons sit in a `role="group"` named "Living Room, 4 plants", as settled with Rob; confirmed at the screen-reader pass | So a listener can tell which room a plant is in |

## Global Constraints

- Labels are rendered once and keyed (`room.id`, `plant.id`); a refetch keeps the same elements, and focus with them.
- A label is hidden until first placed. A label off the canvas is hidden by opacity alone and stays focusable; focusing it slides it into view.
- Picking runs only when the pointer or the view moves. A still house still draws nothing.
- No key listener on `window`, no wheel listener, no `preventDefault` on either. ⌘K and focus on a change of page keep working.
- Every timed move takes its duration from `DURATION` and its curve from `EASE`; nothing in `scene/` writes a duration or a curve again (`motion-tokens` checks it). Motion that follows the hand has named rates in `scene/motion.ts`. Hover pauses are timers: plain numbers.
- Reduced motion, followed live: turns, reset, the slide and postures snap; colour fades stay; the ring and the bob stop.
- Text on a coral callout is `on-coral`, on a sky one `sky-deep`; coral state words are `coral-deep`; the ring's edge is `coral-edge`. Buttons over the drawing take the two-band focus ring.
- No emoji; nothing moves on hover; nothing appears or leaves without a transition.
- The room label is text only. No Add a plant, ⋮, "+n more" or opening the room (TICKET-136 and the room level). "What choosing a plant does" lives in one function in the house component, so TICKET-137 changes one thing.
- Tests are written at sign-off (Task 7). Commits come after the gate, one per logical change, each on Rob's yes.

## Review Focus

- A pointer resting on one room while the keyboard tabs into another: the focused room lights, and stays lit until the pointer moves (Task 4).
- A refetch while a plant's button has focus: the same element keeps focus, and its label stays placed (Task 3).
- A drag that starts on a plant: it turns the house and opens nothing (Task 2).
- Callouts in neighbouring rooms close together: they stack, across rooms, not only within one (Task 3).
- A window resized while the big house is slid to an edge: the slide is clamped, never past the edge (Task 5).

## File Structure

**Create, in `client/`:**

| File | Job |
|---|---|
| `src/scene/motion.ts` | Tweens on the app's tokens: the cubic-Bézier curve from `EASE`, durations from `DURATION`, an end that stops drawing; the hand-following rates |
| `src/scene/house/greying.ts` | The 3D test's greying shader, per scene: grey and dim every room but the lit ones, two lit slots for the crossfade |
| `src/scene/glow.ts` | The green glow round the lit room, per stage: sized with the canvas, freed on destroy, drawn only while a room is lit |
| `src/scene/view.ts` | The view's sums, no renderer: turn limits and steps, the big house's scale and slide range, clamping |
| `src/scene/labels.ts` | Placing, no renderer: a world point to a canvas pixel, stacking callouts across rooms, off-canvas checks |
| `src/utils/house/callout.ts` | Callout words and colour; a plant button's name |
| `src/utils/plant/health.ts` | A health state's word and text colour, shared by the tile and the name tag |
| `src/components/house/RoomLabel.tsx`, `PlantLabel.tsx`, `TurnButtons.tsx` | The words and buttons over the drawing |

**Move:** `src/utils/house.ts` to `src/utils/house/rooms.ts` (tests and imports follow).

**Modify:** `src/scene/stage.ts`, `src/scene/house/builder.ts` (rooms and plants findable by id, lamps per room, greying on every lit material), `src/scene/plant/shapes.ts` (draw at an in-between droop), `src/components/House.tsx`, `src/components/home/PlantTile.tsx` (state words from `utils/plant/health.ts`), `src/components/ui/ActionIcon.tsx` (the two-band ring over the drawing, if no scheme has it), `src/globals.css` (the callout's bob and the ring's pulse, stopped under reduced motion), `tests/pages/overflow.spec.ts`, `CLAUDE.md` (Motion), the house doc.

**Reused:** `daysLate` (`utils/care/order.ts:7`) for the most days late; `formatSpaceName` for the room's name as displayed; `DURATION`, `EASE`; `ActionIcon`; the stage's draw-on-request loop.

---

### Task 1: The motion file and the view's sums

**Files:** `src/scene/motion.ts`, `src/scene/view.ts`

**Interfaces, produced:**

```ts
// motion.ts
easeCurve(points: readonly [number, number, number, number]): (progress: number) => number
type Tween = { value: number; to(target: number, duration: number, curve?: (progress: number) => number): void; step(now: number): boolean; snap(target: number): void }
createTween(start: number): Tween
HAND = { turnRadiansPerPixel: number; slideRate: number }   // follows the hand, not timed

// view.ts
TURN_LIMIT = 0.58
TURN_STEP = 0.3
clampTurn(turn: number): number
isAtLimit(turn: number): { left: boolean; right: boolean }
bigHouseScale(plan: { width: number; depth: number }, canvas: { width: number; height: number }): { scale: number; slideRange: { x: number; y: number } }
clampSlide(slide: { x: number; y: number }, range: { x: number; y: number }): { x: number; y: number }
```

- [ ] The curve solves the cubic Bézier from the token's four numbers. `step(now)` returns whether the tween is still moving, so the stage draws only while something is.

### Task 2: Pointing, turning and the big house in the stage

**Files:** `src/scene/stage.ts`, `src/scene/house/builder.ts`

**Interfaces, produced (added to `Stage` and its options):**

```ts
type StageOptions = { …; onPoint: (target: { roomId: number | null; plantId: number | null }) => void; onChoosePlant: (plantId: number) => void; onView: (view: { turned: boolean; atLeft: boolean; atRight: boolean }) => void }
type Stage = { …; light: (roomId: number | null) => void; turnBy: (steps: -1 | 1) => void; resetView: () => void; slideTo: (roomId: number) => void; setReducedMotion: (reduced: boolean) => void; placeLabels: (labels: { rooms: Map<number, HTMLElement>; plants: Map<number, HTMLElement> }) => void }
```

- [ ] The builder keeps each room's merged pieces, lamps and plants findable by id, and adds the greying to every lit material.
- [ ] Pointer move: cast once against the plants, then the floor plane, and report what changed. Pointer down and up within 5px over a plant reports `onChoosePlant`; a drag turns, and a press that turned opens nothing.
- [ ] Turning by drag clamps to the limits; a step and reset tween over `expressive`. The sun follows the turn, and shadows redraw through it. `onView` reports changes.
- [ ] A big house: scaled and slid as Task 1 sums it; the pointer steers the slide while it last moved, `slideTo` while focus did; clamped on resize.

**Check, in Chrome:** a pointer over a plant reports it; a drag turns to the limits and never tilts; a click on a plant opens its page; twelve rooms are drawn at four-room size and slide.

### Task 3: Labels placed by the scene

**Files:** `src/scene/labels.ts`, `src/scene/stage.ts`, `src/utils/house/rooms.ts`, `src/utils/house/callout.ts`, `src/utils/plant/health.ts`, `src/components/house/RoomLabel.tsx`, `PlantLabel.tsx`, `src/components/home/PlantTile.tsx`, `src/globals.css`

**Interfaces, produced:**

```ts
// utils/house/callout.ts
type CalloutLook = 'overdue' | 'due' | 'rain'
calloutOf(plant: Plant): { words: string; look: CalloutLook } | null   // words without the nickname: "2 days overdue"
plantButtonName(plant: Plant): string   // "Penny, thriving" · "Monty, struggling, 2 days overdue"

// utils/plant/health.ts
HEALTH_LOOK: Record<HealthState, { word: string; textClass: string }>

// scene/labels.ts
stackCallouts(points: { id: number; x: number; y: number; width: number }[], gap: number): Map<number, number>   // id → y
```

- [ ] Callout words by §11's table, first match, reading only `care_due` and `left_to_rain`; the most days late from `daysLate`.
- [ ] Each room's labels: the room label ("Living Room · 4", the full count), then a group "Living Room, 4 plants" holding each drawn plant's button: its callout, or its name tag, with the ring under a plant that needs care. Read the prototype's markup for each before writing it.
- [ ] The stage writes each wrapper's position every drawn frame, stacks callouts across rooms so none covers another, cuts a long name with an ellipsis, and marks a label off the canvas. A label shows once placed.
- [ ] The bob and the pulse are `@utility` blocks with their own timings, stopped under `motion-reduce`.

**Check, in Chrome:** every label sits over its plant through a turn; two neighbouring callouts stack; a refetch keeps focus on a plant's button.

### Task 4: Lighting, and who moved last

**Files:** `src/scene/house/greying.ts`, `src/scene/glow.ts`, `src/scene/stage.ts`, `src/components/House.tsx`

- [ ] `light(roomId)`: the room crossfades in over `quick`, the one before out; other rooms grey, their lamps out; the glow draws round the lit room while one is lit, and costs nothing otherwise.
- [ ] Callouts and name tags in other rooms fade out (`data-dimmed`), over `quick`.
- [ ] The house component: the last mover wins; the lit room follows after 80ms between rooms and 420ms on leaving the house; focus on a plant's button lights its room and slides it into view.

**Check, in Chrome:** crossing rooms never flashes the house lit; leaving brings the light back after the pause; a resting pointer doesn't grey the room the keyboard is in.

### Task 5: Turn buttons, keyboard and choosing a plant

**Files:** `src/components/house/TurnButtons.tsx`, `src/components/House.tsx`, `src/components/ui/ActionIcon.tsx`

- [ ] Turn left, turn right and reset view, bottom right, as `ActionIcon`s in a group "Turn the house"; the prototype's glyphs (a rotate left, a rotate right, the house). At a limit `aria-disabled="true"`, still focusable, doing nothing. Reset view fades in once turned, and when it leaves holding focus, focus moves to turn left.
- [ ] Tab order: the cards, the skip link, room by room each room's plants, the turn buttons. An empty room has no stop until TICKET-136.
- [ ] `openPlant(id)`: one function, the plant's page for now; a button's press, Enter or Space, and a click in the drawing all call it.

**Check, in Chrome:** the order by Tab, both turn buttons at their limits, reset's focus hand-off, Enter and Space on a plant.

### Task 6: By eye, with Rob, and the screen-reader pass

- [ ] With the throwaway account at four and twelve rooms: the grey's strength and wash, the glow, each move's feel on the tokens, the turn step, the slide rate, the label sizes against the prototype.
- [ ] The screen-reader pass: Rob drives VoiceOver from the skip link through two rooms and the turn buttons; I list what each stop says and what lighting a room announces. It also answers whether the room groups tell a listener where each plant is. Findings are fixed here or listed in the PR.
- [ ] Frames a second on the full house through a turn and through a crossfade between rooms, against 60.

### Task 7: Tests

- [ ] `tests/scene/motion.test.ts`: the curves equal the `enter` and `exit` tokens at sample points; a tween ends at its duration and reports it; snapping.
- [ ] `tests/scene/view.test.ts`: turn limits and steps; a four-room house not scaled; twelve rooms at four-room scale with a slide range; clamping after a resize.
- [ ] `tests/scene/labels.test.ts`: stacking across rooms, upward, none overlapping; off-canvas.
- [ ] `tests/utils/house/callout.test.ts`: every row of the ticket's callout tests; button names in both patterns.
- [ ] `tests/scene/stage.test.ts`: a resting pointer draws nothing; lighting draws for the `quick` duration and stops; a turn step for `expressive`; destroy still leaves nothing.
- [ ] `tests/components/House.test.tsx`: the last mover wins; focus on a plant lights its room; one `openPlant` for press, Enter, Space and a click reported by the stage.
- [ ] `tests/components/house/*`: the room label's count; a plant's button name; the ring only when care is due; turn buttons' `aria-disabled` and reset's focus hand-off.
- [ ] `tests/pages/house.spec.ts`: from the skip link, Tab through the plants room by room to the turn buttons; Enter on a plant opens it and Back returns; ⌘K from the house; the wheel over the cards scrolls them; a refetch keeps focus.
- [ ] `tests/pages/overflow.spec.ts`: the house view's labels and turn buttons at every width, and the long-names home in the house view.
- [ ] The headline's count equals the rings and the non-sky callouts, in a home with no more than eight plants a room.

### Task 8: Docs, gate, PR

- [ ] `CLAUDE.md` "Motion": scene moves use the tokens through `scene/motion.ts`; motion that follows the hand has named rates there. House doc: what tuning settled, the frame rates. `/sync-tech-design-doc` on the house doc.
- [ ] Gate: tests and typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices`, `/browser-check` (pointing, every label, the keyboard order, turn buttons, a big house, reduced motion, and the Simple view where the state words moved), reuse check, `./scripts/lint.sh` last, commits, `/code-review high` and its follow-ups, screenshots (the still house before; after with a room lit, with callouts, and turned), merge `origin/main` and TICKET-134's branch, then the PR on TICKET-134's branch. No merge without Rob's word.

**Commits:** this plan; the house's rules folder with callouts and state words (and the tile reading them); the scene's motion, view, pointing, turning and lighting; the labels and turn buttons on the house; docs.

## Risks

- **The greying shader replaces a named piece of three.js's own shader.** three.js is pinned; a missing piece fails at compile, which the stage reports as a lost drawing, and the Simple view stands in.
- **The glow's passes cost frames** while a room is lit. If the full house misses 60 through a crossfade, the glow's targets drop to a smaller size first, and that comes to Rob.
- **Label placing writes up to 120 styles a frame** during a turn. Writes skip a wrapper whose position didn't change; if it still costs frames, labels are placed every other frame through a drag.
- **Screen-reader findings may ask for more** (announcing the lit room, for example). Anything beyond fixing what is broken comes back to Rob first.

## Changed during the build

Decided with Rob while tuning, each now in the house doc:

- **The 3D test is the reference.** The first build worked from this plan and the doc and missed the signed-off paper look's switches. Brought back in line: the dark grey for unlit rooms (not a pale wash), dimming slower than lighting (`expressive` against `large`), the glow moving at once between rooms and fading only when nothing is lit, each room's lamps easing, the hand cursor over any room, no leaving pause.
- **Fit it all in, no slide.** The plan's big house drawn at four-room size and sliding was the test's other switch. Every house is fitted whole from the home angle. Re-fitting while turning and tilting was tried and turned down.
- **Tilt, from the test.** Vertical drag tilts within the test's limits (0.6 to 1.1 radians); two tilt buttons join the turn buttons in a group named "Move the house". TICKET-140 keeps the full turn, panning and zoom.
- **Header button.** The house view's headline leaves out Add a space (`hasAddSpace`); TICKET-136's empty plot replaces it. The house's top lines up with the cards; labels may stand up to 48px above the canvas.
- **Pointing.** A plant counts as pointed at within 18px of the line from its pot to its top; a room is picked by its walls and furniture before the floor. Moving onto a label keeps its room lit.
- **The ring** is the prototype's soft coral ellipse, sized to each pot as drawn; a stacked callout's stem stretches down to its plant.
- **Screen-reader pass** skipped on Rob's word: the names and groups were read from the page instead, and the keyboard order is covered by `house.spec.ts`.
- **Frame rates** on the full house: 120 through a turn step and a crossfade, 114 for the first room lighting.
- **Only plants that need care are drawn** (Rob): the house reads as today's jobs; Next few days shows what is coming and the room list every plant. Every drawn plant has a callout, so name tags and the sky "left to the rain" callout are gone from the house; the room label and its screen-reader group count the plants drawn ("Living Room, 2 plants need care"), and a room with none shows its name alone. A plant coming due grows into a free place and a watered one shrinks out of its own, without redrawing the house. The ticket's "· 11" criterion is replaced by this.
- **The long-names layout check** in Task 7 needed no new case: `overflow.spec.ts`'s house-view test already runs on the long-names home (`fillWithLongNames`: twelve rooms, every name unbreakable), at every width.
