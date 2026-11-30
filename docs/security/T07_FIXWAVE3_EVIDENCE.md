# AFTERCARE-001-T07 fix wave 3 — evidence

2026-11-30, FORGE. Values below are copied from commands run in this tree. Gate
verdicts remain with ORACLE, AEGIS and SENTINEL.

## Build and suite

```
npm run typecheck -w @aftercare/api     -> pass
npm run build -w @aftercare/api         -> pass
npx vitest run (API_URL=:3967)          -> 11 files, 105 tests passed
```

Dist fingerprint after the final build:

```
apps/api/dist/main.js  SHA-256  B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE
apps/api/dist tree     SHA-256  C4D9F40F3B39D4A2FB264A1B836EA7866B315A6DE9199265825EEABA52D39217
tree recipe: sorted relative path + file SHA-256 per line, then SHA-256 of that UTF-8 text
files in dist: 528
```

The suite includes five new tests in `test/fixwave3.test.ts`. The live suite ran
against the rebuilt API on `:3967` with `NODE_ENV=test`.

## Finding -> fix -> test

| Finding | Fix | Test |
|---|---|---|
| B-02 catalog leak | `getProduct` checks a customer owns the product through a registration and limits `include=registrations,warranty` to that customer's rows; foreign product returns 404 | `fixwave3.test.ts` "customer cannot read another customer product" |
| B-02 knowledge leak | Customer list/detail SQL adds `status=PUBLISHED` and `visibility=PUBLIC`; draft/internal return 404; staff filters unchanged | same file, "customer sees only PUBLISHED + PUBLIC" |
| B-04/F-06 file permissions | `presign`/`complete` accept `case:create`, `work_order:write`, `work_order:execute`; service still checks case ownership and technician assignment | "customer case and technician assigned work order can presign" |
| F-15 eligibility 404 | Root cause: the route carries a product registration id but the service looked it up as a warranty registration id. It now resolves the product registration first, then evaluates | "own registration 200, foreign 404, expired ineligible" |
| F-17 webhooks | Controller is mounted in the API. URL validation resolves DNS at save and before delivery and rejects loopback (except the explicit test receiver outside production), RFC1918, 100.64/10, 169.254/16, multicast, IPv6 ULA and link-local | "route is mounted and private/reserved targets are rejected" |
| F-08/F-11 429 body | Throttler error message is `Too many requests`; no exception class name | live probe below |
| F-10 rate-limit headers | `x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-reset` on normal and blocked responses | live probe below |
| F-08 unused secrets | `SESSION_SECRET` peppers the stored session hash; `CSRF_SECRET` derives CSRF tokens | suite logs in and mutates on every run; 105 tests pass |
| Audit role changes | Existing `role.created`, `role.updated`, `user.roles_replaced` rows confirmed while adding the above | role tests still pass |

## 429 live probe

Started the built API with `NODE_ENV=development` on `:3968`, then sent 12 wrong
logins:

```
statuses: 401 x10, 429, 429
429 body: {"code":"RATE_LIMITED","message":"Too many requests","requestId":"…"}
429 headers: x-ratelimit-limit=10, x-ratelimit-remaining=0, x-ratelimit-reset=60, retry-after=60
normal GET headers: x-ratelimit-limit=100, x-ratelimit-remaining=99, x-ratelimit-reset=60
```

## Still open (low)

- F-09: no account lockout or captcha; only per-route throttling.
- F-10 remainder / F-12: dependency audit and secret scanning are CI work owned by NEXUS.
- F-13: database privilege hardening (no user UPDATE/DELETE/DROP for the app role) is an operator task.
- Doc drift beyond the API_CONTRACT section 10 notes is not fully swept.

## Residue and environment

- The test organisations and the temporary expired warranty fixture were deleted.
- Seeded logins added session rows; no seed case or work order was changed by this
  wave.
- Port `:3921` was already occupied by another agent's API, so it was not touched.
  The evidence API ran on `:3967` and `:3968` and was stopped after the probes.
- No `npm install`, no lockfile change. Only `apps/api`, its tests, the contract
  and this evidence file were edited.
