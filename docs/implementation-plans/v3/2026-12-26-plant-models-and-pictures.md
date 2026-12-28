# Plant Models and Pictures Implementation Plan

> **For agentic workers:** built inline with Rob, task by task, with superpowers:executing-plans. He looks at each task before the next starts, and says yes before each commit. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every plant tile on the Simple view shows a picture of its plant, rendered ahead of time from the 3D models the house will be built from.

**Architecture:** A new `client/src/scene/` folder holds the only three.js code: colours, materials, light, postures and the eight plant shapes. A development-only page draws all 168 pictures, and a hand-run script saves them to `client/public/plants/`. The tile knows only a picture's address, from a plain function in `utils/`. A lint rule keeps three.js behind that wall.

**Tech Stack:** three.js 0.187.0, Vite, Playwright's Chromium (for the script), Biome with GritQL, Zod, Motion. No server change.

**Ticket:** [TICKET-133](../../tickets/v3/TICKET-133.html). **Spec:** [The 3D house](../../tech-design-docs/v3/2026-12-24-three-js-house.md) §6.4, §6.13, §9.1, §9.7, §9.8, §9.10 to §9.13, and "Step 1" in §11. **Design:** the private v3 prototype, Simple view tiles; the 3D test for the models.

**Branch:** `ticket-133-plant-pictures`, off `main`. Bottom of the stack, 1 of 7. **Gate:** standard.

## What the ticket left to this plan

| Question | Decision | Why |
|---|---|---|
| three.js version | `three` and `@types/three`, both exactly `0.187.0` | The look was tuned on it. 0.188.0 is five days old, and a later ticket replaces a piece of three.js's own shader, so upgrades are deliberate. |
| Format | WebP, quality 0.9, clear background | About a third of the PNG's size in the trial below. |
| Size | 360 by 420 pixels | The tile draws it at 90 by 105, so it is sharp on every screen, with room for a later screen to draw it twice as big. Expect about 1 to 1.5 MB for all 168. |
| Browser cache | Every address ends in `?v=` and a fingerprint of the picture files. The script writes the fingerprint to `utils/plant/pictureVersion.ts`; a test works it out again from the files and fails if they differ | Nobody has to remember to change a number. One fingerprint for all: a change refetches them all, a few kB each. |
| Picture page | `client/pictures.html`, loading `src/scene/picturePage.ts` | The dev server serves it at `/pictures.html`. The build only knows `index.html`. |
| Lint rule | One GritQL plugin keyed on the file's path | Proved below. |
| Furniture and room colours, and the cut-edge line | With TICKET-134 | Nothing uses them here, so the unused-code check would fail. The ticket's text has the edge arriving now; the doc has it arriving with walls and furniture, and the doc wins. |

## Tried before writing this

- **The lint rule** reported a plain import, a sub-path import, `import type`, `export … from`, a side-effect import, a dynamic `import()` in quotes and in backticks, and the inline type `import('three')`. That last one needs its own pattern (`TsImportType`). It let through the string `'three'`, `./threeWay` and `./obscene/thing`, and everything inside `src/scene/` and `tests/scene/`.
- **The script's method** on the 3D test's page: 40 pictures in about a second in headless Chromium, byte for byte the same on a second run. At 480 by 560: PNG 25 kB each, WebP 9 kB.
- **Looking at those 40 pictures found two problems:**
  - **The frame is too narrow.** Leafy is cut off at both sides when thirsty and struggling, and fern in every state.
  - **Some shapes hardly change.** At tile size, tree, bushy and rosette look nearly the same thriving, watchful and thirsty, before nature is added. Nature can only scale a droop that shows, so the shapes' own droop is tuned first.

## Changed during the build

Small changes of route, agreed with Rob as they came up:

- **Droop curve.** A droop is drawn as droop to the power 0.6, so watchful shows at tile size; tree, fern, trailing and bushy collapse further; trailing is drawn 1.35 times larger.
- **Recovering** droops 0.1, not 0.25.
- **Needy** leans 0.3 radians toward the front-left, not toward the camera: straight at the camera it was foreshortened into looking shorter.
- **Dramatic** drops a piece of its own kind: a leaf, a blade (rosette, strappy), a leaf ball (tree) or its dry tip (cactus).
- **Frame.** 0.9m either side, looking at 0.68m, so no picture is cut off and the pot's base sits 80% down, where the prototype places a plant's marks. Plants are about a fifth smaller than the 3D test drew them; Rob kept that over a bigger picture on the tile.
- **Tile.** 248px, not 236: the picture, three lines and the action row need it with 12px top and bottom. The tile is a minimum, so enlarged text can grow it. The picture sits above the link, beside the ⋮, so the link never runs under the menu button (the layout check caught it).
- **A failed picture** hides at once instead of fading out, so its broken-image mark never shows; the picture loads lazily.
- **The picture page** also shows the states alone at `?view=states`.

## Global Constraints

- `scene/` imports no React, components, hooks or API code. It may import from `types/` and `utils/`.
- Nothing is made when a file is imported that would need freeing: materials belong to whoever asked for them.
- Droop runs 0 to 1. Base: thriving 0, watchful 0.2, thirsty 0.55, struggling 0.95, recovering 0.25. Multipliers: dramatic 1.35, needy 1, chill 0.7, prickly 0.3, stoic 0.15. All are starting points, tuned by eye.
- Dry leaves and the new shoot always show in full. Thriving is the same for every nature.
- Plants and pots carry no cut-edge lines.
- Left behind from the 3D test: calmer greens, smoother pieces, per-corner shading, greying, per-plant material copies.
- No scene object, drawing loop or house component (TICKET-134).
- Two or more files on one subject share a folder, and their names drop the word (`CLAUDE.md`, "Client directory layout"). That rule, and the `utils/` and `scripts/` folders, land first in their own PR on `main`, which is merged into this branch before Task 1.
- Tests are written at sign-off (Task 6). Commits come after the gate, one per logical change, each on Rob's yes.

## Review Focus

- A picture that fails to load: no broken-image icon, and the tile keeps its height (Task 5).
- A plant changing state twice quickly, water then feed: it ends on the last picture, with none left behind (Task 5).
- A plant with no species, or whose species changes from the edit dialog (Task 5).
- Two natures whose pictures come out identical because the shape barely droops, cactus above all (Task 3).
- A model changed and the script not run: pictures and models no longer match, and no test can see it (Risks).

## File Structure

**Create, in `client/`:**

| File | Job |
|---|---|
| `src/scene/colours.ts` | Every scene colour, named once |
| `src/scene/materials.ts` | The paper materials for plants and pots, made by a function and freed by its owner |
| `src/scene/light.ts` | The house's sunny light |
| `src/scene/plant/posture.ts` | Health state and nature to posture numbers. No 3D |
| `src/scene/plant/shapes.ts` | The eight shapes and the pot |
| `src/scene/picturePage.ts`, `pictures.html` | Draws and lays out all 168 |
| `src/utils/plant/pictures.ts` | The list of pictures, a picture's name, a plant's address |
| `src/utils/plant/pictureVersion.ts` | The fingerprint. Written by the script |
| `src/components/home/PlantPicture.tsx` | The picture in its box, with the fade |
| `scripts/plant/render-pictures.mjs` | Renders and saves the files |
| `scripts/plant/picture-digest.mjs`, `.d.mts` | The fingerprint, shared by the script and its test |
| `biome-plugins/scene-wall.grit` | The wall |
| `public/plants/*.webp` | 168 pictures |

**Modify:** `package.json` and lockfile, `biome.json`, `knip.json`, `src/globals.css`, `src/types/species.ts`, `src/components/home/PlantTile.tsx`, `SimpleView.tsx:205`, `HomeSkeleton.tsx:28`, and the docs in Task 7.

**Reused:** `FADE` (`src/utils/motion.ts:55`), the health and personality lists in `src/types/`, the stylesheet-reading test (`tests/utils/motion.test.ts:6`), the script-with-types pattern (`scripts/check/comments.mjs`), the test page's framing (`pictures-page.js`).

---

### Task 1: three.js, its wall, and the picture's name

**Files:** `package.json`, `biome-plugins/scene-wall.grit`, `biome.json`, `knip.json`, `src/types/species.ts`, `src/utils/plant/pictures.ts`

**Interfaces, produced:**

```ts
// types/species.ts
plantShapeSchema: z.enum(['leafy','trailing','rosette','strappy','tree','fern','cactus','bushy'])
type PlantShape
speciesSchema.shape: plantShapeSchema        // required; search results gain nothing

// utils/plant/pictures.ts
type PlantLook = { shape: PlantShape; healthState: HealthState; personality: Personality }
PLANT_LOOKS: PlantLook[]                     // 168; thriving appears once per shape, as chill
pictureName(look: PlantLook): string         // 'leafy-thriving', 'leafy-thirsty-needy'
pictureUrl(plant: Plant): string        // '/plants/leafy-thirsty-needy.webp?v=1a2b3c4d'
```

- [ ] Add `three` to `dependencies` and `@types/three` to `devDependencies`, exact versions. Run `./scripts/npm_install.sh` for the container and `npm install` in `client/` for the machine.
- [ ] Add the wall. Its message names §9.1's reason: three.js would reach everyone's download. It allows `src/scene/` and `tests/scene/` only; TICKET-134 adds the house's door.
- [ ] Add `src/scene/picturePage.ts!` to Knip's entries.
- [ ] Add `shape` to the schema, then to the test data typecheck and the tests report: `records.ts`, four fixtures, about eleven hand-built species.
- [ ] Add the picture's name. No species: `leafy` and `chill`. `pictureUrl` waits for Task 4, which writes the fingerprint it needs.

**Check:** typecheck and the existing client tests pass.

### Task 2: Colours, materials, light

**Files:** `src/scene/colours.ts`, `materials.ts`, `light.ts`, `src/globals.css`

**Interfaces, produced:**

```ts
COLOURS: Record<SceneColour, string>                      // '#32c456'
createPlantMaterials(): { materials: PlantMaterials; dispose: () => void }
createSunnyLight(): { sky: HemisphereLight; sun: DirectionalLight }
```

- [ ] Three greens take the app's tokens: `leaf`, `leafDeep`, `leafLight` (`lime`). The scene-only ones go in one named `:root` block as `--scene-*`: terracotta `#e98b66`, soil `#6f5a45`, trunk `#a98a63`, dry leaf `#e6c765`, succulent `#7fcf9b`, succulent-deep `#4ba673`, cactus `#4fae6d`, olive `#9cc48a`, and the light's sun `#fff8ee`, sky `#ffffff`, ground `#d9f2dc`.
- [ ] Materials: flat colour, roughness 1, both sides showing, flat shading, and the polygon offset the edges of TICKET-134 rely on.
- [ ] Light: sky 2.1, sun 1.45. The sun comes from the house's direction (5, 12.5, 8), not the test page's (6, 12, 9), so pictures and house match.

### Task 3: The plants, their postures and the picture page

**Files:** `src/scene/plant/posture.ts`, `src/scene/plant/shapes.ts`, `src/scene/picturePage.ts`, `pictures.html`

**Interfaces, produced:**

```ts
type Posture = { droop: number; dryLeaves: number; hasShoot: boolean; leanToViewer: number; hasFallenLeaf: boolean }
postureFor(healthState: HealthState, personality: Personality): Posture
createPlant(shape: PlantShape, materials: PlantMaterials, options: { height: number; hang: number }): PlantModel
type PlantModel = { object: Group; setPosture: (posture: Posture) => void; dispose: () => void }
```

- [ ] Convert the eight shapes nearly as they are. `setPosture` redraws the leaves and frees the old ones; the pot stays. The page builds each shape once and redraws it through its 21 postures.
- [ ] The page shows one block per shape: five states down, five natures across, each picture named. Every plant is framed the same. Widen the frame until none of the 168 touches an edge, and mark any that does in red.
- [ ] **With Rob, one shape at a time:** first the five states at 1× with no nature's touch, so each state reads at 90px; then the five natures. Starting touches: needy leans 0.2 radians toward the viewer in every state but thriving; dramatic's fallen leaf lies within 0.35 of the pot's centre, so it will still land on a shelf later.
- [ ] Settle with him what a cactus drops, and that prickly and thirsty still reads as thirsty.
- [ ] Write the tuned numbers into the doc's §6.4 and here if they moved.

**Check:** http://localhost:5173/pictures.html, all 168, looked over by Rob.

### Task 4: The script and the files

**Files:** `scripts/plant/render-pictures.mjs`, `scripts/plant/picture-digest.mjs`, `public/plants/`, `src/utils/plant/pictureVersion.ts`

- [ ] `npm run pictures` starts its own Vite server, so it always draws this checkout, opens the page in headless Chromium, and reads every picture from the page. It stops, writing nothing, if the count is not 168 or a picture touches its edge. Then it writes the files and the fingerprint.
- [ ] Run it twice: `git status` shows no change after the second run. Check the folder's size.

The pictures are committed once, after tuning, so the history does not carry every try.

### Task 5: The tile

**Files:** `src/components/home/PlantPicture.tsx`, `PlantTile.tsx`, `SimpleView.tsx`, `HomeSkeleton.tsx`

- [ ] `PlantPicture({ plant })`: a fixed 90 by 105 box above the name, inside the tile's link, `alt=""`. The image is keyed by its address inside `AnimatePresence` with `FADE`, stacked, so a change crossfades. An image that fails is taken away; the box stays. The failure is remembered for that address only, so the next state's picture still shows.
- [ ] The tile's top padding drops from 32px to 12px: the picture sits left of the ⋮ button, not under it. Tile, dashed tile and skeleton all reach 236px.

**Check, in Chrome:** Home's tiles; water a thirsty plant and watch the fade; a blocked picture; the skeleton; the dashed tile. Rob signs off here.

### Task 6: Tests

- [ ] `tests/scene/plant/posture.test.ts`: each nature's droop is its multiplier times the base; dramatic and struggling is 1; prickly and thirsty 0.17; thriving 0 for all; dry leaves and shoot the same for all natures but stoic's one at thirsty. Tuned numbers replace these if they moved.
- [ ] `tests/scene/plant/shapes.test.ts`: all eight shapes build in all 21 postures; a redraw frees the old leaves; `dispose` frees the rest.
- [ ] `tests/scene/colours.test.ts`: every colour equals its token, the drifted one is named, and every `--scene-*` in the stylesheet has a colour.
- [ ] `tests/scene/materials.test.ts` and `light.test.ts`: two sets share nothing and `dispose` frees one; the light's strengths.
- [ ] `tests/utils/plant/pictures.test.ts`: 168 names, all different; natures share a picture only when thriving; no species gives leafy and chill; a file for each name, the missing one named, none left over; no two files identical; the fingerprint matches.
- [ ] `tests/components/home/PlantPicture.test.tsx`, `PlantTile.test.tsx`: right picture; a failed one goes and the box stays; after a failure, a change of state shows the new picture; two quick changes end on the last; the link's name is unchanged.
- [ ] `tests/types/species.test.ts`: no `shape`, and a ninth value, fail; an unsaved search result passes.
- [ ] `tests/pages/home.spec.ts`: a tile's picture has loaded. `overflow.spec.ts` passes at all five widths.

### Task 7: Prototype, docs, gate, PR

- [ ] Replace the prototype's 40 pictures with the app's own chill files (chill is what a plant with no species gets), publish, and show Rob before and after.
- [ ] `CLAUDE.md`: Stack, "Client directory layout" (`scene/` and why), "Colour contrast" (the scene's colour file), "Tests" (no graphics card, no picture comparisons), "Enforced by tooling" (the wall; the Knip entry; colour drift). `README.md`: seventeen GritQL plugins, the stack, the shipped list. `/sync-tech-design-doc` on the house doc and the shell doc (§6.9, §6.11). `carried-forward.md` if anything moves.
- [ ] The wall's proof in the PR: a throwaway file for each kind of import fails `npm run lint`. After `npm run build`, nothing in `dist/` holds three.js or the picture page.
- [ ] Gate: tests and typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices`, `/browser-check`, reuse check, docs, `./scripts/lint.sh` last, commits, `/code-review high`, then the PR with before and after of the tiles and the skeleton. No merge without Rob's word.

**Commits,** each passing typecheck and lint by itself: this plan; the species `shape`; three.js with the scene, its wall and the picture page; the script, the pictures, `pictureUrl` and the tile that uses it; docs.

## Risks

- **Tuning takes longer than the code.** That is the work here, so it comes before the script, the tile and any test.
- **A wider frame makes small plants smaller.** Trailing, strappy and cactus already use little of the picture. If they look lost at 90px they get taller models, not a frame of their own, which would hide a droop.
- **A new Chromium may draw a few pixels differently.** A Playwright upgrade can then change every file on the next run. The run is by hand and the change shows in the pull request.
- **Models and pictures can drift** if someone changes a model and does not run the script. No test sees it, by the doc's choice of no picture comparisons. `CLAUDE.md` says to run it.
