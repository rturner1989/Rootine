# Layout Checks Implementation Plan

> **For agentic workers:** built inline, task by task, with superpowers:executing-plans: every task shares one helper file. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A layout that breaks at some desktop width fails the build, and the browser check shows a changed screen at every width at once.

**Architecture:** The page measures itself. One helper runs in the browser, asks three questions (too wide, overlapping, cut off) and returns what it found by name. The spec signs up once per test and resizes the window between checks rather than reloading, which is what keeps five widths affordable. Long names are fixed in `Heading` and `Preheading`, not page by page.

**Tech Stack:** Playwright, React 19, Tailwind v4. No server change, no new dependency.

**Ticket:** [TICKET-130](../../tickets/v3/TICKET-130.html). **Spec:** none; the rules are in `CLAUDE.md`, "Desktop-only". **Design:** none.

**Branch:** `ticket-130-layout-checks`, off `ticket-129-garden-rows`.

## Tried before writing this

- **False alarms:** a rough overlap and cut-off check ran on Home, a plant, Journal, Find a plant and Me at all five widths, with short and with 60-letter names. It raised none.
- **The plant page's heading** really does run off the page with a 60-letter name, at every width. Home's greeting line did not break at 60 letters; Task 2 finds the length where it does.
- **Frames work:** Home signed in, at five widths in one Chrome tab, each frame at its own layout. A frame's border must be an `outline`: a real border takes 2px and tips 1024 into the "bigger screens" notice.
- **Time:** all 50 checks took 30 seconds, including signing up.

## Global Constraints

- Widths: 1024, 1200, 1440, 1920, 2560, at 900px tall. Short window: 1024 × 600.
- No `sm:` / `md:` / `lg:` in any fix. Never resize Rob's Chrome window.
- Specs import `test` from `tests/helpers/test.ts`; nothing reaches an outside service.
- The browser tests take at most about a minute longer than today (67 tests, 1.6 minutes locally).
- Commits come after the full gate, one per logical change.
- Reused, not rebuilt: `registerUser`, `completeOnboarding`, `addPlantAndOpen`, `openFromMenu`, `runRails`, and the width check already in `overflow.spec.ts`.

## Review Focus

- A dialog whose content scrolls: fields hidden below the fold are not "under" its buttons (Task 1).
- A plant tile's shortened name is meant to be cut off; a heading is not (Task 1).
- A control inside another, such as the clear button in a search field, is not an overlap to report unless they are separate controls that collide (Task 1).
- A 60-letter name in a dialog's title and in the main menu's neighbours (Task 3).
- A dialog taller than a 600px window: its buttons can still be reached (Task 3).

## File Structure

**Create:** `client/tests/helpers/layout.ts`: the page measuring itself.

**Modify:** `client/tests/pages/overflow.spec.ts`, `client/src/components/ui/Heading.tsx`, `ui/Preheading.tsx`, `ui/PageHeader.tsx`, their tests, `CLAUDE.md`. Outside the repo: `~/.claude/skills/browser-check/SKILL.md`.

---

### Task 1: The page measures itself

**Files:** create `tests/helpers/layout.ts`; modify `tests/pages/overflow.spec.ts`.

**Interfaces:**
- Produces: `WIDTHS: number[]`; `expectSoundLayout(page: Page, where: string): Promise<void>`, which checks the page as it stands; `atEveryWidth(page: Page, check: (width: number) => Promise<void>): Promise<void>`.

- [ ] Move the width check out of `overflow.spec.ts` unchanged.
- [ ] Add **overlapping**: every pair of visible controls (links, buttons, fields, switches, menu items) in the topmost dialog or menu, else the page. Skip a pair where one contains the other. Trim each box to the scrolling areas around it first, so content scrolled out of sight has no box. More than 1px of shared area both ways fails, naming both.
- [ ] Add **cut off**: an element holding text, whose own overflow is hidden, with more text than room. `text-overflow: ellipsis` and line clamps pass, as does `sr-only` text.
- [ ] Failure messages give the width, the screen, and each control's name.
- [ ] Prove each question by breaking something on purpose (backup copied to the scratchpad, copied back after): a button moved over another; a heading cut short; TICKET-128's header fix undone.

### Task 2: Names that never break

**Files:** modify `Heading.tsx`, `Preheading.tsx`, `PageHeader.tsx`; tests in `tests/components/ui/`.

- [ ] Reproduce first: the plant page's heading, Home's greeting line and onboarding's last step, each with a longer and longer name until it breaks. Record what broke at what length in the PR.
- [ ] Put `[overflow-wrap:anywhere]` in `Heading` and `Preheading`, and take the copies out of `PageHeader` and `home/Room` headings.
- [ ] Check every `Heading` in the app still looks the same with an ordinary name. It only acts on a word too long for its line.

**Tests:** the long-name spec covers the three places at 1024px and fails without the change.

### Task 3: Every screen, at every width

**Files:** modify `tests/pages/overflow.spec.ts`.

- [ ] **Pages:** the six pages at five widths, once with ordinary data and once with twelve rooms, many plants and 60-letter names. Load each page once and resize.
- [ ] **On top:** main menu, search, notifications, add a plant, add a space, edit a space and delete a space, at 1024 and 2560.
- [ ] **Short window:** the same dialogs at 1024 × 600, each one's main button scrolled to and inside the window.
- [ ] Fold the two existing long-name tests into these, keeping what they assert.
- [ ] Time the whole browser suite before and after. Over a minute more: check pages with ordinary data at 1024, 1200 and 2560 only, and say so in the PR.

**Anything it finds:** fix it here if it is a few classes. Otherwise list it in the PR, and leave that one check out with the reason beside it.

### Task 4: Looking at every width

**Files:** modify `~/.claude/skills/browser-check/SKILL.md` (not in this repo or its PR).

- [ ] Add a step for UI changes: in one tab, fill the page with frames of the same address, one per width the project supports, scaled down to fit, edged with an `outline`. Screenshot, then zoom in on anything odd. Never resize the window.
- [ ] Say what to look for that a test can't judge: big empty gaps, lines too long to read, things that look lost on a wide screen.
- [ ] Say when it can't work: a site that refuses to be framed. Then ask, don't resize.
- [ ] Widths come from the project's `CLAUDE.md`; add ours to "Browser checks".

### Task 5: Docs and the gate

- [ ] `CLAUDE.md`: "Desktop-only" names the five widths and says a new page or dialog joins `overflow.spec.ts`; "Adding a page" gains that step; "Enforced by tooling" gains a row.
- [ ] Full gate, `/code-review high`, PR on `ticket-129-garden-rows` (or `main` once that has merged).

## Risks

- **A flaky test.** Boxes measured mid-animation can overlap. The helper waits until skeletons have gone, animations have finished (apart from endless ones) and nothing has moved for a few frames.
- **Slow CI.** CI runs one browser at a time, so a minute here is more there. Task 3 measures it.

## Decision for Rob

- **The `/browser-check` change is global:** it adds the step to every project's browser check, not only this one.
