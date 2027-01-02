# Rootine 🌱

**Smart plant care assistant** — watering and feeding schedules that adapt to each plant's species *and* the room it actually lives in, instead of one-size-fits-all reminders.

Rails 8 API + React SPA in a monorepo. Actively developed toward a public beta.

> The codebase is named `PlantCare` for historical reasons; the app-facing brand is **Rootine** (root + routine).

## What it does

- **Your home, in 3D** — the front page is a cutaway house built from the user's own rooms. The plants standing in it are the ones that need care today: bring one forward for a quick look and its care, or point at a room to light it. A simple view lists every room and plant, for anyone who prefers it or whose browser can't draw the house.
- **Environment-aware scheduling** — each plant's watering and feeding cadence is derived from its species' base needs, adjusted by the light, temperature, and humidity of the space it lives in. Users answer environment questions once *per room*, not per plant. Change a room's conditions and every plant in it reschedules automatically.
- **Space-aware recommendations** — the species encyclopedia matches plants to the user's actual rooms by light and humidity ("great for your bedroom"), turning the catalogue into buying advice.
- **Plant personality** — species carry traits (`dramatic`, `prickly`, `chill`, `needy`, `stoic`) that drive emotes, colour accents, and status copy, for a warmer, less clinical UI.
- **Species reference** — browse a curated catalogue with PostgreSQL full-text search, backed by live lookups against the Perenual API (cached to respect its rate limit).
- **Care journal** — a timeline and calendar of every watering, feeding, and photo, per plant and across the whole collection.
- **Guided onboarding** — a multi-step wizard sets up rooms and plants and seeds the first schedule.
- **Photos, achievements, notifications** — Active Storage photo uploads, milestone achievements, and an in-app notification inbox.

## Screenshots

**Home** — the house, with the plants that need care today called out, the week's care, your milestones and the weather.

![Home: the house in 3D, the next few days and milestones](docs/screenshots/home.jpg)

| Pointing at a room | The simple view |
|---|---|
| ![The Living Room lit, with its actions](docs/screenshots/home-room.jpg) | ![Every room and plant as a list](docs/screenshots/home-simple.jpg) |

**Plant detail** — a radial care wheel, personality-driven copy, and a schedule the server computes from species data × the plant's environment.

![Plant detail](docs/screenshots/plant-detail.jpg)

| Encyclopedia — recommendations by space | Journal |
|---|---|
| ![Encyclopedia by space](docs/screenshots/encyclopedia-by-space.jpg) | ![Journal calendar](docs/screenshots/journal.jpg) |

## Engineering highlights

- **DHH-style Rails** — fat models, skinny and nested controllers, no service-object or policy-gem sprawl. Authorization is enforced at the query layer: every request scopes through `current_user` associations, so URL tampering resolves to nothing.
- **The server owns the business logic** — schedule maths lives only in the Rails models. The client reads computed fields via `as_json` and never re-derives them, so the two can't silently drift.
- **Custom JWT auth** — a short-lived access token held in memory plus a refresh token in an httpOnly cookie, with server-side revocation.
- **Typed to the boundary** — the client is TypeScript under `strict`, with Zod schemas parsing every API response. Field names mirror `as_json` exactly rather than being transformed, so a Rails change that breaks the contract throws at the boundary with the offending value instead of surfacing as an undefined three components away.
- **Considered React data layer** — TanStack Query with a single source-of-truth query-key registry and deliberate cache-invalidation rules per mutation. Memoisation is left to the React Compiler; hand-written `useMemo`/`useCallback` need a measured reason.
- **3D that stays out of the way** — three.js lives behind one folder and loads only when the house is shown. The drawing stops when nothing moves, lowers its own detail on a machine that can't keep up, and hands over to the simple view if the graphics card gives out.
- **User time zones** — the browser's zone is saved on sign-in and the server computes "today" in it, so schedules, streaks and the daily sweep follow the user's calendar day rather than UTC.
- **Standards enforced by tooling, not memory** — conventions that used to live only in review are lint rules:
  - twenty-two GritQL plugins for Biome (one button look, 3D code kept behind its own wall, elements reached through refs and not page lookups, no `!` overrides on `Heading`, `Card.Body` or `FileTabs.Panel` where the primitive has an option, registry-only query keys, no phone breakpoints, coral edges at 3:1, no "Loading…" text, `ActionIcon` over hand-rolled icon buttons, the icon glyph scale, no single-letter names, no ternaries inside object or array literals or hidden inside another ternary, motion timings from shared tokens, and more);
  - nine custom RuboCop cops (standard CRUD actions only, no `skip_before_action`, no duplicate `before_action`, no foreign keys in `params.expect`, Boolean-cast env flags, validation messages in the locale file, comment standards, no hand-written 404s, no ternaries inside hash or array literals);
  - a layout check (tests mirror `src/`, never colocated; no helper files among the components) and one-way imports from hooks and utils;
  - an unused-code check (Knip: files, exports and packages nothing uses, counting code only a test uses);
  - a React Compiler bail-out check;
  - a comment check (no comments inside multi-line constructs, no ticket references, banners or unowned TODOs);
  - a prop-drilling check (a value handed through two components that don't use it, or to one component by two routes, belongs in a context).
- **CI gate on every PR** — RuboCop, Brakeman, Bundler Audit, Biome, `tsc`, `npm audit`, Minitest, Vitest and Playwright, rolled up into one required `api-ci-passed` and `client-ci-passed` check per workflow, plus a `pr-hygiene` check on the PR itself (required sections, no AI attribution).

## Stack

- **Backend** — Rails 8 (API-only), PostgreSQL 17, Redis, Sidekiq, custom JWT auth
- **Frontend** — React 19 with the React Compiler, TypeScript (strict), Vite, TanStack Query, Zod, React Router, Tailwind v4, Biome (Node 24.24.0, pinned in `.nvmrc`), three.js for the house and its plants
- **Tests** — Minitest + fixtures (API), Vitest + Playwright (client)
- **External** — Perenual API for species data (cached, 100/day free tier)
- **Dev** — Docker Compose, host UID/GID volume mounts, lefthook pre-commit hooks

## Quick start

First-time setup:

```bash
./scripts/install.sh
```

Then:

```bash
docker compose up
```

Web client at `http://localhost:5173`, API at `http://localhost:3000`.

After pulling changes that touch `client/package-lock.json`, restart the client. It reinstalls its dependencies when the lockfile or Node version no longer matches its `client_node_modules` volume:

```bash
docker compose restart client
```

If that install fails, the client container exits. Offline: reconnect, then `docker compose up -d client`. `package.json` and the lockfile out of step: `docker compose run --rm --no-deps client npm install` to bring the lockfile back in line, then `docker compose up -d client`.

A `Gemfile.lock` change needs a rebuild instead, because gems are baked into the image: `docker compose build api sidekiq && docker compose up -d api sidekiq`.

The pre-commit hook (lefthook) runs Biome, the test-layout, comment and prop-drilling checks, and RuboCop on staged files. Install it once per clone with `cd client && npx lefthook install`.

## Scripts

| Script | Purpose |
|---|---|
| `./scripts/install.sh` | One-shot setup — generates `.env`, builds, migrates, seeds |
| `./scripts/lint.sh` | Lint and auto-fix (`--write`, the default). `--check` reports without writing and runs exactly what CI runs: RuboCop with the custom cops, Brakeman, Bundler Audit, Biome with the GritQL rules, the layout, React Compiler, comment, prop-drilling and unused-code checks, `tsc` and `npm audit` |
| `./scripts/run_tests.sh [api\|client]` | Run test suite |
| `./scripts/reset_db.sh` | Drop, create, migrate, seed |
| `./scripts/console.sh` | Rails console |
| `./scripts/bash.sh` | Shell into API container |
| `./scripts/migrate.sh` | Run pending migrations |
| `./scripts/rollback.sh` | Roll the last migration back |
| `./scripts/npm_install.sh [args]` | Run npm in the client container, e.g. `install <pkg>` (default `install`) |

## Repo layout

```
api/           Rails 8 API
client/        React frontend (Vite)
docs/          Tech design docs, tickets, implementation plans
scripts/       Docker dev helpers
CLAUDE.md      AI collaboration instructions (project + code style)
```

## Deploying

There's no production image yet; that's the next infrastructure ticket. Whatever hosts it needs the following.

**Environment variables** (beyond the database, Redis, `JWT_SECRET` and `PERENUAL_API_KEY` in `.env.example`):

| Variable | Purpose |
|---|---|
| `FORCE_SSL` | `true` behind a TLS-terminating proxy: turns on `force_ssl`/`assume_ssl` and marks the refresh cookie `secure`. Off by default for VPN/Tailscale access. |
| `CORS_ORIGINS` | Comma-separated origins allowed to call the API (the web client's URL). |
| `SIDEKIQ_WEB_USERNAME` / `SIDEKIQ_WEB_PASSWORD` | HTTP Basic credentials for `/sidekiq`. Outside development the dashboard is only mounted when both are set. |

**On each deploy:** run migrations (`bin/rails db:migrate`) and ship the API and client together; the client validates every response, so a mismatched pair fails loudly.

**Once, after the migration that adds `species.image_source_url`:** run `bin/rails species:copy_images` to copy existing Perenual images into Active Storage (Perenual's image links expire).

**Sidekiq must run with its cron schedule** (`api/config/schedule.yml`, UTC):

| Job | When | What |
|---|---|---|
| `NotificationsSweeperJob` | 07:00 | Care-due notifications and daily achievements (plant anniversaries), judged in each user's zone |
| `RainCheckJob` | Hourly | Waters outdoor plants from yesterday's rain and holds today's watering when rain is forecast, once a day per person from 5am their time. One Open-Meteo request each |
| `NotificationsPurgeJob` | 03:30 | Deletes notifications read more than 90 days ago |
| `TokensPurgeJob` | 03:45 | Deletes expired, revoked or used refresh and password-reset tokens after 30 days |

Still open before a public deployment: `trusted_proxies` (rate limiting behind a proxy), the Action Cable allowed origins, and refresh-token rotation.

## Contributing

Conventions live in [`CLAUDE.md`](CLAUDE.md) and are largely enforced by the linters above. PRs use the template in `.github/pull_request_template.md` (Summary, Screenshots, Test plan) and need the three required checks to pass. `main` is protected: merge commits only, no force pushes.

## Status

Work in progress. The backend is feature-rich and fully tested. On the frontend, onboarding, care scheduling, the journal, notifications, achievements and the species encyclopedia (with space-aware recommendations) have all shipped, and the client is fully TypeScript. Home opens as the house in 3D: rooms to point at, their actions, the plants that need care today, a plant brought forward in place for a quick look and its care, and a shut house, lights on or off, for when there is nothing to show, which opens as the first room arrives. A browser that can't draw it, or anyone who prefers a list, gets the simple view: every room and plant, each plant a picture rendered from its 3D model, in the posture of its health and its nature. The web app is desktop-only (1024px and up, with one top bar across every page; mobile will be a separate app), and every transition runs on one shared set of motion timings.

The app is part-way through its third design. Home, search and the top bar are on it; the other pages still wear the second. Next up:
- the room and plant levels, reached by stepping in from the house;
- the journal, species and account pages in the new design.

A public beta follows.

## License

MIT — see [LICENSE](LICENSE).
