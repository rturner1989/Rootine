# Notifications

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** TICKET-023 backend (#48), TICKET-044 drawer and bell (#49), TICKET-038 achievement notifier (#50), TICKET-043 preferences (#78), MilestoneNotifier removed (#82), lifecycle fixes (#105), TICKET-086 delete cleanup (#120), card skeletons (#151)

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4, 5 and 9.

## 1. Outline

**What it does.** The bell in the sidebar and mobile top bar counts unread notifications and opens a
drawer of things the person might otherwise miss: a plant that needs water or feeding today or is
overdue, and achievements they've unlocked. Two switches on the Me page turn each family off.

**How it works.**

- Notifications are an event inbox, not a state view or an archive. Today and the Organiser show
  current state, and the Journal keeps everything forever; the inbox holds only what needs noticing
  (§5.1).
- A daily job writes care-due notifications, one standing row per plant and care type. Doing the care
  deletes the row (§5.3–5.4).
- Every read path goes through one scope, `User#visible_notifications`, which applies the 7-day
  roll-off and the mute switches (§5.5).
- Delivery is Noticed 2.x (database plus ActionCable). The cable push is only a signal to refetch;
  REST is the source of truth (§5.7).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Event / notification | Noticed splits one occurrence (`noticed_events`: type, params, record) from each recipient's copy (`noticed_notifications`: read and seen stamps). Every event here has exactly one recipient. |
| `kind` | The string the client switches on, derived from the notifier class: `care_due_water`, `care_due_feed`, `achievement`. |
| Family | A client grouping of kinds (Care, Achievements) shared by the drawer and the Me switches (`client/src/utils/notificationFamilies.ts`). |
| Read vs seen | Read: the person clicked the row, or used Mark all as read. Seen: the drawer was opened while the row was there. The bell counts unread. |
| Visible | Unread, or read within the last 7 days, and not in a muted family. |

## 3. What exists

- **Notifiers:** `ApplicationNotifier`, `CareDueNotifier` (with `CareDue::WaterNotifier` / `FeedNotifier`), `AchievementNotifier` (`api/app/notifiers/`). §5.2
- **Job:** `NotificationsSweeperJob`, daily at 07:00 UTC via sidekiq-cron (`api/config/schedule.yml`). §5.3
- **Lifecycle hooks:** `Plant#resolve_care_due_notifications` (`plant.rb:72`), `Achievement#notify_user` (`achievement.rb:149`), and `has_many :noticed_events, dependent: :destroy` on Plant. §5.4, §5.6
- **Read scope:** `User#visible_notifications` and `NOTIFICATION_WINDOW` / `MUTED_NOTIFICATION_TYPES` (`user.rb:100–112`, `:248`). §5.5
- **API:** `GET /notifications`, `PATCH /notifications/:id`, `POST /notifications_seen`, plus the two `notify_*` fields on `PATCH /profile`. §7
- **Realtime:** `NotificationsChannel` and `AchievementsChannel` on one cable consumer mounted at `/api/v1/cable`. §5.7
- **Client:** `NotificationsProvider` (drawer state, cable subscription), `useNotifications`, `NotificationsTrigger` (bell), `NotificationsDrawer`, `NotificationItem`, `NotificationsCard` on Me. §4

## 4. Front-end behaviour

### 4.1 The bell

- **What:** The bell shows the server's `unread_count` as a coral badge, `9+` above nine. If the request fails, it shows no badge and its label becomes "Notifications unavailable".
- **Why:**
  - Chrome has no room for an error panel, and "no notifications" would be a false claim when the count is unknown (`NotificationsTrigger.tsx:14`).
  - The `9+` cap: the badge is 16px and two digits overflow it; `9+` is the common convention, and "lots" is all the number needs to say (confirmed 2026-12-17).

### 4.2 The drawer

- **What:**
  - A right-side glass drawer with no scrim, grouped by family. Each group shows its first 5 rows, with "View all (N)" opening that group alone.
  - The header line reads "N unread · M this week". "This week" means the last seven days, not the calendar week.
  - Opening the drawer marks every visible row seen. Mark all as read sends one `PATCH` per unread row in the loaded list.
  - While the list loads, the drawer shows `Skeleton.Rows` with a "Loading notifications…" status (`NotificationsDrawer.tsx:206`); a failed fetch shows `WidgetError` with retry. An empty drawer reads "You're all caught up".
  - There is no per-row dismiss.
- **Why:**
  - **Mac-notification-centre style:** the page stays visible behind the drawer (TICKET-044).
  - **The week count** mirrors `User::NOTIFICATION_WINDOW`. A calendar-week count read "0 this week" every Monday above six days of rows (`NotificationsDrawer.tsx:55`, PR #105).
  - **No dismiss:** mockup 30 draws a ✕ on every row. It was built, reviewed on screen and cut, because the row is already clickable and resolved care-due rows now clear themselves. Don't rebuild it from the mockup (PR #105; memory: project_organiser_vs_notifications_scope).
  - **Seen is not read:** seen means "you've glanced at it", read means "you've acted on it" (TICKET-044).
  - The 5-per-group cap: matches mockup 30 and stops one noisy family (a run of care-due rows) burying the others (confirmed 2026-12-17). The cap was set in PR #49, whose description says "capped at 5 per group" without a reason.
  - Mark all as read loops single `PATCH`es rather than one bulk request: it reuses the existing CRUD action instead of adding a custom bulk one (CLAUDE.md, standard CRUD actions), and volumes are small (confirmed 2026-12-17; also TICKET-044 Notes & gotchas: "Don't add a server-side bulk-read endpoint", iterate client-side, "with max ~20 items per page that's fine", with `PATCH /api/v1/notifications/read_all` as the follow-up if it's ever hit hard). PR #49's description says mark-all "hits the singleton `notifications_seen` action"; that's inaccurate, the code loops `PATCH` per unread row (`NotificationsDrawer.tsx:200`).

### 4.3 Clicking a row

- **What:** Clicking marks the row read. If it has a `url` (care-due rows, and achievements tied to a plant), it navigates there and closes the drawer. Without one (user-level achievements), the drawer stays open.
- **Why:** Closing follows navigation, not the click. A row with nowhere to go used to shut the drawer in the middle of working through it (`NotificationItem.tsx:32`, PR #105).

### 4.4 Preferences on Me

- **What:** Two switches, Care reminders and Achievements, in the drawer's family icon and tint. The copy says what's actually sent ("a daily nudge") and that turning one off hides existing rows until it's back on.
- **Why:**
  - **No control that controls nothing:** Rescue, Weather and Quiet hours from mockup 24 were cut, because no such notifiers exist and nothing is pushed (PR #78; memory: project_me_page_scope).
  - **The "evening nudge" in the mockup** isn't offered, because the sweeper runs once a day (`NotificationsCard.tsx:18`).

### 4.5 Cache

- **What:**
  - Everything reads one query, `['notifications']`, with a 30-second staleTime.
  - A cable message invalidates the query.
  - These mutations also invalidate it: logging care, updating a plant, deleting a plant or a space, and updating the profile.
- **Why:**
  - Resolution, delete cascades and mute changes all happen server-side and aren't broadcast, so without a refetch the bell stays stale (`usePlants.ts:78`, `useProfile.ts:40`, PR #105, PR #120).
  - The general rule is CLAUDE.md "Mutation cache pattern".
  - The 30-second staleTime: the cable invalidation already keeps the list fresh, so 30s only stops a refetch every time the bell, drawer or sidebar mounts (confirmed 2026-12-17; also TICKET-044, which set `staleTime: 30_000` on `useNotifications` and has cable updates replace polling: "no polling").

## 5. Decisions and justifications

### 5.1 An inbox for what you might miss

- **What:** Only derived events notify: care that's due or overdue, and achievements. Things the person did themselves (logging care, adding a plant or a photo) go only to the Journal. "Due soon" stays on Today's rituals.
- **Why:**
  - A toast already confirms a self-action, so an inbox row would double it. The inbox stays signal-rich (TICKET-023, PR #48).
  - Organiser is state snapshots, Notifications is an event inbox, and the Journal is the permanent archive. Duplicating across them means people trust none of them, and putting upcoming care in the bell makes it feel spammy (memory: project_organiser_vs_notifications_scope).

### 5.2 Noticed, one notifier class per event

- **What:**
  - Noticed 2.x provides the two tables and delivery. Its database delivery is built in, and each notifier adds `deliver_by :action_cable`.
  - Water and feed are separate subclasses of `CareDueNotifier`, rather than one class with a `care_kind` parameter.
  - `kind` comes from the class name.
  - Every notification shares one `as_json` shape, used by both REST and the cable.
- **Why:**
  - Noticed was chosen over a hand-rolled table for the Phase 2 channels (web push, email), which arrive as extra `deliver_by` lines. ActionCable was pulled into Phase 1 to avoid adding it later as debt (TICKET-023).
  - Separate classes make deduplication a `where type =` query and keep water and feed as distinct events (`care_due_notifier.rb:6`, DHH review on PR #48).
  - A derived `kind` keeps the client independent of Ruby class names (`application_notifier.rb:5`).

### 5.3 The daily sweep: one standing row per plant

- **What:**
  - `NotificationsSweeperJob` runs at 07:00 UTC.
  - It walks every user who has plants. For each plant that's `overdue` or `due_today`, it either creates a care-due event or refreshes the existing one. A refresh sets the new `days_overdue`, marks it unread again and re-dates it to now.
  - Care-due is skipped when `notify_care_reminders` is off.
  - The same loop also fires the daily-sweep achievements (plant anniversaries).
- **Why:**
  - The earlier 24-hour dedup left a row per day: a fortnight away meant fourteen "Monty needs water" rows, each frozen at a different count. A refreshed row is a live task again today, so it should badge the bell again (`care_due_notifier.rb:21`, PR #105).
  - UTC is a Phase 1 simplification. "Due today" is approximate for distant time zones, and per-user zones are a follow-up (`schedule.yml:3`, PR #48).
  - Users with no plants are skipped (PR #48).
  - What counts as "due" is the scheduling doc's (`2026-11-12-plant-care-scheduling.md`).

### 5.4 Doing the care deletes the row

- **What:** When `last_watered_at` or `last_fed_at` changes and the plant is no longer due, `Plant` destroys the matching care-due event, and its notifications go with it. The hook is on the plant's care dates, not on `CareLog`.
- **Why:**
  - **Destroyed, not marked read:** a finished task left greyed in the drawer reads as a bug. Marking read was tried first and rejected on sight. The Journal still has the watering (`plant.rb:263`, PR #105).
  - **On the dates, not the log:** Edit Plant moves them without logging care.
  - **The status re-check:** backdated care can leave the plant still due, and then the alert should stay (`plant.rb:263`).
  - **The event, not just its notifications:** a surviving event is how the sweeper knows a row exists, so leaving one would let the next sweep refresh a cleared row back into the drawer (`plant.rb:276`, PR #105).

### 5.5 Roll-off and muting: filters, in one scope

- **What:**
  - `visible_notifications` keeps rows that are unread, or were read within `NOTIFICATION_WINDOW` (7 days, counted from `read_at`).
  - It drops the types of any muted family.
  - The index, the unread count and the seen sweep all read through it.
  - Nothing is deleted.
- **Why:**
  - **From `read_at`:** counting from creation meant something read on day six vanished the next morning (`user.rb:100`; memory: project_organiser_vs_notifications_scope).
  - **Unread never rolls off:** an achievement fires once, so ageing it out unread means it's never seen. Care-due fires again anyway (PR #105).
  - **Muting hides existing rows too:** a switch that leaves the drawer unchanged reads as broken. Hiding rather than deleting means unmuting restores them (`user.rb:240`, PR #78).
  - **One scope:** the badge must not count rows the drawer won't show (`user.rb:245`).

### 5.6 Achievements notify through the catalogue

- **What:**
  - An achievement creates a notification only if its catalogue entry sets `notifier: :achievement` and `notify_achievements` is on.
  - The event's `record` is the achievement's source: a plant, or nil for user-level achievements.
  - The unlock toast (`AchievementsChannel`) fires whatever the preference.
- **Why:**
  - **One notifier for every kind:** adding an achievement needs no new class (`achievement_notifier.rb:3`).
  - **The preference silences the bell only,** not the toast that confirms an unlock as it happens (`achievement.rb:146`).
  - **A plant as `record`** means a plant delete removes its achievement rows too (PR #120).

### 5.7 Realtime: one consumer, broadcasts as signals

- **What:**
  - **One consumer:** the client makes a single `@rails/actioncable` consumer at `/api/v1/cable` (`client/src/api/cable.ts`). It carries two per-user channels:
    - `NotificationsChannel`: on any message, invalidate `['notifications']`.
    - `AchievementsChannel`: show a toast, then invalidate the achievements query.
  - **Subscriptions stay open:** neither subscription unsubscribes when its component's effect cleans up. They're dropped by `disconnectCable()` on logout, or replaced when the user id changes.
  - **Cross-process:** dev and production both use the Redis cable adapter.
  - **Auth:** connections are authenticated by the refresh cookie (auth doc `2026-11-12-auth-and-sessions.md` §5.7).
- **Why:**
  - **No unsubscribe in cleanup:** StrictMode's subscribe, unsubscribe, resubscribe cycle drops the Redis adapter's refcount. The resubscribed channel then has no pub/sub listener, and Sidekiq's broadcasts vanish (`NotificationsContext.tsx:27`, `AchievementsListener.tsx:15`).
  - **Redis in dev too:** Noticed delivers from Sidekiq, a separate process, and the `:async` adapter is in-process only (`cable.yml:2`).
  - **Three dev settings fail silently** if missing: Vite's `ws: true`, `disable_request_forgery_protection`, and the Redis adapter (memory: project_actioncable_dev_setup).
  - **Signals, not payloads:** the REST fetch is schema-checked and stays the source of truth. A malformed broadcast must never stop the refresh (`AchievementsListener.tsx:36`, TICKET-044).
  - **Per-user streams:** `stream_for current_user` matches the notifier's `config.stream`, so one user never receives another's broadcasts (PR #48).

## 6. Impact on other areas

**Writers into the inbox**

- **Plant scheduling:** the sweeper reads `water_status`, `feed_status` and `days_until_*`. A change to what counts as due changes what notifies.
- **Plant updates and care logging:** they resolve care-due rows (§5.4). That includes Edit Plant's care-date pickers.
- **Achievements:** the catalogue's `notifier:` flag decides which unlocks reach the bell (§5.6).

**Deletes**

- **Plant and space deletes:** these destroy the plant's events, both care-due and plant-sourced achievements, with their notifications (PR #120; plants doc §5.3).
- **Archived spaces:** their plants still notify. That's why a space must be empty to archive (`space.rb:150`).
- **Account delete:** this removes the user's notifications and their plants' events. User-level achievement events are left behind (§9).

**Other screens**

- **Me page:** the switches write `users.notify_*`; families come from `notificationFamilies.ts`.
- **Journal:** the permanent record behind the inbox; nothing resolved or rolled off is lost from it.
- **Organiser:** deliberately has no recent-activity card (§5.1).

## 7. APIs

All three endpoints require auth and are scoped through `current_user`.

### 7.1 `GET /api/v1/notifications`

- **Response:** `{ unread_count, notifications }`. Returns up to 20 visible notifications, newest first (`PAGE_SIZE`). There's no pagination yet: CLAUDE.md "Pagination", and notifications are the first candidate (memory: project_pagination_gap).
- **Notification shape:** `id`, `kind`, `title`, `meta`, `url` (nullable), `params` (the event's jsonb, varying by notifier), `read_at`, `seen_at`, `created_at` (`application_notifier.rb:21`).

<details><summary>Example response</summary>

```json
{
  "unread_count": 0,
  "notifications": [
    { "id": 563, "kind": "achievement", "title": "Achievement unlocked", "meta": "⭐ 7-day visit streak",
      "url": null, "params": { "achievement_id": 334, "title": "Achievement unlocked", "label": "7-day visit streak", "emoji": "⭐", "url": null },
      "read_at": "2026-06-03T13:54:02.353Z", "seen_at": "2026-06-03T13:53:52.642Z", "created_at": "2026-05-24T11:56:08.302Z" },
    { "id": 338, "kind": "care_due_feed", "title": "Spider Plant needs feeding", "meta": "47 days overdue",
      "url": "/plants/83", "params": { "plant_id": 83, "days_overdue": 47, "plant_nickname": "Spider Plant" },
      "read_at": "2026-05-21T08:08:10.675Z", "seen_at": "2026-05-21T08:08:05.329Z", "created_at": "2026-05-21T07:00:09.930Z" }
  ]
}
```

</details>

### 7.2 `PATCH /api/v1/notifications/:id`

- **Request:** no body. Marks the notification read.
- **Response:** `{ unread_count, notification }`. Another user's notification returns 404.

### 7.3 `POST /api/v1/notifications_seen`

- **Request:** no body. A singleton resource marks every visible, unseen notification as seen.
- **Response:** `{ unread_count }`. Read state is left alone.

### 7.4 Preferences

- `PATCH /api/v1/profile` with `user: { notify_care_reminders, notify_achievements }` (booleans).

## 8. Schema

| Table | Columns that matter | Constraints, indexes, notes |
| ----- | ------------------- | --------------------------- |
| `noticed_events` | `type` (notifier class), `params` jsonb, `record_type`/`record_id`, `notifications_count` | Index on record. `record` is the plant for care-due and plant-sourced achievements, nil for user-level achievements. Deleting an event deletes its notifications (Noticed's `dependent: :delete_all`). |
| `noticed_notifications` | `event_id`, `recipient_type`/`recipient_id` (User), `type` (e.g. `CareDue::WaterNotifier::Notification`), `read_at`, `seen_at`, `created_at` | Indexes on event and recipient. `type` is what muting filters on. |
| `users` | `notify_care_reminders`, `notify_achievements` | Boolean, default true, not null |

## 9. Known gaps

Recorded during the backfill. TICKET-086 (#120) already closed notifications left behind by plant and
space deletes.

- ~~**Read rows are never purged.** The window hides them, but the table grows forever (PR #105). The dev DB holds 254 rows read more than 7 days ago.~~ Fixed in #169.
- ~~**Orphaned events on account delete.** `User` destroys its notifications, but a user-level achievement's event has no plant to cascade through, so it survives with no notifications. The dev DB has 225 of these, all `AchievementNotifier` events with a nil record.~~ Fixed in #169.
- ~~**Seen has no reader.** The drawer-open sweep writes `seen_at`, but nothing on the client uses it, and the bell counts unread. TICKET-044 described seen as clearing a "subtle indicator" that was never built.~~ Fixed in #169.
- ~~**Only the first 20 rows reach the client.** As a result:~~ Fixed in #169: the counts come from the server and mark-all is one request.
  - ~~"View all (N)", the per-group "N NEW" and "this week" count the loaded page only, while `unread_count` is the server total.~~
  - ~~Mark all as read can't reach rows past the first 20 (`NotificationsDrawer.tsx:200`).~~
- ~~**The subheading counts before it knows.** While the list loads it reads "0 unread · 0 this week" above the skeleton: `unreadCount` and the week count default to 0 with no data (`NotificationsDrawer.tsx:193`, `:293`).~~ Fixed in #169.
- **Changes that aren't pushed.** A sweep refresh (back to unread, re-dated), a resolution and a mute change don't broadcast. Another tab or device stays stale until it refetches.
- ~~**Achievement rows look like plant rows.** The eyebrow falls back to "Plant" because achievement params carry no `plant_nickname`, and every row's avatar is 🌱 (`NotificationItem.tsx:55`, `:62`).~~ Fixed in #169.
- **Stale comment.** `usePlants.ts:139` says logging care marks the care-due notification read. It destroys it (§5.4).
- ~~**Orphan `/notifications` route.** It's a placeholder page; the drawer superseded it (`App.tsx:95`; memory: project_next_session_tasks).~~ Fixed in #169.
- **Deliberate limits:** UTC sweep; in-app delivery only (web push and email are Phase 2); the cable's production `allowed_request_origins` is on the pre-production checklist.
