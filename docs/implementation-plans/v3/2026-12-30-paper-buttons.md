# Paper Buttons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. The tasks share `Action.tsx`, so they run in order in one session. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Every action button is the same paper pill, and colour is the only thing that changes.

**Architecture:** The look lives in `Action` and `ActionIcon`, and both draw it with one CSS utility, `action-paper`. `Action` keeps five looks and gains `size`; the variants that were only a different shape go. "Switched on" is read from the ARIA state in the same utility, so `ToggleChip` and `FilterControl` stop carrying colours. A lint rule stops callers restyling the pill or drawing their own.

**Tech Stack:** React 19, Tailwind v4, Biome + GritQL, Vitest, Playwright.

**Ticket:** TICKET-149. **Spec:** the ticket's table of looks. **Design:** the private prototype, v3 page, decision log "One paper button; colour is the only change" (30 December 2026).

**Branch:** `ticket-149-paper-buttons`, on `ticket-138-shut-house`. Built automatically (Rob, 30 December): reviewed at the PR.

## Global Constraints

- 36px high, 13px text, 16px sides; or 28px, 12px, 14px. Fully round. Weight 800.
- Paper is `--color-paper` with an inset 1px `--color-paper-edge`; hover makes the edge transparent and adds `--shadow-warm-sm`. The inset layer comes first in both states ("Motion").
- Nothing moves on hover or press. Timings from the tokens.
- Focus is 3:1 against what it sits on.
- Colours from tokens, glyphs on the scale, `...kwargs`, comments only for a why.
- Reused, not rebuilt: `action-flat` (`globals.css:837`, renamed `action-paper`), `FOCUS_ON_DARK_FILL` (`ui/Action.tsx`), `ToggleChip`, `ActionIcon`'s sizes.

## Review Focus

- A pressed chip's keyboard focus: its edge is already emerald, so an emerald ring inside it would hardly show.
- A disabled or `aria-disabled` button must not gain a shadow on hover.
- A long label in a narrow place (sign-in, a toast, a confirm) stays on one line and inside its box.
- The house's turn buttons and a plant's tools keep their "at the limit" and "done" looks.
- A label that is a link (`to`) looks and focuses like a button.

## File Structure

**Create:** `client/biome-plugins/one-button-look.grit`

**Modify:** `ui/Action.tsx`, `ui/ActionIcon.tsx`, `ui/ToggleChip.tsx`, `ui/FilterControl.tsx`, `ui/Toast.tsx`, `globals.css`; the hand-made ones (`AchievementSplash`, `auth/body/AuthProviders`, `journal/StatsRail`, `journal/entries/Toolbar`, `journal/Photos`, `search/SearchButton`, `me/EditProfileDialog`, `plants/CareView`, `house/QuickLook`'s disc); every caller of a renamed look; `dialog-cancel.grit`, `client/biome.json`

---

### Task 1: The looks

**Interfaces:**
- Produces: `Action` `variant?: 'paper' | 'primary' | 'danger' | 'paper-danger' | 'quiet' | 'link' | 'unstyled'`, default `paper`; `size?: 'md' | 'sm'`, read by the first five. `ActionIcon` `scheme?: 'paper' | 'overlay' | 'clear' | 'floating'`, default `paper`.

- [x] `action-flat` becomes `action-paper`: solid paper, no blur; pressed, checked and current are mint with an emerald edge and take their focus as an outline outside it; no hover shadow when disabled.
- [x] `Action` and `ActionIcon` as above. Check: typecheck names every caller still on a removed look.
- [x] Rename the callers: `secondary`, `flat` → `paper`; `flat-sm` → `paper` + `size="sm"`; `flat-primary` → `primary`; `ghost-danger` → `paper-danger`, except the photo's Retry, which removes nothing and is `paper`; `neutral`, `ink` → `paper`.

### Task 2: The hand-made ones

- [x] `ToggleChip`, `FilterControl`'s trigger and Reset, the journal's Today, stats toggle and "Most active" links, the toast's action and dismiss, Continue on an achievement, the two coming-soon sign-ins, Remove photo, "Edit in <room>".
- [x] The photo grid stops shrinking on hover and takes the emerald edge, as tiles do. The quick look's tool discs are flat at rest.
- [x] Check in Chrome: every screen and dialog that has a button, by mouse and keyboard.

### Task 3: The rule

- [x] `one-button-look.grit` fails on an unstyled `Action` whose class string draws a filled pill (`rounded-full` with a `px-` and a `bg-`), and on a styled `Action` whose class string sets a height, padding, text size or colour, background, radius or shadow. Exceptions carry a `biome-ignore` with the reason.
- [x] `dialog-cancel` asks for `paper`.
- [x] Check with a temporary file: each case fails, and layout classes (`w-full`, `ml-auto`, `shrink-0`) pass.

### Task 4: Tests, gate, docs and PR

- [x] Tests: the default look and both sizes; each look's focus ring; the old names gone (typecheck); `action-paper`'s inset layer in both states; a pressed chip and an active Filters by ARIA state.
- [x] Vitest, typecheck, `/comment-audit`, `/accessibility`, `/react-best-practices`, the reuse check. Rails review: not applicable.
- [x] The whole Playwright suite, alone.
- [x] Docs: `CLAUDE.md` (v3 design, Colour contrast, Motion, Icon-only buttons, Dialogs' footer, Enforced by tooling), README's plugin count, the `carried-forward.md` row deleted, docs that name an old look.
- [x] Lint last, commits, `/code-review high`, follow-ups, PR with before and after images.
