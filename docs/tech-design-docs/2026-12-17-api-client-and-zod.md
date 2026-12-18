# API client and Zod boundary

**Author:** Rob · **Date:** 2026-12-17 · **Status:** As-built
**Built in:** TICKET-002 fetch wrapper, field errors (`d82539f`), named error classes (`35683b4`), TypeScript wave 2 (#98), query key registry (#83, #85, #94), `writeProfile` (#137). Design: `docs/superpowers/specs/2026-09-09-typescript-migration-design.md`

> **Skimming, or checking whether this affects something else?** Read 1, 3 and 6.
> **Changing it?** Read 4, 5 and 7.

## 1. Outline

**What it does.** Every request the React client makes to Rails goes through one function. It attaches the access token, refreshes it once on a 401, turns failures into named errors a form or page can act on, and checks every response against a Zod schema before any component sees it.

**How it works.**

- `request(path, schema, options)` takes the schema as an argument, so the response type is whatever was checked (§5.1).
- Responses are validated, never reshaped: snake_case, string dates, unknown keys stripped, `.parse()` everywhere. The rules are in CLAUDE.md "TypeScript"; this doc covers what they leave out (§5.2).
- Each failure mode has its own error class. A field-keyed 422 becomes a `ValidationError` that `useFormSubmit` routes onto fields (§4.1, §5.3–5.4).
- Every TanStack Query key comes from one registry (§5.8).

Session details (cookie, token lifetimes, restore, logout) live in the auth doc, `2026-11-12-auth-and-sessions.md`. The cable consumer lives in the notifications doc, `2026-12-17-notifications.md` §5.7.

## 2. Definitions

| Term | Meaning |
| ---- | ------- |
| Schema | A Zod object in `client/src/types/<noun>.ts`. The TypeScript type is `z.infer` of it, never written by hand. |
| Shape drift | A response that is valid JSON but fails its schema: a field removed, renamed or retyped. Added fields are not drift; they're stripped. |
| Field-keyed 422 | A 422 whose body is `{ errors: { field: [messages] } }`, Rails' `record.errors.messages`. Other 422s (`{ error: "..." }`) are not field-keyed. |

## 3. What exists

- **Fetch wrapper:** `client/src/api/client.ts`: `request`, `getAccessToken` / `setAccessToken`, the refresh queue. §5.1, §5.5–5.7
- **Schemas:** `client/src/types/*.ts`, one per domain noun. Fixture-backed parse tests in `client/tests/types/`, from captured payloads in `client/tests/fixtures/api/`. §5.2
- **Errors:** `client/src/errors/`: `ValidationError`, `NetworkError`, `UnauthorizedError`, `NotFoundError`, `RateLimitError`, `ServerError`, `ResponseShapeError`, and the `isStatusError` guard. §5.3
- **Form error routing:** `client/src/hooks/useFormSubmit.ts`. §4.1
- **Cache plumbing:** `client/src/api/queryKeys.ts` (the key registry), `client/src/api/profileCache.ts` (`writeProfile`), `QueryClient` defaults in `client/src/App.tsx:25`. §5.8–5.10
- **Auth bootstrap parsing:** `parseBootstrapResponse` in `client/src/context/AuthContext.tsx:76`. §5.7
- **Cable consumer:** `client/src/api/cable.ts`. See the notifications doc.

## 4. Front-end behaviour

### 4.1 How a failed submit reaches the user

- **What:** `useFormSubmit` runs a no-argument `action`.
  - A `ValidationError` puts its messages on the matching fields, with no toast, and focuses the first field marked `aria-invalid`.
  - Any other error is a toast: yellow for `RateLimitError`, red for the rest. If the form passes `errorField`, the message also lands on that field. Otherwise focus goes to the first input.
  - `clearFieldErrors` resets the errors on dialogs that stay mounted while closed.
- **Why:**
  - Inline errors already tell the user what's wrong, so a toast would repeat them (`d82539f`).
  - `errorField` gives a login failure ("Invalid email or password") the same red border and focus as a 422 (`9c1caeb`).
  - A 429 clears itself after a short cooldown, so a red error overstated it (`84d26dd`).
  - A dialog reopened after a rejected save still showed the old error (`4ece0ea`, `useFormSubmit.ts:118`).

## 5. Decisions and justifications

### 5.1 The schema is an argument, not a type parameter

- **What:** `request<Schema>(path, schema, options)` returns `Promise<z.infer<Schema>>`. A call can't name a response type without passing the schema that checks it. There are no unvalidated helpers: the transitional `apiGet` / `apiPost` / `apiPatch` / `apiDelete` shims were deleted in wave 5 (`d00011f`).
- **Why:** A bare `request<T>(path)` type-checks green while checking nothing (spec §4, PR #98). CLAUDE.md "TypeScript" holds the rule.

### 5.2 What the schemas do beyond CLAUDE.md's rules

CLAUDE.md "TypeScript" already records: validate, never transform; dates as strings; `z.object` not `looseObject`; `.parse()` not `.safeParse()`; responses parsed, requests not; literal unions mirror Rails constants. These are the decisions it doesn't hold.

- **What:** Schemas are written by hand against each model's `as_json` and checked against captured real payloads.
  - **Free string where Rails has no fixed list:** a notification's `kind` comes from the notifier class name, so it's `z.string()`, not an enum (`types/notification.ts:3`).
  - **The awkward truths are modelled, not smoothed:** `Species#temperature_min/max` are strings (BigDecimal), and `Space#icon` can be `null` or `""` (PR #98, `types/space.ts:36`).
  - **Parse tests use fixtures**, because every hook test mocks `request()` and so never runs `.parse()` (PR #98).
  - **The one `safeParse`** is the achievement cable payload (`AchievementsListener.tsx:42`).
  - Full `zod`, not `zod/mini`.
- **Why:**
  - Parsing live data found four mismatches that hand-written types would have got silently wrong (PR #98).
  - Without fixtures the schemas had no regression guard at all (PR #98).
  - A throwing `.parse()` inside a cable callback would kill the `invalidateQueries` after it. The push is a signal; the validated REST fetch stays the source of truth (spec §3, wave 4a).
  - The mini build trades a readable API for bundle size, and this codebase values the readable API (spec §2, "Dependency").

### 5.3 One error class per failure mode

- **What:** `request()` maps failures in this order:
  - `fetch` rejects: `NetworkError`.
  - Field-keyed 422: `ValidationError` (§5.4).
  - 401: `UnauthorizedError`; 404: `NotFoundError`; 429: `RateLimitError`; 5xx: `ServerError`. Each takes Rails' `error` string as its message, or a readable default.
  - Any other non-OK status, including a non-field 422 and the reset flow's 410: a plain `Error` carrying `status` and `body`. Callers read it through `isStatusError` (`errors/StatusError.ts`).
  - Valid JSON that fails its schema: `ResponseShapeError`, with fixed copy, the `ZodError` on `cause`, and the endpoint on `path`.
- **Why:**
  - You preferred named classes caught with `instanceof` over a plain `Error` with a type field, one file each in `errors/` (memory `feedback_specific_error_classes.md`; `35683b4`).
  - `NetworkError` is separate from `ServerError` so the UI can tell "you're offline" from "the server is broken" (`errors/NetworkError.ts:6`).
  - Zod 4's `ZodError.message` is a pretty-printed JSON array. `useFormSubmit` shows `err.message` in a toast and on a field, so a renamed `as_json` field would have put a JSON blob on the login form (`c59fd70`, PR #98).
  - `isStatusError` is a duck-typed guard because the non-field 4xx has no class yet. Adding one means changing `client.ts`, which was left as a deliberate follow-up (`errors/StatusError.ts:7`, `069f982`). See §9.

### 5.4 Field errors are the only camelCased keys

- **What:** A field-keyed 422 becomes `ValidationError({ fieldName: message })`. Keys go from snake_case to camelCase and only the first message per field is kept. Everything else from the server stays snake_case.
- **Why:**
  - Keys are camelCased because they're matched against React form state, which is camelCase (`client.ts:11`, `d82539f`). Response data is never renamed, per the "validate, never transform" rule.
  - Rails controllers return `errors.messages` rather than `full_messages` so each error can be routed to the field that caused it. Password confirmation is left to the server so one submit returns every error (`d82539f`).
  - Keeping only the first message per field: not a deliberate choice (Rob, 17 Dec). Each field has one error line, so it works, but a second rule broken on the same field is silently hidden (§8).

### 5.5 Refresh on 401, once, with one shared refresh

- **What:** The access token is a module variable. A request that sent a token and gets a 401 calls `POST /api/v1/token`, then retries once. Refreshes that overlap share one call; the others wait in a queue. A 401 on a request without a token is final. If the refresh fails, the token is cleared and the original 401 is thrown. The refresh response is parsed with `tokenResponseSchema`.
- **Why:**
  - Memory only, never storage, and no duplicate refresh calls (TICKET-002). The security reasons and the restore flow are in the auth doc §4.1 and §5.1.
  - Falling through to the original 401 keeps Rails' message (auth doc §4.1).
  - An unparsed refresh response with no `access_token` would set the token to `undefined`. The client then sent `Bearer undefined` forever and never reached a clean signed-out state (PR #98).

### 5.6 FormData and 204 are special-cased

- **What:** With a `FormData` body the `Content-Type` header is dropped. A 204 returns `undefined` before parsing, and those callers pass `z.void()`.
- **Why:** The browser has to set the multipart boundary itself (TICKET-002; used by photo and avatar uploads). A delete has no body, so `.parse()` would have nothing to check (`b3e28cb`).

### 5.7 Auth bootstrap logs shape drift, then signs out locally

- **What:** Session restore uses raw `fetch` for `/token` and `/profile`, and parses both through `parseBootstrapResponse`. That logs which schema and endpoint failed, then rethrows into the restore's catch, which signs the UI out.
- **Why:** The sign-out is a deliberate fail-safe, since it leaves the cookie alone (auth doc §4.2). Before the log, a drift looked exactly like a dropped network request, with no trail (`c59fd70`, `AuthContext.tsx:71`).

### 5.8 One registry for every query key

- **What:** `queryKeys` holds every key; no raw key literal exists outside it.
  - A resource with one key is that key (`queryKeys.weather`).
  - A resource with variants is an object whose `all` is the prefix they share (`queryKeys.plants.detail(id)`), and `all` is what invalidations match.
  - Keys stay flat tuples (CLAUDE.md "Cache keys"). When to invalidate rather than patch is CLAUDE.md "Mutation cache pattern".
- **Why:**
  - A key that drifts by one element fails silently: the query still runs and the invalidation lands nowhere. Before the registry, `['journal']` was written in four files (PR #83, PR #85).
  - `tests/api/queryKeys.test.ts` pins the old literal values and two invariants. Every variant starts with its resource prefix, so invalidating `plants.all` reaches `plants.detail(id)`. `species` keeps its discriminator at index 1, because `useSpecies` reads `queryKey[1] === 'search'` (PR #85, `useSpecies.ts:29`).
  - The space-scoped plant list goes under the `plants` prefix so plant mutations still reach it (PR #94).

### 5.9 One write path for the profile

- **What:** Every write of the signed-in user goes through `writeProfile(queryClient, profile)`, which drops a non-null profile when there's no access token.
- **Why:** A save still in flight at logout wrote the user back over the cleared cache, signed in with no token. The guard was needed in two places, and one helper stops the copies drifting (PR #137; auth doc §5.11).

### 5.10 QueryClient defaults and shared query definitions

- **What:** `staleTime` is 2 minutes and `retry` is 1 for every query. Hooks override `staleTime` where their feature needs it; their docs say why. Queries that are prefetched are built once with `queryOptions` (`plantQuery`, `speciesQuery`, `journalCalendarQuery`).
- **Why:**
  - Returning to a page within a couple of minutes renders the cached data at once and refetches quietly in the background, so loading states only matter on an empty cache (TICKET-009; TICKET-007 calls it "fine for most things"). The frontend plan set 2 minutes (`docs/plans/2026-04-10-plantcare-frontend.md`), replacing the MVP plan's 30 seconds. Why 2 minutes rather than 30 seconds: The move from 30 seconds to 2 minutes keeps revisited pages calm, with cable updates and invalidation keeping what matters fresh (confirmed 2026-12-17).
  - `retry: 1`: one retry rides out a brief network blip without holding up the error state (confirmed 2026-12-17). Both plans carry it without a reason. The cost is in §8: it also retries failures that can't change, like a 404 or schema drift.
  - Shared `queryOptions`: CLAUDE.md "Prefetch" and the app shell doc §5.8.

## 6. Impact on other areas

- **Every data hook and context:** 19 files import `request`, and 17 import `queryKeys`. A change to error mapping changes what every page's error state and every form's toast shows.
- **Forms:** 14 components use `useFormSubmit`. They rely on `ValidationError.fields` keys being camelCase.
- **Rails `as_json`:** a removed or retyped field now throws `ResponseShapeError` and the page shows its error state. Server caches that hold `as_json` need their key bumped when the shape changes (CLAUDE.md "Server-side caches hold serialised `as_json`").
- **Rails error shape:** field routing depends on 422 bodies using `errors.messages`. A controller that returns `full_messages` or `{ error }` drops to a toast.

## 7. APIs

`request()` is the only client-side interface.

- **Signature:** `request(path, schema, options?: RequestInit)`. Always sends `credentials: 'include'`.
- **Returns:** `z.infer<typeof schema>`, or `undefined` on 204.
- **Throws:** the classes in §5.3. `ValidationError.fields` is `{ camelField: firstMessage }`; it and the plain `Error` also carry `status` and `body`. A 422 of `{ errors: { password_confirmation: ["doesn't match Password"] } }` becomes `fields: { passwordConfirmation: "doesn't match Password" }`.

## 8. Known gaps

- **Only the first 422 message per field is shown** (`client.ts:148`). A field that breaks two rules shows one; fixing it reveals the next. Not deliberate (Rob, 17 Dec). The API sends every message per field (pinned by a test in #171), so the fix is client-only.
- **An expired session isn't sent to login.** TICKET-002 specified that when a refresh fails "the caller handles redirect to login". Nothing catches `UnauthorizedError` and there's no `QueryCache` `onError`. The token is cleared, but the profile stays cached, so `ProtectedRoute` (keyed on the profile) keeps the user on the page, and every query fails into its error state. The message shown is Rails' "Unauthorized", not the class's "session has expired" copy (`client.ts:153`, `ProtectedRoute.tsx:24`).
- **The non-field 4xx has no named class.** A non-field 422 or a 410 is a plain `Error` read through the `isStatusError` duck type (`errors/StatusError.ts:7`).
- ~~**`retry: 1` retries failures that can't change.** A 404 or a `ResponseShapeError` is fetched a second time before the error state shows.~~ Fixed in #168.
- **Only the first message per field reaches the form** (`client.ts:148`).
- **Two refresh paths.** Session restore calls `POST /token` itself (`AuthContext.tsx:111`) rather than through the shared refresh in `client.ts:44`. Both have to stay in step.
- **No parse test** for the `plant`, `user`, `auth` and `careLog` schemas. Hook tests check only which schema is passed, so a field-level mistake in these ships green (PR #98 listed the gap; `tests/types/` still lacks them).
