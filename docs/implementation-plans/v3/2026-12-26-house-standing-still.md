# The House, Standing Still: Implementation Plan

> **For agentic workers:** built inline with Rob, task by task, with superpowers:executing-plans. He looks at each task before the next starts, and says yes before each commit. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Behind `/?view=house`, Home draws a person's real rooms and plants as the paper house, and costs nothing while it stands still.

**Architecture:** Plain functions in `utils/house.ts` decide room order, kind and who stands in a room's eight places. In `scene/house/`, a builder turns those rooms into a three.js model with no renderer, and a stage in `scene/stage.ts` owns the renderer, the drawing loop, the size and the listeners. One React component, `components/House.tsx`, is the only door into `scene/`: it loads the stage by a dynamic import, creates it once on its canvas, hands it data and destroys it on leaving. Home lays itself out for the house when the address says `view=house`.

**Tech Stack:** three.js 0.187.0 (from TICKET-133), React 19 with the Compiler, React Router's `useSearchParams`, Vitest, Playwright. No server change, no new query key.

**Ticket:** [TICKET-134](../../tickets/v3/TICKET-134.html). **Spec:** [The 3D house](../../tech-design-docs/v3/2026-12-24-three-js-house.md) §6.2, §6.3, §6.4 (places), §9.1 to §9.3, §9.5, §9.10, §9.12, §8 row 1, and "Step 2" in §11. **Design:** the private v3 prototype (Home in the house view; "Prototype: crowded house"), and the 3D test for plan, furniture and light.

**Branch:** `ticket-134-house-standing-still`, off `ticket-133-plant-pictures`. Stack 2 of 7; its PR's base is TICKET-133's branch. **Gate:** standard.

## What the ticket left to this plan

| Question | Decision | Why |
|---|---|---|
| Cap on pieces | At most **400** meshes and line objects in the model for the full house: twelve rooms, two outdoor spaces, 112 plants. The PR gives the real count and the draws for one frame | The 3D test drew over 1,700. Each plant becomes two meshes (pot, leaves), each room about eight (merged still parts, walls kept apart, one merged edge-line object), which comes to about 330 |
| How a posture change redraws a merged plant | A plant's leaves are one mesh, each colour a group of its geometry with its own material. A new posture swaps that mesh's geometry and frees the old one; the pot is never touched | `shapes.ts` today makes one mesh per colour (up to five per plant). Its pictures come out the same, which re-running `npm run pictures` proves: the fingerprint must not change |
| Lamps | A real warm light in every room, as in the 3D test, with its glowing shade. Glow-only shades come back only if the full house measures under 60 frames a second, and then as a question to Rob | The pools of light on floors and walls are the look Rob chose on 22 December, and the test held 120 frames a second at twelve rooms with them. A change in room count recompiles materials, which the replan fade covers. TICKET-135 puts other rooms' lamps out, so it needs them here |
| Shadows | One sun shadow, drawn again only when something changed; 2048 map, 4096 past eight rooms (the test's rule). The test's `blurSamples` is left behind | A still house draws nothing, its shadow included |
| Where the house component lives | `components/House.tsx`, with later children (labels, turn buttons) in `components/house/` | The Journal's shape: `components/Journal.tsx` beside `components/journal/` |
| The wall's door | `scene-wall` lets `components/House.tsx` import `scene/` by dynamic `import()` and by `import type`. A plain import stays refused there too | A type import is erased from the build, and typing the stage's ref needs one |
| The replan fade | The canvas fades out over `large`, the stage builds the new plan, then it fades back in. It is the same canvas element throughout | The doc asks only for a fade to the new plan. Crossfading two models would mean transparent materials everywhere |
| Furniture, floor, grass and wall colours | Join `scene/colours.ts` and the `--scene-*` block here, under TICKET-133's drift test | Their first user is this ticket. TICKET-133 left them on purpose |

## Changed during the build

- **Lamps are real lights,** as in the 3D test, on Rob's word: glow-only shades lost the pools of light he chose. They cost nothing measurable.
- **Each plant is two meshes,** its dropped piece folded into the leaves, so the full house came to 276 pieces, not 388. Re-rendering changed 76 pictures by at most 3 pixels each, at edges, so they were committed again with a new fingerprint, not left identical as planned.
- **The bath's water colour** is `bathWater` (`--scene-bath-water`): `water` was already an app token, and the drift test caught the clash.
- **The stage's import sits at module scope** in `House.tsx`: the React Compiler can't compile `import()` inside a component.
- **The wall's door** names Biome's own nodes (`JsImport`, `JsExport`), and refuses a type re-export from `House.tsx` too.
- **The stage takes no reduced-motion setting:** its only motion is the two fades, which reduced motion keeps, and an unused option would fail the unused-code check. TICKET-135 adds it with the moves that need it.
- **Measured** (12 rooms, 2 outdoor spaces, 112 plants): 276 pieces, 705 draws a frame, 120 frames a second redrawing every frame, first frame 757ms in development, build 140ms, 148 kB compressed download.

## Global Constraints

- `scene/` imports no React, components, hooks or API code. Nothing is made when a file is imported that would need freeing.
- Room and plant order: `created_at`, then `id`, compared as moments in time and not as text.
- The canvas is a picture named "Your house" (`role="img"`), takes no focus, and is see-through.
- One canvas and one stage for a visit to Home. Render never reads the stage: it lives in a ref touched only in effects and handlers.
- No weather, no hover, no labels, no turning (TICKET-135 onwards). No stubs for later reports or commands: the unused-code check fails on them.
- Loading, failed and no rooms look as they do today, even with `view=house`. No 3D, the import failing or the drawing being lost all show the Simple view, with no notice.
- Motion: the two fades use `DURATION.large` from `utils/motion.ts`. Fades stay under reduced motion.
- Tests are written at sign-off (Task 6). Commits come after the gate, one per logical change, each on Rob's yes.

## Review Focus

- A refetch that changes nothing, such as the window regaining focus: no rebuild, no extra frame (Task 2).
- StrictMode's mount, unmount and mount again in development: one canvas, one context, nothing left from the first (Task 4).
- The slide in from a plant's page: the canvas must size once the transform settles, not mid-slide (Task 3).
- A room with eleven plants, then one of the eight drawn deleted: the ninth steps into the eight, which is a replan (Task 1).
- A tab left hidden while data changes: nothing drawn until it shows, then one frame (Task 3).

## File Structure

**Create, in `client/`:**

| File | Job |
|---|---|
| `src/utils/house.ts` | `houseRooms(spaces, plants)`, `roomKind(space)`, `PLACES_PER_ROOM`. No 3D |
| `src/scene/house/materials.ts` | The house's paper materials (walls, floors, furniture, accent walls, cut edge), made on request and freed by the owner |
| `src/scene/house/furniture.ts` | The test's furniture pieces, converted |
| `src/scene/house/rooms.ts` | The eight furniture sets, each with eight places |
| `src/scene/house/plan.ts` | The grid, walls, doorway gaps, windows, outdoor rows, boundaries |
| `src/scene/house/builder.ts` | Rooms to a model; update in place or replan; dispose |
| `src/scene/stage.ts` | Renderer, camera, light, shadows, drawing on request, size, lost context, destroy |
| `src/components/House.tsx` | The door into `scene/`, the canvas and the skip link |
| `tests/pages/house.spec.ts` | The house in a browser: first frame, or a skip without 3D |

**Modify:** `src/pages/Home.tsx`; `src/scene/plant/shapes.ts` (one leaves mesh per plant); `src/utils/plant/pictures.ts` (export the look of a plant); `src/scene/colours.ts` and `src/globals.css` (house colours); `src/globals.css` (`home-column` inside a bounded page); `biome-plugins/scene-wall.grit`; `tests/pages/overflow.spec.ts`; the docs in Task 7.

**Reused:** `createPlant` and `postureFor` (TICKET-133); `createSunnyLight`; `Headline`, `NextFewDays`, `Milestones` as they are; `homeRooms` for the headline only; the bounded page of `Journal.tsx:6` with `AppLayout.tsx:110`; `DURATION` from `utils/motion.ts`.

---

### Task 1: The house's rules

**Files:** `src/utils/house.ts`, `src/utils/plant/pictures.ts`

**Interfaces, produced:**

```ts
type RoomKind = 'living' | 'bedroom' | 'kitchen' | 'bathroom' | 'office' | 'other' | 'garden' | 'balcony'
type HousePlant = { id: number; look: PlantLook }
type HouseRoom = { id: number; kind: RoomKind; outdoor: boolean; plants: HousePlant[] }  // plants: the eight drawn
PLACES_PER_ROOM = 8
roomKind(space: Space): RoomKind
houseRooms(spaces: Space[], plants: Plant[]): HouseRoom[]   // not archived, in the order added
plantLook(plant: Plant): PlantLook                          // from pictures.ts, now exported
```

- [ ] Kind by §11's table: outdoor is `category`; an indoor icon of `couch`, `bed`, `kitchen`, `bath`, `desk` or `study`, else `other`; outdoors `balcony` and `patio` are a balcony, anything else a garden. A `null` or empty icon is the fallback for its side.
- [ ] Order by `Date.parse(created_at)`, then `id`, for rooms and for each room's plants. The first eight plants are drawn.

**Check:** typecheck; the order and kind cases by hand in the console against development data.

### Task 2: Rooms, furniture and the builder

**Files:** `src/scene/house/materials.ts`, `furniture.ts`, `rooms.ts`, `plan.ts`, `builder.ts`, `src/scene/colours.ts`, `src/globals.css`, `src/scene/plant/shapes.ts`

**Interfaces, produced:**

```ts
createHouseMaterials(): { materials: HouseMaterials; dispose: () => void }
type HouseModel = {
  object: Group
  update: (rooms: HouseRoom[]) => 'unchanged' | 'postures' | 'replanned'
  bounds: Box3          // what the camera fits
  dispose: () => void
}
buildHouse(rooms: HouseRoom[]): HouseModel   // owns its materials and plants
```

- [ ] Convert furniture, the eight sets and the grid plan nearly as they are. Left behind: the room list (rooms sliding apart), sinking walls, the hero plant, weather, the test's switches. Walls stay separate pieces (the room level moves them later, §9.3). Each room's still, non-wall parts merge into one mesh with a group per material, and its cut edges into one line object.
- [ ] Each set gets eight places: the test's three to five, then along the front edge, clear of the last 1.2m of each wall. Plants take places in order.
- [ ] `shapes.ts`: the leaves become one mesh with a group per material. Run `npm run pictures`: the fingerprint must stay the same.
- [ ] `update`: same rooms, kinds and placed plant ids in the same order means nothing to rebuild, or only a new posture for a plant whose look changed. Anything else replans.

**Check:** a throwaway page is not needed: the stage in Task 3 draws it. Count meshes and line objects for the full house in the console against the cap.

### Task 3: The stage

**Files:** `src/scene/stage.ts`

**Interfaces, produced:**

```ts
type StageOptions = {
  reducedMotion: boolean
  onFirstFrame: () => void
  onLost: () => void
  createRenderer?: (canvas: HTMLCanvasElement) => WebGLRenderer   // a stand-in for tests
}
type Stage = {
  show: (rooms: HouseRoom[]) => void
  clearLeft: (pixels: number) => void       // the cards' column: fit the house to its right
  destroy: () => void
}
createStage(canvas: HTMLCanvasElement, options: StageOptions): Stage
```

- [ ] Renderer: see-through, antialiased, pixel ratio at most 2, no tone mapping, PCF shadows that update only on request. Orthographic camera on the house's angle (14, 16.5, 14). The sunny light follows the house's size, as in the test.
- [ ] Draw on request: a change marks a frame wanted and asks for one animation frame. Nothing is drawn while `document.hidden` or the canvas is 0 by 0; the next visible, sized frame draws once. A `ResizeObserver` on the canvas refits and draws. The fades run frames only while they run.
- [ ] Fitting: the house's bounds as the camera sees them, fitted with a 1.06 margin into the canvas less the cleared left strip. A big house is fitted whole and drawn small for now (TICKET-135 shows it closer).
- [ ] `webglcontextlost` calls `onLost` once. `destroy` stops the frame, disconnects the observer, removes every listener, disposes the model, the materials, the shadow map and the renderer.

**Check:** with Task 4, in Chrome: one frame on arrival, none at rest (a counter on the stage, read in the console), one on resize.

### Task 4: The house on Home

**Files:** `src/components/House.tsx`, `src/pages/Home.tsx`, `src/globals.css`, `biome-plugins/scene-wall.grit`

- [ ] `House({ rooms, onFailed })`: checks for WebGL2 on a throwaway canvas, starts `import('../scene/stage')` itself (not `React.lazy`, §9.6), creates the stage in an effect on its canvas and destroys it in the cleanup, hands it `houseRooms` whenever they change, and reads reduced motion with `useReducedMotionConfig`. The canvas fades in (`large`) when the first frame is reported. A failure of any of the three calls `onFailed`.
- [ ] The skip link, "Skip the drawing: list rooms and plants", shown on focus, first in the house: it goes to `/` and Home focuses its heading.
- [ ] Home: with `view=house`, at least one room and no failure, the page root is bounded (`min-h-0`, no scroll). The headline sits on top, the canvas spans the width under it, and the cards' column sits over its left edge and scrolls by itself. The stage is told the column's width. Read the prototype's source for this screen before writing the JSX ("Accountability for visual work").
- [ ] `scene-wall`: the door for `src/components/House.tsx`, dynamic and type imports only.

**Check, in Chrome:** `/` loads no three.js file (Network tab); `/?view=house` draws. Tab order, the skip link, StrictMode's double mount leaving one canvas, ten trips to a plant's page and back.

### Task 5: By eye, with Rob

- [ ] A seed script in the scratchpad builds a throwaway account with one room; four rooms and two outdoor spaces; and twelve rooms and two outdoor spaces, every place filled, plus a ninth plant, a plant with no species, and a blank icon.
- [ ] Beside the 3D test at the same three sizes: plan, furniture, paper look and light. Tune the eight places of each kind and the lamps' strength by eye.
- [ ] Measure for the PR, on the full house: frames a second while something moves (the lamps' test), pieces, draws for one frame, build time, time to first frame, and the 3D download's compressed size against the doc's 180 kB.

### Task 6: Tests

- [ ] `tests/utils/house.test.ts`: order (a rename or watering moves nothing; equal instants fall back to ids); the grid (4 rooms give 2 by 2; the 5th, 10th and 17th add a column, via the builder's cells); outdoor rows (two across with one indoor room; outdoor only); every row of the kind table, `null` and empty icons, an outdoor space with an indoor icon, an indoor one with an outdoor icon; eleven plants draw the first eight and a watering changes no place; no species is leafy and chill.
- [ ] `tests/scene/house/builder.test.ts`: the full house builds without a graphics card and stays under 400 pieces; the same data twice rebuilds nothing; a new health state changes only that plant; a new room, a changed icon or a moved plant replans; an empty room has furniture and no plants; `dispose` frees every geometry and material it made.
- [ ] `tests/scene/stage.test.ts`, with a stand-in renderer: a settled house draws no more frames; none while hidden or 0 by 0; one after a resize; create, destroy, create on one canvas; destroy leaves no listener (spied `addEventListener` and `removeEventListener` balance), no frame pending and the renderer disposed.
- [ ] `tests/components/House.test.tsx`: no WebGL2 calls `onFailed` without importing the stage; the canvas is an image named "Your house" with no tab stop; the skip link goes to `/`.
- [ ] `tests/pages/Home.test.tsx`: `/` stays the Simple view whatever the saved view; `view=house` with no rooms keeps today's empty state.
- [ ] `tests/pages/house.spec.ts`: seed four rooms, open `/?view=house`, wait for the first frame; skip with a reason when the browser has no WebGL2. The Tab order to the skip link and its Enter.
- [ ] `tests/pages/overflow.spec.ts`: the house view at every width and a 600px-tall window, with the cards' column reachable.

### Task 7: Docs, gate, PR

- [ ] House doc: §8 row 1 answered from CI; the cap in §9.5; the ticket line; what tuning settled. Shell doc: which view Home shows. `CLAUDE.md`: the tooling row and the layout paragraph name the house's door. `carried-forward.md` if anything moves.
- [ ] Gate: tests and typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices`, `/browser-check` (one, four and twelve rooms at each width, the skip link by keyboard, a walk of the Simple view), reuse check, `./scripts/lint.sh` last, commits, `/code-review high`, screenshots of the app's house beside the 3D test's at each size, merge `origin/main` and TICKET-133's branch, then the PR on TICKET-133's branch. No merge without Rob's word.

**Commits:** this plan; the house's rules; the plant leaves as one mesh; the scene (materials, furniture, rooms, plan, builder, stage); the house on Home with the wall's door; docs.

## Risks

- **A merged room loses what TICKET-135 needs.** Hover greys a room and glows its outline. Merging by room, not across rooms, keeps each room one unit for that.
- **CI's browser may give no 3D.** Then the browser test skips there and runs on a developer's machine, and the doc says so. The unit tests cover the builder and the stage either way.
- **The slide from a plant's page.** The `ResizeObserver` sees the final size once the transform ends; if Chrome shows a mis-fit mid-slide, fit again when the page's slide finishes.
- **Converting 1,100 lines by hand** is most of the work. The test's `main.js` is rewritten, not converted: only its renderer settings, fitting and light aiming come across.
