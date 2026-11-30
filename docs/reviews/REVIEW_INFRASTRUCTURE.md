# AFTERCARE Infrastructure Review

Task: AFTERCARE-001-T10 (CI, Compose, Dockerfiles, deployment and operations)
Owner: ORACLE. Reviewer: ATLAS. Author of the reviewed work: NEXUS.
Date: 2026-11-30. Repo: `C:/Users/Administrator/OpenBot/Shared/projects/aftercare`.

## Verdict

**APPROVE**

Round 2 closes the only blocking CI defect. The workflow now defines `SEED_DEMO_PASSWORD: "Aftercare!2026"` at workflow scope, so both `build-and-test` and `e2e` can seed a clean checkout; the value matches `e2e/auth.setup.ts`. The docs are free of replacement characters and the earlier local-`.env` claim was corrected. Compose config, worker profile, actionlint, API build and readiness all pass. Full CI was not executed on GitHub; the workflow is approved on the commands and clean-environment reasoning below.

The stack configuration remains sound: every CI script exists, MySQL and Redis wait on health checks, the live API is started before the API suite, E2E is blocking with no escape, all four workspaces are typechecked, Compose resolves with the worker profile, and the API image builds and passes readiness.

## Evidence snapshot

| Item | Result |
|---|---|
| Git HEAD reviewed | `37849922b145f356483f8c5e00e8f0411372c2d8` |
| API build | `npm run build -w @aftercare/api` exit 0 |
| Web build with CI env | `NODE_ENV=test npm run build -w @aftercare/web` exit 0; Nuxt logged it was building production and completed in 5.64 s |
| API dist SHA-256 | `B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE` |
| API private run | `:3951`, `NODE_ENV=test`, `/health/ready` 200 `{db:ok,redis:ok,s3:ok}`; process stopped after review |
| CI seed variable | `ci.yml:43` workflow env `SEED_DEMO_PASSWORD: "Aftercare!2026"`; inherits into both jobs; matches `e2e/auth.setup.ts:5` |
| Docs encoding scan | Node UTF-8 scan of `DEPLOYMENT.md` and `OPERATIONS.md`: 0 `U+FFFD`, 0 `Ã`, 0 `â€`, 0 `Â§`, 0 `A5` |
| Compose config | `docker compose config --quiet` exit 0 |
| Compose worker profile | `docker compose --profile worker config --services` lists `worker` |
| Actionlint | `docker run --rm -v ... rhysd/actionlint:latest` exit 0 |
| Local actionlint binary | not installed; the Docker image was used instead |
| Full CI on GitHub | not run; not necessary for this review |

## 1. CI workflow against real scripts

`/.github/workflows/ci.yml` was read line by line against the four workspace manifests and root scripts.

Commands that exist and match:

- `npm ci` at the root (lockfile present; no install in this review).
- `npm run build -w @aftercare/shared`, `@aftercare/db`, `@aftercare/api`, `@aftercare/web`.
- `npm run typecheck -w @aftercare/shared|db|api|web`; all four scripts exist (`packages/db` also runs `tsconfig.tools.json`).
- `npm run db:migrate` and `npm run db:seed` at the root.
- `npm run test -w @aftercare/api` (the workspace script builds first, then runs Vitest) and `npm run test -w @aftercare/web`.
- `docker compose config --quiet`.
- `npx playwright test` with the root `playwright.config.ts`.

Service readiness and process startup:

- MySQL 8.4 and Redis 7.4 are `services` with health checks before the steps run (`.github/workflows/ci.yml:44-70` and `:162-194`).
- SeaweedFS is started in a step and polled with `/status` before migrations (`:88-106`, `:201-219`). The storage image matches Compose.
- Migrations and seed run after all three dependencies (`:116-120`, `:226-231`).
- The API is built and started on `127.0.0.1:3101`, with a poll on `/health/ready`, before the API suite (`:122-142`). The live tests receive `API_URL` from the workflow env (`:20`).
- E2E is a real job behind `needs: build-and-test`, with `continue-on-error` absent and `npx playwright test` as the gate (`:160-248`). There is no `--pass-with-no-tests` escape. HTML reports upload on failure.
- Typecheck covers all four workspaces (`:73-82`).
- `NODE_ENV=test` is global; the throttler guard intentionally skips suite traffic only under that value (`apps/api/src/common/guards/throttler.guard.ts:10-12`).

### CI-01 (CLOSED): seed password is present in both jobs

`packages/db/src/seed/index.ts:127` calls `requireEnv('SEED_DEMO_PASSWORD')`. Round 2 adds `SEED_DEMO_PASSWORD: "Aftercare!2026"` to the workflow-level env (`.github/workflows/ci.yml:43`), which is inherited by both `build-and-test` and `e2e`; the value matches `e2e/auth.setup.ts:5`. The required API variables are also present: `DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET` (the value is longer than the 32-character minimum), `CSRF_SECRET` (longer than 16), `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY` and `S3_SECRET_KEY`. A clean checkout now reaches migrations and seed with no `.env`.

### CI-02 (CLOSED): docs match the clean-checkout environment

The previous review found mojibake and a local-`.env` validation claim. A Node UTF-8 scan of `docs/DEPLOYMENT.md` and `docs/OPERATIONS.md` reports 0 `U+FFFD`, 0 `Ã`, 0 `â€`, 0 `Â§` and 0 `A5`. `DEPLOYMENT.md:287` now states that CI sets every required variable explicitly, including `SEED_DEMO_PASSWORD`; the local-validation wording no longer implies a clean GitHub run. There is still no GitHub run, and the document says so.

## 2. Compose and Dockerfiles

`docker-compose.yml`:

- `api` and `worker` use the same `apps/api/Dockerfile` `runtime` target; the worker command is `["node", "dist/worker.js"]` (`docker-compose.yml` worker `command`), matching `apps/api/package.json` `start:worker` and the existing `dist/worker.js`.
- `worker` is profile-gated (`profiles: ["worker"]`), has no port, and depends on healthy MySQL, Redis and S3. Its health check reads `/proc/1/cmdline` for `worker`. With `init: true`, PID 1 is `docker-init` and its command line includes the worker command, so the check is valid; a generic `docker run --init` probe showed `/sbin/docker-init -- sh -c ...` with the command preserved.
- API and web health checks hit `/health/live` and `/`, with `start_period` and retries. MySQL, Redis and S3 have their own checks. Web waits for API health; API and worker wait for all three data services.
- Ports are host-overridable; container ports stay 3001/3000. The default host ports are 3000/3001, which is correct for Compose even though review probes use private ports.
- `env_file` is optional and the workflow uses CI-specific env values; `COOKIE_SECURE` defaults to `true` and the CI value is `false` for HTTP.
- `docker compose config --quiet` exits 0 and `--profile worker config --services` lists `worker`.

`apps/api/Dockerfile`:

- Multi-stage `deps` / `build` / `prod-deps` / `runtime`; production dependencies only in runtime; runs as `node` uid 1000; `HEALTHCHECK` on `/health/live`; `CMD node dist/main.js`; the worker reuses the image by command override. The image `aftercare/api:local` exists (574 MB) and the built `main.js` is the same hash reviewed here.
- There is no separate `Dockerfile.worker`; that is intentional and documented. Compose uses the same image with an entry override, which is the correct pattern for one codebase.

`apps/web/Dockerfile`:

- Multi-stage build; runtime copies only `.output`; runs as `node`; `HEALTHCHECK` on `/`; `CMD node .output/server/index.mjs`. The image exists (245 MB).

## 3. Deployment and operations docs

- `DEPLOYMENT.md:70-82` documents the worker profile, the image reuse and the two worker log lines; `OPERATIONS.md:23-26,196-202` matches.
- `DEPLOYMENT.md:191-224` and `OPERATIONS.md:112-140` describe `backup.ps1`/`restore.ps1` with `-OutputDir`, `-SkipS3`, `-RetentionDays`, `-BackupDir`, `-TargetDatabase`, `-Recreate`, `-Force`; those parameters exist in `scripts/backup.ps1:24-31` and `scripts/restore.ps1:28-37`. The documented gzip, S3 manifest and `backup.json` outputs match the scripts. I did not rerun backup/restore; it is destructive to a target schema and NEXUS already recorded a 78-table/22-user drill. This review is read-only for data.
- `DEPLOYMENT.md:123,227-230` documents `COOKIE_SECURE` as `NODE_ENV=production || COOKIE_SECURE=true`; the Compose default is `true`, and `.env` keeps `false` for plain HTTP. This matches the deployment contract.
- `DEPLOYMENT.md:136-140` and Compose both use SeaweedFS with the S3 endpoint on 8333; no MinIO dependency remains.
- `DEPLOYMENT.md:252-287` lists the two CI jobs, the ports 3101/3100, blocking E2E, the four intentional skips, and the CI seed variable; it matches `ci.yml`.
- The UTF-8 scan of DEPLOYMENT.md and OPERATIONS.md reports 0 U+FFFD, 0 mojibake sequences and 0 A5; the earlier encoding artifacts are gone.

## 4. Verdict detail

**CI:** APPROVE. The workflow shape is correct and the clean-checkout seed gap is closed; all required variables are present and the E2E password matches. Full GitHub execution is still a release-time check, not a code defect.

**Compose/Dockerfiles:** APPROVE. Config resolves, worker profile and entry are real, health checks are defined, images are multi-stage and non-root, and worker image reuse is intentional.

**Docs:** APPROVE for the reviewed CI/deployment content. The mojibake and `A5` artifacts are gone, and the local-validation wording now matches the clean-checkout behavior. Backup/restore was not rerun in this review; the commands match the scripts and NEXUS's recorded drill.

## 5. Limits and cleanup

- I did not run the complete GitHub workflow or the full Playwright suite; the task explicitly limits this review. I ran the config validators, actionlint in Docker, the API build and readiness, and read the workflow against the scripts.
- I did not run backup/restore or modify database data. The backup drill numbers in the docs are NEXUS's evidence, not re-measured here.
- The API process on `:3921` was stopped after the readiness check. No repo source file was changed. The build updated the ignored `dist` tree; probe logs are under `C:/Users/Administrator/AppData/Local/Temp/opencode/`.

## 6. Reproduction commands

```sh
docker compose config --quiet
docker compose --profile worker config --services
docker run --rm -v "C:/Users/Administrator/OpenBot/Shared/projects/aftercare:/repo" -w /repo rhysd/actionlint:latest
npm run build -w @aftercare/api
# API_PORT=3921 NODE_ENV=test node apps/api/dist/main.js
curl -fsS http://127.0.0.1:3921/health/ready
```

`docker compose config --quiet` exited 0; the Docker actionlint run exited 0; the API build exited 0; readiness returned 200 with `db`, `redis` and `s3` all `ok`.
