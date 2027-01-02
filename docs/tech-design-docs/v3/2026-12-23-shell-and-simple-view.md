# v3 shell and the Simple view

**Author:** Rob · **Date:** 2026-12-23 · **Status:** Agreed
**Ticket(s):** TICKET-123 (server: shape, milestones list, local species search, plant photo), TICKET-124 (shell), TICKET-125 (search everything), TICKET-126 (Home and the Simple view), TICKET-127 (Home's cards and the weather pill)

> **Skimming, or checking whether this affects something else?** Read 1, 5 and 7.
> **Building or reviewing?** Read 6, 8, 9 and 11.

## 1. Outline

**What we have now.** The app is a sidebar with a Today page of cards and a House page of rooms, both drawn from rules the browser works out for itself. A plant is shown as an emoji or its species photo, and the one search field only filters the page under it.

**What we want to achieve.** The first v3 screen a person can use: a top bar with one menu and one search, and a Home page that says what needs them today, what is coming and what they have earned, and lists every room with its plants and care buttons. It stays the Home of anyone whose browser cannot draw the 3D house.

**How we're doing it.**

- The top bar replaces the sidebar on every signed-in page. Pages not yet rebuilt keep working under it.
- Home is a headline, a view and two cards. The view is the Simple view until the 3D house exists; Home picks its view in one place, so the house can slot in.
- The plant picture on a tile waits for the 3D house, which brings the plant models it is rendered from. This step ships what it will need from the server: a species' shape, worked out from its genus.
- Home reads fields the server already computes per plant, plus four small server additions (§5).
- **Rough size:** about the app shell rework and the House page together. Nothing has to land first; the order inside it is in §8.8.

**Wondering what else this touches?** §6.13 and §7: the plant page, Find a plant, saved links to the House page, the species cache.

## 2. Links

| What         | Link |
| ------------ | ---- |
| Scope source | Step 3 of the v3 build order, the rows of `carried-forward.md` that name the shell or the Simple view, and the product decisions of 23 December 2026 (recorded in this doc) |
| Designs      | The private v3 prototype (link held locally), updated on 23 December 2026 for this doc; decisions D1, D5, D6, D13, D14, D20 to D23, D32, D34, D43, D44 and D48 to D55 of its log |
| Server side  | [v3 server foundations](2026-12-21-server-foundations.md): health state, care due, the rain hold, home view |

## 3. Definitions

| Term | Meaning |
| ---- | ------- |
| Care due | `care_due` on a plant: which of `water` and `feed` it needs today, worked out by the server (`api/app/models/plant.rb:179`). |
| Needs you | A plant whose care due is not empty. |
| Left to the rain | `left_to_rain` on a plant: its watering is due, but rain is forecast on its outdoor space, so `water` is left out of care due (`plant.rb:193`). The hold is on the watering only: the plant can still need feeding, and can still be watered. |
| Health state | `health_state` on a plant: `thriving`, `watchful`, `thirsty`, `struggling` or `recovering` (`plant.rb:170`). It ignores the rain hold. |
| Home view | `home_view` on the user: `house` (the default) or `simple`. Set from the menu (§6.2), and read by Home (§6.5). |
| Shape | One of eight forms a species' plants will be shown in: `leafy`, `trailing`, `rosette`, `strappy`, `tree`, `fern`, `cactus`, `bushy`. New here; nothing draws it until the house. |
| Plant database | Perenual, the outside service species are looked up in. 100 calls a day for all users together. |

## 4. Scope

### In scope

- **Shell:** top bar, menu, the Journal button, the bell, the weather pill.
- **Search everything:** plants, rooms, species the app holds, pages, two actions.
- **Home:** the page, how it picks its view, its loading, error and empty states.
- **Headline, Next few days, Milestones.**
- **Simple view:** rooms, plant tiles, Water, Feed and Water anyway; add, edit, archive, delete and restore a room; add, edit, move and delete a plant (TICKET-132).
- **Server:** shape on a species, a milestones list, a local species search, a photo on a plant.
- **Screens in use:** Today, House, the sidebar and the Organiser are removed; the plant page, Find a plant and the first-run reveal are adjusted.

### Out of scope

Each item a later doc must pick up is also a row in `carried-forward.md`.

- **The 3D house,** its 3D-unavailable notice, the sky's colour behind the page, and the weather pill in outdoor rooms.
- **Drawing the photo beside a plant's name.** No screen here has that heading; the field ships now (§8.3).
- **Me:** its Home view control and full list of milestones.
- **Search entries for screens not built yet:** Rooms, Write a journal entry, Ask Plant Doctor, Show me around.
- **The shut-house drawing** on the error and empty states.
- **Removing the dashboard endpoint,** which nothing calls after this step.
- **Changing how the app uses the plant database** (quota, plan, provider).
- **The plant picture on tiles,** with the 3D plant models it is rendered from. Built with the house, when three.js enters the project, not before (§6.11).

## 5. What we're building

**The first v3 screen:** a top bar and one search on every page, and a Home page that lists every room and plant with its care, drawn from what the server already knows.

**New interfaces**

- `GET /api/v1/achievements`: the signed-in person's milestones, newest first (§9.2).

**Changed interfaces**

- `GET /api/v1/species`: accepts `scope=local`, a search that never calls the plant database (§9.1).
- Every response that carries a species: new field `shape` (§9.3).
- Every response that carries a plant: new field `photo` (§9.4).

**Other changes**

- **Shell:** the top bar and menu replace the sidebar; the Organiser goes (§6.1, §6.2).
- **Search:** one dialog replaces the per-page search field (§6.3).
- **Home:** replaces Today at `/`; the House page and its route go (§6.5, §6.13).
- **A new day** refreshes what Home shows (§8.6).
- **Schema:** two new columns on species (§10).

## 6. Front-end considerations

### 6.1 Top bar

- **Design:** the prototype's top bar, every page.
- **What:** One bar across every signed-in page, in three columns: menu button and logo; the search button; then the weather pill, Journal and the bell.
  - The search column shrinks first. Below the app's 1200px breakpoint the weather pill keeps its temperature and drops its words.
  - The logo goes Home. Journal is a link to the current Journal page, shown as pressed while that page is open.
- **Why:** The house needs the whole width (D6).
- **Buttons:** Journal, search and the weather pill are paper: flat at rest with a hairline edge, a shadow on hover (D34). The menu and bell are the same paper as circles. This began as an option on `Action`; since 30 December 2026 it is the default for every button in the app, dialogs included, in place of D32's "dialogs keep their looks" (`CLAUDE.md`, "Action buttons").

**Page background:** still, faint garden rows (wavy lines 24px apart) over the green gradient, on every signed-in page (TICKET-129). The `garden-rows` utility sits on `AppLayout`, so no page sets its own, and the rows stay put while a page scrolls or changes. They never move: rain shows in the sky's colour and the weather pill, not in moving lines. Sign-in and onboarding keep the plain gradient.

### 6.2 Menu

- **Design:** the prototype's menu, without its "Prototype:" entries.
- **What:** Home, Find a plant, Me, the view switch, then Log out, set apart. The page you are on is marked, visibly and for screen readers.
  - The view switch reads "Switch to simple view" or "Switch to house view" from the saved home view, and saves the other (§8.7). On Home the page follows at once, and starts fresh: a room or an ask for the list leaves the address. While the house has failed to show, "Try the house again" stands under it (house doc §6.1).
  - Built on the existing `Menu`, which gains link items and a current-page mark (`client/src/components/ui/Menu.tsx`).
- **Why:** Log out was in the sidebar and on Me; the menu keeps it one click from every page. After it, the browser's Back can bring a page back from memory still signed in, so such a page starts its session over. The switch saves from day one so the choice is already made when the house ships (D54).

### 6.3 Search everything

- **Design:** the prototype's search dialog (D51).
- **What:** One dialog for the whole app, opened from the top-bar button or ⌘K (Ctrl+K elsewhere) on any page, unless another dialog is open.

  | Group | Matches | With no query | Choosing one |
  |---|---|---|---|
  | Plants | nickname, species name | the three most in need | opens the plant |
  | Rooms | name | none | goes Home, to that room (§6.9) |
  | Species | species the app holds (§8.4) | none | opens the species page |
  | Go to | Home, Rooms, Journal, Find a plant, Me | all; not Rooms with no rooms | goes there; Rooms opens the first room |
  | Actions | Add a plant, Add a space | all; not Add a plant once the room list has loaded with none in it | opens that dialog |

  - From two letters, after a pause in typing, the Species group searches. The last row of all, under Actions and with no group label, is "Search all species for …", which opens Find a plant with the query filled in: anything that matches comes first.
  - Plants and rooms are matched in the browser. The dialog loads those lists itself, the same ones Home uses, so it works from any page; a list still loading shows skeleton rows, and one that failed says so in a row that tries again, without stopping the others.
  - It is a combobox: focus stays in the field, the arrow keys move through results across groups, Enter picks the highlighted one, or the best match when something is typed and nothing is highlighted (the top row; pressed before the top group has loaded, it waits for it), Escape closes and focus returns to where it was.
- **Why:** The search it replaces was a filter owned by whichever page was open, and inactive on every page but two (the v2 search doc).

### 6.4 Bell and weather pill

- **Design:** the prototype's top bar; "Prototype: no saved location" for the pill's second state (D50).
- **What:** The bell and its drawer move to the top bar as they are, with one fix: the drawer waits on `isPending`, so a first load with no connection shows its skeleton, not an empty inbox (`client/src/components/NotificationsDrawer.tsx`).
- **Weather pill:** on Home only, in either view, except while the house shows an indoor room (`client/src/hooks/useShowsWeather.ts`; room level doc §6.14). It reads the existing weather endpoint: temperature, the sky in a word, the place.
  - With no saved location (`location_is_default`) it reads "Add your location" and links to Me. With one it is not a control.
  - While weather is loading or has failed there is no pill.
- **Why:** Today's weather strip and the Organiser go in this step, so D50 extends the pill beyond the house.

### 6.5 Home and its view

- **Design:** the prototype's Home in the Simple view, with its loading and error states.
- **What:** Home lives at `/`: the headline, the view, and a column of two cards.
  - **Which view** is decided in one place from two facts: the saved home view, and whether the house can be shown. The house doc's §6.1 holds the rule, and the notice for when the Simple view stands in.
  - **Loading:** a skeleton in the Simple view's shape until plants, rooms and milestones have each answered or failed. It waits on pending, not loading, so offline never reads as an empty home.
  - **Failed:** if plants or rooms fail, "The house would not open", with Try again, beside a picture of the shut house with its lights off (house doc §6.12).
  - **No rooms:** "Nobody's moved in yet" and Add your first space, beside a picture of the shut house with its lights on. No headline and no cards. The Archived spaces button stands beside Add your first space when there are any.
- **Why:** An unbuilt house, and later a failed 3D visit, both show the Simple view without changing what the person chose (D44).

### 6.6 Headline

- **Design:** the headline above the prototype's Simple view.
- **What:** An eyebrow with a greeting, the person's first name and the date; one sentence; a line under it.

  | Plants that need you | Headline | Line under it |
  |---|---|---|
  | none | "Nothing needs you today." | the next plant due and when, or "Nothing scheduled yet." |
  | one | "{Name} needs you today." | how many are overdue, or that none is |
  | two or more | "{Three} plants need you today." | the same |

  - "Overdue" counts plants with a care in their care due that is past its day. The emphasised words are coral when any is, emerald otherwise.
  - "Next plant due" looks only at care a day or more away.
  - A watering left to the rain is not counted. The same plant still counts if it needs feeding.
- **The date and greeting follow the profile's time zone.** The date comes from `useToday` and changes at midnight on an open page; the hour for the greeting is new. Today's greeting reads the device clock during render and can keep yesterday's date (`client/src/components/today/TodayHeader.tsx:12`).

### 6.7 Next few days

- **Design:** the Next few days card in the prototype's Simple view.
- **What:** A timeline of care coming up: an Overdue row, then Today, then up to four more of the next six days that have something due. Every row shows at most five plants, as many as a room on the house draws, then "+n more", which opens the row in place with the rest of its chips (house doc §7; six for Today and four for the rest until the house's room actions, 29 December 2026). Each plant is a chip showing which care, with a rain mark for a held watering.
  - A chip opens the plant. A plant whose two cares fall on different rows has a chip in each.
  - A plant just cared for stays in its row a moment, marked done, then fades.
- **How it is worked out:** §8.5.

### 6.8 Milestones

- **Design:** the Milestones card, under Next few days in the prototype's Simple view (D48, D55).
- **What:** The latest twelve milestones as medals, with "{n} earned" for all of them. Choosing a medal names it, when it was earned and whose it is, in a line screen readers hear.
  - One earned while Home is open arrives over the existing achievements channel, and its medal pops in first.
  - With nothing earned there is no card. If its request fails, the card says so and offers a retry. Its loading is part of Home's skeleton, for the first attempt only: a failed or paused request never holds the page.
  - Medals stay still on hover and take an emerald edge (settled with TICKET-127's plan).
- **The column:** the two cards stay in view beside the rooms, and scroll by themselves when they are taller than the window (settled with TICKET-127's plan).
- **Why:** Home's furniture is the same in both views, so the house later replaces only the view.

### 6.9 Simple view: rooms and tiles

- **Design:** the prototype's Simple view (D48, D49).
- **What:** Every room that is not archived is a section: a line of facts (plant count, light and humidity, or "outdoors"), its name, a summary sentence, and its plants as equal tiles.
  - **Room order:** most plants needing you first, then the other rooms with plants, then empty rooms; ties keep the server's order. An empty room shows a flat drawing of an empty room (a deck and railing outdoors), "No plants in here yet" and a line from its own settings (TICKET-128).
  - **Tile order:** overdue first, most days late first; then due today; then the rest by name.
  - **A tile** shows the plant's name, health state in a word, and a line saying what is due and how late, or the nearer care coming up. Its picture, above the name, came with the house's first step (§6.11). A plant that needs you has a coral edge. Hover is an emerald edge.
  - The tile opens the plant; the care buttons sit apart from that link.
  - **Its menu** (⋮, top right): Edit plant, which also moves it to another room, and Delete plant, with the plant page's own dialogs. Deleting stays on Home. Focus goes to the room's heading after a delete, and to the plant's menu in its new room after a move. The picture sits beside the ⋮ and the name below it keeps the tile's full width; a tile is at least 248px high (house doc §6.13).
- **Room actions:** each room has Add a plant and a menu: Edit space, Archive space, Delete space. Add a space is a small button beside the headline and a dashed tile, the size of a plant tile, after the last room (TICKET-128). In the house view the headline leaves its button out (`hasAddSpace`); the house's empty plot takes that job (house doc §6.11). Archived spaces are a button under the rooms, "Archived spaces · 2", which opens a dialog with a Restore for each (since the house's step 6; it was a section that opened in place).
  - They open the space and plant dialogs the app already had. Since the house's room actions (house doc §6.11), the space dialogs and archiving are shared by both views, through a context Home provides (`SpaceActionsContext`, TICKET-148). The plant dialogs have one of their own (`PlantActionsContext`, TICKET-150), ready for the room level's tiles. The Simple view keeps its own rules for where focus lands. It reaches the headings and menu buttons through refs its rooms and tiles hand up, never by searching the page (TICKET-147).
  - The server refuses to archive a room that still has plants; its own message is shown (`api/config/locales/en.yml:87`).
  - A link to one room is `/spaces/3` (TICKET-154). Home scrolls to that room and focuses its heading; an id it does not list is ignored.
- **Why:** This view is all a person without 3D has, so managing rooms and plants cannot wait for the 3D room level. Six of fifteen rooms in development are empty.

### 6.10 Care from a tile

- **What:** A tile shows a button for each care in its care due. A watering left to the rain adds a quieter Water anyway, under Feed when feeding is due too; the line then reads "Feed · due today".
  - Pressing one logs the care now. The tile's buttons stay busy until the refreshed plant no longer offers that button, so a second press cannot log it twice. If that refresh fails, the pressed button stays off until one succeeds, because the care is already logged.
  - Then a toast, "Watered Monty", and the tile, headline, room summary and Next few days follow the new data.
  - The care log carries the narrator's reaction line for the plant's nature and the care as its `narration`, as care from the house's quick look does (house doc §6.10); Retry sends the same line. The hook is `useCare`, shared with the quick look.
  - If it fails: a toast with Retry, as today. With no connection it fails at once; a press is never held back and sent on another day.
- **Why wait for the server:** it owns what a watering does to the schedule, health state and streak, as everywhere else (`client/src/hooks/useQuickCare.ts:18`).
- **No undo:** a care log cannot be edited or deleted anywhere in the app, as today.

### 6.11 The plant picture waits for the house

- **Design:** the prototype's tiles show a drawn plant above the name; its ink drawings are stand-ins (D52).
- **What:** Tiles ship without a picture. A tile is sized for what it shows, and the house step adds the picture and the room it needs.
  - What will fill it is settled: a picture rendered ahead of time from the 3D model of the species' shape, in the posture of the plant's health, so it shows without 3D in the browser (D43, D52).
- **Why:** three.js enters the project once, with the house, where its place in the code is designed. Bringing the plant models in a step early, only to make pictures, would put 3D code in before that.
- **Since:** the house's first step added the picture (house doc §6.13, §9.7).

### 6.12 Prefetch

- **What:** A plant's details are prefetched when the pointer rests on its tile or its Next few days chip, or either takes keyboard focus.
- **Why:** Both are likely clicks, and the plant endpoint never calls the plant database.

### 6.13 What happens to the screens in use

- **Removed:** the Today page, the House page, the sidebar, the Organiser, the page-filter search, and the components only they use, with two of the three client copies of plant "mood" (`client/src/components/plants/Row.tsx:28`, `today/PlantsRow.tsx:14`).
- **`/house`** redirects to Home, keeping a room in the address. Every link to it goes Home.
- **Find a plant:** its search field, which lives in the sidebar, moves into the page, under the heading, and keeps its query in the address. The prototype draws it in the whole library; matching plants to a room comes with that page's own step.
- **The plant page:** its breadcrumb, its links to the House and where it lands after a delete go Home.
- **First-run reveal:** the person lands on Home; the reveal keeps its fade and welcome toast and loses the sidebar slide.

## 7. Impact on other areas

**Other screens in this app**

- **Gone with Today and the Organiser, by earlier decision:** the week strip's preview of a later day, the "Heads up" tiles, the weather advice line, the visit streak ring (D5, D13). The care streak stays on Me.

**Background behaviour**

- **Achievements channel:** an earned milestone now also refreshes the milestones list (`client/src/components/AchievementsListener.tsx:51`).

**Existing data and users**

- **Everyone saw the Simple view** until the house's last step (TICKET-139). `home_view` was left at its default, `house`, so from then on those who had not switched get the house.
- **Species:** shape needs no backfill (§8.1). `family` and `plant_type` are empty on existing species and fill only for those whose details are fetched again.
- **The popular-species cache** holds serialised species, so its key moves to `v3` (`api/app/models/species.rb:102`).

## 8. Technical highlights and justifications

### 8.1 A species' shape is worked out from its genus

- **What:** `shape` is computed whenever a species is serialised, not stored. The first rule that matches decides:

  | Order | Looks at | Example |
  |---|---|---|
  | 1 | the first two words of the scientific name, for exceptions | *Ficus pumila* trails; other figs are trees |
  | 2 | its first word, the genus | *Monstera* is leafy, *Nephrolepis* is a fern |
  | 3 | the plant database's own `type`, when it names a form | Fern, Vine, Palm or Cycad, Cactus, Orchid |
  | 4 | the family | Cactaceae is a cactus |
  | 5 | nothing matched, or no scientific name | `leafy` |

  - The tables live in the API, once. The genus table covers every genus in the plant database's indoor catalogue (154 genera, 381 species, counted on 23 December 2026) and the first word of every seeded species' name, `Cactaceae` included: the seeded "Cactus" has the family as its scientific name.
  - A species that reaches rule 5 when saved is logged, so the table gains a row.
- **Why genus first:** of 24 detail responses sampled, `type` named a form for 8; "Broadleaf evergreen" alone covered a ponytail palm, a croton and a weeping fig. And 226 of the 381 indoor species have no detail response on the current plan, so no `type`.
- **Why keep `type` and family:** they place a genus nobody has tabled, and on a larger plan `type` arrives for every species at its next fetch, with no change here.
- **Why computed:** a correction is one row and reaches every species at once. A stored value would be overwritten: a refresh replaces every attribute a species was built with (`api/app/models/species.rb:262`).

### 8.2 Species keep the family and type the plant database gives

- **What:** A species gains `family` and `plant_type`, set when it is built from the plant database: from the detail response, or from the search summary when there are no details. A refresh never replaces a value with an empty one. Seeded species have neither.
  - The column is `plant_type` because Rails reserves `type`.
- **Why:** They feed rules 3 and 4.

### 8.3 A plant carries one small photo

- **What:** Every plant response gains `photo`: the person's latest photo of that plant by the date it was taken, else the species picture, else null. It says which it is, and its address is a small square version, not the original.
  - Once a screen draws it, adding or deleting a photo must refresh the plant lists. That is client work for its first reader, listed in `carried-forward.md`.
- **Why now:** it is one more change to the plant response, and it leaves the house doc only 3D to design. Originals can be 10 MB.

### 8.4 Search looks only at what the app holds

- **What:** The search dialog's Species group calls the species search with `scope=local`: our own catalogue, by the existing name search, with no call to the plant database. The rate limit that protects that database's quota does not count these requests, and only these: the list address itself, `scope` exactly `local`, no `perenual_id` (`api/config/initializers/rack_attack.rb:105`).
- **Why:** The existing search calls the plant database for every new query (`species.rb:202`). A search used mostly for plant nicknames would spend the day's quota, and the rate limit would stop the dialog after 30 searches in 15 minutes.
- **Not a one-way door:** local-only is a limit of the current plan. When the quota stops mattering, the dialog drops the parameter and searches everything.

### 8.5 Home reads plants and rooms, and works nothing out twice

- **What:** Home loads the plant list, the room list and the milestones, and uses the profile it already has. The headline, the tiles and Next few days are read from fields each plant carries: `care_due`, `left_to_rain`, `health_state`, `water_status`, `feed_status` and the two `days_until_*`. Home does not call the dashboard endpoint.
- **Next few days** places each care, water and feed apart:

  | A plant's care | Row |
  |---|---|
  | a watering held for rain | Today, with the rain mark, never as late |
  | in care due, its day has passed | Overdue |
  | in care due, due today | Today |
  | due in 1 to 6 days | that day |
  | no schedule, or further off | not shown |

  Each care shows once, on its next date: a plant watered every two days appears once in the week.
- **Why not a new endpoint:** the dashboard's week is counts without names and keeps an overdue task on every later day (`plant.rb:239`); the journal calendar's schedule ignores the rain hold. Grouping the plant fields by day is presentation.
- **One test everywhere:** the headline count, the coral edges, the room summaries, the care buttons and the Overdue and Today rows all read care due, so they cannot disagree. A held watering is never counted, edged or given a Water button; it shows only as Today's rain-marked chip and Water anyway.

### 8.6 A new day refreshes what Home shows

- **What:** The check that runs when the profile's day changes refreshes the plant list, the profile, the milestones and the journal. Today it refreshes the dashboard and the journal (`client/src/hooks/useRefreshOnNewDay.ts:18`).
- **Why:** Every "due today" is relative to the day it was fetched, the streak can end at midnight, and a visit-streak milestone is never broadcast.
- **Order:** the profile is asked for first, and the rest once it has answered. The day's first request earns a visit-streak milestone before it answers (`base_controller.rb:23`), so a milestones request sent beside it can read the list too early. The unseen milestones refresh with the rest, so the splash shows too. Opening the app already waits for the profile.
- **Limits:** day names can run one ahead of the data until the refresh lands, or while offline; a rain hold that starts or ends at about 5am reaches an open Home only at its next refresh.

### 8.7 The home view is set from the menu

- **What:** The switch saves `home_view` through the existing profile update and writes the answer into the cached profile, as every profile change does. Nothing new on the server.
- **It says what it did:** "Saved. Home will open as the simple view.", "Saved. Home will open as the house.", or, where it can't be drawn, "Saved. The house will open when it can be drawn." Away from Home the press would otherwise seem to do nothing.

### 8.8 Release order

- **What:** Home and search call the two new interfaces, so the server ships first:
  1. Server: species family, type and shape, with the popular cache's key moved to `v3`; the milestones list; the local species search; the plant photo.
  2. The shell: top bar, menu, bell. Sidebar, Organiser and the page-filter search go; Find a plant gets its own search field, and the House page, with two steps left, loses its filter. Until step 4 the menu also lists the House page.
  3. Search everything, and its button in the bar. Until step 4, choosing a room opens the House page at that room.
  4. Home and the Simple view, and the weather pill. Today and House go. This step is two tickets: the page, rooms and tiles first, then the two cards and the pill.
  - The client's schemas do not gain `shape` or `photo` here. Unknown fields are dropped on parsing, and the house step adds each with its first reader.
- **Why:** each step leaves every screen reachable, and an old client ignores fields it does not know. This is the order of the tickets and of the stack.

### 8.9 Conventions the build follows

The project's standards (`CLAUDE.md`), as they stood on this doc's date, where this build could drift.

- **Rules live on models.** Shape and its tables are a species method and constants, or a plain Ruby class in `app/models`. The Perenual client only hands over family and type.
- **REST actions only.** The milestones list is `index` on the existing achievements controller, scoped through `current_user`. The local species search is the existing species `index` with a parameter.
- **Fixed sets are named once.** The eight shapes are a constant on the species. The client mirrors them as a closed list only once it reads them.
- **Invalidate by default.** Care from a tile invalidates what logging care does today. Milestones are refreshed by their channel, by the new day, and when a plant or room is deleted.
- **Reuse before building.** The existing primitives and the space and plant dialogs are extended or reused. Home's tile is new: the House page's rows and cards carry emoji and their own mood rule.
- **v3 screen rules:** no emoji; buttons flat at rest; nothing moves on hover; what appears or leaves has a transition. Still v2, emoji included, until rebuilt: the space and plant dialogs, the achievement toast and the welcome toast.
- **Docs kept in step, in the same branch.** The as-built Species and Encyclopedia doc (`../v2/2026-11-12-species-and-encyclopedia.md`) gains family, type, shape and the local search. The v2 as-built docs for the app shell, search, Today and the Organiser are marked as replaced; those for spaces, weather and notifications are synced.
- **Tests:** the Playwright journeys for the sidebar, Today, the House page and the Organiser are replaced by three: water a due plant from its tile and watch the headline change; open search from the keyboard and reach a plant; add, archive and restore a room.

### 8.10 Standards this build changes

Each lands in `CLAUDE.md` in the same branch as the code that makes it true.

- **Prefetch list:** adds a plant from its Home tile and its Next few days chip.
- **Adding a page:** gains a step, "add it to search everything's Go to list"; its mentions of the sidebar and "Back to Today" are corrected.
- **Desktop-only:** `desktop:` is described as the sidebar's breakpoint; it becomes the top bar's.
- **Stale examples and names:** Memoisation and Cards cite the search scope hook, Today's cards and the Organiser; the design checks call the plants-by-room page the House.
- **First of its kind,** listed in `carried-forward.md`: a value computed from a table of outside data.

## 9. APIs

### 9.1 Search

#### `GET /api/v1/species`: Changed

- **Access:** signed in, as today.
- **Request:** `q` as today, and a new optional `scope`. With `scope=local` the search covers only species the app holds and never calls the plant database.
  - It is checked before the endpoint's other modes, so it wins over `browse` and `group`. Any other value, or none, behaves as today.
- **Response:** `200` with a list of species in their usual shape (§9.3), up to ten, in the existing name search's order. An empty list when nothing matches or `q` is blank.
- **Errors:** as today.
- **Side effects:** none with `scope=local`. It is not counted by the `species_perenual/ip` rate limit (§8.4). `GET /api/v1/species/lookup` is always counted, whatever `scope` says.

### 9.2 Home

#### `GET /api/v1/achievements`: New

- **Access:** signed in. Lists only the signed-in person's milestones.
- **Request:** none.
- **Response:** `200` with every milestone earned, newest first, inside `achievements`: the envelope and row shape `GET /api/v1/achievements/unseen` already uses.
  - `label` and `metadata.plant_nickname` are as they were when it was earned. A later rename does not change them, and there is no plant id.
  - `metadata.plant_nickname` is present on the kinds that belong to a plant (anniversaries, first measurement, first new leaf) and absent on the rest.
  - `seen_at` is null until the person has dismissed its splash; only the two visit-streak kinds have one.
  - Deleting a plant deletes its milestones.
  - Not paged. Three kinds are per plant and anniversaries repeat (day 30, day 100, each year), so thirty plants earn about 120 in a year; at about 150 bytes each that is still one small response.
- **Errors:** none of its own.
- **Side effects:** none.

<details>
<summary>Example response</summary>

```json
{
  "achievements": [
    {
      "id": 1071,
      "kind": "first_measurement",
      "label": "First measurement of Monty",
      "emoji": "📏",
      "earned_at": "2026-12-22T18:04:11.555Z",
      "seen_at": null,
      "metadata": { "plant_nickname": "Monty" }
    },
    {
      "id": 1064,
      "kind": "first_plant",
      "label": "First plant added",
      "emoji": "🌱",
      "earned_at": "2026-11-12T14:56:50.214Z",
      "seen_at": null,
      "metadata": {}
    }
  ]
}
```

</details>

### 9.3 Shape

#### Every response that carries a species: Changed

`GET /api/v1/species` (search, popular, browse, and browse grouped by room), `GET /api/v1/species/:id`, `GET /api/v1/species/lookup`, and the `species` inside every plant.

- **Response:** one new field, `shape`: `leafy`, `trailing`, `rosette`, `strappy`, `tree`, `fern`, `cactus` or `bushy`. Never null. `family` and `plant_type` are stored but not sent.
- **Not changed:** a search result the app has not saved yet (a plant-database row, with `id: null`) has no `shape`, as it has no personality. The short species inside journal rows is unchanged.

<details>
<summary>Example response</summary>

```json
{
  "id": 1,
  "common_name": "Monstera Deliciosa",
  "scientific_name": "Monstera deliciosa",
  "watering_frequency_days": 7,
  "feeding_frequency_days": 30,
  "light_requirement": "bright_indirect",
  "humidity_preference": "high",
  "temperature_min": "18.0",
  "temperature_max": "30.0",
  "toxicity": "Toxic to pets and children",
  "pet_safe": false,
  "difficulty": "beginner",
  "growth_rate": "fast",
  "personality": "dramatic",
  "shape": "leafy",
  "popular": true,
  "description": "A climbing aroid with large, split leaves.",
  "care_tips": "Let the top of the soil dry between waterings.",
  "image_url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2e/Monstera_deliciosa2.jpg/330px-Monstera_deliciosa2.jpg",
  "suggested_light_level": "bright",
  "suggested_temperature_level": "average",
  "suggested_humidity_level": "humid",
  "plant_levels": {
    "light": ["low", "medium", "bright"],
    "temperature": ["cool", "average", "warm"],
    "humidity": ["dry", "average", "humid"]
  }
}
```

</details>

### 9.4 Plant photo

#### Every response that carries a plant: Changed

`GET /api/v1/plants`, `GET /api/v1/plants/:id`, plant create and update, and the plant lists inside `GET /api/v1/dashboard`.

- **Response:** one new field, `photo`. Null when the plant has no photo of its own and its species has no picture (or it has no species).
  - `source`: `own` or `species`.
  - `url`: a small square picture for `own`, and for a species picture held in our storage; the picture's source address otherwise.
  - "Latest" is by `taken_at`, then by id.

<details>
<summary>Example response</summary>

The two signed parts of `url` are shortened here.

```json
{
  "id": 3,
  "nickname": "Monty",
  "notes": null,
  "space_id": 1,
  "space": {
    "id": 1,
    "name": "Living Room",
    "icon": "couch",
    "category": "indoor",
    "light_level": "bright",
    "temperature_level": "average",
    "humidity_level": "average",
    "open_to_rain": true,
    "archived_at": null,
    "plants_count": 4,
    "created_at": "2026-11-02T09:10:00.000Z"
  },
  "species": { "id": 1, "common_name": "Monstera Deliciosa", "personality": "dramatic", "shape": "leafy" },
  "calculated_watering_days": 6,
  "calculated_feeding_days": 26,
  "water_status": "overdue",
  "feed_status": "healthy",
  "health_state": "struggling",
  "care_due": ["water"],
  "left_to_rain": false,
  "days_until_water": -2,
  "days_until_feed": 11,
  "last_watered_at": "2026-12-15T09:30:00.000Z",
  "last_fed_at": "2026-12-08T09:30:00.000Z",
  "acquired_at": "2026-11-02",
  "created_at": "2026-11-02T09:20:00.000Z",
  "photo": {
    "source": "own",
    "url": "/rails/active_storage/representations/proxy/eyJfcmFpbHMiOnsiZGF0YSI6ODN9fQ==--fef26970/eyJfcmFpbHMiOnsiZGF0YSI6eyJyZXNpemVfdG9fZmlsbCI6WzE2MCwxNjBdfX19--1c0e/monty.jpg"
  }
}
```

`species` is shortened here; the endpoint sends its full shape, as in §9.3.

</details>

### Unchanged but relied on

- `GET /api/v1/plants`, `GET /api/v1/spaces` and `GET /api/v1/spaces?scope=archived`: everything Home lists.
- `POST /api/v1/plants/:plant_id/care_logs`: care from a tile, sent with `care_type` only.
- `POST`, `PATCH`, `DELETE /api/v1/spaces`, and `POST`, `DELETE /api/v1/spaces/:space_id/archive`: room actions.
- `PATCH /api/v1/profile` with `user[home_view]`: the menu's switch.
- `GET /api/v1/weather` and `GET /api/v1/notifications`: the pill and the bell.

## 10. Database schema changes

Additive. No existing column changes and no backfill.

| Table | Change | Migration notes |
| ----- | ------ | --------------- |
| `species` | `family` string, nullable | Set when a species is built from the plant database. Empty for seeded species and for species saved before this ships. |
| `species` | `plant_type` string, nullable | The plant database's `type`, kept as sent. Empty for seeded species and for species with no detail response. |

## 11. Notes for the tickets

Finer points for whoever builds each slice, grouped by the steps of §8.8. Each ticket rereads its slice against the code; these are worth carrying in.

### Step 1: server

- **Shape table (§8.1):** *Dracaena trifasciata* and *Senecio rowleyanus* are seeded and need rule 1 rows, since their genera span two shapes. A cultivar name after the species ("Ficus pumila 'Minima'") still matches on its first two words. Rob reviews the genus table as a list: genus, an example species, the shape given.
- **Shape rules (§8.1):** names are compared without regard to case, and a hybrid's leading "×" or "x" is skipped. Tests hold the tables to the eight shapes and pin the expected shape of every seeded species; the seed list is a local variable in the seed file and needs to be reachable.
- **Shape and the popular cache:** a corrected row can take up to an hour to show for popular species, the life of that cache.
- **Rate limit (§8.4):** add a test that a lookup carrying `scope=local` is still counted.
- **Photo (§8.3):** this is the app's first image variant. CI has no libvips, so tests assert the address and never fetch it.
- **Photo loading (§8.3):** plant lists, and the dashboard while it is still called, load photos with the plants, not one query each. A species picture not yet copied into our storage is served from its source at its own size, as `image_url` is today; it can be an expired signed link (one in development is).

### Step 2: shell

- **Bar and menu:** pages keep their 1600px column under the bar, whose one width rule uses `desktop:`. The menu already closes on Escape and outside clicks and follows the arrow keys.
- **Menu (§6.2):** `home_view` is missing from both profile-update types on the client.
- **Layout:** the skip link stays the first stop and `#main-content` keeps its id. Error pages say "Back to Home".
- **Setup wizard:** one intent sends the person to Find a plant, not Home, when it ends.

### Step 3: search

- **Entries (§6.3):** pages and actions come from one list in the client; a later screen adds its entry there. Six plants with a query, as the prototype. Results are not prefetched, and archived rooms are not searched.
- **Dialogs:** the Add a space dialog is mounted only by the House page today; mount it in the layout, as Add a plant is. "Another dialog is open" means any modal on the page.
- **Focus:** the dialog primitive focuses its own card on open, so the search field takes focus from the wrapper. It used not to return focus to a text field, to keep a phone keyboard shut; TICKET-125 removed that, for every dialog.
- **The species stub:** the Playwright stub that answers every species search must let `scope=local` through to the API, or serve saved species only. The captured species and plant responses need no change: the client reads no new field.
- **Query keys:** new ones go in the registry; the local species search keeps the species keys' discriminator in second place.

### Step 4: Home and the Simple view

- **Page:** Home is defined with `lazyPage`, joins `appPages` and has depth 1. A later refresh that fails keeps what is on screen. The weather pill fades in.
- **Headline (§6.6):** a care streak of three days or more, read from the profile, adds "Your {n}-day care streak is still alive." to the line under it. "Next plant due" ties are broken by name. A plant never fed has no feed date, so feeding never appears for it anywhere; that is existing behaviour.
- **Greeting and days (§8.5, §8.6):** `days_until_*` are whole days from the server's today in the profile's time zone, as of the last fetch, and the client names days from that same today. The greeting is re-checked with the date, so an untouched window can read "Good morning" into the afternoon.
- **Next few days (§6.7):** every row shows at most five chips (house doc §7), most overdue first; the rest open in place from "+n more" and fold back with "Show fewer". A plant just cared for stays 650ms (a timer, so a plain number; the fade uses the motion tokens); with reduced motion it leaves at once. Empty, it reads "Nothing due this week."
- **Milestones (§6.8):** medals use a glyph per kind from a list in the client, with a fallback for a kind it does not know; the emoji the server also sends is for v2 screens.
- **Tiles (§6.9):** a tile's accessible name is the plant, its state and its care line. State words use `emerald`, `sunshine-deep` and `coral-deep`, and the due edge `coral-edge`. Care lines use the existing care formatting (`client/src/utils/care/status.ts`).
- **Names:** nickname and room name have no maximum length. The longest in development is 18 characters, tight on a 176px tile. Truncate on the tile, in the toast and in the headline.
- **Order (§6.9):** rooms and tiles take their new places when fresh data arrives, as the prototype does, so a room can move after its last due plant is watered. "Late" reads only care that is in care due.
- **Rooms (§6.9):** an empty room shows `EmptyState`'s `beside` variant with `EmptyRoomArt`, in place of its summary line (TICKET-128). The archived section is absent when there are none and while they load.
- **Room link (§6.9):** the layout resets scroll and moves focus to the page on every path change, after Home's own effect, and pages are keyed by path, so choosing a second room while on Home does not remount it. Scroll once data is in, on every navigation.
- **Care hooks (§6.10):** `useLogCare` does not wait for its refresh (`client/src/hooks/usePlants.ts:138`) and is shared with the plant page's dialog; the emoji toast is in `useQuickCare` (`client/src/hooks/useQuickCare.ts:26`). Home's buttons need both changed without changing the plant page's.
- **Care, focus and a deleted plant (§6.10):** when the pressed button goes, focus moves to the tile's link, so a keyboard user is not dropped at the top of the page. A care log whose plant was deleted in another tab answers 404: refresh Home, do not offer Retry.
- **Rain:** rain that waters plants is broadcast and already refreshes them.
- **First-run reveal (§6.13):** the welcome toast still carries its emoji; it is a v2 surface (§8.9).
- **Deleted in this step, having no caller left:** the dashboard hook, its query key and the invalidations that name it, the quick-care dialog, the action wheel component, and `useQuickCare` if Home does not reuse it. The action wheel's file also exports the list of actions the plant page still imports: keep or move that.
