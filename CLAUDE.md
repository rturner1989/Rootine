# PlantCare

Plant care assistant app. Rails 8 API + React frontend. Learning project for React — user drives frontend, can hand off to Claude for support, scaffolding, or unblocking. Also a shippable product.

Current ticket / plan / phase state lives in memory (`project_frontend_progress.md`) and the active plan in `docs/implementation-plans/v3/`. Don't hardcode it here — it rots.

## Stack

Rails 8 API (PostgreSQL, Redis, Sidekiq) + React (JavaScript, Vite, TanStack Query, Tailwind v4, Biome, Playwright), with three.js (pinned exactly, `client/package.json`) behind the `scene/` wall. Custom JWT auth (access in memory, refresh in httpOnly cookie). pg_search on Species. Perenual API for species data (100/day, cached): what each call costs, the free plan's limits and what a larger plan changes are in `docs/tech-design-docs/v2/2026-11-12-species-and-encyclopedia.md` §5.11, and any change to `PerenualClient`, the species search or the refresh updates that doc in the same branch.

Monorepo: `api/`, `client/`, `scripts/`, `docker-compose.yml`. Controller layout discoverable via `ls api/app/controllers/api/v1/`; models via `ls api/app/models/`; plans under `docs/implementation-plans/`. The design source is the private prototype (see "v3 design" and Workflow › Designs).

## Plant Scheduling

Plants belong to spaces. Users don't set watering/feeding frequency directly — they answer per-space environment questions (light, temperature, humidity) and schedule is calculated from species base frequency adjusted by `Space::LIGHT_MODIFIERS / TEMPERATURE_MODIFIERS / HUMIDITY_MODIFIERS`. Validation reads `.keys` from those hashes — single source of truth.

`before_save :calculate_schedule, if: :should_recalculate?` on Plant.

## Plant Personality

Core selling point. Species carry personality types (`dramatic`, `prickly`, `chill`, `needy`, `stoic`) that drive **visual** behaviour — emotes, status copy, motion, colour accents. Cactus aloof, Monstera dramatic, Snake Plant chill.

Visual-only across all phases. Per-plant *voice* was retired 2026-05-03 — don't reintroduce text framed as "the plant says…". Phase 2.5 helper layer is TBD and must not assume per-plant voice.

Deeper personality work (richer emote sets, motion, personality-driven UI states) is a deliberate second-pass concern — surface it once the v2 baseline (R-tickets / current frontend plan) lands. Keep data + UI hooks compatible: don't strip personality fields from `as_json`, don't hardcode neutral-only states in components that already branch on personality.

## Desktop-only

The web app is desktop-only (TICKET-107). Below 1024px (`--breakpoint-min`) `MinWidthNotice` replaces it, through one CSS rule in `globals.css`. From 1024px to ultra-wide every layout is fluid: fr and percentage grids, and the page column caps at 1600px and centres (`AppLayout`). No phone variants and no touch gestures: no `sm:` / `md:` / `lg:` classes (each always applies on desktop, so write the base class; GritQL `no-phone-breakpoints` fails on them), and no `min:` / `max-min:` either: `--breakpoint-min` (1024px) exists for the MinWidthNotice rule, and below it nothing else renders, no `useMediaQuery`, no swipe or drag-to-dismiss. Every action has a click and keyboard path. The one custom breakpoint is `desktop:` (1200px), for the top bar and its page column; `xl:` / `2xl:` are fine for real wide-screen work. Layouts are checked at 1024, 1200, 1440, 1920 and 2560px by `client/tests/pages/overflow.spec.ts`: nothing too wide, no controls overlapping, no text cut off by accident. A new page or dialog joins that spec. Text a person typed may have no space to break at: `Heading` and `Preheading` wrap it, and other places need `[overflow-wrap:anywhere]` or `truncate`. Mobile is a separate app, later.

## v3 design

The v3 design was signed off on 20 December 2026 in the private prototype (link held locally, never in repo text). It replaces the v2 screens: the house is the home screen, and house, room and plant share one layout. Until a screen is rebuilt, the sections below still describe the v2 code that is in the app.

- **One tech design doc per feature, written just before that feature is built.** Not up front.
- **The prototype follows every visual decision.** A tech design doc, ticket or review that changes what a person sees (a new control, a changed state or label, a new row) updates the private prototype in the same piece of work, and the before and after are shown to Rob. The prototype stays the design source only while it matches what has been decided; the doc says which decisions were visual, or that none were.
- **Deferred work is tracked in `docs/tech-design-docs/v3/carried-forward.md`.** Read it before writing a v3 tech design doc: rows naming your feature are in your scope. Delete a row when your doc covers it, and add one for anything your doc leaves for later. A doc's own "Out of scope" is not enough, because only someone who opens that doc reads it.
- **The build order lives in memory**, with the rest of the current state.

Rules for new v3 screens, from the prototype's decision log:

- **The house page never scrolls.** The mouse moves the 3D model. The wheel and the up and down arrows step from the house to its rooms and from room to room, one push a step (`utils/house/stepping.ts`); a list under the pointer scrolls first. ⌘-wheel, Ctrl-wheel and pinch are left alone.
- **Views arrive in place; forms stay dialogs.** A new view takes the details column while the scene moves aside. No overlays, scrims or sheets for navigation.
- **One back chip, top-left, at every level.**
- **A level of Home (room, plant) may have a path of its own, never a page of its own.** `/spaces/:id` and `/plants/:id/summary` (a plant's quick look) are drawn by the same mounted Home as `/`, since a second page would destroy the scene. Ask `utils/address.ts` whether a path is Home's and what it names; never compare `pathname` with `'/'`. Going in adds a history entry; moving sideways replaces it; the back chip and Escape go up one level, and browser Back returns to where the person was. Held by `AppLayout.test.tsx` (one page through all its addresses), the view rule's tests, a Back test in `house.spec.ts` and the GritQL rule `home-path`.
- **Buttons are paper, flat at rest, and gain a shadow on hover; colour is the only thing that changes between them** ("Action buttons"). **Nothing moves on hover:** no lifts, no tilts. Cards and tiles keep a resting shadow and show hover as an emerald edge. The house's plant callouts keep their resting shadow too: they are labels standing over the drawing (house doc §9.12).
- **Nothing appears or leaves without a transition.** Swaps in place fade; things added to or removed from a layout open and close.
- **A care action's weight comes from being due**, not from its position in a row.
- **No emoji in v3 screens.** The "Icon source" rules below describe v2 code.
- **Personality is told by a narrator, in the third person.** Never by the plant ("Plant Personality").
- **Fit, health state and schedules come from the server** ("Server owns business calculations"). The prototype's numbers are sample content.

## Development Commands

```bash
docker compose up                   # Start everything
./scripts/lint.sh                   # Auto-fix lint (RuboCop + Brakeman + Bundler Audit + Biome)
./scripts/run_tests.sh              # Run both API and client tests
./scripts/run_tests.sh api          # API tests only
./scripts/run_tests.sh client       # Client tests only
./scripts/reset_db.sh               # Drop, create, migrate, seed
./scripts/console.sh                # Rails console
./scripts/bash.sh                   # Shell into API container
docker compose restart client       # After pulling a lockfile change: reinstalls client deps if they're stale
./scripts/npm_install.sh install x  # Add or change a client package inside the container
```

## Design docs

- Design docs: docs/tech-design-docs/ (`v3/` for new docs; `v2/` for the docs that cover the v2 code still in the app, which `/sync-tech-design-doc` and `/review-tech-design-doc` keep reading until a v3 doc replaces them, and the backlog of undocumented shipped features, `v2/backlog.md`; `v1/` and `v2/` also hold the earlier specs)
- One folder per kind of doc, and nothing under `docs/superpowers/`: a skill that defaults to `docs/superpowers/plans/` or `docs/superpowers/specs/` writes its plan to `docs/implementation-plans/v3/` and its design to `docs/tech-design-docs/v3/` instead.
- Plans: docs/implementation-plans/v3/ (the only plans folder; `v1/` and `v2/` hold the plans for built work)
- Tickets: `/ticket` → docs/tickets/v3/TICKET-NNN.html (v1 and v2 are archives)
- Default branch: main
- Checks: ./scripts/run_tests.sh && (cd client && npm run typecheck) && ./scripts/lint.sh
- Pre-commit gate: see "Pre-commit gate (every ticket)" below
- Scope source: conversation; earlier product and feature specs in docs/tech-design-docs/v1/ and v2/ (an archive: new design work is a tech design doc)
- Designs: the private design prototype, v3 page (link held locally, see Workflow › Designs)

## Workflow

Facts the global workflow skills read (`~/.claude/skills/`: `/ticket`, `/review-ticket`, `/pre-commit`, `/comment-audit`, `/github-make-pr`, `/github-babysit-pr`, `/github-post-merge`). The process and gate order are in the global `CLAUDE.md`, "Workflow standards"; doc paths are in "Design docs" above.

- Tests: `./scripts/run_tests.sh` (both), `./scripts/run_tests.sh api` / `client` for one side. Client runs vitest plus the Playwright specs the change touches.
- Typecheck: `cd client && npm run typecheck`
- Lint: `./scripts/lint.sh` auto-fixes (RuboCop -A, Biome, Brakeman, bundler-audit, npm audit, the custom checks). CI runs `./scripts/lint.sh --check`. What each tool enforces: "Enforced by tooling".
- Tickets: `docs/tickets/v3/TICKET-NNN.html`, three digits. Numbering carries on across folders: the next number is one after the highest in `v2/` and `v3/` together (v2 ends at TICKET-109). `docs/tickets/v1/` and `v2/` are archives of built work; don't add to them.
- Designs: the private design prototype, v3 page, signed off 20 December 2026 (link in `.claude/design-links.local.md`, never in repo text; see "Private artifacts stay off GitHub"). Its decision log and v2-to-v3 gap list sit on the same page. The `docs/mockups/` folder was removed on sign-off: old tickets name the mockup they used, and the files are in git history.
- Front end: React (tickets carry the React concepts and Rails ↔ React map sections).
- Review skills: `/accessibility` for any UI change, `/react-best-practices` for React components and hooks, `/dhh-rails-reviewer` for Rails.
- Source paths: `api/app/`, `client/src/`. User-visible: `client/src/{components,pages,layouts}/`, `client/src/globals.css`, user-facing copy (including `api/config/locales/`).
- Screenshots: the `pr-screenshots` skill, images on the `pr-assets` branch.
- Design checks (`/review-ticket` spec compliance; desktop-only, so no mobile layout checks):
  - Colours, gradients and shadows come from the `@theme` tokens in `client/src/globals.css`; a new hand-picked hex in a component is a finding. Text uses the AA-safe `coral-deep` / `sunshine-deep`, never the fills; a border, ring or dot that carries meaning uses an edge colour ("Colour contrast", "Enforced by tooling").
  - Type: Plus Jakarta Sans (`font-sans`) for UI; Fraunces (`font-display`, italic) only through `Heading`'s display and panel variants, with `text-gradient-display` on the `<em>`. Eyebrows use `eyebrow-label` ("CSS").
  - Naming: the front page is Home; "house" is one of its two views (the other is the simple view), not a page. Never "Garden" (only the `garden_bed` space-type label).
  - Icons: FA for chrome, emoji for identity, 💧/🌱 for care; glyphs on the `w-2.5/3/4/5` scale; icon-only buttons are `ActionIcon` ("Icon source", "Icon-only buttons").
  - Dialogs: footer convention and title treatment ("Dialogs"); menus and wheels share the action-surface tokens ("Action surfaces").
  - Cards handle loading / error / empty / content, loading as a skeleton ("Cards", "Loading states").
  - Personality is visual only: no copy framed as the plant speaking ("Plant Personality").
  - Shared shapes reuse their primitive, and the prototype screen's markup and styles were read before the JSX ("Accountability for visual work", "Reuse existing primitives").
- Docs kept in step: the tech design docs, this file (rules, "Enforced by tooling"), README (GritQL plugin and custom cop counts, the shipped list).
- Comments: "Comments" below names the checks that enforce them.
- Console (read-only measuring): `./scripts/console.sh`
- Browser checks: "Browser checks" below. Parallel work: "Parallel agents and worktrees" below.
- Memory: `~/.claude/projects/-Users-rob-Development-PlantCare/memory/`; progress lives in the "START HERE" entry of `MEMORY.md`. Outside-repo mirrors: the private design system and prototype.
- Merge `origin/main` into the branch and re-run the checks before every push: CI tests the merge.
- Stacked PRs: v3 work ships as a stack, one branch and PR per ticket, so each PR shows only its own change.
  - Each branch is made from the one below it, and its PR's base is that branch, not `main`. The bottom of a stack is based on `main`.
  - One line, no side branches. A ticket built in parallel may be built on the layer it needs, but before its PR opens the top of the stack is merged into it, the checks and pre-review are re-run, and its PR's base is that top layer. A standalone fix that is not part of the stack goes straight to `main` as its own PR.
  - Keep a layer in step by merging the layer below into it (and `origin/main` into the bottom), then re-running the checks. Never rebase a pushed layer: that needs a force push.
  - A fix to a lower layer is made on that layer and merged up through each layer above it.
  - Merge bottom-up, each on Rob's word. Merged branches are deleted automatically and GitHub retargets the next PR to `main`.
  - Each PR body says where it sits: "Stack: 2 of 5, on #NNN", with the list of layers.
  - GitHub's `gh stack` extension is not used: it keeps layers in step by rebasing.

## Private artifacts stay off GitHub

The repo is public. Claude artifacts made for Rob (the design system, the design prototype, browser-check reports) are private to him, so **never put their links in anything that reaches GitHub**: code, docs, tickets, commit messages, PR bodies or comments. A public link to a private artifact is a dead end for everyone else, and it publishes something meant to stay Rob's.

- Their links live locally: Claude's memory, and `.claude/design-links.local.md` (gitignored).
- Repo text may *name* them without a URL ("the private prototype, link held locally", "the TICKET-082 browser-check report").
- Browser-check results go into a PR through the verification block, which carries no artifact link.

## Pre-commit gate (every ticket)

Run the global gate (`~/.claude/CLAUDE.md`, "Workflow standards") **before the first commit/PR of a ticket, not after**. Skip a step only with an explicit reason (e.g. "DHH n/a — no backend"). PlantCare's specifics:

- **Tests** are `./scripts/run_tests.sh` (vitest + the Playwright specs the change touches) and `cd client && npm run typecheck`.
- **Comment audit** applies "Comments" below; `/comment-audit` over the diff.
- **Review triad:** `/accessibility`, `/react-best-practices`, `/dhh-rails-reviewer`, whichever the changed surfaces need. Fix blocking findings in-branch.
- **Browser check:** `/browser-check` for any ticket with *(UI)* criteria or manual PR boxes. Facts in "Browser checks" below.
- **Docs and enforcement** land in the same PR: `/sync-tech-design-doc` on every doc covering a touched feature (edits that only describe this branch's change are approved with the ticket; anything else is reported, not edited); this file's rules, an "Enforced by tooling" row for every new check, moved line references; README tool counts and shipped list; then grep `docs/` for names the diff removed or renamed.
- **Lint last:** `./scripts/lint.sh`, so its Biome/RuboCop fixes are in the commit.
- **Screenshots:** any change users can see gets `## Screenshots` via `pr-screenshots` (images on `pr-assets`; a changed screen gets one before/after image from `visual-compare`). `github-make-pr` enforces it.

**Mutation checks** follow the global rule: back the file up to the scratchpad, break it, run the named test, copy the backup back.

**After merge** — nothing should be left to sync: the docs step did it in the branch. Claude-artifact mirrors (the design system) and memory are updated after merge, since they live outside the repo.

**Parallel agents and worktrees** — the default is working in the foreground in the main checkout. Worktrees and subagents are allowed whenever parallel work pays off. The one trap: the main stack's `api` container bind-mounts *this* checkout's `api/`, the dev server serves whatever is checked out here, and its agents share one test database. So a worktree that runs Rails tests, or needs a browser check, gets **its own isolated stack**:

- `cp .env <worktree>/` and add a `docker-compose.<lane>.yml` beside it that overrides the ports with `!override` (for example api `3001:3000`, client `5174:5173`). Keep both files out of git (`.git/info/exclude`).
- Run every compose command from the worktree with its own project name: `docker compose -p plantcare-<lane> -f docker-compose.yml -f docker-compose.<lane>.yml …`. The project name gives it separate Postgres, Redis and `node_modules` volumes. `./scripts/*.sh` call plain `docker compose`, which hits the main stack, so run their commands by hand with those flags.
- Build a fresh database with `bin/rails db:schema:load` (development and test), then `db:seed`. A from-scratch `db:migrate` also works and reaches the same schema, but it creates columns in migration order, so a later migration on that database re-dumps `schema.rb` with its columns shuffled. `schema:load` keeps the committed order and is faster.
- Browser-check it on `http://[::1]:<client port>`. Cookies ignore the port, so `localhost` and `127.0.0.1` would share the main stack's sessions.
- Tear it down with `docker compose -p plantcare-<lane> … down -v`, then remove the worktree.

Docs-only and read-only work needs no stack: a plain worktree is enough.

### Browser checks

Read by the global `/browser-check` skill on every run.

- App: http://localhost:5173
- API: http://localhost:3000, reached through Vite's `/api` and `/rails` proxy (`client/vite.config.ts`)
- Start: `docker compose up`. The dev server serves whatever branch is checked out.
- Dev console: `./scripts/console.sh`; one-off runner: `docker compose exec api bin/rails runner '…'`
- Prove the DB: `docker compose exec api bin/rails runner 'puts ActiveRecord::Base.connection.current_database'` prints `plantcare_development`
- Mail inbox: http://localhost:3000/letter_opener (dev only; reset emails land here via Sidekiq)
- Tickets: `docs/tickets/v3/TICKET-NNN.html` (older ones in `v2/` and `v1/`), design docs in `docs/tech-design-docs/v3/` (older ones in `v2/` and `v1/`), PRs via `gh`
- Widths: 1024, 1200, 1440, 1920, 2560
- Two devices: device A on `localhost:5173`, device B on `127.0.0.1:5173`. Cookies are per host, so both are real sessions the extension drives in one Chrome.
- Credentials: Claude may sign in with throwaway test accounts it creates through the console (passwords in a scratchpad file, never in chat). Never real accounts.
- The dev server and API follow the checkout: after a branch switch that changes `Gemfile.lock`, rebuild before checking (see Dependencies).

### Rails controllers and models

Global Rails standards live in `~/.claude/CLAUDE.md`. These are the project's calls on top of them.

- **404 for "not yours", 422 for "yours but not allowed".** Ownership is the scoped lookup in the controller (`current_user.spaces.find(params[:id])`). A miss raises `RecordNotFound`, which `ApplicationController` answers with the one 404, so another user's ids are indistinguishable from missing ones. Don't write that 404 by hand (`Plantcare/HandWrittenNotFound` fails on it); where there is no `find` to miss, raise `ActiveRecord::RecordNotFound`. An id from the request body gets `.to_s` first: `find` given a list returns a list. State rules (archived, too old, wrong status) are model validations, so they come back as 422 `{ errors: { field: [...] } }` the client maps onto the field.
- **Foreign keys never mass-assign.** Find the associated record through `current_user`, then assign the object (`@plant.space = @space`). If the key arrives inside the resource params, permit it so `params.expect` doesn't 400 a request that only carries it, then `.except` it from the attributes you pass to `update`.
- **One `before_action` per method name.** A second `before_action :set_space, only: [...]` silently replaces the first. Use one declaration with `only:` plus `if:` for the per-action condition.
- **Validation messages are fragments in `config/locales/en.yml`** that read after the attribute name, like Rails' own ("Performed at can't be in the future"). Pass a symbol — `message: :in_future`, `errors.add(:space, :archived)` — and define it under `activerecord.errors.models.<model>.attributes.<attr>`. RuboCop's `Rails/I18nLocaleTexts` rejects inline strings. English-only for now; the locale file is the one place a translation would land.
- **Time-of-day tests** pin the clock with `travel_to` and seed anchors with `update_columns`, because fixture timestamps are relative to the real date and would drift across the boundary under test.
- **Counter caches in tests.** Fixtures leave `*_count` columns at their defaults. Call `Model.reset_counters(id, :assoc)` before an `assert_difference -> { record.reload.plants_count }`.
- **`update_column(s)` in tests** is fine for seeding state the code under test only reads. Disable `Rails/SkipsModelValidations` with the `# rubocop:disable-next … -- <why>` comment the model tests already use; never in app code.

### Dependencies

- **Run `bundle update --conservative <gems>` inside the `api` container**, so the lockfile's PLATFORMS and Bundler version match what CI and the image use.
- **Gems are baked into the image.** After any `Gemfile.lock` change, `docker compose build api sidekiq && docker compose up -d api sidekiq` — the running containers otherwise keep the old gems.
- **Node is pinned to an exact patch in `.nvmrc` and `client/Dockerfile`.** CI reads `.nvmrc` through `node-version-file`, and `client/package.json` `engines` holds the major. Bump `.nvmrc` and the Dockerfile tag together, in one PR, when a Node security release lands, then rebuild the client image.
- **Security fixes that only exist in a new major version** go in the same PR as the rest of the bump. Read the changelog, list the behaviour changes in the PR, and land on the latest patch of that major, not the minimum.
- **Read the changelog for dependencies that became optional.** image_processing 2.0 stopped pulling in ruby-vips; without naming it in the Gemfile it silently left the bundle.
- **Native-library gems that Rails loads on demand get `require: false`.** Naming a gem makes `Bundler.require` load it at boot, which needs the native library on every host. CI's runner has no libvips; Active Storage requires `ruby-vips` itself when it first analyzes an image.

### Accountability for visual work

When a ticket references a prototype screen, **read that screen's markup and styles in the prototype's source before writing JSX**, not just the rendered page. Eyeballing loses class names, custom properties, exact spacing, and the styles screens share.

**Before extracting or implementing a UI primitive, check if a sibling page already has the same shape.** Home, the Journal and Find a plant share the page-header shape (`PageHeader`). Extract once, share.

**Mid-level dev's reading test:** primitive name recognisable from its job, slot/prop API obvious within 30s, consumer site reads like a layout not CSS. If any answer is no, fix the abstraction before moving on.

Pre-flight before page-level JSX rewrite: open the prototype screen's source → read its head, chrome and section styles → cross-reference shared sections → identify primitive name + slot API → then write JSX.

### Reuse existing primitives before building new ones

Grep `components/ui/` and `components/form/` first. If 80% match, **extend** (add prop, variant, slot) — don't fork. Bar for new primitive: existing one can't extend without breaking its API or polluting purpose.

### Comments

Code speaks for itself. Comments reinforce, never narrate. A comment must carry weight code can't — hidden constraint, subtle invariant, bug-specific workaround, surprising behaviour, cross-system coupling. Better identifier name or small refactor → do that, not a comment.

**Delete on sight:** WHAT-narration, identifier-restatement, task narration (`// for TICKET-013`), diff narration (`// now using X`), banners/dividers/changelogs-in-code, unowned TODOs, multi-paragraph essays.

**Never inside a multi-line construct.** A comment doesn't sit between the entries of an object, array, type, JSX prop list, argument list or Ruby hash. One comment goes above the construct and explains it, with a small ASCII diagram or aligned table when several entries need a word:

```ts
// Field notes (the rest mirror User#as_json):
//   latitude / longitude  numbers, never strings
//   location_label        always a string; the server names the default
export const userSchema = z.object({ … })
```

Function and JSX bodies nested inside a construct are ordinary code and keep their own comments. Tool pragmas (`biome-ignore`, `@ts-expect-error`, `rubocop:disable`) stay where the tool needs them.

**Enforced:** `client/scripts/check/comments.mjs` (in `npm run lint`, lefthook and CI) and the `Plantcare/CommentStandards` cop check placement, ticket/PR references, banners and unowned TODOs (`TODO(name)` is fine). Whether a comment carries a real *why* stays a review call: run `/comment-audit` over the diff.

Borderline cases bias toward deletion. Audit your diff's comments before substantive commits.

### Env boolean flags

Parse with Rails' caster, never a string compare:

```ruby
Rack::Attack.enabled = ActiveModel::Type::Boolean.new.cast(
  ENV.fetch('RACK_ATTACK_ENABLED', Rails.env.production?)
)
```

`cast` takes the default as a real boolean — no `.to_s` round-trip — and accepts `true/false/1/0/t/f/on/off` the same way every Rails boolean param does. `ENV['X'] == 'true'` silently rejects `1` and `on`.

Caveat: `FALSE_VALUES` misses mixed case, so `"False"` casts **true**. Acceptable where the flag fails secure (a security control staying on); pick the default direction so the edge case fails safe.

Not for presence checks. `ENV['CI'].present?` asks "is this set at all" — a different question, and stock Rails. Don't convert those: `CI=0` is truthy under `present?` and false under the caster.

### Cache keys

Shape: `<resource> : <selector-parts…> [: v<N>]`. Resource = snake_case domain noun matching Rails model where one exists, singular. External sources flatten into resource (`perenual_search`, not `perenual:search`). Version suffix added on first breaking payload change, never speculatively.

Server (`Rails.cache`) — colon-delimited strings: `"species:popular:v3"`, `"user:42:dashboard:v1"`.
Client (TanStack Query) — flat array tuples: `['species', 'popular']`, `['species', 'search', query]`. Never nested arrays. Never mix the two formats.

Rules: resource first always; one key per consumer (writer doesn't own the namespace, the resource does); bump don't chain (schema change → `:v2`, never `:v1:new`).

### Server-side caches hold serialised `as_json` — bump the key when the shape changes

`Rails.cache` entries that store `as_json` output (`species:popular:v3`, `species:<id>:community:v1`)
outlive a deploy. The client now hard-`parse`s every response, so a cache entry written
before an `as_json` change **throws** at the boundary instead of degrading — a blank error
state served from cache until the TTL expires.

Any change to a model's `as_json` that a cache serialises means bumping that cache key's
version in the same commit. This is the `:v2`-not-`:v1:new` rule from **Cache keys** above,
with a sharper consequence attached now that responses are validated.

### Query keys — the registry is the only source

Every TanStack Query key comes from `client/src/api/queryKeys.ts`. Never write a literal array
at a `useQuery`, `queryOptions`, `invalidateQueries`, `setQueryData` or `removeQueries` call. A
key that drifts by one element fails silently: the query still runs, the invalidation just never
lands (`queryKeys.ts:1`; before the registry, `['journal']` was written in four files, PR #83).

Two shapes, by need rather than for their own sake (`queryKeys.ts:6`):

- **A resource with one key is that key:** `queryKeys.profile`, `queryKeys.weather`,
  `queryKeys.notifications`.
- **A resource with variants is an object** whose `all` is the prefix every variant shares, and
  what invalidations match on: `queryKeys.plants.all`, `.list(spaceId)`, `.detail(id)`,
  `.careLogs(plantId, careType)`. `tests/api/queryKeys.test.ts` pins that every variant starts
  with its resource prefix.

The keys themselves follow **Cache keys** above (flat tuples, resource first). The nesting lives
in the registry, never in the key.

- **New resource or variant → registry first**, then the hook. If the shape carries an invariant
  someone reads, pin it in `queryKeys.test.ts` (`species` keeps its discriminator at index 1
  because `useSpecies.ts:25` reads `queryKey[1]`).
- **Need a prefix the registry doesn't have** (every grouped browse, whatever its filters)? Add
  it as an entry; don't write the partial literal.
- **`queryOptions` builders take their key from the registry** (`plantQuery(id)`,
  `speciesQuery(id)`, `journalCalendarQuery(range, filters)`), and the hook and the prefetch
  share that one object (see Prefetch).

### Cache lifetimes and clearing

**Defaults** (`App.tsx:28`): `staleTime` 2 minutes, `retry: shouldRetryQuery` (`api/queryRetry.ts`).
Two minutes means a revisited page renders its cached data at once and refetches quietly, while
cable updates and invalidation keep what matters fresh. Network failures and 5xx get one retry,
which rides out a blip without holding up the error state. A 4xx (any error carrying a 400–499
`status`, so `NotFoundError`, `UnauthorizedError`, `RateLimitError` and 422s too) and a Zod
failure (`ResponseShapeError`) get none: they fail the same way twice, so a 404 shows its
not-found state at once.

**Override `staleTime` only with a reason, and put the reason in the hook:**

| Query | `staleTime` | Why |
|---|---|---|
| `useWeather` | 15 min (`useWeather.ts:12`) | The server already caches each location for 30 min; the client window skips refetches as the user goes in and out of Home, the only page that shows it (`useWeather.ts:6`). |
| `useNotifications` | 30 s (`useNotifications.ts:14`) | The cable invalidates on every new notification, so 30 s only stops a refetch each time the bell or drawer mounts. |
| Species search, local search, browse, grouped | 5 min (`useSpecies.ts:28`, `:39`, `useEncyclopedia.ts:33`, `:43`) | Catalogue data barely moves; set when the hooks were written (frontend plan: "cache species searches for 5 minutes"). |
| `useUnseenAchievements` | 0 (`useUnseenAchievements.ts:19`) | Login achievements skip the cable, so the splash queue must refetch on every mount. |

`placeholderData: keepPreviousData` goes with filter, search and period changes (journal,
photos, encyclopedia), so the old result stays on screen instead of a skeleton.

**Logout clears everything.** A page Back restores from memory starts its session over too
(`AuthContext`'s `pageshow` listener), so it can't show an account that has since signed out. `logout` (`context/AuthContext.tsx:248`) calls
`queryClient.clear()`, and takes down every toast (an error's Retry has no time limit), so nothing from one account survives into the next sign-in. Order
matters: it writes the profile to `null` **before** `clear()` (`AuthContext.tsx:118`), because
`clear()` detaches the observer that reads the user, and a write after it never reaches it.

**Profile writes go through `writeProfile`** (`api/profileCache.ts:10`), never a bare
`setQueryData(queryKeys.profile, …)`. It drops a non-null profile when there's no access
token, so a save still in flight at logout can't write the user back over the cleared cache
(PR #137).

**After a delete, never refetch the deleted record.** Invalidating the lists also refetches the
record's own active queries, which now 404. Removing them doesn't help while the page that
watches them is still mounted: the page re-renders (the success toast) before it navigates away,
its observer rebuilds the removed query, and that fetch 404s too (seen in backlog row 097's browser
check). So a delete's `onSuccess` removes the deleted record's queries that nothing watches, and
leaves the watched ones out of the invalidation with a `partialMatchKey` predicate; they're
garbage-collected once the page goes (`useDeletePlant`, `hooks/usePlants.ts:94`). Prefix
matching covers the children: `plants.detail(id)` also matches `plants.careLogs(id, …)`.
`useDeleteSpace` only removes `spaces.detail(id)`, which no page watches. Archiving needs
nothing, because an archived space still loads.

### Mutation cache pattern (TanStack Query)

`invalidateQueries` is the **default**. `setQueriesData` is a targeted optimization, never speculative.

Use `invalidateQueries` when: cascading server effects on other queries (counter caches, related records), active subscriber on screen during mutation, or 204 No Content (delete — nothing to patch).

Upgrade to `setQueriesData` only when ALL hold: response IS the canonical record for the cache shape, flow is submit → unmount → remount (no active subscriber to drive refetch), cascading effects covered by selective `invalidateQueries` layered on top.

Worked example — TICKET-045 Step 4: `useUpdateSpace` patches every cached `queryKeys.spaces.all` entry with the response, then invalidates `queryKeys.plants.all` because the server reschedules every plant in the space (`hooks/useSpaces.ts:74`). Step 4 remount on Back nav reads patched cache instead of stale.

### Prefetch — selective, on intent

Prefetch only where a click is likely, the wait is visible, and the request can't spend external quota. Today's list: plant detail from a plant's tile on Home or its Next few days chip, plant detail when a plant comes forward on the house (on open, through the query client, since the move is already a click), the journal calendar's neighbouring months, and Add a space's lists (the spaces and the presets), which load with every page in `AppLayout` so the dialog opens at its full height. Adding a surface means adding it here on purpose.

- **One definition per query.** Build it with TanStack `queryOptions` next to its read hook (`plantQuery(id)`, `journalCalendarQuery(range, filters)`), spread it into the hook, and pass the same object to the prefetch. A key that differs by one element prefetches into a slot nobody reads.
- **`usePrefetchOnIntent(query)`** gives `onPointerEnter` (mouse only) and `onFocus` handlers, `prefetchQuery` already skips fresh data, joins an in-flight fetch and swallows errors. Don't add your own "once" state.
- **Never prefetch anything that can call Perenual on hover.** `GET /species/:id` runs `refresh_if_stale!`, and the client can't tell which species would refresh. A species card fetches on **press** instead (`usePrefetchOnPress`, pointerdown or Enter): pressing is commitment, so it spends nothing the click wouldn't.
- **`useOpenWhenReady(query, to)`** keeps the current page on screen until the target's data is in (up to 400ms), then navigates, so the new page arrives with content rather than a blank frame or a skeleton that vanishes at once. Used on species cards; modified clicks still open a new tab.
- **Pages render through `lazyPage`** (`pages/appPages.tsx`): plain `React.lazy` suspends on a page's first render even after its code was preloaded, which flashed the route fallback for a frame.

### Loading states — skeletons, never "Loading…" text

Anything that loads its own data shows a skeleton in the shape of what's coming, never a "Loading…" line or a spinner. `components/ui/Skeleton` is the kit: plain blocks, `Skeleton.Text`, `Skeleton.Rows` (avatar + two lines + tag, the common list-card shape), `Skeleton.Card`, and `Skeleton.Region` (wrap every skeleton in one, with a status label ending in "…", like "Loading weather…"; it's what screen readers hear, and its 150ms reveal delay keeps fast loads from flashing).

- **Widget cards:** `<DialogCard loading>` keeps the real header and shimmers the body by default. Pass `skeleton` for a body shape closer to the loaded one, and `loadingLabel` for the status.
- **Pages and lists:** a sibling `*Skeleton` component mirrors the loaded layout (`HomeSkeleton`, `SpeciesGridSkeleton`, `EntrySkeleton`). Same box sizes as the real thing, so nothing jumps when data lands.
- **Beside, not round, when something must outlast the loading.** `Skeleton.Region` leaves the page with its label once loading ends, and takes what it wraps with it. The house's canvas stays mounted throughout, so its `HouseSkeleton` pieces sit beside it with a `Skeleton.Status` of their own.
- **Straight after signing in, the shut house stands in for the skeleton of the rooms** on Home's house view (`ShutHouse`), then opens. The cards still show as skeletons. Any other load shows the skeleton.
- **Spinners** are for actions in progress (a submitting button), "loading more" at the foot of an infinite list, and the app's first boot before any layout exists (`App.tsx` `RouteFallback`). Not for a card or page's data on its way.

### Addresses — the path says where you are

Going in adds a piece to the path, and going up takes it off. The way up is the address's own, so it
holds after a reload and from a pasted link, where history has nothing to go back to.

| Where | Address |
|---|---|
| The house (or the Simple view) | `/` |
| A room | `/spaces/3` |
| A plant, opened from its room | `/spaces/3/plants/7` |
| A plant's quick look on the house | `/plants/7/summary` |
| A plant, from anywhere else: search, a reminder, the journal, the Simple view | `/plants/7` |
| Journal, Find a plant, one species, Me | `/journal`, `/encyclopedia`, `/encyclopedia/species/12`, `/me` |

- **Plural nouns and ids, as the API has them.** An inner level sits under the one it was opened from.
- **The query is for how a page shows things,** never for which thing: filters, a period, `?view=simple`.
  An id in the query is a level that should be in the path. Dialogs have no address.
- **One page may answer several addresses.** `/plants/7` and `/spaces/3/plants/7` are the same page, and so
  are all of Home's. `pagePath` says which, and the layout's slide, focus and scroll follow it.
- **A path that has gone out of date corrects itself,** replacing the entry: a plant that moved room, an
  old link (`/?space_id=3`), on the house a room or a plant that isn't theirs.
- **Build and read them with `utils/address.ts`.** GritQL `place-address` fails on a room's or a plant's
  address written by hand.

### Adding a page

A signed-in page touches seven places. Miss one and it still works, just worse in a way that's
easy not to notice. Design: `docs/tech-design-docs/v2/2026-12-17-app-shell-and-navigation.md`.

1. **Define it with `lazyPage`** in `pages/appPages.tsx` and add it to the `appPages` list
   (`appPages.tsx:29`, `:37`). Plain `React.lazy` suspends on a page's first render even after
   its code was preloaded, which flashed the route fallback for a frame; `lazyPage` renders the
   loaded component directly once preload has run. Being in `appPages` is what gets it
   preloaded while the browser is idle (`AppLayout.tsx:205`).
2. **Add the route**, its path chosen by "Addresses", inside the `ProtectedAppLayout` group in `App.tsx` (`App.tsx:102`). Auth
   and onboarding pages stay plain `lazy()` under their own layouts.
3. **Detail routes get a depth.** Add the pattern to `DETAIL_PATTERNS` in
   `utils/routeDepth.ts:8`. Anything unlisted is depth 1, so it swaps instantly like a tab
   instead of sliding forward and back.
4. **Suspense and the error boundary come free.** Each page renders inside its own
   `Suspense` + `ErrorBoundary` in `RouteTransition` (`layouts/AppLayout.tsx:145`): one page
   breaking shows the 500 state with Try again and Back to Home, and leaves the top bar and the
   next page alone. Don't wrap the page in another.
5. **Ship its skeleton.** The route fallback is a generic outline for code that hasn't arrived
   (`AppLayout.tsx:34`); the page's own first load shows a `*Skeleton` in its loaded shape
   (see Loading states).
6. **Add it to search.** Its name, address and glyph go in `PAGES`
   (`utils/searchEntries.ts`), which search everything lists under Go to; the main menu
   takes the entries it shares from there. Detail pages stay out: search finds their records.
7. **Add it to `client/tests/pages/overflow.spec.ts`,** which checks it at every desktop width
   (see Desktop-only).

Prefetch into the page only if it joins the **Prefetch** list on purpose.

### Deferred rendering — `useDeferredValue` / `useTransition`

| Hook | Mechanism | Use when |
|---|---|---|
| `useDebouncedValue` | Time-based | Value change triggers a side effect (network, IO, navigation) — don't fire per keystroke |
| `useDeferredValue` | Priority-based | Pure render-only consumer — instant response without arbitrary debounce delay |
| `useTransition` | Priority at setState site | Wrapping setState that triggers heavy renders |

Don't reach speculatively — first ask why the render is slow. Both `useDeferredValue` and `useTransition` are lipstick on a slow render.

Concrete spots: SpeciesPicker keeps `useDebouncedValue` (network call). Future filter UIs → `useDeferredValue`. Tab swap to a heavy panel → `startTransition`.

### Memoisation — the React Compiler decides

Don't hand-write `useMemo`, `useCallback` or `React.memo`. The React Compiler memoises every
component and hook it compiles, at a finer grain than a deps array, and it never forgets a
dependency. Decided 2026-12-17.

- **Exception: a measured profile.** A manual memo stays only when the React Profiler shows the
  compiled code still redoing expensive work. Its comment says what was measured
  (`// Profiler: 200-row filter re-ran per keystroke, 18ms → 2ms`). "Might be slow" isn't a
  measurement.
- **Stable identity by contract still matters, and the compiler provides it.** Some values are
  compared by someone else: a context provider's `value` (a new object re-renders every
  consumer), or a value in an effect's deps (the effect re-runs whenever it changes identity).
  Write the plain object or function; the compiler keeps it stable. Values that close over nothing go at module scope. A callback an effect calls but
  mustn't re-run on is a `useEffectEvent`, not a deps-array workaround.
- **If identity breaks, check the file compiled.** The compiler skips, silently, a component that
  breaks the Rules of React (mutating props, reading refs in render), and then its identities
  are new every render. Fix the violation; don't paper over it with `useMemo`.
- **Render reads only props, state, context and hook results.** No module-level `let`, cache or
  storage (`sessionStorage`, `localStorage`) read during render. The compiler memoises each
  expression on the props and state it can see and can't detect the impurity, so it keeps
  returning the old value after the hidden source changes. The old House page once read its view
  from a sessionStorage cache in render; with List stored, its toggle did nothing until a
  refresh, because the read was memoised on `?view=` alone. Read storage once in a lazy
  `useState` initialiser or an effect, or put the value in the URL or state and let that drive
  the render.
- **Splitting a context is design, not memoisation.** When part of a context changes on every
  keystroke, serve actions and state as two contexts so action-only consumers skip the changes.
- **`npm run lint` fails when the compiler skips a file** (`client/scripts/check/react-compiler.mjs`,
  which runs the compiler itself; Biome has no such check). A file that must stay uncompiled goes
  in its `ALLOWED_SKIPS` with the reason. Today that's `useFirstRunReveal` only.
- **The compiler can't yet compile a `try` block holding conditionals, `?.` or `??`, or a
  `try`/`finally`.** Run the risky call through `utils/attempt.ts` (returns `{ error }` or
  `null`) or hoist the conditional out of the `try`.
- **Biome's `useExhaustiveDependencies` can't see compiler memoisation.** A function declared in
  the component and listed in an effect's deps is flagged as changing every render. Don't wrap
  it in `useCallback`: call it through a `useEffectEvent` and drop it from the deps.

### Pagination — `useInfiniteQuery` + cursor backend

Don't paginate today. When list volume justifies it: client uses `useInfiniteQuery` with `pageParam`, server returns `{ records, next_cursor }` and reads `?after=ID&limit=N`. Cursor over page-number — stable under inserts, no `OFFSET N` cost, maps onto `pageParam`.

Trigger only on real signals (user feedback, measured slowness, growth past 100+ records). Don't pre-empt — adds API surface, mutation cache complexity, UI affordance work. Pairs with filter UIs (filter narrows visible, pagination loads more).

### Server owns business calculations

Client never duplicates backend business logic. If server computes a value, it ships via `as_json` and client renders it. Mirroring constants client-side → silent drift the moment server tweaks a number.

- **Read, don't compute.** Use server-shipped fields like `plant.days_until_water`, `plant.water_status`, `plant.calculated_watering_days`.
- **Need a preview before persistence?** Add a server endpoint (`POST /plants/preview` → `{ watering_days, feeding_days }`) that reuses the model's calculation method.
- **Round-trip cost actually matters?** Expose constants via a small read-only endpoint. Default to round-trip — only do this if measured.
- **Pure presentation transforms stay client-side.** Formatting `daysUntil` → "In 3 days" / "Due today" / "1 day overdue" lives in `client/src/utils/care/status.ts`.

Pre-flight before adding to `client/src/utils/`: reads backend constants → move to backend; formats a server-computed value → ship; computes something server doesn't yet ship → add to model `as_json`, then read.

Backend reference: `api/app/models/plant.rb#calculate_schedule`, `api/app/models/space.rb#*_MODIFIERS`. Authoritative — never duplicated.

### Render branching — no chained ternaries

**One ternary per value, anywhere in the code.** `x ? y : z ? a : b` is out in every form, including one hidden in a branch behind `??`, a call or a template (`own ? 'custom' : (chosen ?? (danger ? 'cancel' : 'confirm'))`). Use a small function with early returns, or name the inner value on the line above. Joined conditions are fine however many there are (`a && b ? x : y`), and so is a two-way ternary inside JSX in a branch.

Chained / nested ternaries inside a component's render JSX read poorly even when each branch is short. Paren nesting hides which branch a fragment belongs to, and adding a fourth branch later usually means rewriting the chain. Extract a render helper with early returns and call it via `{renderX()}`.

| Shape | Pattern | Action |
|---|---|---|
| 3+ JSX branches | `A ? <X /> : B ? <Y /> : <Z />` | Extract `renderX()` with `if` early returns. |
| Nested JSX ternary | `A ? (B ? X : Y) : Z` | Extract `renderX()` with `if` early returns. |
| Repeated short-circuit guards | `!isLoading && !error && ...` repeated across siblings | Early-return loading + error at top; main path drops the guards. |
| Single-line prop ternary | `className={x ? 'a' : 'b'}`, `animate={open ? 'visible' : false}` | Leave alone — two-state, one line, reads fine. |
| Ternary inside an object or array literal | `{ label, value: days === null ? null : days }` | Name the value on the line above (`const wateringInterval = …`), then use the name. |
| Two-state JSX ternary | `overdue ? <em>x</em> : <span>x</span>` | Leave alone — single branch point. |

```jsx
// ❌ chained
return (
  <div>
    {isLoading ? <Spinner /> : empty ? <EmptyState ... /> : <List ... />}
  </div>
)

// ✅ early-return helper
function renderBody() {
  if (isLoading) return <Spinner />
  if (empty) return <EmptyState ... />
  return <List ... />
}

return <div>{renderBody()}</div>
```

**Where to put the helper:**

- **Closes over state / props** → inline function inside the component, named `renderX` for the slot it fills (`renderBody`, `renderStep`, `renderRows`, `renderResults`, `renderSub`).
- **Pure transform of inputs** → module-scope function. `renderPrimary(entry)` in EntryBody. Don't close over component scope if you don't have to.

These are **plain render functions**, not nested components — call as `{renderBody()}` not `<RenderBody />`. They reuse existing component types, so they don't trip Vercel's `rerender-no-inline-components` rule.

### Guard clauses — no null checks tucked into conditions

Say what stops the function, first and on its own line, then write the rest as if the value is there. `if (note?.kind === RAIN_DAY) … else …` makes the reader work out three cases at once: no note, a rain note, any other note.

- **Ask first whether it can be missing at all.** When the server always sends it, type it as required and drop the check. A `?.` on a value that is always there hides the bug on the day it isn't.
- **If it can be missing, return early:** `if (!note) return`, a blank line, then the main path with no `?.`.
- **Early return over `if … else`** when one branch is the special case.
- **Still fine:** `?.` and `??` when reading a value (`user?.id ?? null`), or on a ref (`inputRef.current?.focus()`).
- **Ruby, the same:** `return unless entry`, not `entry&.` on every line after it.

### Naming

- No single-letter or ultra-short abbreviations (`s`, `x`, `fn`, `cfg`, `tmp`) even in tiny helpers. Reader-time beats author-time.
- One-letter names OK only for short loop iterators, and prefer the domain noun (`plant`) over `item`/`el`.
- Destructuring follows the same rule.
- Tiny scope is not an exemption — `const variantStyles = VARIANTS[variant]` beats `const v = …`.
- **No vague placeholder names that pass the length test but tell the reader nothing.** `when`, `sub`, `data`, `value`, `info`, `result`, `obj`, `temp`, `content`, `thing` — multi-letter but useless. Name for *what's in the variable*, not its slot in the function. `when` → `relativeWhen` / `whenLabel` / `performedAtLabel`. `sub` → `subContent` / `secondaryLine`. `data` → `plant` / `species` / whatever it actually is.
- **Avoid identifiers that read as control-flow keywords.** `when`, `then`, `case`, `if`, `do` collide with reader expectations even when not reserved. `whenLabel` beats `when` even before considering content-vs-slot naming.
- **`...kwargs` is the project convention** for rest parameters, not `...rest`.

### CSS — no inline `style` for decorative CSS

Reusable / decorative CSS goes in a Tailwind v4 `@utility` block in `client/src/globals.css`. Match the existing pattern (`toast-progress`, `scroll-fade-end`, `garden-rows`, `plant-tile`).

`style={{...}}` is the escape hatch for genuinely dynamic values (Framer Motion targets, computed transforms, per-instance CSS custom properties like `style={{ '--toast-duration': duration }}`). Not for static gradients, shadows, named visual treatments.

Naming: kebab-case, scoped prefix where it helps. `@utility` owns the visual treatment only — size and position stay as Tailwind utilities at the call site.

**Utilities to reuse, not re-roll:**

- **`eyebrow-label`** — small uppercase preheading / form-label / section-tag pattern: `font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.14em`. Colour stays at the consumer (`text-ink-soft` for form labels, `text-ink-softer` for muted, dynamic for theme-coloured). 9+ callsites today (FormField, SegmentedControl, Breadcrumb, SpeciesView, SpaceFormDialog, StakeRing, etc.). New eyebrow / form-label markup should reach for this instead of hand-rolling the same 4 classes.
- **`text-gradient-display`** — brand emerald→leaf gradient text-clip. Use on `<em>` inside titles + medallions.
- **`skip-link`** — a skip link's show-on-keyboard-focus: transparent and unclickable until `:focus-visible`. Colours, position and any fade stay at the call site (`AppLayout`'s "Skip to main content").

Sites with intentionally different tracking (`0.12em` / `0.18em` / `0.22em`) — NotificationItem nav-row labels, Preheading auth/marketing dot-eyebrows — stay inline. The utility owns the canonical 0.14em tracking only.

### Colour contrast — fills, text and edges

WCAG AA: 4.5:1 for text, 3:1 for a border, ring, dot or focus indicator that carries meaning (1.4.11). The brand colours are fills and keep their look; where contrast is required, a darker sibling takes over. Ratios are on paper (`globals.css` comments carry the rest).

The 3D scene can't read the stylesheet, so `scene/colours.ts` names every colour it draws with: an app token's value where there is one, otherwise a `--scene-*` custom property from the one block in `globals.css` that holds the paper-only colours (terracotta, soil, trunk, dry leaf, the light). Change a colour on both sides; `tests/scene/colours.test.ts` fails and names it when they drift.

| Fill | Text and icons | Border, ring, dot edge |
|---|---|---|
| `coral` (2.7:1) | `coral-deep` (5.6:1), `on-coral` on a coral fill | `coral-edge` #d95b34 (3.6:1; 3.3:1 on paper-deep and mint) |
| `coral-deep` (Badge's `coral-deep` scheme, the overdue pills) | `paper` (5.6:1) | — |
| `sunshine` (1.6:1) | `sunshine-deep` #865810 (5.8:1; 4.7:1 on sunshine/30 over paper-deep) | `sunshine-deep` |
| `water` (2.2:1) | — | `water-edge` #3a8ba6 (3.7:1; 3.3:1 on mint) |
| `leaf` (2.2:1) | `leaf-deep` under white text (4.7:1) | `leaf-deep` (4.4:1) |
| `sky` | `sky-deep` #2a6790 (4.6:1 on sky) | — |

- **Edge where the colour is the only signal.** The invalid-field border, the edge of a plant's tile that needs care, the overdue portrait ring, the unread notification ring and the care dots on the journal month grid take the edge colour. Coral stays as the fill: dots, badges, tints, the soft glow.
- **Care dots** (`utils/care/dots.ts`): a logged dot is its fill with a 1px `DOT_EDGE` rim; a scheduled dot is a hollow ring in the edge colour. A legend or filter swatch sits beside its text label, so it's exempt and may use the bare fill.
- **Text on a fill** isn't an edge: a solid coral Badge or the "N new" pill reads by its text, so its fill edge needs no 3:1.
- **Focus indicators are solid, 3:1 against what they sit on.** `Action` draws a 2px inset ring: `emerald` on light fills; on the dark ones (`primary`, `danger`) a `paper` ring set 2px in behind a band of the fill colour (`ring-offset-<fill>`), because a paper ring at the edge merges with the page. An `unstyled` Action that paints its own dark fill passes `darkFill="emerald"` (or `coral-deep`) for the same ring. A paper button that is switched on already has a 1px emerald edge, which an inset ring would run into, so `action-paper` draws its focus ring outside, 2px off; the rail's open tile (`rail-tile`) draws it inside behind a 2px paper gap, as its scrolling list would clip one outside. On a `coral` fill paper is only 2.7:1, so `darkFill="coral"` draws an `on-coral` ring at the edge instead (7.6:1), as the house's overdue callouts do; never hand-write `focus-visible:!ring-paper`. A control whose fill would hide an inset ring moves it outside on a wrapper or label (`Toggle`, `SegmentedControl`). A hidden-radio card keeps it inset, since Card.Body's scroll clips anything outside (the onboarding intent cards; `IconPicker` uses a 4px forest ring so it reads on the checked swatch). Never a translucent `ring-emerald/40`.

### Motion — tokens, never literal timings

Every transition takes its duration and easing from one vocabulary, defined twice: `--transition-duration-*` and `--ease-*` in `globals.css` `@theme` for CSS, `utils/motion.ts` (seconds) for Motion. `tests/utils/motion.test.ts` fails if they drift.

| Token | Value | For |
|---|---|---|
| `quick` | 150ms | hover, tooltips, toggles; what a bare `transition` class gets |
| `standard` | 200ms | menus, popovers, the action wheel, step crossfades, the page slide |
| `large` | 300ms | dialogs, drawers, the lightbox, toasts |
| `expressive` | 500ms | first-run reveals, the wheel's first-open orbit, the onboarding morph |
| `enter` / `exit` | `cubic-bezier(0.33, 1, 0.68, 1)` / `(0.32, 0, 0.67, 0)` | exits also run one duration shorter |

- **Motion:** `transition={TRANSITION.standard}`, and the faster exit inside the target: `exit={{ opacity: 0, transition: TRANSITION.standardExit }}`. **Classes:** `duration-quick|standard|large|expressive`, `ease-enter|exit`; Tailwind's stock easings are cleared.
- **Shadows that change on hover keep the same layers in the same order.** A browser can't animate an inset shadow into an outer one, or the reverse: the change jumps, whatever the `transition` says. Keep the inset edge first in both states and make it `transparent` where it shouldn't show (`action-paper`, `plant-tile`).
- **Named one-offs:** `TRANSITION.pageEnter` / `pageExit` (`INSTANT_EXIT` is 0.01s because Motion treats 0 as unset), `INSTANT` (no animation at all, for a height in the first 300ms after its box mounts, as long as a dialog takes to open), `MORPH` / `MORPH_SETTLED` / `MORPH_HOLD` (onboarding), `CELEBRATE_SPRING` (achievement splash), `FADE` (a swap in place), `COLLAPSE` (a block opening into or closing out of the page).
- **The one deliberate exception:** the page slide eases on Motion's `'easeOut'`, a third easing, not `enter`. It keeps the page-transition feel Rob settled in #134 / #140 (app-shell doc §5.3); don't move it onto `EASE.enter`.
- **Instant on purpose:** switches between same-depth pages, a change of address within one page (a filter, a room on Home; the layout stays still and Home moves itself), the leaving page.
- **Home's two views change places in steps,** through the browser's view transition (`utils/viewTransition.ts`, the `::view-transition` block in `globals.css`): what only the old view has fades out, the cards travel, what only the new view has fades in, each `large`. What both views have stays in sight throughout. `:only-child` is the one pseudo-class a `::view-transition-*` selector takes: a rule with `:not(:only-child)` is dropped whole, without a word, so write the base rule and override it.
- **The 3D scene:** every timed move in `scene/` (the light, the glow, a turn or tilt step, a posture change) is a tween in `scene/motion.ts`, which works the curve out from `EASE` and takes its duration from `DURATION`, so a move has an end and the stage stops drawing. Motion that follows the hand (a drag) has named rates in `HAND` there. `motion-tokens` checks `duration`/`ease` keys and classes in `scene/` like the rest; a tween's seconds (`tween.to(value, DURATION.large)`) are review-only, since the rule can't tell a token from a literal there.
- **Outside the vocabulary:** ambient loops (skeleton shimmer, overdue pulse, progress sweep, toast stripes, spinners, the wheel's urgent pulse, the house's callout bob and care ring) keep their own timings and stop under reduced motion. Delays, staggers and timers stay plain numbers. `--toast-duration` and a toast's `duration` option are how long it stays up, not motion.
- **Reduced motion:** `<MotionConfig reducedMotion="user">` in `App.tsx`. Transforms, sizes and layout snap; opacity still fades. Snapping happens a frame late, so anything visible that starts or ends somewhere else reads `useReducedMotionConfig` (it follows the root config): a surface that moves on exit swaps to `fadeOnly(preset)`, the arriving page starts in place, and the first-run reveal is skipped. RadialWheel also drops the orbit, pulse and magnify, and Welcome stops waiting for the morph. CSS that moves or loops gets `motion-reduce:` or a `prefers-reduced-motion` block.

### Components

Three buckets, chosen by purpose not reusability:

- **`components/ui/`** — general-purpose primitives that would survive being copy-pasted into a different React app unchanged. Action, Badge, Card, Logo.
- **`components/form/`** — form-specific primitives encoding form UX conventions. TextInput today.
- **`components/`** root — domain components that know about PlantCare data shapes. TopBar, ProtectedRoute.

Test: "would this make sense in an app that doesn't have forms?" Yes → `ui/`. No → `form/`. Touches Plant/Space/CareLog → root.

**Two-axis prop convention:** `variant` for style/preset, `scheme` for colour/palette. Same names across primitives so `variant="solid"` or `scheme="coral"` behaves predictably wherever you see it.

**Slot patterns:**

| Slot shape | Pattern | Rails analog |
|---|---|---|
| Single, always paired with parent | Prop on parent (`<Heading subtitle="...">`) | `renders_one :subtitle` |
| Multiple instances, variable count | Compound children (`<AuthMarketing><PeekPill/></AuthMarketing>`) | `renders_many :pills` |
| Default body / form / freeform | `children` | `content` |
| Standalone with no inherent pairing | Independent primitive, not slotted | n/a |

Don't mix patterns for the same slot.

**Sub-components live under their parent's folder.** When extracting bits owned by a parent, group in `components/parent/<role>/`. Path = ownership. One sub-piece used inside one parent only → keep inline as a function. Multiple, or earns its own file → extract to `parent/Sub.tsx`. Genuinely shared → bubble up to module root or `ui/`. **File names drop the redundant folder prefix — the folder namespaces them** (`journal/Timeline.tsx`, `journal/Entry.tsx`, `journal/FilterToolbar.tsx`, not `JournalTimeline.tsx`). Consumers read `import Timeline from '../journal/Timeline'`; the import path carries the context, the bare name reads clean at the call site. (The older `auth/` folder still uses the prefixed style — `AuthBody.tsx`, `AuthMarketing.tsx` — migrate opportunistically, don't add new prefixed names.)

**Card slots have no default padding.** Padding lives on the outer container (`<form>`, `<Dialog>`'s Card, `WizardCard`'s SHELL); spacing between slots comes from `gap-*` on the flex parent. `Card.Body` keeps `flex-1 min-h-0 overflow-y-auto` because scroll is the slot's job, but everything else lives on the wrapper. A body that should size to its content instead (a page section, a dialog whose height follows its content) takes `scroll={false}`, never `!flex-none` / `!overflow-visible`.

### Prop drilling — when a prop becomes a context

A prop passed down one level is the clearest thing there is. It becomes a context when any of these
is true, and it is promoted in the change that makes it true, not later:

| Sign | Example | Caught by |
|---|---|---|
| **Too far:** it passes through two components that don't use it | Home → House → RoomLabel → SpaceMenu | `check/prop-drilling.mjs` |
| **Two routes:** one value reaches the same component by two ways, each through a component that doesn't use it | Home → House → SpaceMenu and Home → Room → SpaceMenu | `check/prop-drilling.mjs` |
| **Built twice:** two components each hold their own copy of the same action, with its request, dialog and toasts | A second "archive this room" beside the first | Review (the reuse check) |

- **The provider owns the action and everything it opens:** its request, its dialog, its toasts
  (`SpaceActionsContext`, `PlantActionsContext`, `UndoRainContext`). It lives in `context/`, sits at the
  lowest component above everyone who needs it, and is read through a hook in `hooks/` that throws
  outside it.
- **Its value holds still.** Serve functions, and let the provider draw what they open, so opening it
  re-renders nobody. State that changes often gets a context of its own ("Memoisation"). Take functions
  out of the hooks that give them by name (`const { open } = useDialogTarget()`): calling
  `dialogTarget.open()` ties the value to the whole object, which changes on every opening. The test
  counts renders (`SpaceActionsContext.test.tsx`, `PlantActionsContext.test.tsx`,
  `ToastContext.test.tsx`), because the Compiler does not say when it leaves a value unsteady.
  Draw the provider's dialogs in its JSX when one of its functions uses a ref: a render function that
  reaches the ref stops the Compiler holding the value still.
- **Data stays a prop** unless one of the signs above is true of it.
- **Using a prop** means calling it with something of your own, reading into it, or putting it on an
  HTML element or a primitive. Renaming it, spreading it or wrapping it in `(plant) => onEdit(plant)`
  is still handing it on. `components/ui/` and `components/form/` always count as using it.
- **Not a context: anything that already has an owner.** Server data is TanStack Query's, a view is
  the address's, and focus is the browser's (`document.activeElement`). A question or a move that
  many places share, and that holds nothing, is a function in `utils/` (`utils/focus.ts`). Focus
  functions follow the signs above like any other: `focusHeading` becomes a context the day it is
  drilled, not before.
- **One that must stay** carries `// prop-drilling-ignore <name>: <reason>` above the component that
  has the prop or value. One without a reason, or that no longer matches anything, fails.

**An import or a module's constant needs no context:** import it where it is used. The check leaves one
handed down two routes alone, and still fails one handed down too far, since the props carrying it are
just as idle.

The check reads what the source says and never guesses. A value gets past it when it is hidden in an
object that is also read, given by a spread or a tag only known at run time, or handed to a render
function outside its component. A clean run is a floor, not proof.

### Elements through refs, not lookups

A component reaches another element through a ref it owns, a ref or callback it was handed, or a map
of refs its parent keeps. Never by searching the document by id or selector, or by climbing out of
its own element with `closest()`. A lookup depends on markup somewhere else in the tree, and when
that markup changes it finds nothing and says nothing.

- **One element:** `useRef`, passed down as a prop when a child needs it (`roomHeadingRef` on `PlantTile`).
- **A list of them:** the parent keeps a `Map` in a ref, and each row hands itself over through a
  callback ref with `utils/keepElement.ts` (`SimpleView`'s room headings and plant menus, `House`'s
  labels). Name the prop `onElement`, or `on<What>Element` when there is more than one. If the same
  record can be on the page twice (an old copy fading out while the new one arrives), the key says
  which copy.
- **Read the map in an effect or a handler, never in render** ("Memoisation").
- **Searching inside an element you hold is fine:** `panelRef.current.querySelector(…)`, how `Menu`
  finds its first item. So is `Tooltip`'s one step to its parent, the trigger it is dropped into.
- **Where focus goes when nothing nearer is left** is the page's `<main>`: call `focusMain()`.
  `utils/focus.ts` owns the page-level focus questions, whether a dialog or a menu is open among them
  (`isDialogOpen`, `isOverlayOpen`), so it may search the page without a reason beside it.
- **Any other site that must search** (`main.tsx` finding `#root` and `scene/` aside) carries a `biome-ignore lint/plugin:` with the reason. There are two,
  both in `ui/Dialog.tsx` (the button of whichever menu holds focus).

### Cards — which one, and the states every card handles

Pick the frame by job, not by look:

| Need | Reach for | Notes |
|---|---|---|
| A titled widget: icon + heading, optional badge or "View all" | `ui/DialogCard` | Notification groups. Owns header chrome, the warm lifted frame and the loading body. |
| A page section headed by a title, with an optional meta beside it | `ui/SectionCard` (`size="sm"` for Home's side column) | Home's Next few days and Milestones, the plant page's care panels, a species' community stats. Its heading is `Heading variant="section"`; children sit straight in the card. Rows inside use `ui/ListRow`, stat tiles `ui/StatGrid`. |
| A page section or domain card with its own layout | `ui/Card variant="paper-warm"` + `Card.Header/Body/Footer` | SpeciesView (media slot, subtitle). Padding on the Card, gaps on the flex parent. |
| Dialogs and forms | `ui/Card` (`solid`, the default) via `<Dialog>` | See Dialogs. Never wrap a Dialog's slots in another Card. |
| A repeated domain tile (species, plant) | A domain component; it composes Card when it needs Card's slots | Ships with a sibling `*Skeleton` in the same folder (`SpeciesGridSkeleton`, `HomeSkeleton`). Home's `PlantTile` draws its own frame (`plant-tile`): the whole tile is a link with buttons above it. |

Every card that loads its own data handles four states, as early returns in a `renderBody()` (see Render branching):

1. **Loading:** a skeleton, never text (see Loading states). `DialogCard`: pass `loading` (header stays real, body shimmers) and `skeleton` for a closer shape. Domain cards: the sibling `*Skeleton`, same box sizes as the loaded card.
2. **Error:** `ui/errors/WidgetError` with a retry. Never fall through to the empty state; a failed request is not "nothing here".
3. **Empty:** `EmptyState variant="inline"` with a reason and, where there is one, the next action. `variant="beside"` puts a drawing to the left of the words with no disc (the Simple view's empty rooms); the default with `framed={false}` fills a page column that has no card (an opened room).
4. **Content.**

Two exceptions. A section that may not exist at all (Home's archived spaces, its milestones) renders nothing while loading rather than a placeholder for something the user may not have. A card mounted inside a page whose own skeleton already waits on the same query has no loading branch of its own, unless it's also mounted somewhere without that page skeleton.

**Coming:** TICKET-108 moves `DialogCard` to Suspense + an error boundary, so loading and error become automatic and card bodies only render with data. Until then, the prop is the rule.

### Action buttons — one paper pill, colour is the only change

Every button with words is `ui/Action`, dialogs included. It is a fully round pill with 800-weight text, paper with a hairline edge, flat at rest with a shadow on hover. Pick the variant by what the button does:

| Variant | For |
|---|---|
| `paper` (default) | Everything else: Cancel, Edit, Add a space, Journal |
| `primary` (green) | The one main action on a screen or dialog |
| `paper-danger` (paper, red text) | Leaves, clears or opens a delete: Log out, Clear location, Remove photo, Delete account |
| `danger` (solid red) | Confirms a permanent delete, in the dialog that asks |
| `quiet` (green text, mint on hover) | A lesser action beside other content: Add a plant on a room's heading, Reset, Restore |

- **Two sizes:** `md` (36px high, 13px text, the default) and `sm` (28px, 12px) for chips and toolbars. The caller passes layout classes only (`w-full`, `ml-auto`, `shrink-0`, a margin), never a height, padding, text size, colour, radius or shadow.
- **Switched on** is mint with a 1px emerald edge, and keeps the edge under its hover shadow. `action-paper` reads it from `aria-pressed`, `aria-checked` or `aria-current="page"`; a button with none of those (a filter trigger with filters on) sets `data-on`.
- **`quiet` lines its words up** with what is above or beside it by pulling its padding back at the call site (`-ml-3.5` at `sm`, `-ml-4` at `md`). Not at the edge of a scrolling `Card.Body`, which would clip its hover.
- **`unstyled` is for things that aren't button-shaped:** a whole tile, a row, a tab, a picture. A pill drawn by hand on one fails lint (`one-button-look`).
- **Kept as they are:** the house's labels and callouts, and the photo viewer's controls, which stand over a picture and need a shadow at rest.

### Icon-only buttons — `ActionIcon` is the primitive

Don't hand-roll `<Action variant="unstyled">` around a lone `<FontAwesomeIcon>`, whatever its classes. Use `components/ui/ActionIcon.tsx`.

```jsx
<ActionIcon
  icon={faXmark}
  label="Close"
  onClick={handleClose}
  size="sm"
  tooltipPlacement="top"
/>
```

`ref` and `...kwargs` forward to underlying `<Action>` so popover anchors and arbitrary aria attrs work.

**Schemes** (pick by role, not colour): `paper` (the default: the same paper as `Action`, as a circle), `overlay` (on top of a photo), `clear` (no fill until hovered, a control inside another control: a tile's remove button), `floating` (a raised near-opaque disc over a dimmed backdrop: the photo viewer). Each scheme names its own glyph colour, since two text colours in one class string resolve by stylesheet order. Add a scheme when a second control needs a look; don't add one that repeats `paper` in another tint.

**Sizes:** `xs` (20/10px, chip-internal close), `sm` (28/12px, default), `md` (36/16px, prominent chrome), `lg` (40/16px, the photo viewer's arrows). `glyph` draws the glyph at another size's scale (a tile's remove button: `sm` with an `xs` glyph).

**Tooltip and badge.** `tooltip={false}` for none; a string when the tip should be shorter than the accessible name, which must still contain it ("Remove" for "Remove Kitchen", "Notifications" for "Notifications (3 unread)"). `badge` sits over the glyph (the bell's unread count): mark it `aria-hidden` and say the same in `label`. ActionIcon is `relative`, so to place one absolutely, wrap it in a positioned element.

**At the end of a range** (the last turn, the last room) pass `isAtLimit`: the button says it is unavailable, looks it and does nothing, but keeps focus. Never `disabled`, which drops focus from under the person.

**Every dismiss reaches a 24px hit area** (WCAG 2.5.8). Below 24px drawn, a `before:absolute before:-inset-*` pseudo-element pads the target without growing the glyph or the chip: `xs` does it, and so do the hand-rolled clears in `Badge` (16 and 20px) and `SearchInput` (20px).

Hand-roll only when: genuinely unique chrome no scheme matches AND no future repeat (rare — add a scheme instead if reused), or a decorative non-interactive icon badge. Each hand-rolled one carries a `biome-ignore` with the reason: the clears in `Badge` and `SearchInput`, and Home's milestone medals.

**Text links are `<Action variant="link">`.** `scheme` picks the colour (`emerald` default, `inherit` for the surrounding text with an emerald hover, `muted` for ink-softer with a coral-deep hover) and `underline` the line (`hover` default, `always`, `dotted`); size and weight stay at the call site. Like `unstyled`, it keeps the emerald focus ring and skips the disabled dim.

**Filter chips are `ui/ToggleChip`:** `pressed`, an optional `icon` (emoji) or `avatar` (round picture), and `role="switch"` for a single on/off setting. It is the small paper button, and owns `aria-pressed`, which is what turns it mint.

**Canonical icon-glyph size scale — `w-2.5 / w-3 / w-4 / w-5` (10 / 12 / 16 / 20px).** Mirrors ActionIcon's `xs / sm / md` glyph sizes plus `w-5` for large add-tile glyphs. Every FontAwesome glyph — inside ActionIcon or hand-rolled in chrome/content — sizes to one of these. **No off-scale values** (`w-2`/8px, `w-3.5`/14px, arbitrary `w-[14px]`). Pick by role: chip-internal/badge dismiss `w-2.5`; default chrome + dense desktop nav + breadcrumb chevron `w-3`; prominent buttons / care-row glyph / list-row CTA `w-4`; add-tile plus `w-5`. Genuine context tiers are fine **as long as both land on the scale**; a glyph rendered at a non-scale size is the bug. When source-branching (FA-or-emoji in one slot, e.g. CareView), size the FA glyph to match the emoji's rendered size so the slot doesn't jump by source.

### `Action` with a conditional `to`

`Action`'s props are a discriminated union — the link branch requires `to: To`, the button
branch declares `to?: never`. That is what makes passing both `to` and `href` a compile
error. The cost lands on a *dynamically* conditional `to`:

```jsx
<Action to={condition ? undefined : tile.to} onClick={...}>   // ✗ no branch matches
```

The value spans both branches, so TypeScript must pick one at the call site and can't. The
runtime is fine — `Action` dispatches on actual truthiness — but the type can't see that.

**Prefer branching the element over casting the value:**

```jsx
{destination ? (
  <Action to={destination} className={SHARED}>{body}</Action>
) : (
  <Action onClick={handler} className={SHARED}>{body}</Action>
)}
```

Hoist the shared className and children so the two arms stay honest. Where that would
genuinely duplicate a large prop set, `as To` with a comment naming the runtime guarantee
is acceptable — but it is the fallback, not the default, and the comment has to say *why*
the value can't actually be both.

### Icon source — FA vs emoji

App has two icon paradigms, used for different jobs. Don't mix within a category.

- **Font Awesome — chrome / interactive controls.** Sized + recoloured via CSS, themable. Use for: ActionIcon scheme buttons (close, menu, edit, delete, bell), top bar, overflow menu items, Breadcrumb chevrons, SegmentedControl env axes (`faSun` / `faTemperatureHalf` / `faDroplet`). Reach for FA whenever the icon is a button or sits in app chrome.
- **Menu triggers: ⋮ for actions, ☰ for navigation.** Every action/overflow menu (`Menu.Trigger`, room cards, Plant detail, list rows) uses `faEllipsisVertical`, which is `Menu.Trigger`'s default; don't pass an `icon`. `faBars` is reserved for navigation, the top bar's `MainMenu`. Choosing an entry puts focus back on the trigger before the choice runs, so a dialog it opens has somewhere to return to. A menu entry that goes to a page is `<Menu.Item to>`, with `current` on the page you're on; one that does something takes `onClick`.
- **Emoji — identity / content.** Coloured + warm by default, personality-rich. Use for: space icons (couch, kitchen, balcony…), plant species avatars, Step 0 portrait, EmptyState illustration discs, hero-quote emotes, toast confirmations.
- **Care-type icons (💧 water, 🌱 feed) — emoji even in chrome.** Single deliberate carve-out. The water-drop + seedling carry universal care-as-ritual meaning that FA's generic `faDroplet` loses. Applies to RadialWheel spokes, LogCareDialog care-type Segment, CareView log rows, wheel water/feed toast copy.

**Pre-flight when reaching for an icon:** chrome / button / nav? → FA. Identity / illustration / personality? → emoji. Water or feed concept? → emoji even if chrome. Don't introduce a third icon library — emoji + FA covers the full app today, adding a third would split the paradigm again.

### Action surfaces — shared chrome family

Compound action surfaces (Menu dropdown, RadialWheel) read as cousins from the same UI kit, not two different design languages. Same token palette, different intensity by context.

**Shared tokens (all action surfaces use these):**

- Background: `bg-paper`
- Edge / definition: `paper-edge` (1px via ring or border)
- Hover: `mint` (intensity scales with context — see below)
- Focus: `emerald` ring (opacity scales — `/15` inset for form chrome, `/40` outset for tap targets)
- Shadow family: `shadow-warm-sm` / `shadow-warm-md` / `shadow-warm-lg` (pick by lift weight)

**Intensity scales by surface role:**

- **Compact / utility lists** (Menu items) — subtle hover (`bg-mint/50`), reads as content, doesn't compete with the row text. Panel chrome: `shadow-warm-md` + `ring-1 ring-paper-edge`.
- **Celebratory tap targets** (RadialWheel spokes) — punchy hover (`bg-mint` full), reads as ready-to-tap. At-rest: `shadow-warm-sm` + `border border-paper-edge/50`. Primary spoke promotes to `shadow-warm-md scale-110` when emphasised.

**Panel chrome utility:** `@utility action-surface-panel` in globals.css bakes the popover surface recipe (`bg-paper` + warm-md shadow + 1px paper-edge "ring" via box-shadow + `rounded-md` + tight inner padding). Reach for it on any compound dropdown / popover panel. Consumer adds origin / animation / positioning on top.

**Pre-flight before adding a new action surface:** use the same token palette. Intensity (hover opacity, shadow weight) scales with surface role — compact list = subtle, tap target = punchy. Document the role intent in the consumer's className, don't invent a new colour family.

### Forms

**Use `TextInput`, never hand-rolled `<input>`.** Owns label association, hint/error slots, focus ring, `aria-invalid` wiring, 16px font-size. Pass `error` as string for invalid state + message; falsy renders optional `hint`.

**Multi-field error state is `{ field, message }`, not a plain string.** Border highlight + `aria-invalid` + `aria-describedby` only fire on the field that failed.

```jsx
const [error, setError] = useState(null) // { field: 'nickname' | 'space', message }

<TextInput
  label="Nickname"
  error={error?.field === 'nickname' ? error.message : null}
/>
```

**No primitive for the field type yet? Build it in `components/form/`.** Don't hand-roll at the consumer. The "two-or-more" extraction rule still applies — first consumer ships a thin component encoding the same label/error/focus-ring shape as TextInput.

**The border carries focus; the glow is decoration.** A field's 1.5px border is `control-edge` at rest and `emerald` when focused (`coral-edge` → `coral-deep` when invalid), each 3:1 or better on paper. The translucent `focus:ring-emerald/15` glow is 1.2:1, so it can sit on top but never be the only change: a control without a border (`SearchInput`) takes a solid `ring-emerald` instead.

**Focus rings use `focus:ring-inset`.** A 4px outer ring gets clipped by `overflow-hidden` containers (Dialog, scrollable Card.Body). Inset variant lives inside the input border, always visible. One exception: a segment of `SegmentedControl` takes a 2px outset `ring-emerald` that sits in the track's 3px padding, because an inset ring paints under the active pill and vanishes on the selected segment.

### Dialogs

`<Dialog>` IS a Card under the hood (`MotionCard = motion.create(Card)`). Drop `Card.Header / Card.Body / Card.Footer` as direct children — never wrap in another `<Card>`. Dialog owns outer chrome (radius, padding, gap, shadow, focus-trap, close-X).

```jsx
<Dialog open={open} onClose={onClose} title={title}>
  <Card.Header divider={false}>
    <p className="text-lg font-extrabold text-ink">{title}</p>
  </Card.Header>
  <Card.Body scroll={false} className="flex flex-col gap-4">…</Card.Body>
  <Card.Footer divider={false} className="flex gap-2.5">…</Card.Footer>
</Dialog>
```

**Height and focus come with it.** A centred dialog opens at its full height, then follows its content's height smoothly (`ui/AnimatedHeight`), so a list that shrinks or an error that appears never makes it jump; don't animate a dialog's height by hand. `animateHeight={false}` is only for a fixed-height dialog (`AddPlantDialog`) or one whose content animates its own (`WizardDialog`, whose footer rides along). For its first 300ms a height change is applied at once (`useHeightTransition`). Data that adds to a dialog's height is asked for before it opens, as `AddSpaceDialog` does, or the dialog still jumps when it arrives. On close, focus returns to where it was, a text field included. If what opened it has gone, focus goes to the page (`<main>`).

**CRUD dialog title:** plain bold paragraph, `text-lg font-extrabold text-ink`. Not `<Heading variant="display">` (wizard/hero treatment, reads too large in CRUD utility).
**Wizard / hero dialog title:** `<Heading variant="display">` + subtitle OK — surface is doing storytelling.
Don't mix the two within a single dialog tree.

**Delete confirms wait for the server.** The confirm handler `await`s `mutateAsync` and rethrows on failure, so `ConfirmDialog` stays open with Delete re-enabled and a toast says what failed. No optimistic close. A typed-name guard matches the name as displayed (`formatSpaceName` etc.), because that's what the title and hint show. The field is `components/form/TypedConfirmInput`; each domain owns its dialog (`plants/DeletePlantDialog`, `spaces/DeleteSpaceDialog`) rather than inlining `ConfirmDialog` in a page.

**Footer buttons — fixed convention across every dialog.** Cancel is a plain `<Action>` (paper). Primary action uses `variant="primary"` (green); confirming a permanent delete uses `variant="danger"` (solid red). "Action buttons" has the full list. Footer is `flex justify-end gap-2.5` — primary pinned right; Cancel sits next to it in confirm dialogs, or pushed left by `ml-auto` / a `<div className="flex-1" />` spacer in form dialogs that have a third left-aligned slot (e.g. EditPlantDialog's Delete plant). Don't reach for `variant="quiet"` text Cancels — visual drift across surfaces was the original sin.

**File naming — three flavours by suffix:**

| Pattern | Suffix | When | Examples |
|---|---|---|---|
| Record-form (handles add + edit via `record` prop) | `*FormDialog` | Single CRUD form, mode driven by prop. Mirrors Rails `form_with model:`. | `SpaceFormDialog`, `PlantFormDialog` |
| Single-action | `*Dialog` (action) | Fixed intent — confirm, archive, delete | `ConfirmDialog`, `DeletePlantDialog` |
| Multi-step wizard | `*Dialog` (verb-noun) | Multi-step flow, non-form chrome | `AddPlantDialog` |

Don't ship `EditFooDialog` alongside `AddFooDialog` — promote to `FooFormDialog`, prop drives mode. `*Form` (without `Dialog`) is reserved for pure form components NOT wrapped in Dialog.

### Onboarding wizard structure

`/welcome` flow has a specific shape every step follows. Don't invent a new layout per step.

The shell is shared with the modal wizards (`WizardDialog`, AddSpace / AddPlant), so it lives in
`components/wizard/`, not under onboarding:

```
components/wizard/                ← cross-wizard shell
├── WizardCard.tsx                ← outer card shell (SHELL class, layoutId morph)
├── WizardActions.tsx             ← Card.Footer with Back + Continue; extras as children
├── StepTip.tsx                   ← mint-bg italic advice badge
├── StepProgress.tsx              ← progress strip (OnboardingLayout, WizardDialog)
├── WizardTransition.tsx          ← crossfade between steps
└── WizardDialog.tsx              ← modal wizard host

components/onboarding/
├── plants/PlantFormDialog.tsx    ← Step 3-owned
├── stakes/StakeRing.tsx          ← Step 5-owned
├── intentConfig.ts               ← shared logic config
└── Step0Welcome.tsx … Step7Done.tsx  ← step components only at root
```

Every step from 1 to 7 returns (Step 0 is the portrait splash with a single Start button):

```jsx
<form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 gap-4">
  <Card.Header divider={false}>
    <Heading variant="display" subtitle="...">…</Heading>
    {/* StepTip lives here, alongside heading + subtitle — not in Body */}
  </Card.Header>
  <Card.Body className="flex flex-col gap-4">{/* work area */}</Card.Body>
  <WizardActions onBack={onBack} continueLabel={...} continueDisabled={...} />
</form>
```

Even non-mutation steps wrap in `<form>` — Enter-to-submit + `type="submit"` for free.

A dialog only one step uses lives in that step's folder (`onboarding/plants/PlantFormDialog`). A dialog the app already has is reused from its domain folder, not copied: Step 2 opens `spaces/SpaceFormDialog`.

### Client directory layout

Organised by *role*, not feature. Don't invent new top-level folders without a real reason.

```
client/src/
├── api/              # fetch wrapper (client.ts), query-key registry, profileCache
├── components/
│   ├── ui/           # general-purpose primitives
│   ├── form/         # form-specific primitives
│   ├── wizard/       # multi-step shell shared by onboarding and WizardDialog
│   ├── <domain>/     # plants/, spaces/, journal/, today/… sub-components by owner
│   └── *.tsx         # domain components at root
├── context/          # React contexts + providers (AuthContext, SpaceActionsContext)
├── errors/           # named Error subclasses, one per file (ValidationError…)
├── hooks/            # custom hooks (useAuth, useFormSubmit)
├── layouts/          # route layout shells
├── pages/            # route-level pages
├── personality/      # personality copy pools (heroQuotes)
├── scene/            # the only 3D code: plain TypeScript and three.js, no React
├── types/            # Zod schemas + inferred types, one file per domain noun
├── utils/            # pure helpers; care/, date/, home/, journal/, plant/ by subject
├── App.tsx           # route table + provider tree + QueryClient defaults
├── main.tsx          # ReactDOM entry
└── globals.css       # Tailwind @theme + @utility
```

Rules: contexts in `context/` not `components/`; errors in `errors/` named after condition not HTTP code, no barrel export, catch with `instanceof`; hooks in `hooks/` even if just wrapping `useContext`; no colocation (no `Foo.test.tsx` next to `Foo.tsx`).

**Helpers stay out of `components/`, and imports point one way.** A plain `.ts` file under `components/` is a helper in the wrong folder: put it in `utils/`, `hooks/` or `types/`. The only exceptions are a feature's own config (`ALLOWED_COMPONENT_CONFIG` in `check/test-layout.mjs`). `hooks/` and `utils/` never import from `components/`: move the shared part down, or pass it in. `context/` isn't covered, because `ToastContext` draws the toast itself.

**3D code lives in `scene/` and nowhere else.** It is plain TypeScript, the only code that imports three.js (about 160 kB compressed), and it imports no React, components, hooks or API code. It is reached through three doors: the house component, `components/House.tsx`, by a dynamic `import()` and `import type` only, the development-only picture page (`client/pictures.html`), and its own tests in `tests/scene/`. The GritQL rule `scene-wall` fails any other import of three.js or of a `scene/` file, type-only imports included. A scene object makes its materials and geometry when asked, never when a file is imported, and frees them in `dispose`. Rules both sides need (a picture's name, later the order of rooms) are plain functions in `utils/`.

**Plant pictures are rendered by hand and committed.** `npm run pictures` (`scripts/plant/render-pictures.mjs`) draws the 168 plant pictures, the shut house's two (lights on and off) and the eight kinds of room on the rail from `scene/` in headless Chromium and writes them to `client/public/plants/`, with their fingerprint in `utils/plant/pictureVersion.ts`, which every picture address carries (`?v=`) so a browser drops its old copy. Run it after any change to a plant model, a posture, the shut house, a room's walls or furniture, or the light, and commit the pictures with it; `tests/utils/plant/pictures.test.ts` fails on a missing or extra file and on a stale fingerprint, but no test compares pixels, so a model changed without re-rendering goes unseen. Look the pictures over at `/pictures.html` (`?view=states` for the states alone, `?view=house` for the shut house, `?view=rooms` for the rooms).

**In `utils/` and `scripts/`, a subject with two or more files gets a folder,** and the file names drop the word, as sub-component files do under their parent: `utils/care/status.ts`, not `careStatus.ts`; `scripts/check/comments.mjs`, not `check-comments.mjs`. A general helper (`motion`, `pluralize`) or the only file on its subject (`spaceIcons`) stays at the root; the second file on a subject makes the folder and moves the first. Exported names keep the full word (`careLine`, `plantAgeLabel`), so a call site still reads by itself. The repo-root `scripts/*.sh` are commands and stay flat.

### TypeScript

The migration is complete: `allowJs` is off and no `.js` / `.jsx` is left under `client/src` or
`client/tests`. Design: `docs/tech-design-docs/v2/2026-09-09-typescript-migration-design.md`.

**`.tsx` only when the file contains JSX.** Hooks that return JSX-free values stay `.ts`,
even in `hooks/`. Utils, types, config → `.ts`.

**`import type` for type-only imports.** `verbatimModuleSyntax` is on, so this is enforced,
not stylistic. Biome's `useImportType` auto-fixes the ones you forget.

**Domain schemas live in `src/types/`, one file per domain noun.** A Rails model gets a
file named after it; a cross-cutting concept that isn't a Rails model gets one too —
`FieldError` lives in `form.ts`, alongside `plant.ts`. No barrel `index.ts` — same rule as
`errors/`. Import the file you need.

**Zod is the source of truth; the type is inferred.** Export the schema and derive the
type from it — never hand-write a type that restates a schema, or the same shape lives in
two places.

```ts
export const plantSchema = z.object({ /* … */ })
export type Plant = z.infer<typeof plantSchema>
```

Not every file is a schema file. `form.ts` holds a UI-only type that never crosses the
network boundary, so there is nothing to validate. Schemas are for shapes that arrive from
the server, and the rules below govern those files specifically.

- **Validate, never transform.** No `.transform()` to camelCase, no `z.coerce.date()`.
  Field names mirror `as_json` exactly, snake_case preserved — the server owns the shape
  and a rename layer is a second place to drift.
- **Dates are `z.string()`.** They arrive as ISO strings and are never parsed. Formatting
  stays in `utils/care/status.ts`.
- **`z.object`, not `z.looseObject`.** Unknown keys are stripped, so a field added to
  `as_json` but missed in the schema fails to *compile* at the call site, rather than
  existing at runtime while TypeScript denies it.
- **`.parse()`, not `.safeParse()`, in every environment.** A throw becomes a TanStack
  Query error and the page renders its error state. Safe because stripping means additive
  Rails changes never throw — a throw is genuinely breaking drift, which should be visible.
- **Responses are parsed; request bodies are not.** Mutation inputs are guarded at compile
  time and re-validated by the server; parsing outbound payloads catches nothing the other
  two miss.
- **`api/client.ts` takes the schema as an argument**, not a caller-supplied type parameter
  — `request(path, schema)` returns `z.infer<typeof schema>`. A bare `request<T>(path)`
  type-checks green while checking nothing.
- **Literal unions still mirror Rails constants** (`waterStatusSchema`, `lightLevelSchema`,
  `careTypeSchema`). The keys are duplicated; what changed is the failure mode — drift now
  throws at the boundary with the offending value, instead of surfacing as an unhandled
  branch downstream. The modifier *values* stay server-side.

**`unknown` plus narrowing over `any`.** A literal `any` needs a comment saying why — which
clears the comment bar, since "why this is untyped" is a constraint the code can't express.
`@ts-expect-error`, never `@ts-ignore`: the former fails once the underlying problem is fixed.
The same comment requirement covers `as unknown as X` — a strictly stronger assertion than `any`.

**Timer handles are `ReturnType<typeof setTimeout>`, never `number`.** `@types/node` is in
`types` (for `process.env` in the Playwright config), and its `setTimeout`/`setInterval`
overloads win over the DOM ones — they return `Timeout`, not `number`. Don't "fix" this by
dropping `node` from `types`.

**Compound components use `Object.assign`.** Expando assignment (`Card.Header = Header`) type-checks
fine on a plain `function Card()`, but errors (`TS2339`) once the base is a `forwardRef`/`memo`
result. Write `export default Object.assign(Card, { Header, Body, Footer, Meta })` uniformly so the
pattern doesn't change depending on how a given component happens to be declared.

**Polymorphic components take a discriminated union, not a widened prop bag.** `Action` renders
`Link` / `<a>` / `<button>` by branch, so its props are a union with `to?: never` / `href?: never`
members that stop callers passing both. Components forwarding into it (`ActionIcon`) inherit
that union rather than re-declaring one.

**A type says what can really arrive. `?` is not a safety net.** `note?: { kind?: string }` claims two
things may be missing; when neither can be, every reader has to handle cases that never happen, and
the compiler stops telling us which ones do.

- **Always there → required.** No `?`, so no check downstream.
- **Can be empty → `| null`** (`.nullable()` in a schema), matching what the server sends. The type names
  the case and the caller must deal with it, in a guard clause.
- **`?` only when leaving it out is a real choice:** an optional component prop (`className?`), or a
  field sent on some requests and not others. Not for "might be null", and not to quiet the compiler.
- **`.optional()` in a schema** only when the server leaves the key out of some responses (a species' `community`,
  sent only by `GET /species/:id`).

**`useState` with a null initial value needs an explicit generic.** `useState(null)` infers
`null` and rejects every later set. The form-error pattern becomes
`useState<FieldError | null>(null)`.

### Tests

Tests live in `client/tests/`, mirroring `client/src/` one-for-one. `src/hooks/useFormSubmit.ts` → `tests/hooks/useFormSubmit.test.tsx`.

- `.test.tsx` / `.test.ts` — Vitest (RTL, `renderHook`, `vi.mock`)
- `.spec.ts` — Playwright, under `tests/pages/` or `tests/e2e/`

Two extensions are how Vitest and Playwright tell their files apart — don't cross.
No `.test.jsx` / `.spec.js` remain; don't add new ones.

The 3D scene is tested without a graphics card: tests build models and check what is in them, and never make a renderer. There are no picture-comparison tests anywhere: CI draws in software and a laptop on its graphics card, so pixels never match.

Playwright specs import `test` from `tests/helpers/test.ts`, not `@playwright/test`. It serves
captured payloads for the routes Rails proxies to Open-Meteo and Perenual and blocks every
other origin, so CI never depends on a third party. The global teardown deletes the
`test-<uuid>@example.com` users `registerUser` creates.

**A spec that reaches Home has the Simple view saved, unless it is about the house.** A new account
gets the house, which draws in software in CI and has no list to read. `registerUser` saves the
Simple view by itself; a spec about the house saves House once onboarding is done (`saveHomeView`,
or in the script that sets up its rooms), so no house is drawn on the way, and skips where the
browser gives no WebGL2 (`tests/helpers/webgl.ts`).

### Extract as you go

First use: inline. Second use: extract — that's the signal. Don't wait for three. Name for the job, not the shape (`useFormSubmit`, not `useAsyncHandler`). Extraction is part of the current ticket — not a followup.

**Delete what you replace, in the same PR.** `npm run lint` fails on a file, export or package nothing uses, and code only its own test uses counts as unused. So a helper arrives with its first user, not a ticket early. Unused component props aren't caught: look for those in the reuse check.

### Enforced by tooling

What a tool fails on, and what only review catches. A rule moves from review to tool when it
keeps coming back in review.

| Rule | Checked by |
|---|---|
| Biome recommended (incl. `useImportType`) | `npm run lint` in CI; `lint.sh` auto-fixes |
| `import type` for type-only imports | TypeScript `verbatimModuleSyntax` (`tsconfig.json:12`) |
| Responses validated with Zod `.parse` | `request(path, schema)` requires a schema and parses (`request` in `api/client.ts`) |
| RuboCop + rubocop-rails, incl. `Rails/I18nLocaleTexts` | `rubocop` in CI; `lint.sh` runs `-A` |
| No hand-written 404 (`render` / `head` with `:not_found`) and no `find_by(id:)` on a scope in a controller; `find` raises and `ApplicationController` answers. `find_by` on a bare model passes (the signed-in user, a catalogue species) | RuboCop `Plantcare/HandWrittenNotFound` |
| No ternary as a hash value or array element in a Ruby literal: name it on the line above. Keyword arguments pass | RuboCop `Plantcare/TernaryInLiteral` |
| Brakeman, bundler-audit, `npm audit --audit-level=high` | CI `security` jobs and `lint.sh` |
| No nested ternaries (`noNestedTernary`) | Biome |
| No ternary hidden in another's branch behind `??`, a call or a template. JSX, functions and classes inside the branch are fine | GritQL `no-hidden-ternary` |
| No ternary as a value inside an object or array literal, spread or template string included; one inside a function, a call's arguments or JSX nested in the literal is fine. Reports the first per property or array, so re-run after a fix | GritQL `no-ternary-in-literal` |
| No barrel files (`noBarrelFile`, `noReExportAll`) | Biome |
| No `@ts-ignore` (`noTsIgnore`); no `any` without a `biome-ignore lint/suspicious/noExplicitAny: <why>` | Biome, both errors |
| ui/ imports no domain components, `hooks/`, `api/`, `context/` or `types/` | Biome `noRestrictedImports` override on `src/components/ui/`; the app-agnostic hooks carry a `biome-ignore` with the reason |
| No "Loading…" text in JSX | GritQL `no-loading-text` |
| No literal `queryKey` arrays outside `queryKeys.ts`, including inside a ternary or other expression (`queryKey: cond ? [...] : …`, a QueryClient method's first argument) | GritQL `query-keys-registry` |
| No `sm:` / `md:` / `lg:` / `min:` (or their `max-` / `min-` forms) breakpoint prefixes in class strings; `desktop:`, `xl:` and `2xl:` are fine | GritQL `no-phone-breakpoints` |
| No `text-coral` / `text-sunshine` as a text colour (they fail AA on paper; text uses `coral-deep` / `sunshine-deep`, and `on-coral` on a coral fill, PR #158) | GritQL `no-fill-colour-text` |
| No bare `border-coral` / `ring-coral` / `outline-coral` (2.7:1 on paper; a meaningful edge uses `coral-edge`; a tint like `ring-coral/20` passes) | GritQL `no-coral-edge-fill` |
| An `<Action variant="unstyled">` whose only child is a FontAwesome glyph (and maybe a `Tooltip`) → `ActionIcon`, whatever its class string, a constant included | GritQL `action-icon` |
| No `!` override where the primitive has an option: `!text-[18px]` on a `Heading` (`variant="section"`), `!flex-none` / `!overflow-visible` on a `Card.Body` (`scroll={false}`), `!shadow-none` / `!p-0` on a `FileTabs.Panel` (`bare`). `components/ui/` is exempt; other overrides (`!text-[13px]` on DayGroup's Heading, Medallion, Action, Dialog) are not covered yet | GritQL `no-primitive-overrides` |
| No all-literal `style={{…}}` | GritQL `no-literal-inline-style` |
| FontAwesome glyphs on the `w-2.5 / 3 / 4 / 5` scale | GritQL `glyph-scale` |
| Hand-rolled eyebrow (`text-[10px]` + `font-extrabold` + `uppercase` + `tracking-[0.14em]`) → `eyebrow-label` | GritQL `eyebrow-label` |
| Dialog Cancel is the paper button, never quiet, green or red | GritQL `dialog-cancel` |
| No pill drawn by hand on an unstyled `Action` (`rounded-full` + `px-` + `bg-`), and no height, padding, text, colour, radius, border or shadow class on a styled one. Reads the classes written in the tag: a class string kept in a constant is review-only | GritQL `one-button-look` |
| Rest parameters are `...kwargs`, never `...rest` | GritQL `no-rest-name` |
| `.safeParse` only in `AchievementsListener` (a cable payload can't throw into a query) and schema tests | GritQL `safe-parse` |
| Single-letter names (beyond `i/j/k`, `a/b`, `x/y`, `z`) | GritQL `single-letter-names`, error |
| No page lookups in `src/`: `document.getElementById`, `querySelector(All)`, `getElementsBy…`, through `document.body` or `ownerDocument` too, and no `.closest(…)`, which a tool can't tell apart from a climb out of the component. `main.tsx`, `utils/focus.ts` and `scene/` are exempt; searching from an element you hold passes. A `parentElement` climb is review-only | GritQL `no-document-lookup` |
| A `pathname` is never compared with `'/'` outside `utils/address.ts`: Home has more addresses than that, so ask `isHomePath`, or `isWholeHome` for Home with nothing opened | GritQL `home-path` |
| No room's or plant's address written as a template string outside `utils/address.ts`; the pictures under `/plants/` (`.webp`) pass. One joined with `+` is review-only | GritQL `place-address` |
| three.js and `scene/` are imported only from `src/scene/` and `tests/scene/`, and in `components/House.tsx` by dynamic `import()` or `import type` alone: anywhere else plain, sub-path, type-only, re-exported, inline `import()` types and dynamic `import()` all fail, and in `House.tsx` plain, side-effect and re-exported imports do | GritQL `scene-wall` |
| The scene's colours equal their stylesheet tokens or `--scene-*` values, and every `--scene-*` is used | `tests/scene/colours.test.ts` |
| A picture exists for every plant shape, state and nature, for the shut house's two and for every kind of room, none left over, and the fingerprint matches the files | `tests/utils/plant/pictures.test.ts` |
| Motion timings from the tokens: no literal `duration` / `ease` / `stiffness` / `damping` values in object literals, no `duration-<n>`, `duration-[…]` or `ease-in` / `ease-out` / `ease-linear` / `ease-[…]` classes. `utils/motion.ts` and `tests/` are exempt | GritQL `motion-tokens` |
| Pages, menus and dialogs hold together at 1024 to 2560px: nothing too wide, no overlapping controls, no text cut off by accident, dialog buttons reachable in a 600px-tall window. Only the screens listed in the spec | Playwright `overflow.spec.ts` (`tests/helpers/layout.ts`) |
| Home's cards and title stay in sight while its two views change places | Playwright `house.spec.ts` |
| A dialog holds one height while it opens. Only the dialogs listed in the spec | Playwright `dialogs.spec.ts` |
| No unused files, exports or packages, and no package used without being listed. Code only a test uses is unused; an export used in its own file, and types, pass. Exceptions go in `client/knip.json`, with the reason here: `lefthook` runs from the git hook, which CI doesn't install, so nothing there points to it; `src/scene/picturePage.ts` is a production entry because `pictures.html` loads it and Knip reads only `index.html` | Knip (`lint:unused` in `npm run lint`): once over everything, once over the app without its tests |
| `hooks/` and `utils/` import nothing from `components/` | Biome `noRestrictedImports` override |
| No plain `.ts` files under `components/`, beyond the listed feature configs | `check/test-layout.mjs` |
| Tests mirror `src/` under `client/tests/` | `check/test-layout.mjs` in `npm run lint` |
| Every `src/` file with runtime exports has a test | `check/test-layout.mjs`, **warning**, with an allow-list for entry points and Playwright-covered pages |
| No value handed through two components that don't use it, or to one component by two routes that don't ("Prop drilling"). An action built twice is review-only | `check/prop-drilling.mjs` in `npm run lint` and lefthook |
| No hand-written memoisation; every component compiles | React Compiler + `check/react-compiler.mjs` in `npm run lint` |
| PR body has `## Summary`, `## Screenshots`, `## Test plan`; no Claude attribution footer or trailer, and no Claude artifact links, in the body, the PR's commits or its added lines | `pr-hygiene.yml` in CI |

GritQL plugins live in `client/biome-plugins/`. Allow-list a single site with a
`biome-ignore lint/plugin: <why>` comment above it (`{/* … */}` inside JSX); the reason is the
point, so write one a reviewer would accept.

**Pre-commit hook.** `lefthook.yml` at the repo root runs Biome on staged client files, the
test-layout, comment and prop-drilling checks, and RuboCop (in the `api` container) on staged Ruby files, in well under a
second. `npm install` in `client/` installs it; `cd client && npx lefthook install` if it's
missing. It is a fast first pass, not the gate: `./scripts/lint.sh` still runs last.

**CI.** `./scripts/lint.sh --check` runs the same checks as the `lint` and `security` jobs.
Each workflow ends in a rollup job (`api-ci-passed`, `client-ci-passed`) that fails when any
job it needs failed or was cancelled, and passes when the path filter skipped them;
`pr-hygiene` is the third. Those three are the checks to require on `main`, so they are never
renamed. Slow jobs wait for quick ones: in `client.yml`, `unit` (Vitest) waits for `lint`,
`security` and `build`, and `e2e` (the Rails stack and Playwright, three workers) waits for `unit`; in `api.yml`,
`test` waits for `lint` and `security`. A failed check skips everything after it, and the rollup
still goes red. Tests run on pull requests only: a push to `main` runs lint, build and security,
plus `browser-cache`, which keeps the Playwright browser cache saved where every PR can read it.
Every job has a `timeout-minutes`. A browser test that passed only on a retry is listed in the
`e2e` job's summary.

Review-only: everything else here, including naming beyond single letters, comments,
render-branching helpers (beyond the ternary rules above), the component buckets beyond ui/'s
imports, dialog conventions beyond Cancel, the icon paradigm, the Prefetch list, the four card
states, and the Rails controller rules without a row above. The pre-commit gate's review triad is where they're
caught.
