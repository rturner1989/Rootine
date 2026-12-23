# Code Checks Implementation Plan

> **For agentic workers:** built inline, task by task, with superpowers:executing-plans: every task ends in the same lint command. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lint fails when code is unused, in the wrong folder, or hides one ternary inside another.

**Architecture:** Three existing places each gain a check: Biome's config (folder imports), the GritQL plugins (hidden ternaries) and the test-layout script (`.ts` files under `components/`). Knip is new, and runs last in `npm run lint`, twice: once over everything, for packages and files, and once over the app alone, for code only a test uses.

**Tech Stack:** Knip 6, Biome with GritQL, Node scripts. No server change. No change a person sees.

**Ticket:** [TICKET-131](../../tickets/v3/TICKET-131.html). **Spec:** none; the rules are in `CLAUDE.md`, "Client directory layout" and "Render branching". **Design:** none.

**Branch:** `ticket-131-code-checks`, off `main`.

## Tried before writing this

- **Knip, both runs, with the config in Task 1:** exactly the ticket's list and nothing else, in about three seconds. The fonts and Tailwind stop being false alarms once stylesheets are in `project`. `check-comments.d.mts` and `feedStatusSchema` need no exception either.
- **The ternary rule in Task 3:** caught four bad samples (through `??`, a call, a template, and direct), passed four good ones, and finds only `ConfirmDialog.tsx:52` in `src/` and `tests/`.
- **Folder rules:** nothing in `hooks/` or `utils/` imports a component today, and the three config files are the only `.ts` files under `components/`.

**Found in CI, not here:** `lefthook` counts as used only where its git hook is installed, which CI skips. It is the one exception in `knip.json`, and Knip's hints are off, because on a machine with the hook they say to remove it.

## Global Constraints

- Every exception sits in one list with its reason, like `ALLOWED_SKIPS` and `ALLOWED_UNTESTED` do now.
- Types are not reported: each schema's type is exported beside it (`CLAUDE.md`, "TypeScript").
- `a && b ? x : y` passes, and so does a two-way ternary inside JSX in a branch.
- The new checks add at most about ten seconds to lint.
- `heroQuotes.ts` and the personality fields stay.
- Commits come after the full gate, one per logical change.

## Review Focus

- A page is loaded only through `lazyPage`'s dynamic import: it must count as used (Task 1).
- An export used by the app through a type-only import, or only by a test helper (Task 1).
- A file in a nested folder, such as `hooks/x/y.ts`, importing a component by a longer path (Task 2).
- A ternary inside an arrow function inside a branch is its own piece of code and passes (Task 3).
- A confirm dialog opened with `initialFocus="confirm"` on a destructive action still focuses Confirm (Task 3).

## File Structure

**Create:** `client/knip.json`; `client/biome-plugins/no-hidden-ternary.grit`.

**Modify:** `client/package.json` and its lockfile, `client/biome.json`, `client/scripts/check-test-layout.mjs`, `src/components/ui/ConfirmDialog.tsx`, `src/utils/intents.ts` and its test, `CLAUDE.md`, `README.md`, `docs/tech-design-docs/v2/2026-12-17-onboarding.md`.

**Delete:** `src/personality/welcomeQuotes.ts`, `src/personality/confirmQuotes.ts`.

---

### Task 1: Unused code

**Files:** create `client/knip.json`; modify `package.json`, `utils/intents.ts`, `tests/utils/intents.test.ts`; delete the two quote files.

- [ ] Add `knip` as a dev dependency at an exact version, and this config:

```json
{
  "entry": ["src/main.tsx!", "scripts/*.mjs", "tests/**/*.{test,spec}.{ts,tsx}"],
  "project": ["src/**/*.{ts,tsx,css}!", "scripts/**/*.mjs", "tests/**/*.{ts,tsx}"],
  "ignoreExportsUsedInFile": true
}
```

- [ ] Add `lint:unused` and put it at the end of both `lint` and `lint:fix`. First run: `--include files,exports,dependencies,unlisted,unresolved`. Second run: `--production --include files,exports`, where the `!` marks what the app itself uses. `--production` alone would report build-only packages, which is why packages are left to the first run.
- [ ] Run it and see it fail on the ticket's list. Then clear the list: delete the quote files, `getIntent` and its tests; remove the four packages; add `@babel/parser` at the version already installed. Correct the old `intentConfig.js` name in the comment in `intents.ts`.
- [ ] `./scripts/npm_install.sh`, then `npm run build` and `npm run lint:unused`: both pass.

**Proof:** add an unused file, an unused export, an export only a test imports, and an unused package, one at a time. Each fails and is named.

### Task 2: Folder rules

**Files:** modify `biome.json`, `scripts/check-test-layout.mjs`.

- [ ] A `noRestrictedImports` override for `src/hooks/**` and `src/utils/**` that blocks any path into `components/`, with a message saying where the code should go. Same shape as the `components/ui/` override (`biome.json:77`).
- [ ] In the layout script, fail on a `.ts` file under `src/components/` unless it is in a new `ALLOWED_COMPONENT_CONFIG` list: the journal and encyclopedia filter configs, and `onboarding/intentConfig.ts`, each with its reason. The commit hook already runs this script, so it gets the rule too.

**Proof:** a component import in a hook, in a util, and in a nested folder each fail. A new `.ts` file under `components/` fails.

### Task 3: Hidden ternaries

**Files:** create `biome-plugins/no-hidden-ternary.grit`; modify `biome.json`, `ConfirmDialog.tsx`.

- [ ] The rule: for `$test ? $then : $else`, report any ternary inside `$then` or `$else`, stopping at JSX, functions and classes. Its message says to use `if` / `else` or name the inner value first.
- [ ] See it fail on `ConfirmDialog.tsx:52`, then move the choice into a small function above the component: the caller's own field first, then `initialFocus`, then Cancel when destructive, else Confirm. Early returns.

**Tests:** `tests/components/ui/ConfirmDialog.test.tsx` covers all four outcomes. Any that is missing is added and passes on the old code first.

### Task 4: Docs and the gate

- [ ] `CLAUDE.md`: "Client directory layout" gains both folder rules, and its `personality/` line drops the deleted files; "Render branching" covers all code, not only JSX; "Enforced by tooling" gains three rows; "Extract as you go" says to delete what a change replaces.
- [ ] `README.md`: sixteen GritQL plugins, and the unused-code check in both lists.
- [ ] The onboarding doc no longer says `driver.js` is in `package.json`.
- [ ] Gate: `./scripts/run_tests.sh client` and typecheck, `/comment-audit`, `/accessibility` and `/react-best-practices` on `ConfirmDialog`, a browser check of a delete dialog's focus, `./scripts/lint.sh` last, `/code-review medium`, PR on `main`.

## Risks

- **A false alarm later,** when a new kind of import appears (the 3D models, say). The fix is one line in `knip.json` with a reason, not switching the check off. JSON has no comments, so reasons go beside the rule's row in `CLAUDE.md`; if they grow past two or three, the config becomes a `.ts` file.
- **Building in stages.** A PR that adds a helper for a later ticket now fails. That matches the "no early scaffolding" rule: the helper arrives with its first user.
