# AFTERCARE-001-T12 — Security gate evidence

2026-11-30. Produced by AEGIS. Companion to `docs/SECURITY.md`.
All values below are copied from the actual command output. Session cookies, CSRF tokens and presigned signatures are redacted. Nothing here is reconstructed.

## Environment

| Item | Value |
|---|---|
| API under test | `http://localhost:3001` (current `dist`, 120 OpenAPI paths, `/health/ready` = db/redis/s3 ok) |
| Rate-limit instance | `http://localhost:3102`, same `dist`, separate in-memory counters |
| MySQL | 8.4.13, `sql_mode` includes `STRICT_TRANS_TABLES` |
| Seed | 1 organization, 14 users, 8 cases, 5 registrations, 2 claims, 20 work orders, 0 files |
| Node | 26.13.0 (local verification runtime) |

## 1. Login and cookie flags

```
POST /api/v1/auth/login {owner@meridian.test} -> 200
Set-Cookie: aftercare_session=<redacted>; Path=/; Expires=Mon, 07 Dec 2026 07:20:38 GMT; HttpOnly; SameSite=Lax
Set-Cookie: aftercare_csrf=<redacted>; Path=/; Expires=…; SameSite=Lax
```

`Secure` is absent because `COOKIE_SECURE=false` in `.env` and in the compose default. `docs/ARCHITECTURE.md` §5.2 says `Secure` when `NODE_ENV=production`.

## 2. Unauthenticated route classes

```
GET  /cases                                -> 401 UNAUTHENTICATED
GET  /products                             -> 401
GET  /users                                -> 401
GET  /notifications                        -> 401
GET  /roles                                -> 401
GET  /technicians                          -> 401
GET  /dispatch/board                       -> 401
POST /cases                                -> 401
GET  /auth/me                              -> 401
GET  /files/<uuid>/download-url            -> 401
GET  /does-not-exist                       -> 404
GET  /health/live                          -> 200 {"status":"ok",…}
GET  /api/docs-json                        -> 200 (development build)
```

## 3. CSRF

Owner session, valid CSRF cookie present.

```
POST /cases, no x-csrf-token                  -> 403 {"code":"FORBIDDEN","details":{"reason":"csrf_failed"}}
POST /cases, wrong 64-char token              -> 403 csrf_failed
POST /cases, token but no session             -> 401 UNAUTHENTICATED
POST /cases, valid token + Origin evil.example-> 403 "Origin is not allowed"
POST /cases, valid token + invalid body       -> 400 VALIDATION_FAILED (CSRF passed)
POST /cases, valid token + valid body         -> 500 INTERNAL_ERROR (CSRF passed; defect D-01)
```

## 4. Mass assignment

```
PATCH /users/me {"firstName":"Anan","isPlatformAdmin":true} -> 400 property isPlatformAdmin should not exist
PATCH /users/me {"organizationId":"1111…"}                 -> 400 property organizationId should not exist
PATCH /users/me {"roleIds":["0000…"]}                      -> 400 property roleIds should not exist
PATCH /users/me {"status":"ACTIVE","email":"evil@…"}      -> 400 property status should not exist, property email should not exist
```

## 5. SQL injection on list filters

```
/cases?search=' OR 1=1 --                       -> 200 total=0 (4 ms)
/cases?search=%' OR '%'='                       -> 200 total=0 (3 ms)
/users?search=' UNION SELECT 1 --               -> 200 total=0 (4 ms)
/products?search='; DROP TABLE users; --        -> 200 total=0 (5 ms)
/cases?search=' OR SLEEP(2) --                  -> 200 total=0 (3 ms, no delay)
/cases?sort=id; DROP TABLE users; --            -> 200 (sort ignored by /cases)
/cases?order=asc,(select 1)                     -> 400 VALIDATION_FAILED
```

Post-check: `users` table intact, `service_cases` = 8, `product_registrations` = 5.

## 6. Error leakage

```
GET /cases/00000000-0000-4000-8000-000000000000 -> 404 {"code":"NOT_FOUND","message":"Case not found","requestId":"…"}
GET /cases/not-a-uuid                           -> 404 NOT_FOUND
POST /cases with malformed JSON                 -> 400 "Expected property name or '}' in JSON at position 1"
GET /cases?pageSize=99999999                    -> 200, default page size
```

No stack traces, no SQL text, no driver messages in any response.

## 7. Session fixation

```
login with pre-set aftercare_session cookie -> 200; issued token equals pre-set: false
new session identity:        95dd4f91-… customer1@example.test
pre-set token identity after: c3286e70-… owner@meridian.test
```

## 8. Cross-customer access (F-01) — as customer1

```
GET /cases?pageSize=100      -> 200 total=8, distinct customerUserId=3
GET /cases/2672291e-…(c2)    -> 200 {"customerUserId":"1f1907c5-…","subject":"Thermostat reads wrong temperature",…}
GET /cases/2672291e-…/timeline -> 200 status history with reason "Thermistor replaced on site"
GET /registrations?pageSize=100 -> 200 total=5
GET /registrations/22654a43-…?include=warranty -> 200 {"invoiceNumber":…,"warrantyStartDate":…}
GET /warranty/claims?pageSize=100 -> 200 total=2, owners=2, first amountApproved=4500.00
GET /work-orders             -> 403 (RBAC holds: missing work_order:read)
GET /users                   -> 403 (RBAC holds)
```

## 9. RBAC matrix

```
CS_AGENT   GET /users             -> 403 missing user:read
CS_AGENT   GET /roles             -> 403 missing role:read
CS_AGENT   GET /technicians       -> 403 missing technician:read
TECHNICIAN GET /warranty/policies -> 403 missing warranty:read
TECHNICIAN POST /products         -> 403 missing product:write
DISPATCHER GET /users             -> 403 missing user:read
DISPATCHER GET /warranty/claims   -> 403 missing warranty:read
DISPATCHER GET /dispatch/board    -> 200
CUSTOMER   GET /roles             -> 403
CUSTOMER   POST /products         -> 403
CUSTOMER   GET /dispatch/board    -> 403
```

## 10. Privilege expansion (F-05) — as ORG_ADMIN

```
GET  /roles                                    -> 200, 11 roles visible, PLATFORM_ADMIN present
POST /invitations {roleId: PLATFORM_ADMIN}     -> 201 PENDING  (cleaned up: DELETE -> 204, status REVOKED)
POST /roles {key:"SEC_PROBE_ROLE", permissions:["org:update"]} -> 201 permissions=["org:update"] (cleaned up: DELETE -> 204)
```

Final DB state: `roles where key='SEC_PROBE_ROLE'` = 0; invitation status = `REVOKED`; `admin@meridian.test` roles = `ORG_ADMIN`.

## 11. Rate limits (instance :3102)

```
POST /auth/forgot-password x13 -> 202 202 202 202 202 202 202 202 202 202 429 429 429
11th: retry-after=60, body {"code":"RATE_LIMITED","message":"ThrottlerException: Too Many Requests"}
GET /products x110             -> first 429 at #101
GET /users after that          -> 200   (per-route counter)
RateLimit-Limit header         -> null  (contract requires it)
```

## 12. Files

Presign key construction and traversal:

```
fileName "../../../../etc/passwd"    -> 201 key=8f0b6982-…/case-attachment/77e6bcef-…-.._.._.._.._etc_passwd
fileName "..\..\..\windows\win.ini"  -> 201 key=8f0b6982-…/case-attachment/7abd6f07-…-.._.._.._windows_win.ini
GET /files/..%2F..%2Fetc%2Fpasswd/download-url -> 404
GET /files/..%5C..%5Cwin.ini                   -> 404
POST /files/complete {fabricated id}           -> 409 Upload intent is missing or expired
presign purpose "../../etc"                    -> 400
presign mimeType "text/html"                   -> 400
presign mimeType "image/svg+xml"               -> 201 (accepted)
```

Upload round trip (F-07):

```
PUT <presigned url>  -> 400
<Error><Code>BadDigest</Code><Message>The Content-Md5 you specified did not match what we received.</Message>
POST /files/complete -> 409 Uploaded object was not found
query params include x-amz-checksum-crc32, x-amz-sdk-checksum-algorithm
```

File authorization fixture (written directly with the S3 SDK + one `files` row, then removed):

```
GET /files/f0000000-…-0001 (owner)              -> 200
GET /files/f0000000-…-0001 (unrelated CUSTOMER) -> 200 {"originalName":"sec-probe-fixture.txt",…}
GET /files/f0000000-…-0001/download-url (CUSTOMER) -> 200
fetch signed url                                 -> 200 disposition=null ctype=text/plain
DELETE /files/f0000000-…-0001 (owner)            -> 204
post-cleanup: files count = 0
```

## 13. Socket.IO origin

```
handshake Origin: http://evil.example + session cookie -> 200, ACAO: http://evil.example
namespace CONNECT ("40") -> 40{"sid":"…"} (acked)
subsequent polls -> "2" (ping) then "1" (close) for both authenticated and unauthenticated sockets
```

Conclusion recorded in `SECURITY.md` F-04: origin policy is wrong; cross-origin event delivery could not be demonstrated read-only because it needs a business mutation.

## 14. Security headers

```
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
strict-transport-security: max-age=31536000; includeSubDomains
content-security-policy: default-src 'self'; … script-src 'self'; object-src 'none'; …
cross-origin-resource-policy: same-origin
referrer-policy: no-referrer
x-powered-by: (absent)
```

## 15. Dependency audit

```
npm audit --json  ->  {"info":0,"low":0,"moderate":13,"high":0,"critical":0,"total":13}
esbuild <=0.24.2  via drizzle-kit -> @esbuild-kit/* -> esbuild       (dev tooling, GHSA-67mh-4wv8-2f99)
minimatch 7-11    via nuxt -> nitropack -> archiver -> readdir-glob  (build-time globs, GHSA-g3hv-75wg-m249)
suggested fixes: nuxt@4.6.3 and drizzle-kit@0.18.1 = downgrades, not applied
package-lock.json mtime unchanged (30-Nov-26 12:10:53)
```

## 16. Cleanup and residue

| Item | State |
|---|---|
| Probe role `SEC_PROBE_ROLE` | deleted (0 rows) |
| Invitation `sec-probe-invite@example.test` | `REVOKED` (row remains, no token usable) |
| File fixture row + S3 object | deleted, `files` = 0 |
| `POST /cases` 500 attempt | rolled back; `service_cases` = 8, dangling-SLA count = 0 |
| Upload intents in Redis (`upload:<uuid>`) | 5 intents, no object, 1 h TTL, expire on their own |
| Sessions | ~10 extra rows from probe logins (7-day TTL) |
| Audit rows | ~14 extra rows from probes |
| `users.updated_at` | `owner@meridian.test` touched by the valid `PATCH /users/me` control test |


---

# Phase 2 re-run — 2026-11-30 (post fix wave)

Independent re-test by AEGIS. Nothing below is taken from FORGE's report; every line is from a command run in this session.

## 0. Snapshot that was tested

| Item | Value |
|---|---|
| git HEAD | `37849922b145f356483f8c5e00e8f0411372c2d8` |
| Working tree | dirty, 113 entries (FORGE phase 2b in progress) |
| `apps/api/dist/main.js` | SHA-256 `B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE`, mtime 2026-11-30 16:57:51 |
| Artifact contains fixes | `customerOwnerId`, `assertCustomerSubject`, `SYSTEM_ROLE_KEYS`, `assertCanGrantRole`, `assertFileVisible`, `WHEN_REQUIRED` all present in `dist`; `auth.service.js` has `COOKIE_SECURE === true || nodeEnv === 'production'` |
| Instances | `:3601` NODE_ENV=test, `:3602` NODE_ENV=production, `:3603` NODE_ENV=development; all `/health/ready` = db/redis/s3 ok |
| Ports avoided | 3000/3001 (NEXUS compose), 3201/3210 (SENTINEL), 3501/3510 (MOBILE) |

**Build attempt failed, so the gate ran on the last coherent artifact.**

```
npm run build -w @aftercare/api -> Error Found 7 compilation error(s).
src/portal/portal.controller.ts:136  TS2341 Property 'reports' is private ...
src/portal/portal.controller.ts:136  TS2349 This expression is not callable ...
src/portal/portal.service.ts:56      TS2300 Duplicate identifier 'reports'
src/portal/portal.service.ts:103     TS2339 Property 'name' does not exist on type ...products...
src/portal/portal.service.ts:404     TS2300 Duplicate identifier 'reports'
src/reports/reports.service.ts:203   TS2339 Property 'productRegistrationId' does not exist on ...warranty_claims...
```

All errors are in the phase-2b portal/reports files FORGE is writing. `src/cases/cases.service.ts` was touched at 17:03, after the 16:57 build, so the artifact does not include that later edit; it does include the fix-wave logic, verified by the greps above.

## 1. B-01 / F-05 — escalation ceiling (ORG_ADMIN)

```
POST /roles {key: ORG_OWNER}                      -> 400 "Role key is reserved by the platform"
POST /roles {key: PLATFORM_ADMIN}                 -> 400 "Role key is reserved by the platform"
POST /roles {key: AEGIS_TEST, perms:[org:update]} -> 403 "Permission set exceeds the caller ceiling" {missing:[org:update]}
POST /roles {key: AEGIS_OK, perms:[product:read]} -> 201, then DELETE -> 204
POST /invitations {role: PLATFORM_ADMIN}          -> 403 "Only a platform admin can grant PLATFORM_ADMIN"
POST /invitations {role: ORG_OWNER}               -> 403 "Role is above the caller ceiling"
PUT  /users/<admin>/roles [ORG_OWNER]             -> 403 "Role is above the caller ceiling"
PUT  /users/<admin>/roles [PLATFORM_ADMIN]        -> 403 "Only a platform admin can grant PLATFORM_ADMIN"
PUT  /users/<admin>/roles [ORG_ADMIN]             -> 200 (idempotent, same role)
```

Session permissions (GET /auth/me):

```
admin (ORG_ADMIN)      roles=["ORG_ADMIN"]      perms=41  org:update=false  audit:read=true
owner (ORG_OWNER)      roles=["ORG_OWNER"]      perms=42  org:update=true
platform (PLATFORM_ADMIN, isPlatformAdmin)      perms=42              isPlatformAdmin=true
```

Derivation: `session.service.ts:151-155` only consults `ROLE_PERMISSIONS` for rows where `isSystem && organizationId === null`, and skips the `PLATFORM_ADMIN` key unless `is_platform_admin`. Org-defined roles contribute only their `role_permissions` rows.

## 2. B-02 / F-01 — subject isolation (customer1 vs customer2)

```
PASS GET /cases/<own c1>                         -> 200
PASS GET /cases/<c2>                             -> 404 Case not found
PASS GET /cases/<c2>/timeline                    -> 404
PASS GET /cases/<c2>/comments                    -> 404
PASS GET /registrations/<own>?include=warranty   -> 200
PASS GET /registrations/<c2>                     -> 404
PASS GET /warranty/claims/<own>                  -> 200
PASS GET /warranty/claims/<c2>                   -> 404
PASS POST /cases {customerUserId:<c2>}           -> 403 "A customer can only act on its own records"
PASS POST /registrations {customerUserId:<c2>}   -> 403
c1 lists: cases=3 (1 owner), registrations=2, claims=1
c2 lists: cases=3 (1 owner)
```

Warranty eligibility route (F-15): `GET /warranty/registrations/<id>/eligibility` returns 404 for the customer's own record and for the foreign one, with either a warranty-registration id or a product-registration id. Cause: `getRegistration` expects `warranty_registrations.id`, `evaluate` receives the same value but looks it up as `product_registrations.id`. The security expectation (foreign = 404) holds; the feature itself is broken for staff too.

## 3. B-04 / F-06 and F-07 — files

```
customer1 presign (case attachment, foreign case)   -> 403 (no case:write)
customer1 presign (report-pdf)                      -> 403
owner presign, case id not found                    -> 404 Case not found
owner presign, entityType=work_order + case id      -> 404 Work order not found
owner presign, product_model random id              -> 404 Product model not found
presign image/svg+xml | text/html | application/xml -> 400 Mime type is not allowed
presign text/plain                                  -> 201
PUT presigned                                       -> 200
POST /files/complete                                -> 201
GET /files/<id>/download-url (owner)                -> 200
signed GET                                          -> 200 ctype=text/plain disposition=attachment; filename="aegis_probe.txt" sha256 equal
customer2 metadata / download-url                   -> 404 / 404
attach file to customer1 case (POST /cases/:id/attachments) -> 201
customer1 (case owner) metadata / download-url      -> 200 / 200
customer2 metadata / download-url                   -> 404 / 404
DELETE while referenced                             -> 409 File is still referenced
```

## 4. F-02 — case creation

```
POST /cases -> 201 {"caseNumber":"CASE-2026-A65CE0","slaInstanceId":...}
```

Probe case removed afterwards: `service_cases` 9 -> 8, children removed (outbox, history, attachments, SLA).

## 5. F-03 — production cookie flags (:3602)

```
Set-Cookie: aftercare_session=<redacted>; Path=/; Expires=...; HttpOnly; Secure; SameSite=Lax
Set-Cookie: aftercare_csrf=<redacted>; Path=/; Expires=...; Secure; SameSite=Lax
```

## 6. F-04 — Socket.IO origin (:3601)

```
Origin http://evil.example  -> 400 {"code":3,"message":"Bad request"}  ACAO=null
Origin http://localhost:3000 -> 200 ACAO=http://localhost:3000
No Origin                   -> 200 ACAO=null
```

## 7. F-09 — rate limits (:3603, development)

```
GET /products -> 200  x-ratelimit-limit=100  x-ratelimit-remaining=97  x-ratelimit-reset=60
POST /auth/forgot-password x12 -> 202 x10, then 429 429; 11th has Retry-After: 60
429 body -> {"code":"RATE_LIMITED","message":"ThrottlerException: Too Many Requests"}
after /products reached 429, GET /users -> 200 remaining=98   (per-route counters)
Access-Control-Expose-Headers: x-request-id,RateLimit-Limit,RateLimit-Remaining,RateLimit-Reset
```

Header values exist but the CORS expose list still names the old `RateLimit-*` casing, so a browser cannot read `x-ratelimit-*`.

## 8. Remaining lows — re-checked

```
F-08  grep SESSION_SECRET|CSRF_SECRET -> only config/env.ts:27,29 (no reader)
F-10  information_schema.triggers -> 0; app user privileges include UPDATE, DELETE, DROP;
      audit.interceptor.ts:49 still writes request.body
      audit rows containing 'aftercare_session' -> 0
F-11  cases.service.ts:248/271/343 assert version, UPDATE by id only (no version predicate)
F-12  idempotency.service.ts:39-43 get -> run -> set, no NX, no body hash
F-13  ci.yml -> no audit / trivy / scan step
F-14  ARCHITECTURE.md:489 key layout, :492/:603 25 MiB and MIME-at-complete, :212 per-user key, :583 lockout — all still differ from code
```

## 9. Dependencies, secrets, logs

```
npm audit --json -> {"info":0,"low":0,"moderate":13,"high":0,"critical":0,"total":13}
  same two chains as phase 1: esbuild via drizzle-kit (dev tooling), minimatch via nuxt/archiver (build globs)
package-lock.json untouched

secrets scan over git ls-files (binary/woff2 skipped) -> no AKIA, no private key, no sk-*, gh*_, xox*
git ls-files .env -> 0 (untracked)

logs produced during this gate (:3601 49,674 bytes, :3602, :3603):
  matches for 64-hex tokens -> 0
  matches for X-Amz-* or aftercare_session= -> 0
  only route-mapping lines matched 'csrf' and 'presign'
```

## 10. Cleanup and residue

| Item | State |
|---|---|
| Probe case CASE-2026-A65CE0 | deleted with children; cases back to 8 |
| Probe file + case attachment | attachment 204, file 204; files=0, case_attachments=0 |
| Probe role AEGIS_OK | created 201, deleted 204 |
| PLATFORM_ADMIN / ORG_OWNER invitation attempts | rejected 403, nothing created |
| Sessions | extra rows from gate logins (7-day TTL) |
| Audit rows | extra rows for the gate actions (append-only) |
| Seed state seen | FORGE left 4 active test users in the demo tenant (t07-admin, t07-customer, t07-owner, t07-sort); not created by this gate |

## 11. Phase-2b surface (preliminary, artifact at 17:15)

The failed `nest build` still emitted files (`tsc` does not stop on error), so `dist` moved after the first snapshot. The gate therefore re-ran the security checks against a second pinned artifact, and this section looks at the new modules that appear in it.

| Item | Value |
|---|---|
| dist tree | 524 files, aggregate SHA-256 `77716ED43B3DC4EE8334534A043B44A10A35E8CC44C795EC58FA8EB9ABADCFC9` (manifest in the AEGIS workspace), mtime 17:15:25 |
| main.js | unchanged, SHA-256 `B939C878…` |
| OpenAPI paths | 211 (was 120), includes portal, reports, inventory, sla, knowledge, ai, audit-logs, webhooks, public, skills, territories |
| Build state | tree fails typecheck (F-16); artifact is runnable but not release-approved |

Portal ownership (customer1 vs customer2, `:3604`):

```
GET /portal/cases            -> 200 total=3, one customerUserId
GET /portal/cases/<c2>       -> 404 Case not found
GET /portal/cases/<c2>/comments   -> 404
GET /portal/cases/<c2>/attachments-> 404 (route absent)
GET /portal/products/<c2>    -> 404 Product not found
GET /portal/work-orders/<c2 wo>   -> 404 Work order not found
GET /portal/registrations/<c2>    -> 404 (route absent)
GET /portal/summary (c1)     -> 200 {"cases":{"total":3,"open":2},"activeWarranties":2,"openWorkOrders":1}
GET /portal/profile (c1)     -> 200 own user only
GET /portal/notifications    -> 200 (own rows)
```

New staff surfaces as CUSTOMER:

```
GET /reports/overview   -> 403 report:read
GET /audit-logs         -> 403 audit:read
GET /portal/cases (anon)-> 401
```

Public knowledge filters `status = PUBLISHED` and `visibility = PUBLIC` scoped to the organization slug (`knowledge.service.ts:369-410`); an anonymous GET without `organization` is rejected 400, and an unknown slug returns 404.

AI: `GET /ai/tools` returns `case_summary`, `work_order_summary` and peers with `readOnly: true`; `POST /ai/chat` with a valid CSRF and `AI_ENABLED=false` returns `503 SERVICE_UNAVAILABLE` (graceful degradation); `GET /ai/sessions` is org-scoped and empty.

Webhooks (F-17): `POST /webhooks` returns `404 Cannot POST` even for an ORG_OWNER because `NotificationsModule` registers the service but not `WebhooksController`. The controller does carry `@Permissions(ORG_UPDATE)`. Code review of `assertUrl` shows the production guard blocks `http`, localhost, 127.0.0.1, ::1 and the three RFC1918 ranges, but not `169.254.0.0/16`, `100.64/10`, the rest of `127/8`, IPv6 ULA/link-local, and it never resolves DNS before delivery (`delivery.service.ts` fetch has a 10 s timeout and `redirect: 'error'`). Recorded as medium, not reachable today, release-blocking once mounted.

## 12. Verdict

**PASS** for the security gate on snapshot `B939C87…`, with no open critical or high finding. Conditions: the current tree does not compile (F-16), so this verdict does not cover the phase-2b build; re-run this document's sections 1-7 on the new `dist` hash once FORGE's portal/reports module builds. Lows F-08..F-14 and F-15 stay open as tracked debt.


---

# FINAL gate — frozen tree, 2026-11-30

Independent final run by AEGIS on the frozen tree. Every line below is from a command in this session; nothing is copied from FORGE's or ORACLE's reports.

## 0. Snapshot

| Item | Value |
|---|---|
| git HEAD | `37849922b145f356483f8c5e00e8f0411372c2d8` (working tree dirty, 134 entries, frozen) |
| typecheck | `npm run typecheck -w @aftercare/api` exit 0 |
| build | `npm run build -w @aftercare/api` exit 0, 528 files |
| main.js | SHA-256 `B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE` |
| dist tree | aggregate SHA-256 `45ABDE9300095A225400E89DA5FE9B6A0EE66CB762891E29CCD5B23B15DD8CB0` (formula: SHA-256 over sorted "relpath filehash" lines) |
| OpenAPI paths | 214, including 4 webhook routes |
| Instances | `:3971` NODE_ENV=test, `:3972` NODE_ENV=production, `:3973` NODE_ENV=development; all /health/ready db/redis/s3 ok |
| Ports untouched | 3000/3001 (NEXUS), 3300/3301, 3921, 3941 (busy) |

## 1. Carried-over findings closed

```
B-02 catalog   c1 GET /products/<c2> 404; <c3> 404; unowned product 404
               c1 GET /products/<own>?include=registrations,warranty
                 -> 200 registrations=1 warrantyRegistrations=1 owners=[c1]
               c2 GET c1 product 404
B-02 knowledge c1 list -> 200 total=1 states=["PUBLISHED/PUBLIC"]
               detail: PUBLIC/PUBLISHED 200 (staff 200); INTERNAL/PUBLISHED 404 (staff 200);
                       INTERNAL/PUBLISHED #2 404 (staff 200); DRAFT/INTERNAL 404 (staff 200)
B-04 files     c1 presign own case 201; c1 foreign case 404; c1 report-pdf 403
               tech1 presign own WO 201; tech1 presign tech2 WO 404; tech2 presign own WO 201
F-15           c1 own active -> 200 eligible=true
               c1 foreign (c2) -> 404
               staff c2 expired -> 200 eligible=false reason WARRANTY_EXPIRED "Warranty expired on 2026-03-09"
               staff c1 active -> 200 eligible=true
F-17 webhook   https://localhost 400; https://169.254.169.254/... 400; https://100.64.0.1 400;
               https://10.0.0.5 400; https://[fc00::1] 400; https://[fe80::1] 400;
               http://example.com 400 (https required in production); https://example.com 201 (deleted 204)
               c1 GET /webhooks 403
F-08           sha256(raw session cookie) does not match sessions.token_hash -> HMAC pepper in use
F-09           GET /products x-ratelimit-limit=100 remaining=99 reset=60
               forgot-password 202 x10 then 429 x2; 429 body "Too many requests";
               headers 10/0/60, Retry-After 60; other route still 200 (per-route counters)
F-16           typecheck + build exit 0 (see snapshot)
```

## 2. Regression re-run

```
B-01  POST /roles ORG_OWNER 403; POST /roles with org:update 403; invite PLATFORM_ADMIN 403; assign ORG_OWNER 403
B-03  POST /cases -> 201 CASE-2026-29CCE3, slaInstanceId=e0660f96-... (probe case deleted, children included)
F-01  c1 foreign case 404; foreign timeline 404; foreign registration 404; foreign claim 404;
      create for c2 403; c1 list total=3 owners=1
F-03  production Set-Cookie: HttpOnly; Secure; SameSite=Lax (both cookies)
F-04  socket evil origin -> 400 no ACAO; allowed origin -> 200 ACAO=http://localhost:3000
F-07  staff presign 201 -> PUT 200 -> complete 201 -> download 200, shaEqual=true,
      disposition=attachment; filename="staff-probe.txt"
```

## 3. New finding F-18 (functional, medium)

```
customer1 presign own case -> 201
PUT presigned             -> 200
POST /files/complete      -> 404 {"code":"NOT_FOUND","message":"File not found"}
files row exists after complete = true      (orphan)
staff presign/PUT/complete/download -> 201/200/201/200, shaEqual=true
```

Cause: `files.service.ts:250-298` inserts the row then returns `this.get(user, fileId)`; `get()` calls `assertFileVisible`, which for a CUSTOMER only passes when the file is already attached to their case or is a PUBLIC product document. At completion time it is neither, so the uploader receives 404 while the object and row exist. No cross-customer disclosure; staff can see the orphan.

## 4. Remaining lows (unchanged, re-checked in source)

```
F-10 audit: information_schema.triggers = 0; app user holds UPDATE/DELETE/DROP/ALTER/TRIGGER;
     audit.interceptor.ts still stores request.body
F-11 cases.service.ts: assertVersion then UPDATE by id, no version predicate (grep eq(serviceCases.version) = false)
F-12 idempotency.service.ts: get -> run -> set; no SET NX, no body hash
F-13 .github/workflows/ci.yml: no npm audit / dependency-review / trivy / snyk
F-14 ARCHITECTURE.md still says 25 MiB, {yyyy}/{mm} key layout and per-user rate key
```

## 5. Dependencies, secrets, logs

```
npm audit -> {"info":0,"low":0,"moderate":13,"high":0,"critical":0,"total":13}
  (esbuild via drizzle-kit dev tooling; minimatch via nuxt/archiver build globs)
lockfile untouched
secrets scan over git ls-files: no AKIA, private key, sk-*, ghp_, xox*; .env untracked (0)
logs (:3971 65,883 B; :3972 65,556 B; :3973 65,883 B): 0 matches for 64-hex tokens,
  0 matches for X-Amz-* or aftercare_session=
```

## 6. Cleanup and residue

| Item | State |
|---|---|
| Probe case | deleted with outbox/history/attachment/SLA children |
| Probe files (customer + staff) | rows deleted; files count back to the pre-run 13 |
| Probe webhook (public URL) | created 201, deleted 204 |
| Role/invitation probes | all rejected 403/400, no rows |
| Presign intents | 5 intents in Redis, no object, 1 h TTL |
| Sessions/audit | extra rows from gate logins and probes (append-only) |
| Shared DB during run | other agents were writing (cases moved 10 -> 11, webhooks 2 -> 3); counts are point-in-time |

## 7. Verdict

**PASS** for the security gate on snapshot `B939C878…` / tree `45ABDE93…`, frozen HEAD `37849922…`. No critical or high security finding is open. F-18 (customer upload complete 404 + orphan row) is a functional Medium with no disclosure; F-10..F-14 are tracked lows. Release quality still owes F-18 and the lows, but the security gate is not blocked.


---

# F-18 / D-05 re-check — 2026-11-30 (final)

Re-run by AEGIS on the frozen tree after FORGE's F-18 fix. Every line is from a command in this session.

## 0. Snapshot

| Item | Value |
|---|---|
| git HEAD | `37849922b145f356483f8c5e00e8f0411372c2d8` (tree dirty, 137 entries, frozen) |
| typecheck / build | `npm run typecheck -w @aftercare/api` exit 0; `npm run build -w @aftercare/api` exit 0 |
| dist | 528 files; `main.js` SHA-256 `B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE` (built 22:31:36) |
| changed module | `files/files.service.js` SHA-256 `8AACC61B79C7BE96A8070FCF7C87CFA71E387E7D1BC8D4A67C4BB7FB742E0CA1` |
| my tree aggregate | `CA735C4C3798361FE9E66C481DC98D62E87CE08BD201AAE6A5E757FF2B4F2FA1` (my formula). ATLAS quotes `253959BC…` from a different formula; only `main.js` is directly comparable between reports. |
| instances | `:3991` NODE_ENV=test, `:3992` NODE_ENV=production; both ready db/redis/s3 |
| ports untouched | 3000/3001, 3211, 3501, 3987, 3921 |

## 1. F-18 customer path (closed)

```
customer1 presign (own case)        -> 201
PUT presigned                       -> 200
POST /files/complete                -> 201   (was 404)
POST /portal/cases/<id>/attachments -> 201
case_attachments links              -> 1
GET /files/<id>/download-url        -> 200
signed GET                          -> 200 shaEqual=true disposition=attachment; filename="f18-portal.txt"
```

No orphan on the normal path: the new row was attached before cleanup. The staff route `POST /cases/:id/attachments` still requires `case:write` and returns 403 to a CUSTOMER, which is correct; the portal route is the customer path.

## 2. Completing another user's file

```
customer2 presign 201, PUT 200 (no complete)
customer1 POST /files/complete -> 201, row created and attributed to customer1   (F-19)
customer2 complete customer1's completed file -> 404 File not found            (expected)
```

`complete()` checks `uploadedBy` only when a `files` row already exists. For a pending intent it checks organization but not `intent.userId`, so another member who knows the fileId can claim the upload. FileIds are returned only to the uploader and are UUIDs, so this is not enumerable; impact is a leaked id. Recorded as F-19 (medium, open), fix is one comparison.

## 3. Short re-verification of closed items

```
B-02 catalog    c1 foreign product 404; own include=registrations,warranty -> 200 regs=1 warranties=1 owners=[c1]
B-02 knowledge  c1 internal article 404
B-04 files      tech1 own WO presign 201; tech2's WO 404
F-15            own eligibility 200; foreign 404; staff expired 200 WARRANTY_EXPIRED "Warranty expired on 2026-03-09"
F-17            webhook https://169.254.169.254 400; https://10.0.0.5 400 (production)
F-01            foreign case/registration/claim 404; create-for-another 403 (valid DTO)
F-03            production cookies Secure on both
F-04            socket evil origin 400, no ACAO
F-07            staff presign 201 -> PUT 200 -> complete 201 -> download 200, shaEqual=true
```

## 4. Cleanup and residue

| Item | State |
|---|---|
| F-18 probe file + portal attachment | rows removed after verification (attachment link observed = 1 first) |
| F-19 probe file (c2 intent completed by c1) | row removed |
| staff recheck file | row removed |
| files table | 18 rows, 15 unattached — all pre-existing from other agents/seed, none created by this re-check |
| presign intents | none left from this run except the c2 intent that was completed and deleted |

## 5. Remaining lows

```
F-09  closed for body/headers; residual: per-route counters, no account lockout
F-10  audit append-only not enforced in DB (0 triggers, broad DML grants); interceptor stores bodies
F-11  cases UPDATE has no version predicate (check-then-act)
F-12  idempotency get -> set, no NX, no body hash
F-13  CI has no dependency/container scan
F-14  ARCHITECTURE.md drift (25 MiB, {yyyy}/{mm} key, per-user rate key)
R-04  ORACLE: product list/lookup returns all tenant units; detail/include scoped; no customer-linked data
```

## 6. Verdict

**PASS** for the final security gate. Snapshot HEAD `37849922…`, `main.js` `B939C878…`, 528 files. F-18/D-05 is closed with the full customer path. No critical or high finding is open. F-19 (claiming another user's pending upload intent) is a new medium that needs the fileId; it and the lows do not block the gate but should be fixed before public launch.


---

# F-19 re-check — 2026-11-30

Short re-check by AEGIS on the build after the F-19 fix. Every line is from a command in this session.

## Snapshot

| Item | Value |
|---|---|
| git HEAD | `37849922b145f356483f8c5e00e8f0411372c2d8` (tree dirty 138, frozen) |
| dist | 528 files |
| `main.js` | SHA-256 `B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE` |
| `files/files.service.js` | SHA-256 `4192512889CCF2DA48E4ADF783EBD15049A5EF320BD821B45857BB6D1726C5CD` (matches ATLAS) |
| my tree aggregate | `76E63104168C15834D4212EB27C6D5551F53E1C838B77EDAAE011F98260F6496` (my formula; ATLAS quotes `08FB69D2…` from a different one, so compare per-file hashes) |
| instance | `:3993` NODE_ENV=test, health db/redis/s3 ok |
| method | no source edits, no install, no lockfile change, no rebuild mid-run |

## 1. A/B intent ownership (F-19)

```
A (customer2) presign -> 201
A PUT                 -> 200
B (customer1) complete -> 404 {"code":"NOT_FOUND","message":"Upload not found"}
files rows for that id -> 0
A complete            -> 201, uploaded_by = 1f1907c5-… (A)
A complete again      -> 201, rows for that id = 1
```

## 2. Existing paths unchanged

```
customer (B) presign 201 -> PUT 200 -> complete 201 -> portal attach 201 -> download 200, shaEqual=true, links=1
technician  presign 201 -> PUT 200 -> complete 201 -> download 200, shaEqual=true
```

## 3. Cleanup

```
files before=21 after=18; probe rows left=0 (three probe files removed: F-19 intent, customer, technician)
```

## 4. Verdict

**PASS** — F-19 closed on this build. No critical or high finding is open. Remaining opens are the tracked lows F-10..F-14 and ORACLE R-04.
