# Buttons and Links Implementation Plan

> **For agentic workers:** built by one helper, task by task, with superpowers:executing-plans. The tasks share `Action.tsx` and `ActionIcon.tsx`, so they run in order. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Every icon button, text link and filter chip comes from one primitive, so a change to how they look or focus lands everywhere at once, and nothing a person sees changes.

**Architecture:** Extend the two primitives that already exist instead of adding parallel ones. `ActionIcon` learns a badge slot, a tooltip separate from its name, an `lg` size, a glyph-size override and two schemes. `Action` learns `variant="link"` (colour by `scheme`, line by `underline`) and a `darkFill` prop for the paper-behind-a-band focus ring. One new primitive, `ui/ToggleChip`, replaces the chip constants copied between two filter fields. The `action-icon` GritQL rule stops depending on the class string.

**Tech Stack:** React 19, Tailwind v4, Biome + GritQL, Vitest, Playwright.

**Ticket:** TICKET-142 (on the docs PR with TICKET-143 to 145). **Spec:** none: a primitives clean-up from the 26 December audit, with no tech design doc. **Design:** no visual change, so the private prototype is not touched.

**Branch:** `ticket-142-buttons-and-links`, off `main`. Standalone, not part of the house stack.

## Global Constraints

- No visual change. A site moves onto a primitive only if the primitive can reproduce its look exactly with an option other sites could use. Otherwise it stays hand-rolled and the PR says why.
- Proof is by computed style, not by eye: a probe reads each converted control's resting styles and the declarations its `:hover`, `:focus-visible` and `:disabled` rules resolve to, on `main` and on the branch, and the two must match.
- Tailwind v4 orders utilities in the stylesheet, not by class order. Two utilities on one property resolve by that order: `relative` beats `absolute`, `text-ink-soft` beats `text-ink`, `hover:bg-paper` beats `hover:bg-coral/80`, `underline` beats `no-underline`. Every look below accounts for it.
- Colours from tokens; glyphs on the `w-2.5 / 3 / 4 / 5` scale; no hand-written memoisation; comments only for a why, never inside a construct; `...kwargs`.
- In each task the code comes first and is checked in Chrome; tests are written at sign-off. Commits come after the full gate, one per logical change.
- Test command, inside the lane's client container: `npx vitest run <paths>`. Expected every time: all pass.
- Reused, not rebuilt: `Action`'s focus vocabulary (`FOCUS_ON_DARK`, `ui/Action.tsx:39` on main), `ActionIcon`'s `DistributiveOmit` props (`ui/ActionIcon.tsx:31`), `Tooltip` (`ui/Tooltip.tsx`), `PlantThumb` (`journal/filter/PlantThumb.tsx`).

## Review Focus

- The bell's tooltip says "Notifications" while its name says "Notifications (N unread)"; a tile's says "Remove" for "Remove Kitchen" (Task 1).
- The viewer's arrows keep their place although `ActionIcon` is `relative` (Task 1).
- A pressed chip's focus ring is paper behind an emerald band with no `!important` (Tasks 2 and 3).
- The pet-safe chip still announces as a switch, not a pressed button (Task 3).

## File Structure

**Create:**
- `client/src/components/ui/ToggleChip.tsx`
- `client/tests/components/ui/ToggleChip.test.tsx`, `client/tests/components/form/Tile.test.tsx`

**Modify:**
- `ui/ActionIcon.tsx`, `ui/Action.tsx`: the extensions
- `notifications/NotificationsTrigger.tsx`, `form/Tile.tsx`, `journal/PhotoLightbox.tsx`: onto `ActionIcon`
- `auth/body/AuthSwitch.tsx`, `pages/auth/Login.tsx`, `journal/Entry.tsx`, `plants/EditPlantDialog.tsx`, `auth/AuthBody.tsx` (two), `NotificationsDrawer.tsx`, `ui/DialogCard.tsx`, `ui/FilterChips.tsx`: onto `variant="link"`
- `journal/filter/Fields.tsx`, `encyclopedia/filter/Fields.tsx`: onto `ToggleChip`
- `client/biome-plugins/action-icon.grit`; `home/Milestones.tsx` and `form/SearchInput.tsx` (their `biome-ignore`)
- Tests: `ui/Action.test.tsx`, `ui/ActionIcon.test.tsx`, `notifications/NotificationsTrigger.test.tsx`
- Docs: `CLAUDE.md` (Icon-only buttons, Colour contrast, Enforced by tooling), two v2 tech docs' moved line references

---

### Task 1: ActionIcon takes the bell, the tile and the viewer

**Files:**
- Modify: `ui/ActionIcon.tsx`, `notifications/NotificationsTrigger.tsx`, `form/Tile.tsx`, `journal/PhotoLightbox.tsx`
- Test: `ui/ActionIcon.test.tsx`, `notifications/NotificationsTrigger.test.tsx`, `form/Tile.test.tsx`

**Interfaces:**
- Produces: `badge?: ReactNode`; `tooltip?: boolean | string`; `size` gains `lg` (40px, 16px glyph); `glyph?: ActionIconSize`; schemes `clear` (`hover:bg-ink/10`, no rest fill) and `floating` (`bg-paper/90 text-ink ring-1 ring-ink/10 shadow-warm-sm hover:bg-paper`).

- [ ] Each scheme names its own glyph colour, so `floating` can be `text-ink` (it would lose to a shared `text-ink-soft`). `overlay` keeps rendering as today: its dead `text-ink` goes, its effective `text-ink-soft` stays. Remove the unused `warning`, `danger`, `ghost` and `ghost-danger` (no caller; adding one back is a line).
- [ ] Bell: `paper`, `md`, the unread count as `badge`, `tooltip` the short string. Check: the bell's resting and hover styles match main; the tooltip and badge show.
- [ ] Tile: `clear`, `sm` with `glyph="xs"`, `tooltip="Remove"`, `shrink-0 mr-1.5`. Check: onboarding step 2, a custom space's remove button, by mouse and keyboard.
- [ ] Viewer: all four `floating` with `tooltip={false}`; close and delete `md`, the arrows `lg` inside positioned wrappers that carry the `absolute` and the translate. The delete's `hover:bg-coral/80` was never visible (it lost to `hover:bg-paper`), so delete hovers like the rest, as on main. Check: rects equal main's; close takes focus on open; arrows, Escape and delete's confirm work.
- [ ] Tests below, then run the three files.

**Tests:** `lg`, `glyph`, a string tooltip apart from the name, the badge inside the button, `clear` with no rest fill, `floating` in ink; the bell shows "9+" with the short tooltip; a tile's remove is named for the tile, stops the tile's own click, and is absent without `onRemove`.

---

### Task 2: Action's link variant and dark-fill ring

**Files:**
- Modify: `ui/Action.tsx` and the nine link sites
- Test: `ui/Action.test.tsx`

**Interfaces:**
- Produces: `variant="link"`; `scheme?: 'emerald' | 'coral' | 'inherit' | 'muted'` and `underline?: 'hover' | 'always' | 'dotted'`, read only by `link`; `darkFill?: 'emerald' | 'coral-deep' | 'forest'`, which replaces the light ring with `FOCUS_ON_DARK` and the matching offset.

- [ ] `compose` takes an options object; `FOCUS_BY_VARIANT` reuses the new `FOCUS_ON_DARK_FILL` map. Link keeps the element reset (`cursor-pointer` on buttons; `underline` already beats `no-underline`) and, like `unstyled`, skips the disabled dim.
- [ ] Size and weight stay at the call site, since the nine sites use four sizes and two weights. Check each in Chrome against main: login (Forgot password, Sign up, Terms, Privacy), the drawer's Mark all as read and View all, a rain entry's undo, the edit dialog's Delete plant, the active filters' Clear all.
- [ ] Tests below, then run the file.

**Tests:** default emerald with hover underline and the emerald ring; `muted` + `dotted`; `inherit` + `always`; no disabled dim; `darkFill` swaps the ring and never reaches the DOM.

---

### Task 3: ToggleChip

**Files:**
- Create: `ui/ToggleChip.tsx`; Modify: both `filter/Fields.tsx`
- Test: `ui/ToggleChip.test.tsx`

**Interfaces:**
- Produces: `ToggleChip({ pressed, onClick, icon?, avatar?, role?: 'switch', children })`.

- [ ] Chip padding today depends on what leads it: a plant's round picture sits at `pl-1 gap-1.5`, an emoji at `px-2.5 gap-1`, plain text at `px-2.5`. `avatar` and `icon` choose it, so no caller passes padding (class order can't override a utility).
- [ ] `role="switch"` swaps `aria-pressed` for `aria-checked`, keeping the pet-safe chip a switch.
- [ ] Pressed passes `darkFill="emerald"`. Check: Journal and Find a plant filters by keyboard; a pressed chip's ring.

**Tests:** `aria-pressed` follows `pressed`; click and Space toggle; the dark ring only when pressed; an emoji icon stays out of the name; the avatar's inset; the switch role.

---

### Task 4: The lint rule

- [ ] `action-icon.grit` drops `rounded-full` from its pattern and lets the opening tag hold a generic (`MouseEvent<HTMLButtonElement>`), so classes in a constant no longer slip past.
- [ ] Milestones' medals and `SearchInput`'s clear take a `biome-ignore` with the reason; the search clear's old reason (tooltip differs from name) is no longer true, so it names the look.
- [ ] Check with a temporary file: an icon-only unstyled Action with a constant class, and one with a typed handler and a Tooltip, both fail; one with a glyph and text passes. Delete the file.

---

### Task 5: Gate, docs and PR

- [ ] Vitest and typecheck; `/comment-audit`, `/accessibility`, `/react-best-practices`; the reuse check by name. Rails review: not applicable.
- [ ] Playwright: `overflow`, `journal`, `encyclopedia`, `notifications`, `plant`, `app`, alone.
- [ ] Browser check in Chrome with throwaway accounts, and the main/branch style probe for every converted control.
- [ ] Docs: `CLAUDE.md` Icon-only buttons (schemes, sizes, tooltip and badge, link variant, ToggleChip, the two hand-rolled exceptions), Colour contrast (`darkFill`), the `action-icon` tooling row. README's plugin count stays sixteen. Moved line references in the v2 notifications and journal docs.
- [ ] Lint last, commits, `/code-review high`, PR with stitched before/after images.

## Self-Review

- **Ticket coverage:** every requirement maps to a task; the "left as they are" list (Today pill, rail toggle, calendar cells) is untouched and named in the PR.
- **Decisions the ticket left open:** unused ActionIcon schemes removed; the pet-safe chip keeps its switch role through `role="switch"`.

## Changes of route while building

- **The viewer's delete never turned coral on hover.** On main its `hover:bg-coral/80` loses to `hover:bg-paper` in the stylesheet. The ticket asked for "a coral hover for delete"; to keep the screen unchanged, delete uses `floating` like the others, and the PR asks Rob whether coral was meant.
- **The photo viewer is not in `overflow.spec.ts`,** although the ticket's criterion names it. Adding it needs the layout helper to ignore the viewer's full-screen backdrop button and to measure arrows that sit outside the dialog on purpose, so it is left as a follow-up. Measured against the window, a photo wider than the viewer at 1024px puts the arrows partly off-screen, as on main.
