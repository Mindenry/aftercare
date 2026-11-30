# AFTERCARE — Final QA Gate Report

Owner: SENTINEL (QA). Reviewer: AEGIS.
Snapshot: frozen tree after FORGE fix wave 4 (D-05/F-18), 2026-11-30.
**Verdict: PASS.** D-05 is closed with a real customer upload path; no Critical/High defect
is open and every executed suite is green.

No application source or lockfile was changed by this task.

---

## 1. Tested snapshot

| Item | Value |
|---|---|
| git HEAD | `37849922b145f356483f8c5e00e8f0411372c2d8` |
| API build | fresh `npm run build -w @aftercare/api` |
| `dist/main.js` SHA-256 | `B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE` |
| dist files | 528 (FORGE aggregate `253959BC…5789509`; main hash verified independently) |
| Build time | 2026-11-30 22:31 +07:00 |
| API | `:3211`, `NODE_ENV=test`, health db/redis/s3 ready |
| Web | production `.output` on `:3210`, proxy to `:3211` |
| Ports 3000/3001 | Not used |

The `main.js` hash stayed the same before and after both suites and the probe. No rebuild
happened mid-run.

---

## 2. Results

```powershell
cd apps/api
$env:API_URL='http://localhost:3211'
npx vitest run
# Test Files  12 passed (12)
# Tests       108 passed (108)

cd ../..
$env:E2E_BASE_URL='http://localhost:3210'
$env:API_URL='http://localhost:3211'
npx playwright test
# 4 skipped
# 13 passed (17 total incl. 3 auth setup steps)
```

The API suite was run twice; both runs returned 12 files / 108 tests passed. The earlier
post-boot flake seen in the previous gate did not recur.

---

## 3. D-05 / F-18 — CLOSED

Customer1, own case, real HTTP:

| Step | Result |
|---|---|
| `POST /files/presign` | 201 |
| `PUT <presigned URL>` | 200 |
| `POST /files/complete` | **201** (was 404) |
| `POST /portal/cases/<own>/attachments` | 201 |
| `GET /files/:id` | 200 |
| `GET /files/:id/download-url` + download | 200, SHA-256 matches the uploaded bytes |
| Content-Disposition | `attachment; filename="qa-d05-own.txt"` |
| Delete attachment + file | 204 / 204 |

Other-owner file:

| Step | Result |
|---|---|
| owner presign + PUT + complete | 201 / 200 / 201 |
| customer1 `POST /files/complete` on that file | **404 NOT_FOUND** |

Orphan check on the normal path: 0 `files` rows and 0 `case_attachments` rows remained for
the probe names after cleanup.

No Critical or High defect is open. D-01..D-04 remain closed from the previous gate.

---

## 4. Phase 2b smoke (real seeded data)

| Endpoint | Result |
|---|---|
| `GET /inventory/balances` | 200, 30 balances |
| `GET /reports/overview` | 200, `range,cases,workOrders,sla,warranty,inventory,mttrMinutes` |
| `POST /reports/export` (cases, csv) | 202, job `READY`; CSV 104 bytes, header `group,count` |
| `GET /portal/summary` | 200, `cases,activeWarranties,openWorkOrders` |
| Customer `GET /knowledge/articles` | 200, 1 article, `PUBLISHED` + `PUBLIC` |
| Customer `GET /knowledge/articles/<DRAFT-INTERNAL>` | 404 |
| `GET /audit-logs` | 200, 1,748 rows |
| `POST /ai/chat` with AI disabled | 503 `SERVICE_UNAVAILABLE` |

Report export file was deleted after download.

---

## 5. Playwright — 13 passed, 4 skipped, 0 failed

Passed: 3 auth setups; login success/failure; ops dashboard, inbox search, inbox → case →
work order; portal shell with real customer data, seeded product SKU/serial list, live
new-request form; technician today shell and assigned job checklist.

Skipped with reasons:

1. **Ops creates a case from the dialog** — API path is tested; a UI run would leave a
   permanent extra case in the shared seed because cases have no delete endpoint.
2. **Portal product-detail warranty** — kept skipped for this gate; the underlying read path
   is covered by the API suite.
3. **Customer submits a service request end to end** — same data-isolation reason.
4. **Technician offline checklist + sync** — MOBILE phase-2 scope.

Chromium desktop only. No Firefox/WebKit or mobile viewport in this gate.

---

## 6. Defect status

| ID | Severity | Status |
|---|---|---|
| D-01 | Critical | CLOSED |
| D-02 | High | CLOSED |
| D-03 | Low | CLOSED |
| D-04 | Low | CLOSED |
| D-05 / F-18 | High | **CLOSED** |
| B-02 catalog/knowledge, B-04 files, F-15, F-17 | High/Medium | CLOSED in the previous gate |

Low security items F-10..F-14 and ORACLE R-04 remain backlog; they are not part of the QA
gate and do not block release.

---

## 7. Exit criteria and verdict

| Criterion | Result |
|---|---|
| Fresh API build, recorded snapshot | MET |
| API suite 12 files / 108 tests | MET, twice |
| Playwright 13 pass / 4 skip / 0 fail | MET |
| D-05 closed with customer end-to-end upload and SHA match | MET |
| Other-owner complete rejected with 404 | MET |
| No orphan rows on the normal path | MET |
| No open Critical/High defect | MET |
| Phase 2b smoke | MET |
| Test data cleaned | MET |

**Verdict: PASS** for the final QA gate on this snapshot.

## 8. Remaining gaps and risks

- Rate limiting is skipped under `NODE_ENV=test`; production headers/body were not part of
  this gate.
- Socket.IO handshake, real email/webhook delivery, business-calendar SLA math, PDF worker,
  cross-browser and mobile viewport remain outside this gate.
- Seed dates are fixed; eligibility tests will need a moving reference date.
- Playwright assumes `CASE-2026-0003`/`WO-2026-0001` and an assigned tech1 job remain seeded.

## 9. Files and cleanup

- Updated `docs/TESTING.md`.
- No `apps/*` source, lockfile or dependency changes.
- Probe file/attachment rows and export files deleted; 0 residue.
- API `:3211` and web `:3210` stopped.
