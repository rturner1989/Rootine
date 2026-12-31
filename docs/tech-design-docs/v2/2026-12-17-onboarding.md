# Onboarding

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** first wizard and route gate (#15), intent and step columns TICKET-021 (#40), R9 wizard rebuild TICKET-045 (#46), Start your jungle dialog TICKET-052 (#60), spaces with plants stay selected TICKET-087 (#124), centring fix (#125), Step 3 care-date errors (#127), archived spaces left out of `total_spaces` (#165), resume, `sick_plant` landing, step label and Step 6 rebuild (#170), bare `/welcome` resume (#172)

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4, 5 and 9.

## 1. Outline

**What it does.** A new account lands on `/welcome`, a full-screen wizard. It asks why they're here,
which spaces their plants live in, which plants they have, and how each space feels. Then it previews
the streak rings and the journal, and lets them into the app. Nobody reaches the app until they finish.

**How it works.**

- One wizard for everyone. A per-intent config decides which steps are skipped and where the person lands at the end. There are no separate routes per intent (TICKET-045, spec §3.1h).
- Each step writes real records to the server as it goes (spaces, plants, environments, intent). There is no draft store, so the server is the only source of truth (memory: project_r9_mid_step_draft_persistence).
- Finishing is one server timestamp, `onboarding_completed_at`. A route guard sends anyone without it back to `/welcome` (#15).

The step file layout (`Card.Header` / `Card.Body` / `WizardActions`, everything wrapped in a `<form>`)
is a house rule: see CLAUDE.md "Onboarding wizard structure".

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Intent | `users.onboarding_intent`: `forgetful`, `just_starting`, `sick_plant` or `browsing`. Nullable: accounts from before Step 1 existed never picked one (`client/src/utils/intents.ts:35`). |
| Step | An index from 0 to 7, mapped to a URL slug: `''`, `intent`, `spaces`, `species`, `environment`, `stakes`, `journal`, `done` (`client/src/components/onboarding/intentConfig.ts:8`). Step 3 is called Plants, but its slug is still `species`. |
| Step reached | `users.onboarding_step_reached`: the furthest step reached. The wizard raises it on Next and never lowers it, and a returning user resumes from it (§4.2). |
| Onboarded | `onboarding_completed_at` is set. The API exposes it as the boolean `onboarded`. |

## 3. What exists

- **Client:** `/welcome/:step?` (`client/src/App.tsx:76`) renders `pages/Welcome.tsx` (the orchestrator) inside `layouts/OnboardingLayout.tsx`. The steps are `components/onboarding/Step0Welcome.tsx` … `Step7Done.tsx`; the wizard chrome is in `components/wizard/`. §4
- **Intent config:** `intentConfig.ts` (wizard behaviour) composed onto `utils/intents.ts` (identity). §5.3
- **API:** `PATCH /profile` for intent and step, `POST /onboarding/completion` to finish. The steps otherwise use the ordinary spaces, plants and species endpoints. §7
- **After the wizard:** a first-run reveal in `AppLayout`, and Today's Start your jungle dialog. §4.9–4.10

## 4. Front-end behaviour

### 4.1 Gate and entry

- **What:** `ProtectedRoute` redirects anyone signed in but not onboarded to the step they reached (§4.2), from every app route. `/welcome` opts out of that check, and `Welcome` sends an already-onboarded user to `/`. Registration navigates straight to `/welcome`.
- **Why:** The gate lives in routing, not in each login path, so every way in ends up in the same place (#15). `/welcome` has to opt out or the gate would bounce people away from the only page that can onboard them (`ProtectedRoute.tsx:12`).

### 4.2 Moving between steps

- **What:** The step comes from the URL, so a refresh stays on it and the browser's back button works. Next moves to the next step the intent doesn't skip, then sends `onboarding_step_reached` without waiting for it, but only when that step is further than the stored one; a failed save shows a toast. Back moves to the previous unskipped step and writes nothing. Steps 2–4 show a skeleton inside the wizard card until spaces have loaded. Step 2 also waits for the starter spaces, keeps Continue disabled until both lists are here, and shows an error with Try again in place of the tiles when either fails.
- **Resume:** `ProtectedRoute` sends an unfinished user to `resumeStep(onboarding_step_reached, intent)`, which moves past any step the intent skips. Opening the bare `/welcome` from outside the wizard does the same; moves inside the wizard carry `fromWizard` router state, so Back to Step 0 isn't bounced forward again.
- **Why:**
  - Signing back in lands on the saved step, as TICKET-045 and #40 planned (#170). The redirect sat only in `ProtectedRoute` at first, so a bare `/welcome` still showed Step 0 until #172 (`Welcome.tsx:156`).
  - The value only moves forward, so stepping back to change an answer doesn't lose the furthest point to resume from (`Welcome.tsx:90`, #170).
  - Skips go through the same helpers in both directions, so Back never lands on a skipped step (`intentConfig.ts:101`, TICKET-045).
  - The skeleton sits inside the card so the frame and progress strip hold still on a resumed step (`Welcome.tsx:38`, commit 7f9e012).
  - The progress bars and the "Step N of M" label both count only the steps this intent shows: `sick_plant` reads "Step 4 of 5" (`StepProgress.tsx:15`, `OnboardingLayout.tsx:65`, #170).

### 4.3 Step 0 → 1: the welcome morph

- **What:** Step 0 is an editorial split with a Monstera portrait. Continue fades its copy out, morphs the card into the wizard card through a shared `layoutId="wizard-frame"`, then fades Step 1 in. Back runs the same sequence in reverse. Under reduced motion the morph and every slide snap (the app-wide `MotionConfig`), and the fades stay. Step 0's copy, portrait and caption then fade in at once instead of waiting `MORPH_SETTLED` (~0.8s) for a morph that doesn't play, the same as `Welcome.tsx` (backlog 110).
- **Why:** Both ends carry the same transition so forwards and backwards stay symmetric. Both branches stay mounted during the morph so Framer can measure where it started (`utils/motion.ts:41`, `Welcome.tsx:167`, #46). The portrait's licence and visible attribution are still open (memory: project_onboarding_unsplash_asset).

### 4.4 Step 1: intent

- **What:** Four cards in a radio group. Picking one shows that intent's preview line. Continue saves `onboarding_intent` and `onboarding_step_reached` in one PATCH, then moves on. The step sent is the next one, or the stored value if that's further, so changing the intent later keeps the furthest step (#170).
- **Why:** Saved at once, like every other step (§5.1). Inside the wizard it only drives skips and the final step (§5.3).

### 4.5 Step 2: spaces

- **What:**
  - Preset tiles (indoor and outdoor) come from the server, plus a Custom group. The custom-space dialog hides the environment fields, and shows the "Open to rain" switch for an outdoor space. A preset tile has no switch: Continue sends the preset's own value (spaces doc §5.7). The form also offers the preset names; a space added there keeps what the form showed. It refuses a name any saved space already has, selected or not, because Continue would reuse that space and drop the form's values.
  - Selection starts as the user's active spaces, so going back shows what they chose before.
  - Continue needs at least one space. It creates new selections, unarchives re-selected archived ones, and archives anything active that was unselected, all in parallel.
  - A space that holds plants can't be unselected. Its tile is `aria-disabled`, with a visible reason.
  - A custom space can be removed (deleted) only if it has no plants.
- **Why:**
  - Unselecting archives rather than deletes, so re-selecting brings back the same space (commit 37f0ba5).
  - The server refuses to archive a space with plants, so the wizard never offers it, and the plants always keep a home (TICKET-087, #124).
  - Deleting a space cascades to its plants, so a custom space with plants can't be removed (`Step2Spaces.tsx:149`).
  - Environment is asked per space in Step 4, so asking here too would be redundant (`SpaceFormDialog.tsx:46`).
  - Saving on Continue rather than on each tap: tapping presets on and off is quick and reversible, so batching avoids a create or archive request per tap; resume-safety comes from saving on Continue (confirmed 2026-12-17). This is a deliberate change from TICKET-045, which planned to commit each space on add ("no batch-on-Continue", in both What you're building and Requirements); Rob chose on 17 Dec to keep batch-on-Continue. The v2 spec's persistence table already commits Step 2 on advance, one record per chip (`docs/tech-design-docs/v2/2026-04-23-plantcare-design-v2.md` §3.1k).
  - Requiring at least one space while allowing zero plants: every plant lives in a space, so the plant step can't work without one, and plants themselves are optional because some people are only browsing (confirmed 2026-12-17).

### 4.6 Step 3: plants

- **What:** The shared `SpeciesPicker` opens `PlantFormDialog`, which asks for a nickname, a space (auto-picked when there's only one), a last-watered date, and a last-fed date if the species is fed. Each plant is created when the dialog is submitted, then shows as a chip whose remove button is an `ActionIcon` `xs` (20px drawn, 24px hit area, #170); removing one deletes the plant without confirming, as an undo (plants doc §4.2). A Perenual result is fetched through the species show endpoint first. Continue works with zero plants.
- **Why:**
  - `usePlants()` is the chip list, so Back and a refresh show exactly what the server has (`Step3Plants.tsx:41`).
  - Perenual results have no local id until the show endpoint saves them (`Step3Plants.tsx:57`, #26).
  - There's no "when did it join you" date, to keep onboarding short. Edit Plant covers it later (TICKET-089, #127).
  - Server care-date errors show on their fields (#127).
  - Zero plants is allowed (#46 test plan; memory: project_onboarding_followups).

### 4.7 Step 4: environment

- **What:** One card for each active space, with Light, Temperature and Humidity segments seeded from the space's current values. Continue PATCHes every space, changed or not, which reschedules their plants (spaces doc §5.2).
- **Why:** If spaces were still loading on the first render, the seed is empty. Submit falls back to the space's own values so it never sends an empty body (`Step4Environment.tsx:52`, #46). The axes are the shared `SpaceEnvFields` (#170).

### 4.8 Steps 5–7: stakes, journal, done

- **What:**
  - **Step 5** shows the Streak and Vitality rings with fixed preview values (0 days, 50%).
  - **Step 6** previews the journal with the shipped `FileTabs` and `DayGroup` / `Entry` components: five sample entries (acquisition, achievement, water, photo, feed) for the user's first plant, or a placeholder "Monty" if they added none.
  - **Step 7** says how many plants they added and shows the intent's button label. It calls `POST /onboarding/completion`, sets `localStorage.plantcare_tour_pending`, replaces the history entry with the intent's landing route, and shows the intent's completion note as a toast if it has one (only `sick_plant` does).
- **Why:**
  - Step 5 is illustrative; Today shows the live values (`Step5Stakes.tsx:9`; memory: project_onboarding_followups #7).
  - Step 6 reuses the journal's own components and real kinds. It replaced a hand-built mock from before the journal shipped, which showed tabs and an amount that never existed (#170; memory: project_onboarding_journal_step_align). The entries are samples, not the new plants' real events (§9).

### 4.9 First-run reveal

- **What:** `useFirstRunReveal` reads and clears the localStorage flag once. On that first app mount, `AppLayout` fades the main area in, and shows a "Welcome, <name>" toast.
- **Why:** Device-local storage rather than a server field: the flag only gates a one-time welcome animation on this device, so it doesn't need to sync or survive a sign-out (confirmed 2026-12-17). The written trail partly supports this: the flag is `plantcare_tour_pending`, named for the planned post-onboarding tour whose completion the UI spec also kept in localStorage (`docs/tech-design-docs/v1/2026-04-09-plantcare-ui-design.md`, driver.js row), and PR #30 built the reveal as its consumer. Neither says why localStorage over a server field. A guided tour was planned to read this moment and the intent (TICKET-045 "What this unlocks"), but it isn't built (§9).

### 4.10 Start your jungle (Today)

- **What:** An onboarded account with no spaces at all sees "Start your jungle" on Today. It opens a three-step dialog (space, species, details), lands on the new plant's page, and doesn't touch the onboarding fields. If the person goes back and picks a different space, the one already created is archived.
- **Why:** Leaving the first space behind would give the person an empty space they never actually chose, so switching retires it (confirmed 2026-12-17; also commit 99f7280, TICKET-052 #60, which built `StartJungleDialog` to archive the old space "so it doesn't sit as an orphan space"). Archiving keeps the space restorable from House, and it can't be refused because the plant is only saved on the last step (`StartJungleDialog.tsx`, TICKET-052 #60, TICKET-087 #124). Step 2 requires a space, so this mainly catches accounts that later delete or archive them all: `stats.total_spaces` counts active spaces only (`dashboard_controller.rb:22`, #165).

## 5. Decisions and justifications

### 5.1 Commit as you go, with no draft store

- **What:** Intent, spaces, plants and environments are saved by the step that collects them. Search text and unsubmitted dialog fields live in component state and are lost on refresh. There's no cleanup worker for abandoned wizards.
- **Why:** The server is the single source of truth, so there's no reducer to drift from the database. Records made before an abandon are still there when the person comes back. Resetting their progress, let alone deleting their work, would be destructive (memory: project_r9_mid_step_draft_persistence; TICKET-045).

### 5.2 Intent and step are columns on `users`

- **What:** `onboarding_intent` is a string-backed enum, validated with `allow_nil`. `onboarding_step_reached` is an integer, default 0 and at least 0. Both are accepted by registration and by `PATCH /profile`, and both appear in `User#as_json`.
- **Why:**
  - String-backed so reordering the keys can't corrupt stored values (#40).
  - Labels stay a Ruby constant until translation is needed (#40; memory: project_i18n_strategy).
  - `validate: { allow_nil: true }` turns a bad value into a 422 instead of a 500, and nil means "not picked yet" (`api/app/models/user.rb:138`).

### 5.3 Identity and wizard behaviour are split

- **What:** `utils/intents.ts` holds each intent's label, emoji and description. `intentConfig.ts` adds the wizard's preview line, skips, landing route and button label:

  | Intent | Skips | Lands on |
  | --- | --- | --- |
  | `forgetful`, `just_starting` | none | `/` |
  | `browsing` | 5 Stakes | `/encyclopedia` |
  | `sick_plant` | 4 Environment, 5 Stakes | `/`, with a toast that Plant Doctor is on its way |

- **Why:**
  - The Me page's read-only Intent card names the intents without inheriting step indices it has no use for (`intentConfig.ts:38`; memory: project_intent_card_cut_from_me).
  - The skips come from TICKET-045.
  - `sick_plant` lands on Today because `/doctor` doesn't exist yet: TICKET-045 said to fall back to `/` until Doctor ships, and the earlier `/doctor` route rendered NotFound (#170). Its preview line and button copy no longer promise a diagnosis.
  - Per-intent copy, defaults and the sick-plant Doctor branch are parked until the screens they would vary exist: "branching now is guesswork" (#46; memory: project_onboarding_followups).

### 5.4 Finishing is idempotent and returns the full profile

- **What:** `complete_onboarding!` sets the timestamp only if it's unset. The endpoint returns `as_json(stats: true)`, which `markOnboarded` writes into the profile cache.
- **Why:**
  - Returning the same shape as every other profile payload means the client keeps one cache (`completions_controller.rb:9`; commit 8508c9a).
  - The write goes through `writeProfile`, so a completion that returns after logout is dropped (#137; auth doc §5.11).
  - Keeping the first timestamp on a repeat call: finishing is idempotent, so a double submit or a retry can't rewrite when onboarding actually finished (confirmed 2026-12-17).

### 5.5 The layout clips rather than hides

- **What:** `OnboardingLayout`'s outer wrapper is `overflow-clip`, not `overflow-hidden`.
- **Why:** Focus moving into a step mid-slide scrolled the hidden box 200px, leaving the card off-centre. A clip box can't scroll (#125). Full account: app shell doc §5.9.

## 6. Impact on other areas

- **Every protected route** depends on `user.onboarded` through `ProtectedRoute` (auth doc §4.2).
- **Spaces:** Step 2 creates, archives, unarchives and deletes spaces, and Step 4 PATCHes them. Both rely on the archive guard and on rescheduling (spaces doc §5.2, §5.5).
- **Plants and scheduling:** Step 3 creates plants with care anchors (plants doc, scheduling doc). Creating the first plant unlocks `first_plant` mid-wizard, but its toast broadcast is lost: `AchievementsListener` mounts only in `AppLayout`, not `OnboardingLayout`. The bell row is still there once they reach the app, unless they've opted out (achievements doc §4.1).
- **Profile cache:** intent, step and completion all write the one profile query (auth doc §5.11).
- **Me:** `IntentCard` shows the intent read-only. Nothing else reads it after onboarding (memory: project_intent_card_cut_from_me).
- **Tests:** `client/tests/helpers/onboarding.ts` is the one wizard walk-through that the Today, House and first-run Playwright specs build on (#46).

## 7. APIs

### 7.1 `PATCH /api/v1/profile`

- **Used for:** `{ user: { onboarding_intent, onboarding_step_reached } }`. It returns the profile. An unknown intent or a negative step returns 422 with field errors. Other profile fields are in the auth doc.

### 7.2 `POST /api/v1/onboarding/completion`

- **Access:** signed in. No body.
- **Response:** 201 with the same user payload as `GET /profile`, including `stats`. Repeat calls return 201 and keep the first timestamp.
- **Side effects:** none beyond the timestamp. Nothing is queued and nothing is broadcast.


## 8. Schema

| Table | Columns that matter | Constraints, indexes, notes |
| ----- | ------------------- | --------------------------- |
| `users` | `onboarding_completed_at` (datetime), `onboarding_intent` (string), `onboarding_step_reached` (integer) | Completed-at nil means not onboarded. Intent is nullable, limited to the enum. Step reached is `NOT NULL DEFAULT 0` and validated `>= 0`, with no upper bound. |

## 9. Known gaps

Code-wrong against a recorded decision:

- **Step 6's entries are samples.** TICKET-045 planned auto-created journal events for the new plants; the preview shows fixed sample entries named after the first plant instead.

Other gaps:

- **CLAUDE.md "Onboarding wizard structure" lists `onboarding/journal/JournalEntry.tsx`,** which #170 deleted when Step 6 moved onto the journal's own components.
- **Step 5's ring copy is mixed.** The ring is labelled "Streak" and its copy describes the care streak, while it previews Today's Visit streak ring. It needs a copy call (#172).
- **Nothing reads the intent after onboarding.** The tour, per-intent Today and notification defaults aren't built.
