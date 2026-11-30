# Technician PWA: offline flow and evidence

Owner: MOBILE. Task: AFTERCARE-001-T09. Date of last run: 2026-11-30.

## What is in the build

| Piece | Path |
|---|---|
| Web app manifest (192/512, maskable, standalone, theme `#131516`) | `apps/web/public/manifest.webmanifest` |
| Icons (any + maskable + Apple touch) | `apps/web/public/icons/` |
| Hand-written service worker | `apps/web/service-worker/public/sw.js` |
| Offline fallback page | `apps/web/service-worker/public/offline.html` |
| Worker registration, update prompt | `apps/web/app/plugins/service-worker.client.ts`, `app/composables/useOfflineSw.ts` |
| IndexedDB (jobs, details, queue, photos, signatures, meta) | `app/composables/useOfflineDb.ts` |
| Queue rules (retry, conflict, FIFO) | `app/composables/useOfflineCore.ts` |
| Replay and conflict bookkeeping | `app/stores/offline.ts` |
| Technician screens | `app/pages/tech/**`, `app/layouts/tech.vue` |
| Queue unit tests | `apps/web/test/offline-queue.spec.ts` |
| Browser proof | `apps/web/service-worker/offline-demo.mjs` |

`nuxt.config.ts` gained three additive pieces: the manifest/apple links, and a Nitro
`publicAssets` entry that serves `service-worker/public` at `/` so the worker has scope `/`.
No other agent's screen or API file was edited.

### Service worker behaviour

- Precache: shell `/tech`, `/`, `/offline.html`, manifest, icons, fonts, and the hashed
  `/_nuxt/*.js|css` referenced by the shell HTML. Without those hashed assets an offline reload
  cannot boot.
- API GET: network first, cache fallback, `503 {error:{code:"OFFLINE"}}` when neither exists.
  `/auth/me` is cached deliberately so the auth guard can run offline; `POST /auth/logout`
  deletes that cache entry.
- Images and `/_nuxt/*` assets: cache first.
- Navigation: network first, exact URL, then `/tech`, `/`, then `offline.html`.
- `skipWaiting` only on an explicit message; the technician sees a "New version is ready"
  banner and chooses Reload.
- Background Sync tag `aftercare-sync` messages open clients to replay; the queue lives in
  IndexedDB and is not replayed inside the worker.

## Automated proof

Preconditions:

1. MySQL, Redis and S3 are running.
2. Current API source on a private port with the web origin allowed:
   ```powershell
   npm run build -w @aftercare/api
   $env:API_PORT='3102'; $env:CORS_ORIGINS='http://localhost:3000,http://localhost:3103'
   node apps/api/dist/main.js
   ```
3. Production web build and preview (the worker is intentionally off in `nuxt dev`):
   ```powershell
   npm run build -w @aftercare/web
   $env:PORT='3103'; $env:NUXT_API_INTERNAL='http://localhost:3102'
   node apps/web/.output/server/index.mjs
   ```
4. `node apps/web/service-worker/offline-demo.mjs`

The script creates a temporary work order, assigns it to TECH-002, and cancels it at the end.
It does not edit the seeded work orders.

Observed output (2026-11-30, run that ended `RESULT :: PASS`):

```text
created :: WO-2026-1DE320 ...
assigned :: to TECH-002
job loaded online :: service worker controlling: true
offline signal :: navigator.onLine=false
offline actions queued :: Saved on device · 2
queue dump :: [{"kind":"diagnosis.create","status":"queued",...},{"kind":"task.complete","status":"queued",...}]
offline reload :: banner=1 checklistChecked=true queued=Saved on device · 2
after reconnect :: Waiting to send · 0
queue after sync :: [{"kind":"diagnosis.create","status":"synced"},{"kind":"task.complete","status":"synced"}]
server state :: taskDone=false diagnoses=0        <- first failing run, before the DB-proxy fix
server state :: taskDone=true diagnoses=1         <- passing run
server version bumped :: 200 v2
conflict visible :: CONFLICTS · 1 | Status · Accept job | Version does not match |
  YOUR ACTION Accepted version 1 | SERVER NOW Assigned version 2
cleanup :: cancel 201
RESULT :: PASS
```

The passing run's sequence is exactly the acceptance path:

1. Open the job online (detail, checklist, permissions cached).
2. `context.setOffline(true)`.
3. Tick the checklist item and save a diagnosis note; both are `queued`.
4. Reload the browser offline; the shell, session, job, checklist state and both queued rows
   are still there.
5. Reconnect; both rows become `synced` and the API shows `taskDone=true`, one diagnosis.
6. Go offline, queue "Accept job" at version 1.
7. As owner, `PATCH /work-orders/:id` with `If-Match: "1"` (version becomes 2).
8. Reconnect; the transition replays with `If-Match: "1"` and receives 412. The Sync screen
   shows local `Accepted v1` against server `Assigned v2`.
9. "Keep server version" is an explicit choice; nothing is overwritten automatically.

### Manual browser steps

1. Sign in as `tech2@meridian.test` / `Aftercare!2026` at `/tech`.
2. Open a job; wait for the network calls in DevTools to finish.
3. DevTools > Network > Offline.
4. Tick a checklist item; add a diagnosis; add a photo; sign the canvas; press Save.
5. Reload. You should stay signed in and see "Working offline", the tick, the signature and
   "Saved on device · N".
6. DevTools > Network > Online. Open `/tech/sync`; rows move from Waiting to send to Recently
   synced.

### Forcing a conflict by hand

1. Offline, press the next status action on a job (for example "Accept job"). Note the
   `version` shown in the job header.
2. As another user with `work_order:write`, `PATCH /api/v1/work-orders/:id` with
   `If-Match: "<that version>"` and any changed field.
3. Reconnect. The queue item gets 412 and appears under Conflicts with both versions.

## Queue tests

```powershell
npm run test -w @aftercare/web
```

25 tests across 2 files: FIFO readiness, backoff and cap, 5xx retry budget, immediate 4xx
failure, 401 stops retrying, 409/412 become conflicts, keep-server vs use-my-version, counts,
synced marker, automatic retry scheduling, and technician error copy that never renders a raw
API message while keeping the request id.

## Phase 2 proof against the real API

Snapshot tested: API `apps/api/dist/main.js` SHA-256
`B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE` (build 22:19),
`NODE_ENV=test` on `:3501`; web production build on `:3510` with
`NUXT_API_INTERNAL=http://localhost:3501`. Ports 3000/3001 were not touched.

`node apps/web/service-worker/offline-phase2.mjs` (creates its own temporary work orders and
closes them at the end):

```text
prepared status :: ACCEPTED
prepared status :: EN_ROUTE
prepared status :: ON_SITE
offline queued :: ["photo.upload","diagnosis.create","status.transition","task.complete"]
offline reload :: banner=true checked=true queued=true
after reconnect queue :: [
  {"kind":"photo.upload","status":"synced","attempts":0,"http":200},
  {"kind":"diagnosis.create","status":"synced","attempts":0,"http":200},
  {"kind":"status.transition","status":"synced","attempts":0,"http":200},
  {"kind":"task.complete","status":"synced","attempts":1,"http":200}
]
photo upload result :: {"kind":"photo.upload","status":"synced","attempts":0,"http":200}
photo record :: uploadedFileId ed8d31c0-...
photo download :: status=200 sha-match=true
after clock-in :: status=IN_PROGRESS taskDone=true diagnoses=1
after clock-out :: status=PENDING_INSPECTION
conflict :: http=409 ... YOUR ACTION Diagnosis note version 1 | SERVER NOW Cancelled version 2
cleanup photo file :: 204
cleanup :: A->COMPLETED 201, B stays CANCELLED
RESULT :: PASS
```

What that proves:

- **Clock-in / clock-out**: the app has no separate attendance endpoint in the contract, so the
  on-site lifecycle is the clock: `ON_SITE -> Start work -> IN_PROGRESS` was queued offline and
  reached the server; `IN_PROGRESS -> Work complete -> PENDING_INSPECTION` did the same on the
  next cycle.
- **Offline reload**: the job, checklist tick, queued rows and session survived a reload with
  `navigator.onLine=false`; the page showed "Working offline" and "Saved on device".
- **Photo through the queue**: the captured PNG was stored as a Blob offline, uploaded by the
  queue after reconnect (presign 201, PUT 200, complete 201), and the file downloaded back with
  the same SHA-256.
- **Retry**: the first `task.complete` replay was aborted with Playwright `route.abort()`;
  the queue recorded `attempts=1`, then the scheduled backoff retried automatically and ended
  `synced` with HTTP 200. No manual click was needed.
- **409 conflict**: a diagnosis queued offline was replayed after the office cancelled the job.
  The API returned 409 `CONFLICT` ("Work order is closed") and the Sync screen showed
  `Diagnosis note v1` against `Cancelled v2` with Keep server / Use my version. Nothing was
  overwritten.
- **B-07**: `node apps/web/service-worker/b07-check.mjs` signs in as the owner (not a
  technician), loads `/tech`, and asserts: 404 from the API, written copy, `Reference: <id>`
  matching the API envelope, zero raw "Caller is not a technician" text, and zero empty state.
  Technician login on the same route shows jobs and no error state.

## File permissions: technician and customer

`photo-rbac-check.mjs` uses fresh sessions and temporary work orders:

```text
tech own presign :: 201
tech own put :: 200
tech own complete :: 201
tech own metadata/download-url :: 200/200
tech own download :: 200 sha-match=true
tech other's WO presign :: 404
customer own presign :: 201
customer own put :: 200
customer own complete :: 201
customer file before attach :: 404
customer attach own case :: 201
customer metadata/download-url :: 200/200
customer own download :: 200 sha-match=true
customer foreign case presign :: 404
cleanup attachment :: 204
cleanup files :: 204/204
RESULT :: PASS
```

The technician path is allowed by `work_order:write` and `work_order:execute` in
`apps/api/src/files/files.controller.ts`; a technician can attach only to a work order assigned
to them (404 on another technician's job). The customer path is allowed by `case:create` and
`case:write`; a file becomes visible only after it is attached to the customer's own case.
F-18/D-05 (complete returned 404 after inserting the row) is closed: complete now returns 201
and the later download matches the uploaded bytes.

The API has no `work-order-photo` purpose, so the PWA uploads photos as `case-attachment` with
`entityType: work_order` and the work-order id. The completion check is ownership-based, so
this does not expose another technician's files.

## Limits

- **iOS**: Safari has no Background Sync and no Web Push for web apps. The queue only replays
  while the app is open. The Sync screen states this. Android Chrome can wake the app.
- **Service worker in development**: disabled under `nuxt dev` so HMR is not cached. Offline
  proof requires `nuxt build` + a production preview.
- **Cached session**: `/auth/me` is cached so an offline reload can pass the auth guard. It is
  deleted on a successful logout; local job data is also cleared by "Sign out and clear this
  device".
- **Parts**: part names are not exposed by the current API; the screen shows the part UUID,
  quantity and status. Live consume/return was not exercised because the temporary demo job has
  no reserved stock; the queue path is the same as the tested task/diagnosis rows.
- **Photographs**: a real device camera was not used. Playwright supplied a PNG through the same
  `<input type="file" capture="environment">` element the phone uses.
- **Report signature linkage**: `POST /work-orders/:id/report/publish` needs
  `work_order:inspect`, which the TECHNICIAN role does not hold. The signature is captured and
  uploaded as `report-signature`; the office attaches it when publishing.
- **Test data**: each browser run creates a temporary work order and cancels it. Several
  cancelled "Offline demo job" rows remain in the dev database from repeated runs; no seeded
  work order was modified.
