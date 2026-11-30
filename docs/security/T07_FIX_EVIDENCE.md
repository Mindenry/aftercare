# AFTERCARE-001-T07 — API fix wave evidence

2026-11-30, FORGE. Fixes for the SENTINEL D-01..D-04 and AEGIS F-01..F-07 /
ORACLE B-01..B-04 findings. Every value below comes from a command run against
this working tree. Gate verdicts remain with SENTINEL and AEGIS; this file only
records what changed and how it was checked.

## Commands

```
npm run typecheck -w @aftercare/api        -> pass (tsc --noEmit)
npm run test -w @aftercare/api             -> 8 files, 89 tests passed
npx vitest run (apps/api, live API :3001)  -> 8 files, 89 tests passed
```

Live probes used the rebuilt `dist` on `http://localhost:3001` and the seeded
demo organisation.

## Finding -> fix -> test

| Finding | Fix | Regression test |
|---|---|---|
| B-01/F-05 privilege expansion | `common/role-policy.ts`: reserved system keys, role-level ceiling, permission ceiling. `POST /roles` rejects system keys (400) and permissions the caller lacks (403); `PUT /users/:id/roles` and `POST /invitations` enforce the same ceiling; `buildSessionUser` derives baseline grants only from system roles (`is_system` and `organization_id IS NULL`), org roles use `role_permissions` only. | `security-regressions.test.ts`: "ORG_ADMIN cannot create reserved roles...", "...cannot assign ORG_OWNER or invite PLATFORM_ADMIN" |
| B-02/F-01 customer subject isolation | `common/subject-scope.ts` helper applied to cases (list/detail/timeline/comments/history/attachments/mutations), registrations (list/detail/create/transfer/warranty), warranty (registrations, eligibility, claims, decisions), files (metadata/download/presign). Foreign ids return 404; create with another customer id returns 403. Product documents filter to `visibility=PUBLIC` for customers. | Two-customer ID-swap tests for cases, registrations, warranty claims/eligibility, files and product documents |
| B-03/D-01 `POST /cases` 500 | Case is inserted with `sla_instance_id` NULL, then the SLA instance, then the case is linked — one transaction. | "POST /cases returns 201 and links the SLA instance" (201, `slaInstanceId` set) |
| B-04/F-06 file authorization | `@PermissionsAny` on every file route; case/work-order/product-model/knowledge/report entity checks; customer file visibility limited to own case attachments and PUBLIC documents; SVG/HTML uploads rejected; signed downloads set `Content-Disposition: attachment` and a safe content type. | Foreign file metadata/download 404, foreign presign 403 (permission gate), cross-org entity presign 404, SVG 400 |
| F-07 presign BadDigest | S3 client configured with `requestChecksumCalculation: 'WHEN_REQUIRED'` and `responseChecksumValidation: 'WHEN_REQUIRED'`. | Live round trip below |
| F-03 cookie `Secure` | `secure = COOKIE_SECURE === true || NODE_ENV === 'production'`; compose default now `${COOKIE_SECURE:-true}`. | Production instance login returns `Secure` below |
| F-04 Socket.IO origin | Gateway CORS uses the `CORS_ORIGINS` allowlist callback instead of `origin: true`. | Handshake probe below |
| D-03 sort/order | `GET /cases` accepts allowlisted `sort` (`createdAt`, `updatedAt`, `priority`, `status`, `caseNumber`) and `order`. | Asc/desc ordering test |
| D-04 pageSize | `normalizePagination` clamps to 1..100 and reports the effective value in `meta.pageSize`. | `pageSize=2` returns two rows and `meta.pageSize=2` |

## Live probe results

```
roleCreate (ORG_ADMIN, permissions org:update)       -> 403 FORBIDDEN
invitation with PLATFORM_ADMIN                       -> 403 FORBIDDEN
assign ORG_OWNER as ORG_ADMIN                        -> 403 FORBIDDEN
customer1 GET /cases?pageSize=100                    -> total=3, owners=[customer1 only]
customer1 GET customer2 case                         -> 404
customer1 GET customer2 registration                 -> 404
customer1 GET customer2 warranty claim               -> 404
```

Presign PUT and byte-identical download:

```
presign=201 put=200 complete=201 download=200
content-disposition: attachment; filename="t07-proof.txt"
content-type: text/plain
source sha256    b2b7e6aa...c1267
download sha256  b2b7e6aa...c1267
identical: true
cleanup DELETE /files/:id -> 204
```

Production cookie (`NODE_ENV=production`, port 3101):

```
aftercare_session=...; Path=/; HttpOnly; Secure; SameSite=Lax
aftercare_csrf=...; Path=/; Secure; SameSite=Lax
```

Socket.IO handshake:

```
Origin: http://evil.example     -> 400, no Access-Control-Allow-Origin
Origin: http://localhost:3000   -> 200, ACAO echoed
```

## Audit and logging

New mutations keep their existing audit rows (`role.created`, `invitation.created`,
`user.roles_replaced`, `case.created`, `file.uploaded`, `file.deleted`, registration
and warranty actions). No tokens, cookies or presigned URLs are logged.

## Not fixed in this wave / notes

- Customer feedback endpoints are not implemented in `apps/api`; there is no route to
  scope. Recorded as a gap, not a pass.
- The two gates still need their own re-run by SENTINEL and AEGIS; this wave does not
  mark either gate passed.

## Residue

Probe files and product documents were deleted; `files` rows matching `t07%` and the
probe documents are gone. The production-cookie probe added one session row for
`owner@meridian.test` (normal 7-day TTL). Test organisations are removed in `afterAll`.
