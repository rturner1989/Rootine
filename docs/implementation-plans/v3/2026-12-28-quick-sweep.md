# Quick Sweep Implementation Plan

> **For agentic workers:** built by one helper, task by task, with superpowers:executing-plans. Each task is a line or two in one file. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Six small places that hand-roll what a primitive or helper already does go back to it, and one variant nothing uses goes, with no change anyone can see.

**Architecture:** Each site swaps its hand-written markup or logic for the existing primitive (`Spinner`, `Card`, `pluralize`, `useFocusTrap`). The one new piece is a `skip-link` `@utility` holding the show-on-keyboard-focus behaviour two skip links share; colours, position and any fade stay at each call site.

**Tech Stack:** React 19, Tailwind v4, Vitest, Playwright. No server change, no new dependency.

**Ticket:** [TICKET-144](../../tickets/v3/TICKET-144.html). **Spec:** none; the rules are in `CLAUDE.md`, "Reuse existing primitives before building new ones" and "Components". **Design:** none; no visual change, so the private prototype needs no update.

**Branch:** `ticket-144-quick-sweep`, off `main`. Standalone, not part of the house stack.

## Global Constraints

- Every touched screen looks and behaves as before; checked in Chrome against `main` by computed style at rest and, for the skip link and splash, on focus.
- The house's skip link (`components/House.tsx`) exists only on the house stack (TICKET-134). This branch builds the utility and moves the app's skip link onto it; the house's link adopts it once TICKET-134 merges.
- Card `glass` stays (`ui/Drawer.tsx:31`). The notification item's 0.12em eyebrow stays (a documented exception in `CLAUDE.md`, "CSS").
- Gate tier: light, with `/code-review high` before the PR as the brief asks.

## File Structure

**Create:** this plan.

**Modify:** `client/src/components/ProtectedRoute.tsx`, `spaces/ArchivedSpaces.tsx`, `NotificationsDrawer.tsx`, `journal/StatsRail.tsx`, `onboarding/Step3Plants.tsx`, `onboarding/Step4Environment.tsx`, `AchievementSplash.tsx`, `layouts/AppLayout.tsx`, `ui/Action.tsx`, `globals.css`; their tests under `client/tests/`; `CLAUDE.md` ("Colour contrast" focus bullet, "CSS"); the moved line references in the v2 achievements, notifications and onboarding docs.

---

### Task 1: Primitives back in place

- [ ] `ProtectedRoute.tsx:20`: the hand-rolled spinner becomes `<Spinner />` (`ui/Spinner.tsx`, `md` + `leaf`: the same 32px, 3px leaf border). It gains `role="status"` and "Loading" for screen readers.
- [ ] `ArchivedSpaces.tsx:32`: the row becomes `<Card variant="paper-warm" className="mt-2 flex-row items-center gap-3 px-3 py-2">`; `paper-warm` already carries `bg-paper shadow-warm-sm rounded-md`, and `flex-row` overrides Card's column as `me/StatStrip.tsx:72` does.
- [ ] **Check:** computed size, border and colour of the spinner; background, shadow, radius, padding and direction of the row, against `main`.

### Task 2: Plurals through `pluralize`

- [ ] `NotificationsDrawer.tsx:275` → `pluralize(unreadCount, 'unread notification')`; `Step3Plants.tsx:106` → `` `${pluralize(addedPlants.length, 'plant')} added` ``; `Step4Environment.tsx:44` → `pluralize(inSpace.length, 'plant')`.
- [ ] Found by the reuse check, same shape: `journal/StatsRail.tsx:100`'s "Most active" link label → `pluralize(plant.count, 'entry', 'entries')`.
- [ ] `journal/StatsRail.tsx:78`, `home/Room.tsx:37`, `onboarding/Step7Done.tsx:28` stay: they need only the noun or a verb.
- [ ] **Check:** tests for 1 and for many at each site.

### Task 3: The splash uses `useFocusTrap`

- [ ] `AchievementSplash.tsx:38`: a ref on the dialog and `useFocusTrap(dialogRef, Boolean(next))` replace the hand-written keydown listener. The effect keeps focusing Continue when a splash shows and moving focus to `#main-content` when it goes. No Escape is added.
- [ ] **Check:** Tab and Shift+Tab stay on Continue; Continue moves focus to the main content (test and Chrome).

### Task 4: One skip-link utility

- [ ] `@utility skip-link` in `globals.css`: `opacity: 0; pointer-events: none` until `:focus-visible`. No transition in the utility, so the app's link still appears at once and the house's keeps its own `transition-opacity`.
- [ ] `AppLayout.tsx:235`: `sr-only focus:not-sr-only focus:*` becomes `skip-link fixed top-2 left-2 z-[100] px-4 py-2 bg-forest text-card rounded-md shadow-lg no-underline`, so the focused link sits and looks exactly where it did.
- [ ] **Check:** on Tab the link shows in the same place, size and colours as `main`; Enter moves focus to `#main-content`; at rest it is invisible and unclickable.

### Task 5: Drop Action's `cta-card`

- [ ] Remove the variant (`ui/Action.tsx:17`) and its focus ring (`:44`). Its only gradient, `--gradient-forest` in `globals.css`, goes with it.
- [ ] **Check:** typecheck, Knip, and `grep cta-card` finds only archived v2 plans.

### Task 6: Tests, docs, gate

- [ ] Tests: the plurals (1 and many), the splash's Tab trap and Continue focus, ProtectedRoute's loading state, ArchivedSpaces' row, the skip link. Playwright: `overflow`, `notifications`, `achievements`, `app`.
- [ ] `CLAUDE.md`: the "Colour contrast" focus bullet drops `cta-card`; "CSS" names the `skip-link` utility.
- [ ] `docs/tech-design-docs/v3/carried-forward.md`: a row for the house's skip link moving onto the utility, so the house stack picks it up.
- [ ] Gate: tests + typecheck → `/comment-audit` → `/accessibility`, `/react-best-practices` → reuse check → browser check → docs → lint last → commits → `/code-review high`.

## Risks

- **Class order:** Card's `flex-col` and the row's `flex-row` sit in one class string; Tailwind's stylesheet order decides. `StatStrip` already relies on it; checked by computed style.
- **Skip link at rest:** it moves from clipped (`sr-only`) to transparent. Screen readers still reach it, it takes no layout space (fixed), and it can't be clicked.
