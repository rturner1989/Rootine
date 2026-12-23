# Profile and the Me page

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** profile endpoint (#5), TICKET-043 Me page (#78), one profile cache (#83), TICKET-082 password change ends other sessions (#109), TICKET-095 skeletons (#130), profile writes after logout (#137), TICKET-117 password for an email change

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4, 5 and 7.

## 1. Outline

**What it does.** `/me` is one scrolling settings page: a hero with the avatar, name, email, join date
and Log out; four stats; the intent picked in onboarding (read-only); two notification switches; and a
danger zone to change the password or delete the account. The pencil on the avatar opens Edit profile
(name, email, photo).

**How it works.**

- Only what has something real behind it shipped. Mockup 24 is mostly vision, and each card without a
  backend was cut (§4.1).
- One TanStack query, `queryKeys.profile`, holds the signed-in user for the whole app. Me fetches it,
  the auth layer seeds it, and every profile write patches it from the response (§5.1).
- The payload is `User#as_json(stats: true)`, the record plus aggregates (§5.2).
- The avatar is its own nested resource, not a profile field (§5.3).

Sign-in, logout and the password rules live in the auth doc (`2026-11-12-auth-and-sessions.md`).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Profile | `GET /profile`'s payload: the user record plus `stats`. Also what `useAuth().user` returns. |
| Streak (on Me) | The **care** streak, decayed on read (Today doc §2). Today's ring shows the visit streak. |

## 3. What exists

- **API:** `GET`, `PATCH` and `DELETE /profile`; `PATCH` and `DELETE /profile/avatar`; `PATCH /profile/password`. §7
- **Model:** `User` (`api/app/models/user.rb`): `has_one_attached :avatar`, `#as_json`, `#stats`, `#avatar_url`. §5
- **Client:** `pages/Me.tsx` and `components/me/` (Hero, StatStrip, IntentCard, NotificationsCard, DangerZone, and the Edit profile, Change password and Delete account dialogs). Hooks in `hooks/useProfile.ts`; the cache write in `api/profileCache.ts`. §4

## 4. Front-end behaviour

### 4.1 One page, only what's real

- **What:** Hero → stat strip → Intent and Notifications side by side → danger zone. No sub-navigation.
  Not built: Preferences (theme, units, week start), Today widget order, rescue and weather alerts,
  quiet hours, a Rescues stat, data export, tour replay.
- **Why:**
  - Mockup 24 has no tabs, and it won over the plan's Profile · Settings · Widgets · Preferences sub-nav, as in R1 (memory: project_me_page_scope; plan 2026-04-24 TICKET-043).
  - Each cut card would control nothing that exists: no dark mode, no reader for units or week start, no rescues, no rescue or weather notifier, no push channel to quieten, no export endpoint, no tour (memory: project_me_page_scope; commits 82bec63, 3368211).

### 4.2 Hero and stats

- **What:** The hero is `Card` + `Medallion` + `PageHeader`, with a `ghost-danger` Log out. Stats: Streak, Greenhouse, Care logged, Vitality.
- **Why:**
  - PageHeader's slots already matched mockup 24, keeping Me consistent with Today, House and Plant Detail (commit cb0e148).
  - Log out is a quiet button rather than competing with the danger zone (commit cb0e148). The copy is "Log out", not the mockup's "Sign out" (memory: project_me_page_scope).
  - Care logs take the mockup's Rescues slot, since rescues don't exist (`StatStrip.tsx:20`).
  - Showing the care streak rather than the visit streak is deliberate: Me's stat strip measures how you look after your plants, while Today's ring rewards showing up (confirmed 2026-12-17).

### 4.3 Intent card is read-only

- **What:** The four intents as chips, the chosen one highlighted with `aria-current`. No hover, no handler. A user with no intent gets "nothing depends on it yet" copy.
- **Why:** Nothing outside onboarding reads `onboarding_intent`, so a picker would change nothing, and the mockup's "Re-scores Today" would be false. It becomes editable in the ticket that makes intent matter after onboarding (memory: project_intent_card_cut_from_me; commit d3c5191). The empty state is real: 135 of 3,766 local accounts have no intent.

### 4.4 Notification switches

- **What:** Care reminders and Achievements. Each save toasts ("… on" / "… hidden"). A failure toasts and the switch snaps back when the profile refetches.
- **Why:**
  - Only these two families have notifiers; what muting does is in the notifications doc §5.5.
  - The toast is there because the effect shows up elsewhere, in the bell, and a snap-back without one reads as a missed tap (`Me.tsx:60`).

### 4.5 Edit profile

- **What:** Name, email and photo in one dialog. A picked photo previews locally and uploads only on Save. Save runs the profile PATCH first, then the avatar upload or removal. The form seeds once each time it opens. While the typed email differs from the saved one, ignoring capitals and spaces around it, a "Current password" field fades in under Email and Save is off until it's filled. A wrong password shows on that field, takes focus, and leaves the rest as typed. The password is cleared on each open and after a save.
- **Why:**
  - Uploading on pick would leave a new avatar on the account behind a Cancel (commit ecd68fc).
  - Profile first, so a rejected email doesn't leave a new picture attached to unsaved details (`EditProfileDialog.tsx:126`).
  - Seeding on every `profile` change re-seeded the form mid-edit whenever the query refetched (commit d3c5191). It seeds during render, not in an effect, so reopening never flashes the password field for the last visit's email (TICKET-117).
  - The email decides who can reset the password, so changing it asks for the same proof as changing the password (auth doc §5.10). The typed email counts as changed when it differs from the account's current one. An untouched field follows a change made on another device, so it isn't mistaken for the user's edit, and once the email has saved, retrying a failed photo doesn't ask again. An unchanged email isn't sent, so saving a name can't undo it. The server makes its own check.

### 4.6 Danger zone

- **What:** A coral-dashed section with Change password and Delete account. Delete asks for the current password, names what goes (plant and care-log counts from `stats`), then logs out.
- **Why:**
  - Dashed coral marks the one region where a mis-click costs something (`DangerZone.tsx:11`).
  - Counts mean more than "this cannot be undone" (commit 3368211).
  - Logging out afterwards stops the client holding a token for a user that no longer exists (commit 3368211).
  - The password change and what it revokes are in the auth doc §5.6.

## 5. Decisions and justifications

### 5.1 One profile cache, patched from responses

- **What:** `AuthContext` subscribes to `queryKeys.profile` through a disabled query and seeds it at login, register and restore. Me's `useProfile` fetches into the same key. Profile and avatar mutations write the response straight into it through `writeProfile`, which drops a non-null write when there's no access token. `useUpdateProfile` also invalidates notifications.
- **Why:**
  - Two copies of the user drifted: a new avatar didn't reach the app chrome until reload (commits ecd68fc, 8508c9a; PR #83).
  - The response is the canonical `as_json(stats: true)` record, so patching beats a refetch (`useProfile.ts:36`; CLAUDE.md "Mutation cache pattern").
  - A save in flight at logout wrote the user back over the cleared cache. One helper owns the guard so the two callers can't drift (PR #137; auth doc §5.11).
  - Preferences change what the notifications endpoint returns (`useProfile.ts:46`).

### 5.2 Stats are opt-in on `as_json`

- **What:** `as_json(stats: true)` adds `stats`. Profile, avatar, login, register and onboarding completion pass it. Counts and streaks read counter columns; vitality (Today doc §5.4) walks the plants.
- **Why:**
  - `vitality_percent` scans every plant, so callers that don't read stats shouldn't pay (`user.rb:380`; commit 7353cb0).
  - The auth payloads gained stats so Me isn't blank after login (commit 8508c9a; auth doc §4.4).

### 5.3 The avatar is its own resource

- **What:** `PATCH /profile/avatar` (multipart) attaches; `DELETE` purges. Both return the profile. `PATCH /profile` stays JSON-only.
- **Why:** Modelling it as a field needed a `remove_avatar` flag that `params.expect` rejected. It's the one multipart part of the profile, and clearing it is a delete (commit ecd68fc; `avatars_controller.rb:6`).

### 5.4 Avatar validation and URL

- **What:** JPEG, PNG, WebP or HEIC, up to 5MB, checked by `AttachedImageValidator`. `avatar_url` is a Rails proxy path.
- **Why:**
  - 5MB, smaller than a photo's 10MB: an avatar only renders at 120px (`user.rb:93`).
  - Type checking by bytes and the proxy URL follow plant photos (journal doc §5.5–5.6; `user.rb:371`).

### 5.5 Deleting the account re-authenticates

- **What:** `DELETE /profile` requires `current_password` in the body. It destroys the user and everything owned through spaces, plants, journal entries (notes about the whole house included), tokens, notifications and achievements.
- **Why:**
  - It's the one irreversible action, so a leaked access token alone mustn't be enough (`profiles_controller.rb:20`; commit 7353cb0).
  - In the body, not the query string, so it stays out of logs and history (commit 3368211).

## 6. Impact on other areas

- **App chrome:** the header greeting and onboarding read `useAuth().user`, which is this cache (§5.1).
- **Stats freshness:** creating, updating or deleting a plant, logging care, and deleting a space all invalidate the profile.
- **Notifications:** the `notify_*` columns filter every notification read path (notifications doc §5.5).
- **Weather:** Today's **Use my location** PATCHes `latitude`, `longitude` and `location_label` here, then invalidates weather and profile (`LocationButton.tsx`; Today doc). Me has no location control.
- **Onboarding:** writes intent and step through `PATCH /profile` (onboarding doc §7.1).

## 7. APIs

All authenticated, scoped to `current_user`. Each success returns the profile below, except password (auth doc §7.2) and delete.

- **`GET /api/v1/profile`**
- **`PATCH /api/v1/profile`:** `user: { name, email, timezone, onboarding_intent, onboarding_step_reached, latitude, longitude, location_label, notify_care_reminders, notify_achievements, home_view, pinned_entry_kinds }`, any subset, with `current_password` beside `user` when `email` changes. 422 `{ errors: { field: [...] } }`. A changed email with a wrong or missing password is a 422 on `current_password`, `['is incorrect']`, and nothing in the request is saved. `home_view` is `house` or `simple`; `pinned_entry_kinds` is a list of `repotted`, `cutting`, `pruned` and `treated` (`JournalEntry::OPTIONAL_KINDS`), cleared by an empty one. No screen reads or sets either yet (v3 server foundations §8.12, §9.7).
- **`DELETE /api/v1/profile`:** body `{ current_password }`. 204, or 422 `{ errors: { current_password: ['is incorrect'] } }`.
- **`PATCH /api/v1/profile/avatar`:** multipart `avatar`. 422 `{ errors: { avatar: [...] } }`.
- **`DELETE /api/v1/profile/avatar`:** purges; returns the profile.

<details><summary>Example profile</summary>

```json
{
  "id": 42, "email": "fern@example.com", "name": "Fern", "timezone": "UTC",
  "onboarded": true, "onboarding_intent": "forgetful", "onboarding_step_reached": 7,
  "avatar_url": "/rails/active_storage/blobs/proxy/…/avatar.jpg",
  "latitude": null, "longitude": null, "location_label": null,
  "notify_care_reminders": true, "notify_achievements": true,
  "joined_on": "2026-07-17",
  "home_view": "house", "pinned_entry_kinds": [],
  "stats": { "care_streak_days": 3, "login_streak_days": 5, "plants_count": 7,
             "care_logs_count": 62, "vitality_percent": 81 }
}
```

</details>

## 8. Schema

| Table | Columns that matter | Constraints, indexes, notes |
| ----- | ------------------- | --------------------------- |
| `users` | `name`, `email`, `timezone`, location columns, `notify_care_reminders`, `notify_achievements`, `home_view`, `pinned_entry_kinds`, the counter and streak columns | Both `notify_*` default true, so existing users saw no change (commit 7353cb0). `timezone` defaults to `"UTC"`. `home_view` defaults to `house` and `pinned_entry_kinds`, a string array, to empty; neither takes null. |
| Active Storage | `avatar` attachment on `User` | Purged when the user is destroyed |

## 9. Known gaps

- **Bare "Streak" label.** Me shows the care streak as "Streak", the ambiguity PR #96 fixed on Today by renaming its ring "Day streak" (`StatStrip.tsx:29`). Decided follow-up (Rob, 2026-12-17): relabel it "Care streak" so the two don't read as the same number.
- ~~**Half-saved edit.** If the avatar upload fails after the profile PATCH succeeds, the dialog shows "Couldn't save your profile" though name and email did save (`EditProfileDialog.tsx:76`).~~ Fixed in #168.
- ~~**Location can't be changed or cleared.** Me has no location control, and Today's button disappears once one is saved. Decided fix (Rob, 2026-12-17): a location row on Me (use my location / clear). Planned, not built.~~ Fixed in #167.
- ~~**`timezone` is never written.** It's permitted, but no client sends it; all 3,766 local users are `UTC`. The plan listed it under Profile.~~ Fixed in #165.
- **Comment drift:**
  - ~~`user.rb:53` says intent drives Today, notifications and the species filter. Nothing reads it after onboarding (§4.3).~~ Fixed in #171.
  - ~~`LocationButton.tsx:16` says it POSTs; it PATCHes, and it bypasses `useUpdateProfile`.~~ Fixed in #167.
  - `Me.tsx:16` restates NotificationsCard's unexported field type, and NotificationsCard's `disabled` prop is never passed.
