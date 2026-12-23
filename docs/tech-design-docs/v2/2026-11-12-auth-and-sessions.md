# Auth and sessions

**Author:** Rob · **Date:** 2026-11-12 · **Status:** As-built
**Built in:** MVP spec 2026-04-03 §Authentication, commit `22d2679` (auth system), `ca4e32d` (password reset), TICKET-015, TICKET-023 (cable auth), PR #86 (rate limiting), commit `f2cc3c5` (password change), TICKET-043 (account delete), TICKET-082 (PR #109, sessions end on password reset or change), TICKET-117 (password for an email change)

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 5, 7 and 9.

## 1. Outline

**What it does.** People register or log in with email and password. They stay signed in across reloads
for up to 30 days, and can reset a forgotten password by email. The same session authenticates the
API and the realtime connection.

**How it works.**

- Two tokens: a 15-minute access token held in memory, and a 30-day refresh token in an httpOnly cookie (§5.1).
- The client refreshes silently on a 401 and retries once. If the server rejects the refresh, the session is over and the user lands on `/login`. A reload restores the session from the cookie (§4.1–§4.3).
- Every authenticated query scopes through `current_user`, which is resolved from the access token (§5.4).
- Sign-in, registration and password reset are rate limited per IP and per email (§5.9).

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Access token | An HS256 JWT `{ user_id, exp }` signed with `JWT_SECRET`. It's sent as `Authorization: Bearer`, and nothing on the server stores it. |
| Refresh token | A random 32-byte string in the `refresh_token` cookie. The `refresh_tokens` table stores only its SHA-256 digest, plus `expires_at` and `revoked_at`. |
| Reset token | The same shape, in `password_reset_tokens`. It lives 24 hours. A successful reset consumes (`used_at`) every active one the user has, not just the one used (§5.8). |
| Session hint | `plantcare:session-hint` in localStorage. A non-sensitive flag that only decides whether to try restoring a session on load. |

## 3. What exists

- **Endpoints:** `POST /registration`, `POST /session`, `DELETE /session`, `POST /token`, `POST /password_resets`, `PATCH /password_resets/:token`, `PATCH /profile/password`, `DELETE /profile`. §7
- **Server:** `Authenticatable` (`api/app/controllers/concerns/authenticatable.rb`) resolves `current_user` and owns the cookie. `BaseController` adds `before_action :authenticate!`. `JwtToken`, `RefreshToken` and `PasswordResetToken` are models. §5
- **Realtime:** `ApplicationCable::Connection` authenticates with the refresh cookie. §5.7
- **Rate limits:** `api/config/initializers/rack_attack.rb`. §5.9
- **Client:** the token store and refresh queue (`client/src/api/client.ts`), `AuthContext` (login, register, logout, restore), and `ProtectedRoute`. §4

## 4. Front-end behaviour

### 4.1 Silent refresh

- **What:** A request that had an access token and gets a 401 refreshes once, then retries once. Refreshes that happen at the same time share one `POST /token`, and the rest wait in a queue. A 401 on a request that had no token (login, register) is treated as a real failure.
- **Why:** If the refresh fails for the network or a 5xx, the original 401 surfaces, so a server message like "Invalid email or password" still reaches the form (`client.ts:135`).

### 4.2 An expired session goes to login

- **What:** When `POST /token` itself answers 401, `request()` calls the handler `AuthContext` registers through `setSessionExpiredHandler`. It clears the session the way logout does (§4.4, minus the `DELETE /session`) and shows "Your session has expired — please sign in again" once, however many requests failed together. `ProtectedRoute` then sends the user to `/login` (#170).
- **Why:** Before this, an expired session left the user on a page of failing queries with no way out but a manual logout. A guard ref, set by logout or expiry until the next sign-in, stops the two tearing the session down twice (`AuthContext.tsx:78`, `client.ts:144`).

### 4.3 Restoring a session on load

- **What:** On mount, `AuthContext` restores the session only when the session hint is set: `refreshAccessToken()`, the same queued path the 401 retry uses, then `GET /profile` (#172). `ProtectedRoute` shows a spinner until that settles. It then sends signed-out users to `/login` and users who haven't finished onboarding to the step they last reached (#170). There's no redirect back to the page the user was trying to reach.
- **Why:** The hint stops every anonymous page load producing a 401 (`AuthContext.tsx:49`). One path to `POST /token` means a restore and a 401 retry racing on load share a single refresh. A failed restore, from the network or a schema drift, signs out only the local UI and leaves the cookie alone, so it never burns a working session (`AuthContext.tsx:130`). Only a 401 clears the hint: a reload while the restore's `POST /token` is in flight aborts it, and clearing the hint then sent two quick refreshes to `/login` with a valid cookie.
- **A page restored from memory:** browsers keep a left page whole and Back can bring it back, still signed in as it was. A `pageshow` listener in `AuthContext` spots that, clears the account's data and restores the session again, so after a log out Back lands on `/login` (TICKET-124).

### 4.4 Logout

- **What:** `DELETE /session`, then clear the token, the hint, the whole TanStack cache and any toasts still up, then disconnect the cable. The profile is nulled before the cache is cleared. A failed `DELETE` is retried once, and a 401 counts as already closed. If it still fails, the user is signed out locally and `useSignOut` warns that the server session stays valid until it expires (#170).
- **Why:** A surviving cache leaked the previous user's data into the next sign-in (`c84831e`). Nulling first is what reaches the observer that's reading the user (`AuthContext.tsx:118`). The warning replaces a plain "Logged out" that hid a still-valid refresh cookie.

### 4.5 The profile comes with the tokens

- **What:** Login and register return `user` with stats, and the client seeds its single profile cache from that.
- **Why:** A user without stats left the Me page blank until the query refetched (`auth_controller.rb:11`).

## 5. Decisions and justifications

### 5.1 Short access token in memory, long refresh token in an httpOnly cookie

- **What:** The access token lives 15 minutes and is kept in a module variable, never in storage. The refresh token lives 30 days and is unreadable from JavaScript.
- **Why:** This is the project's security standard: refresh tokens in httpOnly cookies and never in localStorage, with short-lived access tokens that refresh automatically (global CLAUDE.md "Security"; MVP spec §Token Strategy).

### 5.2 Tokens are stored as digests

- **What:** The refresh and reset tables hold only SHA-256 digests. The raw value exists only in the cookie or the email, and `:token` is filtered from logs. Reading the database alone gives you no usable token (`ca4e32d`).

### 5.3 Cookie flags

- **What:** `httponly`, `path: '/api/v1'`, `same_site: :lax`, `secure` whenever `config.force_ssl` is on (§5.12), and a 30-day `expires` (`authenticatable.rb:29`).
- **Why:** The path keeps the token on API requests only (confirmed 2026-11-12). It's also why the cable is mounted at `/api/v1/cable` rather than `/cable` (§5.7). Lax is the Rails default, not a considered choice; Strict would also work for this same-origin app (confirmed 2026-11-12). `secure` follows `FORCE_SSL` rather than the environment because dev, and a production deploy reached over Tailscale, run over plain HTTP (#163).

### 5.4 Stateless access tokens

- **What:** `current_user` decodes the JWT and loads the user by `user_id`. An invalid or expired token, or a deleted user, yields `nil`, and `authenticate!` returns 401 `{ error: 'Unauthorized' }`. Nothing revokes access tokens on the server: logout revokes only the refresh token, and an access token already issued lives out its 15 minutes.
- **Why:** The 15-minute lifetime is what bounds a leaked access token (§5.1).

### 5.5 Refresh issues an access token and nothing else

- **What:** `POST /token` checks that the refresh token is unrevoked and unexpired, then returns a new access token. It doesn't rotate or extend the refresh token. See §9.
- **Why:** Reason not recorded. Rotation with reuse detection is already on the pre-production list.

### 5.6 One login, many devices

- **What:** Each login creates its own refresh token row. Logout revokes only the current device's token. Deleting the account destroys every token (`has_many :refresh_tokens, dependent: :destroy`).
- **What:** A password reset or change ends the user's other sessions through `User#revoke_sessions!`. A reset revokes every refresh token. A change revokes all but the device making it, identified by the request's own refresh cookie rather than anything in the body. Both disconnect every cable connection the user has open; the kept device's cookie is still usable, so it reconnects on its own, and revoked devices are rejected when they try (`user.rb:174`, `profile/passwords_controller.rb:11`, PR #109). Access tokens already issued still live out their 15 minutes (§5.4).
- **Why:** A stolen 30-day session, and any realtime connection opened with it, used to outlive the owner's attempt to secure the account (PR #109).

### 5.7 The realtime connection authenticates with the refresh cookie

- **What:** The cable connection looks up the refresh cookie and rejects it unless it's usable. This is why the cable lives at `/api/v1/cable`: the path-scoped cookie wouldn't reach `/cable` (`api/config/routes.rb:29`, TICKET-023).
- **Why:** Browsers can't send an `Authorization` header on a WebSocket upgrade, and putting the JWT in the URL would leak it into logs (confirmed 2026-11-12).
- In dev the cable needs three settings, each of which fails silently if missing; one of them is `disable_request_forgery_protection`. Production needs a real `allowed_request_origins`, still unset (§9).

### 5.8 Password reset

- **What:** `POST /password_resets` always returns 202 with the same message. A match emails a single-use link to `/reset-password/:token` that's valid for 24 hours. `PATCH /password_resets/:token` returns 410 Gone once the token is expired or used. A successful reset consumes every active reset link the user has and ends every session (§5.6). Changing the email or the password from the Me page consumes them too. One `after_update` callback on `User` does it, in the same transaction, and `User#reset_password` checks the link again with the account row locked, so a link can't slip through beside that change (TICKET-122). Requesting a new link leaves earlier ones usable until one is used or they expire (`User#reset_password`, PR #109).
- **Why:** The identical 202 keeps the endpoint from revealing which emails are registered (`password_resets_controller.rb:10`, `ca4e32d`). Consuming every link on success stops an older email setting the password again after the owner has reset it. A link sent to the old address must not open the account once the email has moved. Leaving them alone on request avoids racing a user who is mid-click on the first email (PR #109).

### 5.9 Rate limits

| Throttle | Key | Limit |
| --- | --- | --- |
| `logins/email` | email in the request | 10 per 15 min |
| `logins/ip` | client IP | 30 per 15 min |
| `registrations/ip` | client IP | 10 per hour |
| `password_resets/ip` | client IP | 10 per hour |
| `password_resets/email` | email in the request | 3 per hour |
| `current_password/account` | the account the access token names | 10 per 15 min |
| `species_perenual/ip` | client IP | 30 per 15 min; a `scope=local` search isn't counted |

- **What:** A throttled request gets 429 with `Retry-After`. The limiter reads the same merged parameters the controller does, so a JSON body (wrapped or bare), a form body and the query string share one count. A request it can't read still counts against the address. API routes have no `.json` form (`format: false`), so each action has one path. `current_password/account` covers changing the password, changing the email and deleting the account together, and counts only requests that carry a current password, right or wrong (TICKET-122). IP throttles key on the address `ActionDispatch::RemoteIp` resolved, not `req.ip`. Rack::Attack is on in production and off elsewhere unless `RACK_ATTACK_ENABLED` says otherwise.
- **Why:** A limit that reads requests differently from the controller can be stepped around by changing the request's shape. The current-password count is per account because access tokens last 15 minutes, so a count per token would restart at each refresh. Keying on both email and IP stops an attacker working one account and an attacker spraying many. The email limit stays loose enough to absorb ordinary mistyping (PR #86). `RemoteIp` makes `trusted_proxies` the one place to configure proxies (PR #86). It's off outside production because the Playwright suite registers about 29 users from one address per run (`da86231`).

### 5.10 Passwords and emails

- **What:** `has_secure_password` (bcrypt), with a minimum of 8 characters, at least one letter and one digit, and a short list of common passwords rejected. Changing the password, changing the email and deleting the account all require the current password. `PATCH /profile` asks for it only when the email really changes; the same address in other capitals or with spaces around it is not a change. Email is trimmed and downcased by one `normalizes` rule on `User`, which applies on assignment, so before validation, and to every `find_by(email:)`. It is unique in the database.
- **Why:** Requiring the current password is the project's security standard (global CLAUDE.md "Security"). The email counts because it decides who can reset the password: a stolen session could otherwise change it, ask for a reset and take the account over (TICKET-117). Tidying before validation makes another account's email in capitals a 422; tidied on save, it passed the uniqueness check and hit the database index as a 500. Lookups tidy too because callers pass whatever the user typed.

### 5.11 Logout leaves nothing to sign back in

Logout seeds a null profile, then `queryClient.clear()` destroys every query, which cancels any profile fetch still in flight. A profile *save* still in flight is different: its response would write the user back over the cleared cache. So a non-null profile only lands in the cache while there's an access token, both in `AuthContext`'s `seedProfile` and in the Me page's `useProfileWriteback`, and a save that returns after logout is dropped (backlog 102, fixed 17 Dec). `AuthContext.test` and `useProfile.test` cover both.

### 5.12 Production transport settings come from the environment

- **What:** `FORCE_SSL` turns on `force_ssl` and `assume_ssl` together, parsed with the boolean caster and off by default (`production.rb:29`). The CORS origin list is `CORS_ORIGINS`, comma-separated, defaulting to `http://localhost:5173` (`cors.rb:12`). The Sidekiq dashboard is open in development only; elsewhere it's mounted behind HTTP Basic, and only when both `SIDEKIQ_WEB_USERNAME` and `SIDEKIQ_WEB_PASSWORD` are set (`routes.rb:11`). All from #163.
- **Why:** Off-by-default SSL keeps the app reachable over plain HTTP on a private network; a public deploy behind an SSL-terminating proxy sets `FORCE_SSL=true`, and the refresh cookie turns `secure` with it (§5.3). The Sidekiq dashboard can retry, delete and enqueue jobs, so it never exists unauthenticated outside development.

## 6. Impact on other areas

**Every authenticated endpoint**

- **Scoping:** every `BaseController` endpoint reads `current_user`, and data access goes through its associations. A change to how it resolves affects all of them.
- **Login streak:** the first authenticated request of each day, in the user's time zone (#165), runs `mark_logged_in_today!` and the `user_logged_in` achievement checks *inline*. They run inline so the splash's `GET /achievements/unseen` sees the unlock immediately (`base_controller.rb:22`).

**Other surfaces**

- **Realtime:** the notification and achievement channels inherit cable auth (§5.7). The cable disconnects on logout, and every connection the user has is dropped on a password reset or change (§5.6).
- **Onboarding:** `ProtectedRoute` gates on onboarding completion. `/welcome` opts out with `requireOnboarded={false}`.
- **Profile cache:** seeded from the auth payload (§4.5), and cleared on logout or expiry (§4.2, §4.4).

**Background behaviour**

- **Mail:** reset emails go through `deliver_later` (Sidekiq). Production mail still points at `example.com`, which is a launch blocker on the pre-production list.
- **Token purge:** `TokensPurgeJob` runs daily at 03:45 UTC (sidekiq-cron) and deletes refresh tokens that expired or were revoked, and reset tokens that expired or were used, more than `RETENTION` (30 days) ago (#171).

## 7. APIs

### 7.1 Sign-in and registration

#### `POST /api/v1/registration`

- **Request:** `user: { email, name, password, password_confirmation, onboarding_intent?, onboarding_step_reached? }`
- **Response:** 201 `{ access_token, user }`, with the refresh cookie set. `user` is the profile payload (`User#as_json(stats: true)`).
- **Errors:** 422 `{ errors: { field: [messages] } }`. 429 when throttled.

#### `POST /api/v1/session`

- **Request:** `session: { email, password }`
- **Response:** 200 `{ access_token, user }`, with the refresh cookie set.
- **Errors:** 401 `{ error: 'Invalid email or password' }`. The message is the same for an unknown email and a wrong password. 429 when throttled.

#### `DELETE /api/v1/session`

- **Response:** 204. It revokes the cookie's refresh token if there is one, and clears the cookie. A missing or unknown token still gets 204. A repeat on an already-revoked token keeps the first `revoked_at` (#170).

#### `POST /api/v1/token`

- **Access:** the refresh cookie alone. No access token is needed.
- **Response:** 200 `{ access_token }`.
- **Errors:** 401 `{ error: 'Invalid or expired refresh token' }`.

<details><summary>Example response</summary>

```json
{ "access_token": "eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyX2lkIjo0MiwiZXhwIjoxNzk0NDgyMzAwfQ.sig" }
```

</details>

### 7.2 Passwords

#### `POST /api/v1/password_resets`

- **Request:** `password_reset: { email }`
- **Response:** 202 `{ message: "If an account exists for that email, we've sent you a reset link." }`, whether or not the email matches.
- **Errors:** 429 when throttled.
- **Side effects:** on a match, it creates a reset token and enqueues `PasswordResetMailer.reset_instructions`.

#### `PATCH /api/v1/password_resets/:token`

- **Request:** `password_reset: { password, password_confirmation }`
- **Response:** 200 `{ message }`.
- **Side effects:** consumes every active reset token for the user and revokes every refresh token, then disconnects the user's cable connections (§5.6, §5.8).
- **Errors:** 410 `{ error }` when the token is expired or used. 422 `{ errors }` for password validation.

#### `PATCH /api/v1/profile/password`

- **Access:** authenticated.
- **Request:** `current_password`, plus `user: { password, password_confirmation }`.
- **Response:** 200 `{ message: 'Password updated — your other devices have been signed out.' }`.
- **Errors:** 422 `{ errors: { current_password: ['is incorrect'] } }`, so the client lands it on that field. 422 `{ errors }` for validation.
- **Side effects:** revokes every refresh token except the one in the request's cookie, then disconnects the user's cable connections (§5.6).

### 7.3 Realtime

- **`/api/v1/cable`:** a WebSocket upgrade that authenticates with the refresh cookie and is rejected unless the token is usable. Channels stream per user.

## 8. Schema

| Table | Columns that matter | Constraints, indexes, notes |
| ----- | ------------------- | --------------------------- |
| `users` | `email`, `password_digest`, `last_login_on` | Unique index on `email`; email trimmed and downcased before validation |
| `refresh_tokens` | `token_digest`, `expires_at`, `revoked_at`, `user_id` | Unique `token_digest`; purged by `TokensPurgeJob` 30 days after expiry or revocation |
| `password_reset_tokens` | `token_digest`, `expires_at`, `used_at`, `user_id` | Unique `token_digest`; purged by `TokensPurgeJob` 30 days after expiry or use |

## 9. Known gaps

- **No rotation, no reuse detection, and a 30-day cliff.** Refresh tokens are never rotated, so a replayed token goes unnoticed, and a user active every day is still logged out on day 30. Rotating on refresh fixes both (confirmed 2026-11-12; pre-production list item 4).
- **A failed logout can leave a live cookie.** If `DELETE /session` fails twice, the refresh token stays valid until it expires. The user is told (§4.4), and the session hint is cleared so the next load doesn't use it.
- **Two production settings are still open,** deferred to the production ticket:
  - `trusted_proxies` is unset, which collapses users onto one throttle key behind a public-IP proxy;
  - the cable has no `allowed_request_origins`.

  `FORCE_SSL` and `CORS_ORIGINS` are settled (§5.12).
