# Home and Search: Server Additions Implementation Plan

> **For agentic workers:** built inline, task by task, with superpowers:executing-plans, not by the default subagents: tasks 1, 3 and 4 all edit the species model, so they cannot run side by side. Subagents review. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A species says its shape, a person can list their milestones, species can be searched without calling the plant database, and a plant carries one small photo.

**Architecture:** Four additive changes to existing resources. Shape is worked out from a genus table in a plain class each time it is asked for, never stored. The list, the local search and the photo extend the existing achievements, species and plants endpoints.

**Tech Stack:** Rails 8 API, PostgreSQL, Active Storage (libvips), Rack::Attack, Minitest.

**Ticket:** [TICKET-123](../../tickets/v3/TICKET-123.html). **Spec:** [v3 shell and the Simple view](../../tech-design-docs/v3/2026-12-23-shell-and-simple-view.md) §8.1 to §8.4, §8.9, §9, §10, §11 step 1.

**Branch:** `ticket-123-home-server`, off the docs branch that carries the spec. Written against `main` at 4fc3239.

## Global Constraints

- Additive: no existing field, status or order changes, and nothing in `client/` changes.
- Rules live on models, REST actions only, no service object, no stored shape.
- No test or check calls the plant database.
- In each task the code comes first, then its tests. Commits come after the full gate, one per task.
- Test command, from the repo root: `docker compose exec -T -e RAILS_ENV=test api bin/rails test <paths under test/>`. Expected every time: 0 failures, 0 errors.
- Fixed values are constants (`SHAPES`, `LOCAL_SCOPE`, the two photo sources, the thumbnail size), never repeated strings.
- Comments say why, never what, and never sit inside a hash or list (`Plantcare/CommentStandards`), the shape tables included.
- Reused, not rebuilt: `Achievement.recent` (`achievement.rb:47`) and the envelope in `achievements/unseen_controller.rb:12`; the `search` scope (`species.rb:103`); `rails_storage_proxy_url`, as in `plant_photo.rb:61`; test helpers `with_throttling` (`test/support/throttling.rb:11`) and `without_perenual_key` (`test/support/perenual_key.rb:5`).

## Review Focus

Inputs the spec does not spell out, each pinned by a test in the task named.

- A photo of a type that cannot be resized: the plant list still answers, with the full image (Task 4).
- A plant whose latest photo is deleted: the one before it is used (Task 4).
- A name starting with a real "x", such as Xanthosoma: not cut (Task 1).
- `scope=local` sent in a request body or by HEAD: limited and searched by the same rule (Task 3).
- The same species saved again each week by a refresh: its unknown name is logged once, not weekly (Task 1).

## File Structure

**Create:**
- `api/db/migrate/*_add_family_and_plant_type_to_species.rb`: two nullable string columns
- `api/app/models/species/shape.rb`: the four tables and the lookup, beside `species/remote_image.rb`
- `api/app/models/concerns/proxied_image.rb`: an attached image with its full and thumbnail addresses
- `api/test/models/species_shape_test.rb`, `api/test/fixtures/files/indoor_genera.csv`

**Modify:**
- `api/app/models/species.rb`: shape, the log line, family and type kept on refresh, local search, cache key
- `api/app/models/plant.rb`, `plant_photo.rb`, `species/remote_image.rb`: the plant's photo
- `api/app/clients/perenual_client.rb`: hands over family and type
- `api/app/controllers/api/v1/`: achievements, species, plants and dashboard controllers; `api/config/routes.rb`
- `api/config/initializers/rack_attack.rb`: the exemption for local searches

---

### Task 1: Family, type and shape

**Files:**
- Create: `api/db/migrate/*_add_family_and_plant_type_to_species.rb`, `api/app/models/species/shape.rb`
- Modify: `api/app/models/species.rb`, `api/app/clients/perenual_client.rb`
- Test: `api/test/models/species_shape_test.rb` (new), `api/test/models/species_test.rb`, `api/test/clients/perenual_client_test.rb`, `api/test/fixtures/files/indoor_genera.csv` (new)

**Interfaces:**
- Produces: `Species::SHAPES`, `Species#shape` → String; `Species::Shape.match(scientific_name:, plant_type:, family:)` → String or nil.

- [ ] Migration, then `db:migrate` in development and test. Refresh the schema comments on the model and fixture.
- [ ] `PerenualClient#build_species` sets `family: data['family'].presence` and `plant_type: data['type'].presence`. `Species.build_from_summary` sets `family` from the raw summary; `SpeciesSearchResult`'s JSON does not change.
- [ ] `refresh_if_stale!` leaves out a blank `family` or `plant_type` when it assigns the fresh attributes (`species.rb:251`).
- [ ] `Species::SHAPES = %w[leafy trailing rosette strappy tree fern cactus bushy]`, `DEFAULT_SHAPE = 'leafy'`.
- [ ] `Species::Shape.match(scientific_name:, plant_type:, family:)` returns a shape, or nil at rule 5. Words are `scientific_name.to_s.downcase.scan(/[[:alpha:]-]+/)` with a leading `x` dropped; the scan already drops "×", quotes and brackets. The genus and family tables are written as lists under each shape and turned into a lookup once.
- [ ] `Species#shape` is the match or `DEFAULT_SHAPE`, and is in `as_json` after `personality`. An `after_save` logs a warning when `scientific_name` changed, is present and matched nothing.
- [ ] `POPULAR_CACHE_KEY = 'species:popular:v3'`.
- [ ] Write the tests below, then run `test/models/species_shape_test.rb test/models/species_test.rb test/clients/perenual_client_test.rb`. Expected: 0 failures, 0 errors.

**Tests:**
- The 15 seeded species have these shapes and all match a rule. The test empties the table and loads the real seed file, so the seed file needs no change and a new seed without a pinned shape fails.

  | Shape | Seeds |
  | --- | --- |
  | leafy | Monstera Deliciosa, Peace Lily, ZZ Plant, Calathea, Philodendron |
  | trailing | Pothos, String of Pearls |
  | rosette | Aloe Vera |
  | strappy | Snake Plant, Spider Plant |
  | tree | Fiddle Leaf Fig, Rubber Plant, Jade Plant |
  | fern | Boston Fern |
  | cactus | Cactus |

- Every genus in `indoor_genera.csv` (154) has a row. No genus is listed twice; every value is in `SHAPES`.
- Exception beats genus, genus beats type, type beats family; unknown and nil names are `leafy`.
- "× Fatshedera lizei", "×Citrofortunella microcarpa" (tree), "x Citrofortunella microcarpa" (tree), "ficus PUMILA" and "Ficus pumila 'Minima'" (trailing) match their plain names.
- "Xanthosoma" is not cut to "anthosoma".
- Saving an unknown name logs once; saving that species again with the name unchanged logs nothing; a blank name logs nothing.
- A refresh with no family or type keeps both; one with new values replaces them; a species built from a summary has its family.
- The popular list is stored under `v3` with `shape` on each species.

---

### Task 2: Milestones list

**Files:**
- Modify: `api/config/routes.rb`, `api/app/controllers/api/v1/achievements_controller.rb`
- Test: `api/test/controllers/api/v1/achievements_controller_test.rb`

**Interfaces:**
- Produces: `GET /api/v1/achievements` → `{ achievements: [...] }`. TICKET-127 reads it.
- Consumes: nothing from Task 1.

- [ ] Route `resources :achievements, only: [:index, :update]`. `index` renders `{ achievements: current_user.achievements.recent }`.
- [ ] Write the tests below, then run `test/controllers/api/v1/achievements_controller_test.rb`. Expected: 0 failures, 0 errors.

**Tests:** newest first with ties broken by id; seen and unseen, splash and toast kinds all listed; another person's never; 401 signed out; `[]` with none.

---

### Task 3: Local species search and its limit

**Files:**
- Modify: `api/app/models/species.rb`, `api/app/controllers/api/v1/species_controller.rb`, `api/config/initializers/rack_attack.rb`
- Test: `api/test/controllers/api/v1/species_controller_test.rb`, `api/test/integration/request_limits_test.rb`

**Interfaces:**
- Produces: `Species.search_local(query)`, `Species::LOCAL_SCOPE`; `GET /api/v1/species?q=…&scope=local`. TICKET-125 calls it.
- Consumes: nothing from Task 1; its results carry `shape` once that is in.

- [ ] `Species.search_local(query)`: `[]` when blank, else `search(query).with_attached_image.limit(SEARCH_LOCAL_LIMIT)`. `search_with_api` uses it for its own local half.
- [ ] `Species::LOCAL_SCOPE = 'local'`. First line of `index_payload`: `return Species.search_local(params[:q]) if params[:scope] == Species::LOCAL_SCOPE`.
- [ ] The `species_perenual/ip` limit skips a request whose path is exactly `/api/v1/species`, whose `scope` equals `LOCAL_SCOPE` and which has no `perenual_id`. Both sides read parameters the same way (`controller_params`), so what is exempt is what the controller treats as local.
- [ ] Write the tests below, then run `test/controllers/api/v1/species_controller_test.rb test/integration/request_limits_test.rb`. Expected: 0 failures, 0 errors.

**Tests:**
- Saved species only, with `PerenualClient.new` stubbed to fail the test if called; blank `q` is `[]`; `browse=1` and `group=spaces` lose to it; `scope=LOCAL` and `scope[]=local` behave as today.
- 31 local searches are answered; the 31st ordinary search is a 429; so is the 31st lookup carrying `scope=local`, and the 31st list request carrying `scope=local` and a `perenual_id`. HEAD and a parameter sent in the body follow the same rule.

---

### Task 4: Plant photo

**Files:**
- Create: `api/app/models/concerns/proxied_image.rb`
- Modify: `api/app/models/plant.rb`, `plant_photo.rb`, `species/remote_image.rb`, `api/app/controllers/api/v1/plants_controller.rb`, `dashboard_controller.rb`
- Test: `api/test/models/plant_test.rb`, `species_image_test.rb`, `api/test/controllers/api/v1/plants_controller_test.rb`, `dashboard_controller_test.rb`

**Interfaces:**
- Produces: `Plant#photo` → `{ source:, url: }` or nil; `Plant.with_display_records`. The house step reads `photo`.
- Consumes: nothing from Tasks 1 to 3.

- [ ] `ProxiedImage` concern: `has_one_attached :image` with a `:thumbnail` variant, `resize_to_fill` at `THUMBNAIL_PIXELS = 160` each way; `image_proxy_path`; `thumbnail_proxy_path`, which falls back to the full image when the file is a type that cannot be resized. `PlantPhoto#image_url` and `Species#display_image_url` read from it and return what they do today.
- [ ] `Plant has_one :latest_photo`, ordered by `taken_at` then `id`, newest first, using `DISTINCT ON (plant_id)`. Checked against development data: one query for a whole list, and the right photo per plant. A plain `has_one` would load every photo of every plant.
- [ ] `Plant::OWN_PHOTO = 'own'` and `SPECIES_PHOTO = 'species'`. `Plant#photo` returns `{ source: OWN_PHOTO, url: }`, else `{ source: SPECIES_PHOTO, url: }`, else nil. It is in `as_json`.
- [ ] A `Plant` scope, `with_display_records`, replaces the three copies of the `includes` in the plants and dashboard controllers and adds the photo.
- [ ] Write the tests below, then run `test/models/plant_test.rb test/models/plant_photo_test.rb test/models/species_image_test.rb test/controllers/api/v1/plants_controller_test.rb test/controllers/api/v1/dashboard_controller_test.rb`. Expected: 0 failures, 0 errors.

**Tests:**
- Latest by `taken_at` even when uploaded first; a tie goes to the higher id; no own photo gives the species picture: a thumbnail when stored, its source address when not; neither gives null; no species gives null.
- Deleting the latest photo falls back to the one before.
- An image that cannot be resized gives the full address, not an error.
- `image_url` on photos and species is unchanged.
- The plant list and the dashboard take the same number of queries for one plant with photos as for four.
- Tests check the address only; CI has no libvips.

---

### Task 5: Gate and PR (heavy tier)

- [ ] Real requests in development against each new shape, with a throwaway user, including fetching one thumbnail to prove it is a 160 px square. No plant database calls.
- [ ] Rob has read and agreed the shape of each genus (appendix).
- [ ] Run `./scripts/run_tests.sh api`. Expected: "API Tests (Minitest) passed".
- [ ] `/comment-audit`, then `/dhh-rails-reviewer`; fix what they find in the branch.
- [ ] `/sync-tech-design-doc` on the docs below, and the `CLAUDE.md` examples.
- [ ] `./scripts/lint.sh` last, then one commit per task.
- [ ] `/code-review high` on the branch diff, and the reuse check by name. Known before starting: `User#avatar_url` (`user.rb:380`) builds the same kind of address for a differently named attachment; it stays, listed as a follow-up.
- [ ] Merge the docs branch in, re-run the tests, push, and open the PR on the docs branch. Body: where it sits in the stack, `## Summary`, `## Screenshots` ("None: nothing on screen changes", since `pr-hygiene` requires the heading) and `## Test plan`.
- Accessibility, React review and browser check: not applicable, nothing on screen changes.

---

## Docs in the same branch

- `docs/tech-design-docs/v2/`: `2026-11-12-species-and-encyclopedia.md` (§3, §5.1 to §5.3, §5.8, §5.9, §5.11, §7.1, §8), `2026-11-12-plants.md` (§7.1), `2026-12-17-achievements.md` (its §7 says the list was removed in #171), `2026-12-17-journal-and-photos.md` (§5.6).
- Moved line references to `species.rb`, `plant.rb`, `perenual_client.rb` and `rack_attack.rb` across `docs/tech-design-docs/` and the v3 doc.
- `CLAUDE.md`: two examples name `species:popular:v2`.

## Risks

- **Cached copies on deploy:** old popular entries lack `shape`; the new key avoids them.
- **First thumbnail of a large photo** is made during the request that asks for it. No screen asks yet; the house step decides whether to make them ahead of time.
- **A wrong shape** is one word moved in one file, and shows within an hour for popular species.

## Self-Review

- **Spec coverage:** §8.1 and §8.2 are Task 1, §9.2 Task 2, §8.4 and §9.1 Task 3, §8.3 and §9.4 Task 4, §10 Task 1. Every acceptance criterion in the ticket has a test or a step in Task 5.
- **Standards:** checked against both `CLAUDE.md` files. The photo association, the scope and the callback were run through RuboCop with the project's own cops: no offences.
- **Names:** each method and constant is spelled the same in every task that uses it.

---

## Appendix A: the shape of each genus

Draft for Rob to read. Species counts are from the plant database's indoor catalogue, 23 December 2026. The code holds the final table (`api/app/models/species/shape.rb`).

### Exceptions, looked at before the genus

| First two words | Shape | Why |
| --- | --- | --- |
| Ficus pumila | trailing | creeping fig; other figs are trees |
| Dracaena trifasciata, Dracaena angolensis, Dracaena masoniana | strappy | snake plants, moved into Dracaena from Sansevieria |
| Senecio rowleyanus, Senecio radicans, Senecio macroglossus | trailing | string of pearls, string of bananas, wax ivy |
| Philodendron hederaceum, Philodendron scandens | trailing | heart-leaf philodendron, under its two names |
| Plectranthus scutellarioides | bushy | coleus; other Plectranthus here trail |
| Tradescantia andersoniana | strappy | garden spiderworts, upright clumps |
| Euphorbia trigona, Euphorbia ingens | cactus | columns that look like a cactus |

### Worth a second look

- **Schlumbergera and Hatiora** (Christmas and Easter cactus): `trailing`. They are cacti, but arch and hang; the `cactus` shape is a column with arms.
- **Ficus elastica** (rubber plant): `tree`, like the other figs. The 3D spike drew it as `leafy`.
- **Begonia** (29 species): `bushy`. Big-leaved kinds such as Begonia rex would suit `leafy`.
- **Zamioculcas** (ZZ plant): `leafy`. No shape is a close match.
- **Zamia** (cardboard palm): `tree`, to agree with the plant database's "Palm or Cycad". A young one has no trunk.
- **Orchids**: `strappy`, except Ludisia, which is grown for its leaves.

### When the genus is not listed

| The plant database's type | Shape |
| --- | --- |
| Fern | fern |
| Vine | trailing |
| Palm or Cycad | tree |
| Cactus | cactus |
| Orchid | strappy |

| Family | Shape |
| --- | --- |
| Cactaceae | cactus |
| Arecaceae, Cycadaceae, Zamiaceae | tree |
| Aspleniaceae, Athyriaceae, Davalliaceae, Dryopteridaceae, Nephrolepidaceae, Polypodiaceae, Pteridaceae | fern |
| Bromeliaceae | rosette |
| Orchidaceae | strappy |
| Araceae, Marantaceae | leafy |

Anything else is `leafy`, and is logged when saved.

### Genera

#### leafy: big leaves on stems (20)

| Genus | Example species | Known as | Species |
| --- | --- | --- | --- |
| Aglaonema | Aglaonema commutatum | Philippine evergreen | 5 |
| Alocasia | Alocasia amazonica | elephant's ear | 9 |
| Anthurium | Anthurium andraeanum | anthurium | 3 |
| Aphelandra | Aphelandra squarrosa | zebra plant | 1 |
| Caladium | Caladium bicolor | angel wings | 1 |
| Calathea | Calathea lancifolia | rattlesnake plant | 4 |
| Codiaeum | Codiaeum variegatum | croton | 2 |
| Dieffenbachia | Dieffenbachia seguine | dumb cane | 1 |
| Eucharis | Eucharis amazonica | Amazon lily | 1 |
| Goeppertia | Goeppertia roseopicta | goeppertia | 1 |
| Lilium | Lilium 'Touching' | orienpet lily | 1 |
| Ludisia | Ludisia (group) | jewel orchid | 1 |
| Maranta | Maranta leuconeura var. erythroneura | prayer plant | 3 |
| Medinilla | Medinilla magnifica | showy medinilla | 1 |
| Monstera | Monstera deliciosa | Swiss cheese plant | 2 |
| Philodendron | Philodendron bipinnatifidum | horsehead philodendron | 5 |
| Spathiphyllum | Spathiphyllum (group) | peace lily | 2 |
| Stromanthe | Stromanthe sanguinea | stromanthe | 2 |
| Tacca | Tacca leontopetaloides | batflower | 1 |
| Zamioculcas | Zamioculcas zamiifolia | ZZ plant | 2 |

#### trailing: a mound with vines hanging down (24)

| Genus | Example species | Known as | Species |
| --- | --- | --- | --- |
| Aeschynanthus | Aeschynanthus radicans | lipstick plant | 1 |
| Asarina | Asarina procumbens | trailing snapdragon | 1 |
| Ceropegia | Ceropegia linearis ssp. woodii | string of hearts | 1 |
| Clerodendrum | Clerodendrum thomsoniae | bleeding heart | 1 |
| Columnea | Columnea microcalyx | columnea | 1 |
| Cymbalaria | Cymbalaria aequitriloba | cymbalaria | 1 |
| Epipremnum | Epipremnum aureum | golden pothos | 2 |
| Episcia | Episcia cupreata | flame violet | 1 |
| Glechoma | Glechoma hederacea | creeping Charlie | 1 |
| Hatiora | Hatiora x graeseri | Easter cactus | 1 |
| Hedera | Hedera colchica | Persian ivy | 9 |
| Hemigraphis | Hemigraphis alternata | red ivy | 1 |
| Hoya | Hoya carnosa | wax plant | 2 |
| Hydrocotyle | Hydrocotyle vulgaris | pennywort | 1 |
| Ipomoea | Ipomoea batatas SWEET CAROLINE BEWITCHED GREEN WITH ENVY | sweet potato vine | 2 |
| Jasminum | Jasminum polyanthum | jasmine | 1 |
| Passiflora | Passiflora 'Incense' | passion flower | 2 |
| Pellionia | Pellionia repens | trailing watermelon begonia | 1 |
| Plectranthus | Plectranthus australis | Swedish ivy | 12 |
| Schlumbergera | Schlumbergera buckleyi | Christmas cactus | 2 |
| Scindapsus | Scindapsus pictus 'Argyraeus' | satin pothos | 1 |
| Sutera | Sutera cordata | bacopa | 1 |
| Syngonium | Syngonium podophyllum | American evergreen | 2 |
| Tradescantia | Tradescantia (Andersoniana Group) 'Blushing Bride' | spiderwort | 20 |

#### rosette: pointed leaves from the centre (8)

| Genus | Example species | Known as | Species |
| --- | --- | --- | --- |
| Aechmea | Aechmea fasciata | urn plant | 1 |
| Aeonium | Aeonium undulatum | stalked aeonium | 1 |
| Aloe | Aloe harlana | aloe | 3 |
| Cryptanthus | Cryptanthus (group) | cryptanthus | 2 |
| Dionaea | Dionaea muscipula | Venus fly trap | 4 |
| Guzmania | Guzmania lingulata | scarlet star | 1 |
| Neoregelia | Neoregelia carolinae f. tricolor | blushing bromeliad | 1 |
| Vriesea | Vriesea splendens | vriesea | 2 |

#### strappy: tall upright blades (22)

| Genus | Example species | Known as | Species |
| --- | --- | --- | --- |
| Allium | Allium cepa | onion | 2 |
| Aspidistra | Aspidistra elatior | cast-iron plant | 1 |
| Calanthe | Calanthe 'Kozu Spice' | orchid | 1 |
| Cattleya | Cattleya (group) | orchid | 1 |
| Chlorophytum | Chlorophytum amaniense | St. Bernard's lily | 4 |
| Clivia | Clivia miniata | Natal lily | 1 |
| Cymbidium | Cymbidium (group) | orchid | 1 |
| Cyperus | Cyperus alternifolius 'Variegatus' | umbrella plant | 4 |
| Dendrobium | Dendrobium (group) | orchid | 1 |
| Hippeastrum | Hippeastrum (group) | amaryllis | 2 |
| Hyacinthus | Hyacinthus orientalis | common hyacinth | 2 |
| Iris | Iris spp. | iris | 1 |
| Ledebouria | Ledebouria cooperi | Cooper’s African hyacinth | 1 |
| Oncidium | Oncidium (group) | orchid | 1 |
| Paphiopedilum | Paphiopedilum (group) | Venus' slipper | 1 |
| Phaius | Phaius (group) | orchid | 1 |
| Phalaenopsis | Phalaenopsis (group) | moth orchid | 1 |
| Phragmipedium | Phragmipedium (group) | orchid | 1 |
| Pleioblastus | Pleioblastus pygmaeus | dwarf fern-leaf bamboo | 1 |
| Sansevieria | Sansevieria cylindrica | bowstring hemp | 15 |
| Tulipa | Tulipa (group) | tulip | 1 |
| Zygopetalum | Zygopetalum (group) | orchid | 1 |

#### tree: a trunk and a crown (21)

| Genus | Example species | Known as | Species |
| --- | --- | --- | --- |
| Adenium | Adenium obesum | desert rose | 1 |
| Beaucarnea | Beaucarnea recurvata | ponytail palm | 1 |
| Chamaedorea | Chamaedorea elegans | parlor palm | 3 |
| Citrofortunella | x Citrofortunella microcarpa | calamondin orange | 1 |
| Citrus | Citrus meyeri | meyer lemon | 1 |
| Crassula | Crassula ovata | jade plant | 1 |
| Cycas | Cycas revoluta | Sago palm | 1 |
| Dracaena | Dracaena fragrans | fragrant dracaena | 8 |
| Dypsis | Dypsis lutescens | bamboo palm | 1 |
| Ficus | Ficus benjamina | weeping fig | 10 |
| Osmanthus | Osmanthus fragrans | fragrant olive | 1 |
| Pachira | Pachira aquatica | Guiana chestnut | 2 |
| Plerandra | Plerandra elegantissima | false aralia | 1 |
| Polyscias | Polyscias filicifolia | fern-leaf aralia | 3 |
| Radermachera | Radermachera sinica | Asian bell tree | 1 |
| Ravenea | Ravenea rivularis | majesty palm | 1 |
| Rhapis | Rhapis excelsa | lady palm | 1 |
| Schefflera | Schefflera actinophylla | octopus tree | 3 |
| Terminalia | Terminalia catappa | tropical almond | 1 |
| Yucca | Yucca elephantipes | Spineless yucca | 2 |
| Zamia | Zamia furfuracea | cardboard palm | 1 |

#### fern: arching fronds (10)

| Genus | Example species | Known as | Species |
| --- | --- | --- | --- |
| Adiantum | Adiantum capillus-veneris | maidenhair fern | 3 |
| Asparagus | Asparagus densiflorus | Sprenger's asparagus fern | 4 |
| Asplenium | Asplenium nidus 'Antiquum' | bird's nest fern | 1 |
| Athyrium | Athyrium niponicum var. pictum | Japanese painted fern | 2 |
| Cyrtomium | Cyrtomium falcatum | Japanese holly fern | 2 |
| Davallia | Davallia fejeensis | rabbit's foot fern | 2 |
| Nephrolepis | Nephrolepis exaltata | Boston fern | 3 |
| Pellaea | Pellaea rotundifolia | button fern | 1 |
| Platycerium | Platycerium bifurcatum | elkhorn fern | 1 |
| Pteris | Pteris cretica | cretan brake | 2 |

#### cactus: a column with arms (1)

| Genus | Example species | Known as | Species |
| --- | --- | --- | --- |
| Cactaceae | Cactaceae | the seeded "Cactus" | seed |

#### bushy: a low dome of small leaves (49)

| Genus | Example species | Known as | Species |
| --- | --- | --- | --- |
| Abutilon | Abutilon hybridum | flowering-maple | 5 |
| Acalypha | Acalypha wilkesiana | Jacob's coat | 1 |
| Achimenes | Achimenes (group) | hot water plant | 1 |
| Alternanthera | Alternanthera ficoidea | Joseph's coat | 2 |
| Aucuba | Aucuba japonica 'Mr. Goldstrike' | spotted laurel | 3 |
| Begonia | Begonia 'Art Hodes' | begonia | 29 |
| Bertolonia | Bertolonia maculata | jewel plant | 1 |
| Buxus | Buxus microphylla 'Peergold' GOLDEN DREAM | boxwood | 1 |
| Capsicum | Capsicum annuum 'Black Pearl' | ornamental pepper | 5 |
| Chrysanthemum | Chrysanthemum 'Fireworks Igloo' | chrysanthemum | 6 |
| Crossandra | Crossandra infundibuliformis | firecracker flower | 1 |
| Cuphea | Cuphea VERMILLIONAIRE | cuphea | 1 |
| Cyclamen | Cyclamen hederifolium | Persian violet | 3 |
| Euphorbia | Euphorbia milii | christplant | 3 |
| Exacum | Exacum affine | Persian violet | 1 |
| Fittonia | Fittonia albivenis (Argyroneura Group) | Nerve Plant | 1 |
| Gardenia | Gardenia jasminoides | gardenia | 3 |
| Geranium | Geranium spp. and/ or cvs. | geranium | 1 |
| Gynura | Gynura aurantiaca | velvet plant | 1 |
| Heuchera | Heuchera cvs. | coral bells | 1 |
| Hypoestes | Hypoestes phyllostachya | polka dot plant | 3 |
| Impatiens | Impatiens walleriana | busy lizzy | 1 |
| Justicia | Justicia brandegeeana 'Yellow Queen' | shrimp plant | 1 |
| Kalanchoe | Kalanchoe beharensis | velvet leaf kalanchoe | 3 |
| Lavandula | Lavandula 'Silver Frost' | lavender | 1 |
| Lobelia | Lobelia erinus | lobelia | 2 |
| Mirabilis | Mirabilis jalapa | marvel of Peru | 1 |
| Muehlenbeckia | Muehlenbeckia platyclada | centipede plant | 1 |
| Nepeta | Nepeta 'Blue Dragon' | catmint | 5 |
| Ocimum | Ocimum basilicum | sweet basil | 2 |
| Oxalis | Oxalis triangularis | false shamrock | 1 |
| Pelargonium | Pelargonium domesticum | regal geranium | 6 |
| Peperomia | Peperomia argyreia | watermelon peperomia | 5 |
| Pericallis | Pericallis hybrida | florist's cineraria | 1 |
| Pilea | Pilea cadierei | aluminum plant | 6 |
| Primula | Primula vialii | primula | 4 |
| Rosa | Rosa 'Benblack' BLACK JADE | miniature rose | 3 |
| Saintpaulia | Saintpaulia ionantha | African violet | 1 |
| Sarcococca | Sarcococca hookeriana | sweet box | 4 |
| Senecio | Senecio rowleyanus | string of pearls | 2 |
| Serissa | Serissa japonica | snowrose | 3 |
| Sinningia | Sinningia speciosa | gloxinia | 1 |
| Solanum | Solanum melongena | eggplant | 2 |
| Soleirolia | Soleirolia soleirolii | baby's tears | 1 |
| Streptocarpus | Streptocarpus (group) | Cape primrose | 2 |
| Tiarella | Tiarella 'Filigree Lace' | foam flower | 4 |
| Tolmiea | Tolmiea menziesii | piggyback plant | 1 |
| Torenia | Torenia fournieri | wishbone flower | 1 |
| Veronica | Veronica 'Mann's Variety' | speedwell | 1 |

## Appendix B: the plant database's `type`, 24 species sampled

Why genus comes before type: only 8 of these name a form.

| Type | Sampled genera |
| --- | --- |
| (none) | Aloe |
| Begonia | Begonia |
| Broadleaf evergreen | Adenium, Beaucarnea, Codiaeum, Crassula, Dracaena, Euphorbia, Ficus |
| Bulb | Alocasia |
| Carnivorous | Dionaea |
| Epiphyte | Aechmea |
| Fern | Adiantum, Asparagus, Asplenium |
| Herb | Calathea, Chlorophytum, Fittonia |
| Orchid | Calanthe |
| Palm or Cycad | Chamaedorea, Cycas |
| Shrub | Aglaonema |
| Vine | Aeschynanthus, Epipremnum |
