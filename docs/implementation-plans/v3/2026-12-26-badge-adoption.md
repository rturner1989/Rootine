# Badge Adoption Implementation Plan

> **For agentic workers:** built by one helper, task by task, with superpowers:executing-plans. The tasks touch one primitive and the screens that use it, so they run in order. Steps use checkbox (`- [ ]`) syntax.

**Goal:** The small pills that label or count something render `Badge`, and the two copies of the overdue pill become one, with no visual change.

**Architecture:** `Badge` gains an `xs` size, a `coral-deep` scheme and a `tag` variant (tracked capitals on a firmer tint). The care-match pill and both overdue pills move onto it. Variants and schemes nothing uses are removed, as TICKET-142 did for `ActionIcon`.

**Tech Stack:** React 19, Tailwind v4, Vitest, Playwright.

**Ticket:** [TICKET-143](../../tickets/v3/TICKET-143.html). **Spec:** none; the ticket is the spec. **Design:** no visual change, so the private prototype needs no update.

**Branch:** `ticket-143-badges`, off `main`. Standalone, not part of the house stack.

## Global Constraints

- Every pill looks exactly as it does on `main`: same box, padding, type, colours. Checked by comparing computed styles in Chrome, not by eye.
- Solid coral keeps `on-coral` text; the new `coral-deep` scheme takes `paper` text. Both 4.5:1 or better, pinned by a test that reads the tokens from `globals.css`.
- A pill that would need an override only it uses stays hand-rolled, and the PR says why.
- No hand-written memoisation; comments carry a why or go; tests mirror `src/` under `tests/`.
- Test command, from `client/`: `npx vitest run <paths>`. Expected every time: all pass.

## Review Focus

- `xs` matches the overdue pills to the pixel: 9px text, `px-1.5 py-0.5`, `leading-none` (Task 1, Task 2).
- `tag` with `emerald` is `bg-mint text-emerald`, with `coral` is `bg-coral/15 text-coral-deep`, both uppercase and `tracking-wider`; the plain `soft` look of every scheme is unchanged, so SpeciesCard, FilterChips and the plant header keep theirs (Task 1).
- Removing `outline`, `forest` and `leaf` breaks no caller: none in `src/` uses them (Task 1).

## File Structure

**Modify:**
- `client/src/components/ui/Badge.tsx`: `xs`, `coral-deep`, `tag`; drop `outline`, `forest`, `leaf`
- `client/src/components/plants/CareView.tsx`: the care-match pill
- `client/src/components/journal/WeekAgenda.tsx`, `client/src/components/journal/calendar/MonthGrid.tsx`: the overdue pill
- `client/tests/components/ui/Badge.test.tsx`
- `CLAUDE.md` "Colour contrast": the `coral-deep` fill with `paper` text; the outline-Badge mention goes

**Left hand-rolled:** the "N NEW" count (`NotificationsDrawer.tsx:107`). It is `py-px`, `tracking-[0.06em]` and inherits its line height, where `xs` is `py-0.5` and `leading-none`; matching it would take three overriding classes only it uses, which the ticket says not to force.

---

### Task 1: Badge learns xs, coral-deep and tag

**Files:**
- Modify: `client/src/components/ui/Badge.tsx`
- Test: `client/tests/components/ui/Badge.test.tsx`

**Interfaces:**
- Produces: `size="xs"`, `scheme="coral-deep"`, `variant="tag"`. Removed: `variant="outline"`, `scheme="forest"`, `scheme="leaf"`.

- [ ] Add `xs` to `SIZES`: `text-[9px] px-1.5 py-0.5 gap-1 font-extrabold leading-none`. It is for text alone; its icon and clear entries keep the recipe's shape.
- [ ] Add `coral-deep` to `SCHEMES`: solid is `bg-coral-deep text-paper`; soft matches coral's.
- [ ] Add the `tag` variant: `uppercase tracking-wider` on the scheme's `tagBg` / `tagText`, falling back to its soft colours. `emerald` sets `bg-mint` / `text-emerald`, `coral` sets `bg-coral/15` / `text-coral-deep`.
- [ ] Remove `outline` (and `outlineBorder`), `forest` and `leaf`; grep `src/` first to confirm no caller.
- [ ] Tests: xs classes; coral-deep solid; tag with emerald and with coral; soft unchanged for both; the 4.5:1 check for every solid scheme but `glass` (translucent, its backdrop decides), reading hex values from `globals.css`. Replace the leaf, forest and outline tests.

---

### Task 2: The pills render Badge

**Files:**
- Modify: `CareView.tsx`, `WeekAgenda.tsx`, `MonthGrid.tsx`
- Test: `tests/components/plants/CareView.test.tsx`, `tests/components/journal/WeekAgenda.test.tsx`, `tests/components/journal/calendar/MonthGrid.test.tsx` (existing; they find the pills by text and must still pass)

- [ ] Care-match: `<Badge scheme={matched ? 'emerald' : 'coral'} variant="tag" className="shrink-0">`.
- [ ] Overdue, both views: `<Badge scheme="coral-deep" variant="solid" size="xs">`, with `ml-auto` (week) and `shrink-0` (month) left at the call site as placement.
- [ ] Every parent is a flex row, so `inline-flex` against the old inline `span` makes no difference to the box. Check: computed width, height, padding, font, colours and line height match `main` in Chrome, per pill.
- [ ] Run the three component tests and the Badge test.

---

### Task 3: Gate

- [ ] `npx vitest run`, `npm run typecheck`; Playwright `overflow`, journal, notifications and plant specs.
- [ ] `/comment-audit`, `/accessibility`, `/react-best-practices` on the changed files; reuse check.
- [ ] Browser check at 1024 and 1920px against `main`: the care-match pill (matched and off), the week and month overdue pills, "N NEW" (untouched).
- [ ] `CLAUDE.md` "Colour contrast" row; grep `docs/` for `outline` Badge mentions.
- [ ] Lint last; commit per change; `/code-review` on the branch range; PR with before/after screenshots showing no change.

**Docs that go stale:** `CLAUDE.md` "Colour contrast" (the outline-Badge mention and the new fill). The README counts are unchanged: no GritQL rule or cop is added.

**Risks:** Tailwind resolves two classes for one property by stylesheet order, so a call site must never pass a colour or padding through `className`; only placement (`ml-auto`, `shrink-0`) goes there.
