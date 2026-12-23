# Spaces and environment

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** room presets (`b8917fe`), case-insensitive unique names (`a4e4a73`), Room → Space rename (TICKET-020, #38), per-space environment + onboarding rebuild (TICKET-045, #46), House action menu (TICKET-047), AddSpace wizard (TICKET-069, #74), safe deletes (TICKET-086, #120), archived spaces (TICKET-087, #124)

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4, 5 and 9.

## 1. Outline

**What it does.** A space is a place someone keeps plants: a room indoors, or a patio or greenhouse
outside. Each space records its light, temperature and humidity, and those three answers set the
watering and feeding rhythm of every plant in it. House is where people see, search, add, edit and
delete their spaces.

**How it works.**

- The environment lives on the space, not the plant, and changing it reschedules every plant in the
  space (§5.2).
- The server owns the vocabulary (icons, presets, categories, levels) and the client mirrors it (§5.4).
- Archiving is a soft delete used only by onboarding and the first-plant flow, and only for empty
  spaces. House lists archived spaces and restores them (§5.5).
- Deleting a space deletes its plants, so a space with plants asks for its typed name (§4.4, §5.6).

How the environment turns into a schedule is in the scheduling doc
(`2026-11-12-plant-care-scheduling.md` §5.1–5.3). How it matches species is in the species doc (§5.5).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Space | Was "Room" until TICKET-020. Renamed because a patio isn't a room (`20461ed`). |
| Environment | `light_level` (`low/medium/bright`), `temperature_level` (`cool/average/warm`), `humidity_level` (`dry/average/humid`). Defaults are `medium/average/average`. |
| Open to rain | Whether rain reaches the plants in an outdoor space (`open_to_rain`, TICKET-111). `RainDay.record` waters only the plants in open outdoor spaces; the hourly `RainCheckJob` calls it after a wet day (v3 server foundations doc §8.5). |
| Rain expected | `rain_expected_on`: the date a wet forecast was for, set by the rain job on open outdoor spaces (TICKET-120). While it is in force, plants due that day or the day before are left to the rain (§5.8). |
| Active / archived | `archived_at` nil or set. `GET /spaces` returns active spaces unless asked for `scope=archived` or `scope=all`. |

## 3. What exists

- **Model:** `Space` (`api/app/models/space.rb`): vocabulary constants, environment modifiers, archive, and the reschedule callback. §5
- **API:** `SpacesController` CRUD, `Spaces::ArchivesController` (POST archives, DELETE unarchives), `Spaces::PresetsController`. §7
- **House** (`client/src/pages/House.tsx`): Rooms and List views, search, each space's menu (Add a plant, Edit, Delete), and the archived list (`client/src/components/spaces/ArchivedSpaces.tsx`). §4
- **Create:** the `AddSpaceDialog` wizard (from any page: the layout mounts it, `useAddSpace()` opens it), onboarding Step 2 then Step 4, and the Today "Start your jungle" flow. §4.2
- **Edit:** the flat `SpaceFormDialog`. §4.3
- **Delete:** `DeleteSpaceDialog` (`client/src/components/spaces/DeleteSpaceDialog.tsx`). §4.4

## 4. Front-end behaviour

### 4.1 House

- **What:**
  - **Views:** Rooms (grid) or List (accordion). A `?view=` in the URL wins. Otherwise House shows the last choice, kept in sessionStorage (`house.view`), and writes it into the URL on arrival (replace, so no extra history entry; Rooms stays param-less). `?space_id=` points at one space without forcing a view: the list filters to it and the rooms view scrolls that room into view. Plant Detail's breadcrumb uses it, so returning from a plant keeps the view you were in (PR #134). Room cards' "see all" links still pass `view=list` on purpose.
  - **The header** counts plants needing attention.
  - **Archived spaces:** when any exist, a collapsed "N archived spaces" toggle below the views expands to a list, each with Restore. The section goes once none are left (PR #124).
- **Why:** The text filter went with the sidebar that held it; finding a plant or a room is search everything's job (TICKET-124, TICKET-125), which opens a room at `?space_id=`. The view used to be read from a module-level cache of sessionStorage during render; the React Compiler memoised that read on `?view=` alone, so with List stored, clicking Rooms on a bare `/house` changed nothing until a refresh. Now House reads storage once per visit into state (`House.tsx:51`), the toggle updates that state, storage and the URL together, and the URL write on arrival runs only while House is the current route, since the page stays mounted through its exit animation.

### 4.2 Four ways a space gets created

| Path | Collects | Environment |
| --- | --- | --- |
| `AddSpaceDialog`, from House or search everything | step 1: preset, name, category, open to rain (outdoor only), icon; step 2: environment | asked |
| Onboarding Step 2 → Step 4 | multi-select presets and custom names; then one environment editor per space | asked in Step 4 (skipped for the `sick_plant` intent) |
| Today "Start your jungle" | a preset or a custom name | not asked: defaults |
| `SpaceFormDialog` in add mode (onboarding custom tile) | name, category, open to rain (outdoor only), icon | left to Step 4 |

- **Why:**
  - **Create is a wizard, edit is flat:** a wizard is friction when tweaking one field. AddSpace ends by offering to add plants through the shared Add Plant dialog, rather than growing its own plant steps (memory: space-creation wizard; `AddSpaceDialog.tsx:18`).
  - **Presets carry their own open to rain value:** onboarding and "Start your jungle" have no switch for a preset, so they send the preset's value and a greenhouse starts closed (§5.7).
  - **Spaces made without an environment keep the defaults:** the factor is 1.0, so the schedule is neutral. This keeps first-plant flows short, and the user can tune it later in Edit space (confirmed 2026-12-17).

### 4.3 Edit

- **What:** Name, category, open to rain (outdoor only), icon and environment in one dialog. Presets aren't shown. Saving patches every cached spaces list with the response, then refreshes plants and the species-by-space view.
- **Why:** Patching lets onboarding Step 4 read the new environment when the user steps Back, without waiting for a refetch. Plants refresh because the server reschedules them (`client/src/hooks/useSpaces.ts:88`). This is the worked example in CLAUDE.md "Mutation cache pattern".

### 4.4 Delete

- **What:** `DeleteSpaceDialog`. An empty space deletes on one confirm. A space with plants names how many go with it and requires typing the space's display name exactly, with focus in that field (`TypedConfirmInput`, shared with Delete Plant). On success it refreshes spaces, plants, Today, the journal, photos, notifications and Me's stats.
- **Why:**
  - The delete cascades every plant and its history, so the effort should match what's destroyed: at least the guard a single plant over 30 days old gets (decided 2026-12-17, PR #120).
  - The display name is what the user sees, so that's what they type, not the stored casing (`DeleteSpaceDialog.tsx:17`).
  - The cascade reaches every surface that lists plants or their history, and stale ones would render ghost rows (`useSpaces.ts:107`, PR #120).
  - Onboarding only lets a custom space be removed while it has no plants, because the delete takes user data with it (`Step2Spaces.tsx:147`).

## 5. Decisions and justifications

### 5.1 Names are unique per user, ignoring case

- **What:** A model validation, backed by a unique index on `(user_id, lower(name))`. It includes archived spaces.
- **Why:** The validation alone has a race. The index closes it whatever order requests arrive in (`a4e4a73`).

### 5.2 Environment on the space, rescheduling on change

- **What:** Changing any of the three levels re-saves every plant in the space inside the space update, so each recalculates (`space.rb:111`, `space.rb:186`).
- **Why:** Every plant in a room shares its window and humidity, so per-plant values were the wrong model (`space.rb:52`, TICKET-045 #46). Each plant re-runs its own `before_save` rather than the space recomputing inline. The values and the formula are in the scheduling doc §5.1.

### 5.3 Levels validate against the modifier keys

- **What:** `light_level` must be a key of `LIGHT_MODIFIERS`, and likewise for the other two. `Space.level_options` publishes those keys for pickers.
- **Why:** The modifier hashes are the single source of truth for the allowed values (CLAUDE.md "Plant Scheduling").

### 5.4 The server owns the vocabulary

- **What:** `ICONS` (12 slugs), `PRESETS` (12, each a name, icon, category and open to rain value) and the `indoor/outdoor` category enum live on `Space`. Icon is validated against `ICONS` but may be blank. The client mirrors these as Zod enums and owns only the emoji and labels (`client/src/utils/spaceIcons.ts`). Lists come back ordered by category, then name.
- **Why:**
  - Icon was a free-form string, and the server should enforce the vocabulary rather than trust the client (`b8917fe`).
  - Ordering puts indoor before outdoor on House, alphabetical within each (PR #56).

### 5.5 Archive is a soft delete for empty spaces

- **What:** `archived_at` hides a space from House and the pickers.
  - Onboarding Step 2 archives every active space the user unselects, and unarchives one they pick again. A space that holds plants can't be unselected: its tile is `aria-disabled` and points at a visible reason line (`Step2Spaces.tsx:118`).
  - The first-plant flow archives a space the user abandons. It's always still empty, because the plant is only saved on the last step (`StartJungleDialog.tsx:183`).
  - `Space#must_be_empty_to_archive` refuses to archive a space with plants (base error `has_plants`). It runs only when `archived_at` goes from nil to set, so restoring is never blocked (`space.rb:100`, `:182`). `archive` / `unarchive` return true or false.
  - No plant can be created in or moved into an archived space (plants doc §5.6).
  - House lists archived spaces and restores them (§4.1).
- **Why:** Unselecting a custom space during onboarding should keep it for re-toggling (`37f0ba5`). Archived spaces drop out of House and the pickers, but their plants would stay on Today and keep being notified, so archiving only ever hides empty spaces, and anything archived can be found and restored (decided 2026-12-17, PR #124).

### 5.6 Deleting a space deletes its plants

- **What:** `has_many :plants, dependent: :destroy`. Each plant then takes its care logs, photos and per-plant achievements (plants doc §5.3).

### 5.7 Open to rain follows the icon until someone says otherwise

- **What:**
  - **Server:** a new space with the greenhouse icon starts closed to rain (`SHELTERED_ICONS`), every other space starts open. A value sent with the request wins. "Sent" is judged by whether the attribute was assigned, because the column also defaults to true. Changing a saved space's icon leaves it alone, and null is a 422.
  - **Dialogs:** `OpenToRainField` shows the switch for an outdoor space. `useOpenToRain` works out its position: the saved value when editing, the value of the preset with the chosen icon when adding. Picking another icon goes back to that starting position, even after the person has moved the switch; returning to the icon they moved it on brings their choice back. If the presets can't load, the switch reads open and that is what is saved. The dialogs always send the position they show.
- **Why:** A greenhouse is outdoors and rain cannot reach it; a flag, not a category, also covers a covered balcony (v3 server foundations doc §8.4). The reset on a new icon is the v3 prototype's behaviour (decided 2026-12-21).

### 5.8 Rain expected is the server's own note on a space

- **What:** `User#expect_rain` writes the forecast's date to the person's open outdoor spaces when the chance of rain is `Space::RAIN_EXPECTED_PROBABILITY` (60%) or more, and clears it when it is less. `Space#rain_expected?` is true on that date and until 5am the next morning, in the person's zone. Closing a space to rain, making it indoor or archiving it clears the date, so reopening it the same day does not bring the hold back. It is not in any response and can't be sent.
- **Why:** What a mark does to a plant, and why it lasts into the morning: v3 server foundations doc §8.6.

## 6. Impact on other areas

**Other screens**

- **Every plant's schedule:** a space edit reschedules its plants (scheduling doc §6).
- **Encyclopedia "By space":** groups species by the user's active spaces (species doc §5.5).
- **Add Plant and Edit Plant:** pick from active spaces (plants doc §4).
- **House room cards:** outdoor rooms show a weather pill (`client/src/components/spaces/RoomsView.tsx`).

**Background behaviour**

- **The notification sweeper and Today:** both read every plant regardless of its space's archive state. That's safe because archived spaces are empty (§5.5).

**Existing data**

- **Changing a modifier value:** doesn't reschedule existing plants until their space's environment changes (scheduling doc §6).
- **Spaces archived before TICKET-087** could in principle still hold plants, because the guard runs on archiving and there was no backfill. None exist: dev had 0 archived spaces on 17 Dec, and there's no production yet. If one turns up, restoring it from House brings its plants back into view.

## 7. APIs

### 7.1 `GET /api/v1/spaces`

- **Access:** the current user's spaces.
- **Request:** optional `scope=archived|all`; the default is active only.
- **Response:** an array of `Space#as_json`, ordered by category then name.

<details><summary>Example response</summary>

```json
[
  {
    "id": 41,
    "name": "Living Room",
    "icon": "couch",
    "category": "indoor",
    "light_level": "bright",
    "temperature_level": "average",
    "humidity_level": "dry",
    "open_to_rain": true,
    "archived_at": null,
    "plants_count": 3,
    "created_at": "2026-11-02T09:14:00.000Z"
  }
]
```

</details>

### 7.2 `POST /api/v1/spaces`, `GET / PATCH / DELETE /api/v1/spaces/:id`

- **Request:** `space: { name, icon, category, light_level, temperature_level, humidity_level, open_to_rain }`. `open_to_rain` is optional (§5.7).
- **Errors:** 422 `{ errors }` (blank or duplicate name, an icon or level outside the vocabulary, `open_to_rain` sent as null). 404 `{ error: 'Not found' }` for another user's space.
- **Side effects:** a PATCH that changes the environment reschedules every plant in the space. One that closes the space to rain or makes it indoor ends its hold (§5.8). DELETE returns 204 and cascades (§5.6).

### 7.3 `POST` and `DELETE /api/v1/spaces/:space_id/archive`, `GET /api/v1/spaces/presets`

- **Archive / unarchive:** returns the space. Archiving a space with plants is 422 `{ errors: { base: [...] } }`; another user's space is 404 `{ error: 'Not found' }`.
- **Presets:** returns `[{ name, icon, category, open_to_rain }]`, a static list with no ids.

## 8. Schema

| Table | Columns that matter | Constraints, indexes, notes |
| ----- | ------------------- | --------------------------- |
| `spaces` | `name`, `icon`, `category`, `light_level`, `temperature_level`, `humidity_level`, `open_to_rain`, `rain_expected_on`, `archived_at`, `plants_count`, `user_id` | Unique `(user_id, lower(name))`; index `(user_id, archived_at)`; levels not null with defaults `medium/average/average`; category defaults `indoor`; `open_to_rain` not null, default true; `rain_expected_on` nullable; `icon` nullable |

## 9. Known gaps

Recorded during the backfill. TICKET-087 (#124) closed the hidden plants in archived spaces and the
missing restore; TICKET-086 (#120) the one-click delete of a space with plants; TICKET-081 (#123) the
space edit blocked by one stale plant.

- **Edit doesn't say plants will be rescheduled.** No copy tells the user that changing the environment moves every plant's schedule.
- **Cache gaps:**
  - ~~A space edit doesn't refresh Today or Me's stats, although rescheduling moves vitality.~~ Fixed in #168.
  - ~~The grouped-species key is a literal rather than `queryKeys.species.grouped`.~~ Fixed in #161 (confirmed in #168).
- **Duplicate and dead code:**
  - Onboarding Step 4 keeps its own copy of the environment axes instead of `SpaceEnvFields`' list.
  - `SpaceCard` and `useSpace` / `spaces.detail` have no callers.
- ~~**Focus after a restore.** Restoring a space removes its row and drops keyboard focus to the body; only the toast announces it. Backlogged as 099 (`docs/tickets/v2/BACKLOG.md`).~~ Fixed in #168.
