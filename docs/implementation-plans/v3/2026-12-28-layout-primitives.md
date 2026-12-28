# Layout Primitives: Implementation Plan

> **For agentic workers:** built automatically to the PR (doc-free cleanup ticket, approved by Rob), task by task, with superpowers:executing-plans. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** The section cards, stat grids and list rows the app repeats become primitives, and the `!` overrides that work around `Heading`, `Card.Body` and `FileTabs.Panel` are gone and can't come back. Nothing on screen changes.

**Architecture:** Two primitives gain the option their callers were forcing (`Heading variant="section"`, `Card.Body scroll={false}`, `FileTabs.Panel bare`). Three shapes move up to `components/ui/` (`SectionCard` from `home/SideCard`, `StatGrid`, `ListRow` from `me/SettingRow` and CareView's `PanelRow`), and the species name block gets one home in `plants/SpeciesName`. A GritQL rule fails on the removed overrides.

**Tech Stack:** React 19 with the Compiler, Tailwind v4, Biome 2 GritQL plugins, Vitest, Playwright. No server change.

**Ticket:** [TICKET-145](../../tickets/v3/TICKET-145.html). **Spec:** none (a cleanup ticket); CLAUDE.md "Components", "Cards", "Reuse existing primitives", "Enforced by tooling". **Design:** no visual change, so the private prototype is not touched.

**Branch:** `ticket-145-layout-primitives`, off `main`. Standalone, not part of the house stack. **Gate:** standard.

## What the ticket left to this plan

| Question | Decision | Why |
|---|---|---|
| Card.Body: a prop or a new default | A prop, `scroll={false}`: `flex-none overflow-hidden` in place of `flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain`. The default stays | Page cards are not the only `Card.Body` callers: dialogs, drawers and `DialogCard` rely on the scrolling default |
| Dialogs only had `!flex-none` and kept the clipping | `scroll={false}` keeps the clipping, so the dialogs keep theirs; the page cards' `!overflow-visible` mattered nowhere (see Changed during the build) | A `flex-none` body never shrinks, so its `overflow-y-auto` never scrolls; the only thing left is clipping, which only matters when a child's shadow reaches the body's edge (EditProfileDialog's Medallion) |
| SectionCard's two densities | `size="sm"` (`p-4 gap-2.5`, Home's side cards) and `size="md"` (`p-5 gap-3`, the plant page's care panels and a species' community stats, the default) | Two callers each; the padding was the one real difference |
| SectionCard's meta | A `meta` ReactNode the card places beside the heading. Home passes `<Card.Meta>`; CareView passes its lower-case hint | The two metas look different on purpose; one slot, the caller owns the look |
| SectionCard's body | Children, placed straight in the card as SideCard did | Home's side cards pass several children that space by the card's gap |
| ListRow's divider colour | Kept per size: `sm` (Me's settings) `paper-edge`, `md` (plant care panels) `mint` | One colour would change one screen, so the ticket's fallback applies |
| ListRow's icon disc | `IconDisc`, which gains an `lg` size (40px, `text-base`) for the care rows | The care rows' hand-rolled disc is IconDisc at 40px with a paper-deep tint |
| ListRow's trailing control | A `trailing` prop | A single slot paired with the row (CLAUDE.md slot table) |
| GritQL rule name | `no-primitive-overrides` | Names the job; the out-of-scope overrides are on other components or other classes, so it passes them |

## Global Constraints

- No visual change at 1024 and 1920px on Home, the plant page, a species, Me, the Journal, onboarding step 6 and the four dialogs.
- `ui/` imports nothing from `types/`, `hooks/` or domain folders (Biome override).
- No hand-written memo; every touched file still compiles (`check/react-compiler.mjs`).
- Delete what is replaced: `home/SideCard.tsx`, `me/SettingRow.tsx`, their tests, CareView's `PanelHeader` and `PanelRow` (Knip).
- Tests mirror `src/` under `tests/`.

## File Structure

**Create, in `client/`:**

| File | Job |
|---|---|
| `src/components/ui/SectionCard.tsx` | Paper-warm card: section heading, optional meta, children |
| `src/components/ui/StatGrid.tsx` | `<dl>` grid of label and value tiles, 3 or 4 columns |
| `src/components/ui/ListRow.tsx` | Icon disc, title, a line under it and a trailing slot; `sm` and `md` |
| `src/components/plants/SpeciesName.tsx` | Common name over the italic scientific name, truncating |
| `biome-plugins/no-primitive-overrides.grit` | Fails on the removed overrides outside `components/ui/` |
| `tests/components/ui/{Heading,SectionCard,StatGrid,ListRow}.test.tsx`, `tests/components/plants/SpeciesName.test.tsx` | Their tests |

**Modify:** `ui/Heading.tsx`, `ui/Card.tsx`, `ui/FileTabs.tsx`, `ui/IconDisc.tsx`, `ui/ConfirmDialog.tsx`; `home/Milestones.tsx`, `home/NextFewDays.tsx`; `me/NotificationsCard.tsx`, `me/LocationCard.tsx`, `me/ChangePasswordDialog.tsx`, `me/EditProfileDialog.tsx`; `plants/CareView.tsx`, `plants/SpeciesView.tsx`, `plants/StepDetails.tsx`, `plants/SpeciesPicker.tsx`; `encyclopedia/CommunityStats.tsx`, `encyclopedia/SpaceGroups.tsx`; `Journal.tsx`; `onboarding/Step6Journal.tsx`, `onboarding/plants/PlantFormDialog.tsx`; `biome.json`; the tests of each; `CLAUDE.md`; `README.md`.

**Delete:** `src/components/home/SideCard.tsx`, `src/components/me/SettingRow.tsx`, `tests/components/home/SideCard.test.tsx`.

**Reused:** `Card` and `Card.Meta` (`ui/Card.tsx:25`, `:85`); `IconDisc` (`ui/IconDisc.tsx:20`); `Heading`'s variant map (`ui/Heading.tsx:6`); the GritQL `$filename` exemption of `biome-plugins/action-icon.grit:4`.

---

### Task 1: The two missing options

**Files:** `ui/Heading.tsx`, `ui/Card.tsx`, `ui/FileTabs.tsx`, `ui/IconDisc.tsx`.

- [x] `Heading` `section` variant: `panel` at `text-[18px]`; its preheading maps to `card`.
- [x] `Card.Body` `scroll` prop, default `true`; `false` sizes the body to its content and never clips.
- [x] `FileTabs.Panel` `bare` prop drops the padding and shadow.
- [x] `IconDisc` `lg` size (40px, `text-base`).
- [x] Check: typecheck passes.

### Task 2: The shared shapes

**Files:** create `ui/SectionCard.tsx`, `ui/StatGrid.tsx`, `ui/ListRow.tsx`, `plants/SpeciesName.tsx`.

- [x] `SectionCard({ title, meta, size, children })`, the header from `home/SideCard.tsx:10` with `flex-wrap` (CareView's).
- [x] `StatGrid({ stats, columns })`, the tiles from `plants/SpeciesView.tsx:56`.
- [x] `ListRow({ icon, tint, title, description, descriptionId, trailing, size })`, `sm` from `me/SettingRow.tsx:22`, `md` from `plants/CareView.tsx:44`.
- [x] `SpeciesName({ species })`, from `plants/StepDetails.tsx:103`.
- [x] Check: typecheck passes.

### Task 3: Call sites

- [x] Home: `Milestones`, `NextFewDays` on `SectionCard size="sm"`; delete `home/SideCard.tsx` and its test.
- [x] Plant page: `CareView`'s three panels on `SectionCard` and `ListRow size="md"`; `SpeciesView` on `section`, `scroll={false}` and `StatGrid`.
- [x] Species: `CommunityStats` on `SectionCard` and `StatGrid columns={4}`; `SpaceGroups` on `section`.
- [x] Me: `NotificationsCard`, `LocationCard` on `ListRow size="sm"`; delete `me/SettingRow.tsx`.
- [x] Dialogs: the four `Card.Body`s on `scroll={false}`.
- [x] Tab panels: `Journal.tsx`, `Step6Journal.tsx` on `bare`.
- [x] Species names: `StepDetails`, `PlantFormDialog`, `SpeciesPicker` on `SpeciesName`.
- [x] Check: `grep` finds none of the removed overrides outside `ui/`; each screen in Chrome against `main` (computed styles at rest; the dialogs' heights and scrolling).

### Task 4: The lint rule

**Files:** create `biome-plugins/no-primitive-overrides.grit`; modify `biome.json`.

- [x] Match a `Heading`, `Card.Body` or `FileTabs.Panel` opening tag whose attributes carry `!text-[18px]`, `!flex-none`, `!overflow-visible`, `!shadow-none` or `!p-0` on the element it belongs to; skip `src/components/ui/`.
- [x] Check: a temporary `tests/lint-probe.test.tsx` with each override fails lint, and with the out-of-scope overrides of the ticket's Notes (`!text-[13px]` on a Heading, `!max-w-2xl` on a Dialog, `!w-20` on a Medallion, `!px-3.5` on an Action) passes; then delete it. `npm run lint` passes on the app.

### Task 5: Tests at sign-off

- [x] New tests for each primitive's prop (Heading `section`, Card.Body `scroll`, FileTabs.Panel `bare`, IconDisc `lg`, SectionCard, StatGrid, ListRow, SpeciesName).
- [x] Call-site tests still pass: Milestones, NextFewDays, CareView, CommunityStats, SpaceGroups, NotificationsCard, LocationCard, the four dialogs, Step6Journal, PlantFormDialog, SpeciesPicker.
- [x] Playwright: `overflow`, `plant`, `encyclopedia`, `journal`, `home`.

### Task 6: Docs and enforcement

- [x] CLAUDE.md: the "Cards" table names `SectionCard`; "Card slots" names `scroll={false}`; a "Enforced by tooling" row for `no-primitive-overrides`.
- [x] README: GritQL plugin count.
- [x] `grep docs/` for `SideCard` and `SettingRow` (only the ticket names them today).

## Risks

- **Overflow change in the dialogs.** If a child's shadow showed past the body's edge, a dialog would look different; Task 3's check decides, and the fallback is in the decisions table.
- **Header wrap on Home.** SideCard's header gains `flex-wrap`; at 1024px the side column is narrow, so "Next few days" with its meta is checked for a wrap it didn't have.
- **GritQL regex reach.** A regex on the opening tag could catch a class inside a nested expression; the probe file covers a Heading inside a ternary.

## Changed during the build

- **`scroll={false}` clips.** The plan had it `overflow-visible`. In Chrome, EditProfileDialog's Medallion shadow is cut at the body's edge on `main`; a visible overflow would have drawn it out, a visual change. The page cards' `!overflow-visible` changed nothing measurable: CareView and CommunityStats no longer use `Card.Body` (their rows sit straight in `SectionCard`), and SpeciesView's body has nothing that reaches its edge.
- **The care panels' meta is a local `PanelHint`** in `CareView.tsx`, passed to `SectionCard`'s `meta`; Home passes `Card.Meta`. The two looks differ on purpose.
- **`SpeciesName` takes a species, never null.** `StepDetails` and `PlantFormDialog` render it only when there is one, which leaves the same empty space the old empty block did.
- **Checked:** computed styles and boxes of every text and decorated element, before (`main`) and after, at 1024 and 1920px, on Home, the plant page (Care and Species tabs), a species, Me, the Journal, onboarding step 6, the species picker and the four dialogs. The only differences: `shadow-none` resolving as transparent layers where `bare` now gives `none`, the community-stats heading's box now its text's width inside a flex header (text in the same place), the Journal's overdue pulse mid-loop, and clock times.
