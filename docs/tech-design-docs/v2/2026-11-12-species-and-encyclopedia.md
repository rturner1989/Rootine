# Species and the Encyclopedia

**Author:** Rob · **Date:** 2026-11-12 · **Status:** As-built
**Built in:** seed catalogue (`6d29b87`), Perenual sourcing (#26, #29), TICKET-057 staleness (#63), Encyclopedia R6: browse and community backend (#89), frontend (#92), space matching (#93), Perenual throttle (#163), refresh reschedules plants (#165), self-hosted images (#167), batched search lookup (#171)

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 5, 7 and 9.
> **Asking what Perenual costs us, or what a bigger plan would change?** Read 5.11.

## 1. Outline

**What it does.** Species are the reference data behind every plant: how often it wants water and
food, what light and humidity suit it, whether it's safe for pets, and its personality. The
Encyclopedia lets people browse the species we hold, filter them, see how other growers keep each
one, find which of their rooms suit it, and search the wider Perenual library.

**How it works.**

- Two tiers. A small **local catalogue** (seed rows, plus every Perenual species someone has opened)
  is browsed and grouped. **Search** spans the local catalogue first, then the whole Perenual library (§5.1).
- Perenual is rate-limited to 100 requests a day, so every call is cached, deduped, debounced or
  throttled, and every failure falls back to local data (§5.2). We are on its free plan, which also
  withholds details for most indoor species (§5.11).
- Species images are copied into our own storage, because Perenual's links expire (§5.10).
- Community figures come from our own users' plants, shown only above a 5-grower privacy floor (§5.6).
- Unknown pet safety is never shown or filtered as safe (§5.7).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Local catalogue | Every `species` row: 15 seeded (`source: 'seed'`) plus Perenual species persisted on first open (`source: 'perenual'`, `external_id` = Perenual id). 17 in dev. |
| Search result | A Perenual hit not yet persisted: a `SpeciesSearchResult` with `id: nil` and a `perenual_id`. It becomes a `Species` row when opened. |
| Suggested levels | A species' needs mapped onto the space vocabulary (`low/medium/bright`, `dry/average/humid`). These drive Add Plant defaults and space matching. |
| Grower | A distinct user with at least one plant of the species. |

## 3. What exists

- **Catalogue reads:** `Species.popular_payload`, `.browse`, `.browse_facets`, `.browse_grouped_by_spaces` (`api/app/models/species.rb:135–166`). §5.3–5.5
- **Perenual sourcing:** `Species.search_with_api`, `.find_or_fetch_from_api`, `#refresh_if_stale!` (`species.rb:202–254`), on top of `PerenualClient` (`api/app/clients/perenual_client.rb`), which shares the `ApplicationClient` Faraday base. §5.1–5.2
- **Images:** the `Species::RemoteImage` concern (`api/app/models/species/remote_image.rb`), `CopySpeciesImageJob`, `RemoteImageClient` and `rake species:copy_images`. §5.10
- **Community stats:** `Species#community_stats` (`species.rb:326`). §5.6
- **Endpoints:** `GET /api/v1/species` with four read modes, `GET /api/v1/species/:id` (or `lookup?perenual_id=`), and `GET /api/v1/species/:species_id/suitability`, which no screen calls yet. §7
- **Client:** `/encyclopedia` (grid, filters, By space view, search) and `/encyclopedia/species/:id`; the onboarding and Add Plant species picker. Query keys live under `species` in `client/src/api/queryKeys.ts`, the Perenual lookup's included (`queryKeys.species.perenual(perenualId)`, `['species', 'perenual', id]`).

## 4. Front-end behaviour

### 4.1 Browse is local; search reaches everything

- **What:** The grid is headed "Popular species" and shows the local catalogue, ranked by grower count. Typing swaps the grid for search results: local matches first, then Perenual hits. Opening a Perenual hit persists it, after which it appears in the grid.
- **Why:** The catalogue is deliberately small. Bulk-seeding hundreds of Perenual species (about ten days of the daily quota) was declined, and the header was reframed so it doesn't promise more than the grid holds (PR #92). Whether the Encyclopedia becomes a comprehensive catalogue or embraces a curated shelf is an open product decision (memory: encyclopedia identity, 2026-07-23).

### 4.2 Search sits on the page, is debounced, and lives in the address

- **What:** Find a plant has its own search field under the heading. Search fires 300ms after typing stops, here and in the species picker. The query is kept as `?q=` (`useSearchQueryParam`), replacing the history entry while typing, so a reload or a link arrives with the search filled in. While a search is on, the filters and the Grid / By Space switch step aside.
- **Why:** Before this, typing "rose" cost three Perenual calls, and the free tier is 100 a day (`f90e60a`; `useSearchQueryParam.ts:21`). The page passes the one settled query down, because a second debounce lower in the tree sent "fe" and then "fern" (TICKET-124). The field moved out of the sidebar when the sidebar went. It's debounced rather than deferred because the value triggers a network call (CLAUDE.md "Deferred rendering").

Search everything (the dialog in the top bar) is a third place that searches species, and the only one that never reaches Perenual: `useLocalSpeciesSearch` sends `scope=local`, under its own key `['species', 'local', query]`, so its answers never mix with the full search's. Its last row opens this page with the same text searched. See the v3 shell doc §6.3 and §8.4.

### 4.3 A species page never goes blank while refreshing

- **What:** Plant Detail's Species tab renders the species it already has, and refreshes in the background with a spinner on the tab.
- **Why:** The refresh can call Perenual, and a blank tab while it does read as broken (TICKET-057, #63).

## 5. Decisions and justifications

### 5.1 Local first, Perenual second, persist on open

- **What:** Search returns up to 10 local matches (pg_search on common and scientific name, prefix plus trigram), then Perenual results, capped at 20 (`species.rb:202`). Results already among the local matches are dropped by `external_id`; the rest that we already hold are swapped for their stored rows in one `where(external_id: …)` (#171). Opening a hit persists it as a `Species`.
- **Why:** Local rows carry community data and link by id. Previously a term with any local match never reached Perenual, so plants outside the catalogue couldn't be found (`cc7e715`).

### 5.2 Spending the Perenual budget carefully

- **What:**
  - Search responses are cached 24 hours per normalised query (`perenual_search:<query>`).
  - Search is filtered to indoor plants, and "(group)" cultivar rollups are dropped.
  - Every client failure returns `[]` or `nil`, never an exception, and is logged by its class alone because Faraday's message quotes the URL with the API key. `PerenualClient` sets a 3-second open and 8-second read timeout, so a hung Perenual lands in the same path (`perenual_client.rb:9`, #167).
  - Searches and `perenual_id` lookups are throttled to 30 per IP per 15 minutes; past that the API answers 429 (`config/initializers/rack_attack.rb:105`, #163).
  - If details fail when a hit is opened, we save a fallback row built from what our own search returned for that id, with default 7-day watering and 30-day feeding (`Species.build_from_summary`). Each search result is kept for 48 hours (`perenual_summary:<id>`), a day longer than the search. With no summary, the lookup is a 404.
  - A `perenual_id` must be a plain number of up to 10 digits; anything else is a 404 and never reaches Perenual (TICKET-122).
- **Why:**
  - The free tier is 100 calls a day, and one details call per opened species used it up fast. When details hit a 429, onboarding used to get stuck on a 404 (`a21fff8`).
  - The fallback's name and image never come from the request: every user sees a saved species, so a request could otherwise add a made-up one (TICKET-122).
  - The id becomes part of the URL we call, so an unchecked one could reach other Perenual endpoints and spend the quota (TICKET-122).
  - The fallback row has no `details_synced_at`, so it counts as stale and refreshes itself on its next open (§5.8).
  - Indoor only, because the app tracks plants kept in rooms (confirmed 2026-11-12).
  - Rollups are umbrella entries, not species (`perenual_client.rb:109`).
  - Search and lookup run inside web requests, so a slow provider must fail fast rather than hold the request open (#167).
  - The quota is shared by every user, so one client looping on search or lookup would starve everyone else for the rest of the day (#163).

### 5.3 The popular list

- **What:** `POPULAR_NAMES` holds six beginner-friendly, iconic species. The seed flags matching rows `popular`, and the bare index serves them, cached an hour as `species:popular:v3` (`species.rb:102`). Changing `Species#as_json` means bumping that key (CLAUDE.md "Server-side caches"): it moved to `v2` when `image_url` started serving our copy (#167), and to `v3` when `shape` was added. A popular species' image copy also deletes the entry.
- **Why:** These are empty-state picks for the species picker (`species.rb:57`). The cache exists because on a cold cache the fetch landed after the 220ms step animation and the results popped in (`4a3e1d7`). Room for up to 10, and a usage-driven "popular", are noted in memory (popular species expand).

### 5.4 Browse ranks by growers, filters in Ruby

- **What:** Browse loads the whole local catalogue, filters by pet-safe, difficulty and light, and sorts by distinct grower count, then name. Light filters in Ruby because it's a derived value, not a column.
- **Why:** The catalogue is small, so in-memory filtering is fine until pagination is needed (`species.rb:147`). That's tied to the encyclopedia rework, and the approach is set in CLAUDE.md "Pagination".

### 5.5 Matching species to a user's spaces

- **What:**
  - A species fits a space when its suggested light is at most the space's light, and its humidity is within one step of the space's.
  - `Species#suitability_for` holds that rule (`species.rb:302`). It gives a space a tier and says what is off: nothing off is `fits`, one condition off is `could_work`, both off is `would_struggle`. Grouping keeps the species whose tier is `fits` (TICKET-115).
  - Temperature isn't used.
  - The ranks are their own constants, not taken from `Space::*_MODIFIERS`.
  - Only the user's active spaces are grouped.
  - A species can appear under several spaces, and a space with no matches still shows.
- **Why:**
  - More light than needed is fine, but humidity fails both ways: a fern dries out, a cactus rots.
  - Every species suggests `average` temperature, so it can't tell species apart (spec 2026-07-23, §Match rule).
  - The grouped view and the suitability endpoint read one rule, because two definitions of fit would drift (server foundations doc §8.10).
  - The modifiers are schedule multipliers, and ranking by hash order would be fragile (`species.rb:85`).

### 5.6 Community figures with a privacy floor

- **What:** `community_stats` returns grower count, median days between waterings, typical light and kept-on-schedule %, or `nil` below 5 growers. It's cached 24 hours as `species:<id>:community:v1`. The median runs in Postgres and counts a gap only when a person made both waterings; one with rain at either end is left out. Plants with no trackable schedule are left out of the on-schedule figure entirely.
- **Why:**
  - Below 5 growers the numbers describe one or two identifiable people, not a pattern (`species.rb:51`, PR #89).
  - An encyclopedia tolerates day-old figures (`species.rb:322`).
  - The median needs every watering log, which shouldn't be pulled into Ruby (`11b370b`).
  - Counting `:unknown` plants as on schedule inflated the figure with plants nobody cares for. This was caught in review (PR #89).

### 5.7 Pet safety is three-state

- **What:** `poisonous_to_pets` is nullable, and `pet_safe` is true, false or `nil`. The UI shows `nil` as "Unknown", and the pet-safe filter matches only `false`, never `nil`. Perenual's `0/1` is cast before branching.
- **Why:** An unknown species must never be presented as safe for pets (`species.rb:155`, PR #89). Ruby treats `0` as truthy, so an uncast non-toxic `0` read as toxic (`c8f3790`).

### 5.8 Perenual species refresh after 7 days

- **What:** Opening a Perenual species whose details are older than 7 days, or never synced, re-fetches and overwrites its attributes. `popular`, `image_source_url` and the id are kept, and so are `family` and `plant_type` when Perenual leaves them out. On failure it leaves Perenual alone for an hour, so repeated opens don't spend the quota (TICKET-122), and shows what we have (`species.rb:262`). Seed rows have no `external_id` and never refresh. When a refresh changes `watering_frequency_days` or `feeding_frequency_days`, the species' plants run `Plant#recalculate_schedule!` (`species.rb:132`, `:396`, #165).
- **Why:**
  - `details_synced_at` is the cache, so no second cache layer is needed (TICKET-057, #63).
  - `Plant` only recalculates when its own species or space changes, so a new base frequency would otherwise leave every plant on the old interval (confirmed 2026-11-12, #165).

### 5.9 Derived fields

- **Shape:** `shape` is one of eight forms a species' plants are drawn in. `Species::Shape` works it out from the scientific name, then Perenual's type, then the family, on every read; nothing is stored. A name no rule places is `leafy`, and is logged when it is saved. How it was decided: `../v3/2026-12-23-shell-and-simple-view.md` §8.1.
- **What:** Perenual's care fields map onto our vocabulary: watering days, light requirement, humidity, difficulty and personality. Tolerant light ranges land on `medium`. Personality is a rule over drought tolerance, maintenance and watering (`perenual_client.rb:207`).
- **Why:** Personality drives the visual layer (CLAUDE.md "Plant Personality"). The mapping is a first-pass heuristic, not sourced, to tune as personality work deepens (confirmed 2026-11-12). `medium` is a neutral starting point the user can adjust (`species.rb:67`).

### 5.10 Images are copied into our storage

- **What:**
  - When a species' `image_url` changes, `CopySpeciesImageJob` downloads it into an Active Storage `image` and records the URL it came from in `image_source_url` (`remote_image.rb:19`, `:26`).
  - `as_json` serves the Rails proxy URL once copied, and the remote URL until then; the journal's plant thumbnails do the same (`remote_image.rb:52`).
  - Only HTTPS URLs on Perenual, Wasabi or Wikimedia hosts are fetched (`remote_image.rb:14`), up to 10 MB.
  - 429s, 5xx and connection failures retry with backoff, up to 5 attempts. A 403 or a non-image body leaves the remote URL in place.
  - A signed link compares without its query string, so a re-signed URL doesn't copy again (`remote_image.rb:46`).
  - Lists preload the attachment.
  - Existing rows are backfilled once with `bin/rails species:copy_images`, which queues a copy for every species that needs one.
- **Why:**
  - Perenual hands out storage links that expire, so a catalogue image went blank some time after it was saved (backlog #104, #167).
  - The host list keeps the server from fetching whatever URL a species row holds (#167).
  - Giving up is safe: the species keeps its remote URL and the next refresh or backfill queues another copy (`copy_species_image_job.rb:6`).
  - Proxy rather than redirect, for the same reason as plant photos (`remote_image.rb:51`).

### 5.11 The plan we are on, and what a larger one changes

- **What:** We use Perenual's free plan: 100 calls a day for all users together, and detail responses only for species ids up to 3000. Above that it answers `429 Please Upgrade Plan`.
- **What spends a call:**

  | When | Calls | Softened by |
  | ---- | ----- | ----------- |
  | A search query not seen in the last 24 hours | 1, even when local matches exist (§5.1) | the 24-hour cache, the 300ms debounce (§4.2) |
  | Opening a species we have not saved | 1, for its details | it is saved on that first open |
  | Opening a saved Perenual species whose details are over 7 days old, or were never fetched | 1 | the hour's pause after a failure (§5.8) |
  | Seeded species, the browse grid, the popular list, room fit | 0 | |

- **What the id limit does** (counted 2026-12-23): Perenual's indoor catalogue, which is all that search reaches, is 381 species in 154 genera, 13 pages of its list. 226 of them (59%) have ids above 3000.
  - Opening one saves the fallback row (§5.2): water every 7 days, feed every 30, personality `chill`, and no light, humidity, difficulty or pet safety. Every plant of that species is scheduled from those defaults, and room fit treats it as medium light (`species.rb:284`).
  - It was never synced, so every later open asks for its details again, at most once an hour, and is refused each time.
- **What a larger plan changes with no change to the code:** details arrive for every id, so each fallback species replaces its defaults the next time it is opened, and its plants are rescheduled (§5.8).
- **What is sized for 100 calls a day, and changed by hand:** the throttle (`config/initializers/rack_attack.rb:105`), the search cache (`SEARCH_TTL`, `perenual_client.rb:12`) and the refresh age (`STALE_AFTER`, `species.rb:97`).
- Perenual reports the calls left today in an `x-ratelimit-remaining` header. Nothing reads it.
- **Why:** The free plan fits a personal project, and the seeded catalogue exists because of its quota (confirmed 2026-12-23). How the app should use the plant database before it is offered to other people is unassigned work, listed in `../v3/carried-forward.md`.

## 6. Impact on other areas

**Other screens**

- **Onboarding and Add Plant:** the species picker uses the popular list and search. Opening a hit persists it, and the suggested levels prefill the space questions.
- **Plant Detail:** the Species tab reads `GET /species/:id`, which may refresh the species (§5.8).
- **Scheduling:** `watering_frequency_days` and `feeding_frequency_days` are the base of every plant's interval (scheduling doc §5.1), and a refresh that changes them reschedules the species' plants (§5.8).

**Existing data**

- Deleting a species unlinks its plants rather than deleting them (`dependent: :nullify`). Those plants lose their schedule (scheduling doc §5.7).
- Changing the community or popular payload shape needs a cache-key bump (§5.3, §5.6).
- Deploying the image copy needs `bin/rails db:migrate` (`image_source_url`) and then `bin/rails species:copy_images` once (§5.10).

## 7. APIs

### 7.1 `GET /api/v1/species`: five read modes

- **Access:** authenticated (`BaseController`).
- **`q=<text>`:** search (§5.1). An array of species, plus Perenual results shaped `{ id: null, perenual_id, common_name, scientific_name, image_url, source: "perenual" }`, whose `image_url` is still Perenual's. Throttled (§5.2): 429 `{ error }` with `Retry-After`.
- **`q=<text>&scope=local`:** an array of up to 10 species we hold, `[]` for a blank `q`. Never calls Perenual, so it isn't throttled (`rack_attack.rb:111`). `scope=local` wins over every other mode; any other `scope` is ignored.
- **`browse=1`:** `{ species: [...], facets: { pet_safe, difficulty: {…}, light: {…} } }`. Optional `pet_safe=true`, `difficulty=a,b`, `light=a,b`.
- **`browse=1&group=spaces`:** `{ groups: [{ space, species: [...] }] }` over the current user's active spaces.
- **No params:** the popular list (cached, §5.3).

### 7.2 `GET /api/v1/species/:id` and `GET /api/v1/species/lookup?perenual_id=…`

- **Response:** `Species#as_json(community: true)`: the reference fields, `image_url` (our proxy path once copied, §5.10), `shape` (§5.9), `pet_safe`, the `suggested_*_level`s, `plant_levels`, and `community` (`null` below the floor).
- **Lookup** takes `perenual_id` and nothing else (§5.2). It's throttled with search (§5.2).
- **Errors:** 404 `{ error: 'Not found' }` for an unknown id, a `perenual_id` that isn't a plain number, or when Perenual has nothing and no recent search returned the species.

<details><summary>Example response (community block)</summary>

```json
{
  "id": 3,
  "common_name": "Snake Plant",
  "pet_safe": false,
  "suggested_light_level": "medium",
  "suggested_humidity_level": "average",
  "community": {
    "grower_count": 7,
    "median_watering_days": 13,
    "typical_light": "medium",
    "kept_on_schedule_pct": 86
  }
}
```

</details>

### 7.3 `GET /api/v1/species/:species_id/suitability`

- **Access:** authenticated; only the current user's active spaces.
- **Response:** `{ spaces: [{ space, fit, light, humidity }] }`, best tier first, then by name ignoring case (§5.5). `light` is `ok` or `too_dark`; `humidity` is `ok`, `too_dry` or `too_humid`. No spaces gives an empty list.
- **Errors:** 404 `{ error: 'Not found' }` for a species not in the local catalogue.
- **Side effects:** none. Unlike §7.2 it never calls Perenual, so a stale species stays stale.

## 8. Schema

| Table | Columns that matter | Constraints, indexes, notes |
| ----- | ------------------- | --------------------------- |
| `species` | `common_name`, `scientific_name`, `watering_frequency_days`, `feeding_frequency_days`, `light_requirement`, `humidity_preference`, `poisonous_to_pets`, `difficulty`, `personality`, `popular`, `source`, `external_id`, `details_synced_at`, `image_url`, `image_source_url`, `family`, `plant_type` | `watering_frequency_days` > 0, `personality` required, `poisonous_to_pets` nullable (unknown), pg_search over the names. `image_source_url` (migration `20261217200737`) is the URL the attached `image` was copied from (§5.10). `family` and `plant_type` (migration `20261223100000`) are Perenual's, nullable, and not in `as_json`. |

## 9. Known gaps

Recorded during the backfill.

- **The Encyclopedia's identity is undecided:** a comprehensive catalogue or a curated shelf (§4.1). Pagination waits on that.
- **Most indoor species have guessed care** on the free plan: 226 of 381 (§5.11).
- **A species above the free range asks for its details again once an hour while people open it,** and is refused (seen 2026-12-23 for id 7352; `species.rb:280`). Whether Perenual counts a refused call against the day's quota is not known.
- **Holding the whole indoor list locally would cost 13 calls.** §4.1's "about ten days of the daily quota" assumed a details call for every species; on this plan only 155 of the 381 have details to fetch. Not decided.
- **The free plan's terms of use** need reading before the app is offered to other people.
