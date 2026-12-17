# Spaces and environment

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** room presets (`b8917fe`), case-insensitive unique names (`a4e4a73`), Room → Space rename (TICKET-020, #38), per-space environment + onboarding rebuild (TICKET-045, #46), House action menu (TICKET-047), AddSpace wizard (TICKET-069, #74)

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
- Archiving is a soft delete used only by onboarding and the first-plant flow (§5.5).
- Deleting a space deletes its plants (§5.6).

How the environment turns into a schedule is in the scheduling doc
(`2026-11-12-plant-care-scheduling.md` §5.1–5.3). How it matches species is in the species doc (§5.5).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Space | Was "Room" until TICKET-020. Renamed because a patio isn't a room (`20461ed`). |
| Environment | `light_level` (`low/medium/bright`), `temperature_level` (`cool/average/warm`), `humidity_level` (`dry/average/humid`). Defaults are `medium/average/average`. |
| Active / archived | `archived_at` nil or set. `GET /spaces` returns active spaces unless asked for `scope=archived` or `scope=all`. |

## 3. What exists

- **Model:** `Space` (`api/app/models/space.rb`): vocabulary constants, environment modifiers, archive, and the reschedule callback. §5
- **API:** `SpacesController` CRUD, `Spaces::ArchivesController` (POST archives, DELETE unarchives), `Spaces::PresetsController`. §7
- **House** (`client/src/pages/House.tsx`): Rooms and List views, search, and each space's menu (Add a plant, Edit, Delete). §4
- **Create:** the `AddSpaceDialog` wizard (House), onboarding Step 2 then Step 4, and the Today "Start your jungle" flow. §4.2
- **Edit:** the flat `SpaceFormDialog`. §4.3

## 4. Front-end behaviour

### 4.1 House

- **What:**
  - **Views:** Rooms (grid) or List (accordion). The choice is kept in the URL (`?view=`) and in sessionStorage. `?view=list&space_id=` deep-links to one space, for example from Plant Detail's breadcrumb.
  - **Search:** finds spaces by their own name or by a plant's nickname or species.
  - **The header** counts plants needing attention.
- **Why:** There's no plants page yet, so a matching plant surfaces its space (`client/src/utils/spaceSearch.ts:1`). The view sits in sessionStorage behind a module cache so House doesn't read storage on every render (`House.tsx:34`).

### 4.2 Four ways a space gets created

| Path | Collects | Environment |
| --- | --- | --- |
| House → `AddSpaceDialog` | step 1: preset, name, category, icon; step 2: environment | asked |
| Onboarding Step 2 → Step 4 | multi-select presets and custom names; then one environment editor per space | asked in Step 4 (skipped for the `sick_plant` intent) |
| Today "Start your jungle" | a preset or a custom name | not asked: defaults |
| `SpaceFormDialog` in add mode (onboarding custom tile) | name, category, icon | left to Step 4 |

- **Why:**
  - **Create is a wizard, edit is flat:** a wizard is friction when tweaking one field. AddSpace ends by offering to add plants through the shared Add Plant dialog, rather than growing its own plant steps (memory: space-creation wizard; `AddSpaceDialog.tsx:30`).
  - **Spaces made without an environment keep the defaults:** the factor is 1.0, so the schedule is neutral. This keeps first-plant flows short, and the user can tune it later in Edit space (confirmed 2026-12-17).

### 4.3 Edit

- **What:** Name, category, icon and environment in one dialog. Presets aren't shown. Saving patches every cached spaces list with the response, then refreshes plants and the species-by-space view.
- **Why:** Patching lets onboarding Step 4 read the new environment when the user steps Back, without waiting for a refetch. Plants refresh because the server reschedules them (`client/src/hooks/useSpaces.ts:84`). This is the worked example in CLAUDE.md "Mutation cache pattern".

### 4.4 Delete

- **What:** A single confirm whose message counts the plants that go with the space. On success it refreshes spaces, plants and Today.
- **Why:** The delete cascades server-side, and leftover plant rows would otherwise render as ghosts (`useSpaces.ts:105`). Onboarding only lets a custom space be removed while it has no plants, because the delete takes user data with it (`Step2Spaces.tsx:127`).

## 5. Decisions and justifications

### 5.1 Names are unique per user, ignoring case

- **What:** A model validation, backed by a unique index on `(user_id, lower(name))`. It includes archived spaces.
- **Why:** The validation alone has a race. The index closes it whatever order requests arrive in (`a4e4a73`).

### 5.2 Environment on the space, rescheduling on change

- **What:** Changing any of the three levels re-saves every plant in the space inside the space update, so each recalculates (`space.rb:101`, `space.rb:145`).
- **Why:** Every plant in a room shares its window and humidity, so per-plant values were the wrong model (`space.rb:43`, TICKET-045 #46). Each plant re-runs its own `before_save` rather than the space recomputing inline. The values and the formula are in the scheduling doc §5.1.

### 5.3 Levels validate against the modifier keys

- **What:** `light_level` must be a key of `LIGHT_MODIFIERS`, and likewise for the other two. `Space.level_options` publishes those keys for pickers.
- **Why:** The modifier hashes are the single source of truth for the allowed values (CLAUDE.md "Plant Scheduling").

### 5.4 The server owns the vocabulary

- **What:** `ICONS` (12 slugs), `PRESETS` (12 name, icon and category triples) and the `indoor/outdoor` category enum live on `Space`. Icon is validated against `ICONS` but may be blank. The client mirrors these as Zod enums and owns only the emoji and labels (`client/src/utils/spaceIcons.ts`). Lists come back ordered by category, then name.
- **Why:**
  - Icon was a free-form string, and the server should enforce the vocabulary rather than trust the client (`b8917fe`).
  - Ordering puts indoor before outdoor on House, alphabetical within each (PR #56).

### 5.5 Archive is an onboarding soft delete

- **What:** `archived_at` hides a space from House and the pickers.
  - Onboarding Step 2 archives every active space the user unselects, and unarchives one they pick again.
  - The first-plant flow archives a space the user abandons.
  - Nothing else archives, and no screen lists or restores archived spaces.
- **Why:** Unselecting a custom space during onboarding should keep it for re-toggling (`37f0ba5`). The gaps in how archive treats a space's plants are in §9.

### 5.6 Deleting a space deletes its plants

- **What:** `has_many :plants, dependent: :destroy`. Each plant then takes its care logs, photos and per-plant achievements (plants doc §5.3).

## 6. Impact on other areas

**Other screens**

- **Every plant's schedule:** a space edit reschedules its plants (scheduling doc §6).
- **Encyclopedia "By space":** groups species by the user's active spaces (species doc §5.5).
- **Add Plant and Edit Plant:** pick from active spaces (plants doc §4).
- **House room cards:** outdoor rooms show a weather pill (`client/src/components/spaces/RoomsView.tsx`).

**Background behaviour**

- **The notification sweeper and Today:** both read every plant regardless of its space's archive state (§9).

**Existing data**

- **Changing a modifier value:** doesn't reschedule existing plants until their space's environment changes (scheduling doc §6).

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
    "archived_at": null,
    "plants_count": 3,
    "created_at": "2026-11-02T09:14:00.000Z"
  }
]
```

</details>

### 7.2 `POST /api/v1/spaces`, `GET / PATCH / DELETE /api/v1/spaces/:id`

- **Request:** `space: { name, icon, category, light_level, temperature_level, humidity_level }`.
- **Errors:** 422 `{ errors }` (blank or duplicate name, an icon or level outside the vocabulary). 404 `{ error: 'Not found' }` for another user's space.
- **Side effects:** a PATCH that changes the environment reschedules every plant in the space. DELETE returns 204 and cascades (§5.6).

### 7.3 `POST` and `DELETE /api/v1/spaces/:space_id/archive`, `GET /api/v1/spaces/presets`

- **Archive / unarchive:** returns the space.
- **Presets:** returns `[{ name, icon, category }]`, a static list with no ids.

## 8. Schema

| Table | Columns that matter | Constraints, indexes, notes |
| ----- | ------------------- | --------------------------- |
| `spaces` | `name`, `icon`, `category`, `light_level`, `temperature_level`, `humidity_level`, `archived_at`, `plants_count`, `user_id` | Unique `(user_id, lower(name))`; index `(user_id, archived_at)`; levels not null with defaults `medium/average/average`; category defaults `indoor`; `icon` nullable |

## 9. Known gaps

Recorded during the backfill; not fixed or ticketed yet.

- **Plants in an archived space stay live but hidden.**
  - Onboarding Step 2 archives unselected spaces even if they hold plants.
  - Those plants then vanish from House but still appear on Today and still get care-due notifications, because both read every plant.
  - Nothing shows or restores archived spaces, although a comment in `StartJungleDialog.tsx:184` says "recoverable via House → Archived" (confirmed as a gap 2026-12-17).
- **Deleting a space is one click, however much it destroys.** It cascades every plant and its history with a single confirm, while deleting one plant over 30 days old asks for the typed name. A space with plants should get at least the same guard (confirmed 2026-12-17).
- **Edit doesn't say plants will be rescheduled.** No copy tells the user that changing the environment moves every plant's schedule.
- **Cache gaps:**
  - A space edit doesn't refresh Today or Me's stats, although rescheduling moves vitality.
  - The grouped-species key is a literal rather than `queryKeys.species.grouped`.
- **Duplicate and dead code:**
  - Onboarding Step 4 keeps its own copy of the environment axes instead of `SpaceEnvFields`' list.
  - `SpaceCard` and `useSpace` / `spaces.detail` have no callers.
- **A space edit can be blocked by one stale plant.** If a plant's last care date is over 12 months old, its re-save fails and the environment change is refused (scheduling doc §9, TICKET-081).
