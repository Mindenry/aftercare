# AFTERCARE-001-T07 F-18/D-05 — evidence

2026-11-30, FORGE. Values are from commands run in this tree.

## Cause and fix

`files.service.complete()` returned `this.get()`, and `get()` calls
`assertFileVisible()`. For a customer the visibility check requires a
`case_attachments` row, which cannot exist until the upload is completed and
attached. The file row was inserted, then the response failed with 404 — an
orphan from the caller's point of view.

`complete()` now:

- returns the file row directly when the caller is the uploader (`uploaded_by = user.id`, same organization);
- returns `404` when another user tries to complete the same id;
- keeps the existing size check against the declared size and the `file.uploaded` audit row;
- uses one `present()` projection for `complete()` and `get()`.

## Build and suite

```
npm run typecheck -w @aftercare/api     -> pass
npm run build -w @aftercare/api         -> pass
npx vitest run (API_URL=:3987)          -> 12 files, 108 tests passed
```

New tests: `test/fixwave4.test.ts`, 3 cases.

```
customer presign 201 -> PUT 200 -> complete 201 -> attach 201 -> download 200, SHA-256 equal
customer complete of another user's file -> 404
technician presign 201 -> PUT 200 -> complete 201 (assigned work order)
```

Dist fingerprint after the final build:

```
apps/api/dist/main.js  SHA-256  B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE
apps/api/dist tree     SHA-256  253959BCAD6BDC20A46191A50C574D03C2303FD2ADB78878F4DF118515789509
files in dist: 528
tree recipe: sorted relative path + file SHA-256 per line, then SHA-256 of that UTF-8 text
```

## Orphan path

The normal customer flow no longer leaves an orphan from the API's view: the
inserted row is returned by `complete`, then attached by the portal. The test
removes its rows in `afterAll`; two small S3 objects from the F-18 upload remain
in the test bucket under the deleted organisation path (no DB rows reference
them). No seed file was changed.

## Residue / environment

- Test organisation, case, work order, technician, attachments and file rows were deleted.
- Seeded logins added session rows only.
- API used for the live suite on `:3987` and was stopped; `:3967` and `:3968` are free/stopped.
- No `npm install`, no lockfile change. Edited files: `apps/api/src/files/files.service.ts`,
  `apps/api/test/fixwave4.test.ts`, `docs/architecture/API_CONTRACT.md`, this evidence file.

## F-19 (same day, follow-up)

AEGIS found that the existing-row branch checked `uploaded_by`, but an intent
that had not been completed yet could be claimed by another user who knew the
file id.

Fix: `complete()` now rejects with `404 NOT_FOUND` when `intent.userId` differs
from the session user, before `statObject`, insert or audit. The owner can still
complete again; the existing-row branch keeps `uploaded_by` unchanged.

Test added in `test/fixwave4.test.ts`:

```
customer A presign 201 -> PUT 200
customer B complete -> 404, files row count 0
customer A complete -> 201, uploaded_by = A
customer A complete again -> 201, still one row, uploaded_by = A
```

Full suite after the change:

```
npm run typecheck -w @aftercare/api  -> pass
npm run build -w @aftercare/api      -> pass
npx vitest run (API_URL=:3997)       -> 12 files, 109 tests passed
```

New dist fingerprint:

```
apps/api/dist/main.js          SHA-256  B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE
apps/api/dist/files/files.service.js SHA-256  4192512889CCF2DA48E4ADF783EBD15049A5EF320BD821B45857BB6D1726C5CD
apps/api/dist tree             SHA-256  08FB69D26B7A0EC0C0859E0AF3EBF6D0CCCBAD11CC073595DBF905044E437E8B
files in dist: 528
```

Residue: the same three small S3 objects from the F-18/F-19 test uploads remain
in the test bucket with no DB rows; test rows and the test organisation were
deleted. The evidence API on `:3997` was stopped.
