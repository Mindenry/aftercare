# Deploying AFTERCARE

Version 1.1, 2026-11-30. Phase 2 adds the verified worker profile, the blocking
E2E job and the production cookie check. Covers local development, the Docker
stack, environment variables, database lifecycle, backups, and the failure modes
seen in this repo.

Everything below was run against this repository on Windows with Docker Desktop
(Engine 29.9, Compose 5.7) and Node 26.13 on the host. Container images use Node
22.23.5.

## 1. Prerequisites

| Tool | Version used | Notes |
|---|---|---|
| Node.js | 22.12+ (local 26.13) | `require(esm)` is needed; keep `apps/api` CommonJS |
| npm | 11.x | Workspaces; never edit `package-lock.json` by hand |
| Docker Engine | 29.x | Linux containers |
| Docker Compose | v2.24+ | `env_file.required` and `depends_on.condition` are used |
| PowerShell | 5.1+ (`pwsh` 7 preferred) | Backup, restore and reset scripts |

Dependencies are already installed in this workspace. On a clean clone run
`npm ci` once from the repository root. Do not run `npm install`; it rewrites the
lockfile.

## 2. Local development (host processes, Docker data services)

```powershell
docker compose up -d mysql redis s3
npm run db:migrate
npm run db:seed          # deterministic, idempotent demo data
npm run dev:api          # http://localhost:3001/api/v1, Swagger /api/docs
npm run dev:web          # http://localhost:3000
```

Useful checks:

```powershell
Invoke-RestMethod http://localhost:3001/health/live
Invoke-RestMethod http://localhost:3001/health/ready
docker compose ps
```

`/health/ready` reports MySQL, Redis and S3 separately. A degraded dependency
returns a non-ok status; the API still starts so `/health/live` can answer.

### Ports on this machine

The development API and web server already listen on 3001 and 3000. The Docker
`api`/`web` services publish the same ports, so stop the host dev servers or
override the host side when running both:

```powershell
$env:API_PORT = "3201"; $env:WEB_PORT = "3200"
docker compose up -d api web
```

## 3. Full Docker stack

```powershell
Copy-Item .env.example .env      # first time only; .env is gitignored
docker compose up -d --build
docker compose ps
```

That starts five services: `mysql`, `redis`, `s3`, `api`, `web`. The API waits for
all three data services to be healthy before it starts, and web waits for the API
health check.

The `worker` service shares the API image and runs `node dist/worker.js`. It is
profile-gated so a development host does not run a second outbox consumer next to
`npm run worker:dev`:

```powershell
docker compose --profile worker up -d worker
docker compose --profile worker ps worker
docker compose --profile worker logs --tail 20 worker
```

The worker has no port. Its health check reads `/proc/1/cmdline` and confirms the
process is the worker entry, and its log ends with `AFTERCARE outbox worker is
running`. Verified healthy on 2026-11-30 with the queue `aftercare-outbox`.

### Images

| Image | Dockerfile | Build context | Cold build | Measured size |
|---|---|---|---|---|
| `aftercare/api:local` | `apps/api/Dockerfile` | repository root | 36 s | 574 MB |
| `aftercare/web:local` | `apps/web/Dockerfile` | repository root | 25 s | 245 MB |
| `aftercare/api:local` (worker) | same as API | repository root | 1 s cached | 574 MB |

Cold-build times are `docker compose build --no-cache api` and `--no-cache web` on
this machine; the worker reuses the API image. Both images are multi-stage. The API
image installs production dependencies only into the runtime layer, runs as the
unprivileged `node` user (uid 1000), and ships a `HEALTHCHECK` against
`/health/live`. The web image ships only the Nuxt Nitro `.output`.

Build directly when debugging:

```powershell
docker build -f apps/api/Dockerfile -t aftercare/api:local .
docker build -f apps/web/Dockerfile -t aftercare/web:local .
```

`.dockerignore` excludes `node_modules`, build output, `.env`, `backups` and
test artifacts. Never copy a host `node_modules` into an image.

## 4. Environment matrix

Compose reads `.env` for `${VAR}` substitution and passes the same file to
containers through `env_file` (optional, so a fresh clone still validates). Do not
commit `.env`.

| Variable | Dev default | Production guidance |
|---|---|---|
| `NODE_ENV` | `development` | `production` |
| `API_PORT` / `WEB_PORT` | `3001` / `3000` | Keep container ports; map at the proxy |
| `DATABASE_URL` | `mysql://aftercare:aftercare_dev@127.0.0.1:3306/aftercare` | Managed MySQL, least-privilege user, TLS |
| `DATABASE_POOL_SIZE` | `20` | Size to DB max_connections ÷ replicas |
| `REDIS_URL` | `redis://127.0.0.1:6379` | Auth + TLS; private network only |
| `SESSION_SECRET` | dev placeholder (32+ chars) | 32+ random bytes from a secret store |
| `CSRF_SECRET` | dev placeholder (16+ chars) | Random, distinct from the session secret |
| `COOKIE_SECURE` | `false` in `.env` for plain HTTP | `true`; also forced on whenever `NODE_ENV=production` |
| `CORS_ORIGINS` | `http://localhost:3000` | Exact public origin(s), comma separated |
| `S3_ENDPOINT` | `http://127.0.0.1:8333` (`http://s3:8333` in compose) | AWS or MinIO endpoint |
| `S3_BUCKET` | `aftercare` | Bucket with private ACL and lifecycle rules |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | dev placeholders | IAM user / role credentials |
| `S3_FORCE_PATH_STYLE` | `true` | `true` for MinIO/SeaweedFS, `false` for AWS virtual-host style |
| `MAIL_DRIVER` | `console` | `smtp` plus `SMTP_*` |
| `AI_ENABLED` | `false` | Leave off until a provider is configured |
| `SEED_DEMO_PASSWORD` | demo password | Never set in production |

`SEED_DEMO_PASSWORD` is only read by the demo seed. Production deployments must
not run `db:seed`.

### Object storage: MinIO is unavailable, SeaweedFS is the local store

The MinIO community server binaries and Docker images are no longer publicly
distributed, and LocalStack now requires a paid token. This repository therefore
uses **SeaweedFS** (`chrislusf/seaweedfs`) for local S3 on port 8333. The API uses
the plain S3 API, so production can use AWS S3 or MinIO without code changes.

AWS example:

```dotenv
S3_ENDPOINT=https://s3.ap-southeast-1.amazonaws.com
S3_REGION=ap-southeast-1
S3_BUCKET=aftercare-prod
S3_ACCESS_KEY=AKIA...
S3_SECRET_KEY=...
S3_FORCE_PATH_STYLE=false
```

MinIO example (when an older image is available in your registry):

```dotenv
S3_ENDPOINT=https://minio.internal:9000
S3_REGION=us-east-1
S3_BUCKET=aftercare
S3_ACCESS_KEY=...
S3_SECRET_KEY=...
S3_FORCE_PATH_STYLE=true
```

## 5. Database lifecycle

```powershell
npm run db:generate        # drizzle-kit: emit SQL from schema changes
npm run db:migrate         # apply pending migrations
pwsh ./scripts/seed.ps1    # demo seed (idempotent)
pwsh ./scripts/seed.ps1 -Migrate
```

Migrations are a release step, not an application boot step. Run them once per
deployment before starting new API instances, from a host that can reach the
database. `packages/db` also needs its build output before the API starts:
`npm run build -w @aftercare/db`.

### Reset a development database

```powershell
pwsh ./scripts/db-reset.ps1            # prompts for the database name
pwsh ./scripts/db-reset.ps1 -Force     # non-interactive, development only
pwsh ./scripts/db-reset.ps1 -Force -NoSeed
```

The script refuses when `NODE_ENV=production` or the name contains `prod`, drops
and re-creates the schema, migrates, seeds, and clears `aftercare:*` Redis keys.
S3 objects are not deleted.

## 6. Backup and restore

`scripts/backup.ps1` writes a timestamped folder under `backups/`:

- `aftercare-<stamp>.sql.gz` — `mysqldump --single-transaction --quick --routines
  --triggers --events`, produced inside the MySQL container and integrity-checked
  with `gzip -t`
- `s3/` — object-level copy plus `manifest.json`, from `scripts/s3-sync.mjs`
- `backup.json` — metadata and SHA-256 of the dump

```powershell
pwsh ./scripts/backup.ps1
pwsh ./scripts/backup.ps1 -OutputDir D:\aftercare-backups -SkipS3
pwsh ./scripts/backup.ps1 -RetentionDays 14    # deletes only <stamp> folders
```

Restore:

```powershell
pwsh ./scripts/restore.ps1 -BackupDir ./backups/20261130-130844
pwsh ./scripts/restore.ps1 -BackupDir ./backups/20261130-130844 -TargetDatabase aftercare_restore_probe -Recreate -Force
```

`-Force` skips the interactive confirmation; without it the script asks for the
target database name. `-Recreate` drops and re-creates the target first; without
it the dump's `DROP TABLE IF EXISTS` statements still replace every table present
in the dump, but unrelated tables are left alone. Restore uses the MySQL root
account because the application account cannot create arbitrary schemas.

Verified on 2026-11-30 against the running dev stack (phase 2): a probe table with
3 rows was backed up, the dump was 202.6 KB with 16 S3 objects (59,295 bytes), and
the restore into a scratch schema produced 78 base tables, the 3 probe rows
(`one`, `two`, `three`) and all 22 users present in the source database. The probe
schema, table and backup folder were removed afterwards. See `docs/OPERATIONS.md`
§5 for the procedure and evidence format.

`COOKIE_SECURE` is derived as `NODE_ENV=production || COOKIE_SECURE=true`. Verified
with a production-mode API container: both `aftercare_session` and `aftercare_csrf`
carried `Secure` even when `COOKIE_SECURE=false`. The compose default is `true`; the
repository `.env` keeps `false` so plain-HTTP local login works.

### Scheduling

Windows Task Scheduler, daily 02:00:

```powershell
$action  = New-ScheduledTaskAction -Execute 'pwsh.exe' `
  -Argument '-NoProfile -File C:\aftercare\scripts\backup.ps1 -OutputDir D:\aftercare-backups -RetentionDays 14'
$trigger = New-ScheduledTaskTrigger -Daily -At 2:00am
Register-ScheduledTask -TaskName 'AFTERCARE backup' -Action $action -Trigger $trigger -RunLevel Highest
```

Linux cron:

```cron
0 2 * * * cd /srv/aftercare && pwsh -NoProfile -File scripts/backup.ps1 -OutputDir /var/backups/aftercare -RetentionDays 14 >> /var/log/aftercare-backup.log 2>&1
```

Copy backups off the host; a dump next to the database is not a backup. Test a
restore monthly.

## 7. CI

`.github/workflows/ci.yml` runs on pushes to `main`, pull requests and manual
dispatch. Two jobs:

1. **Build, typecheck and test** — `npm ci`; build shared/db; typecheck shared, db,
   api and web; start MySQL 8.4 and Redis 7.4 services plus a SeaweedFS container;
   migrate and seed; build the API; start it on `127.0.0.1:3101` with
   `NODE_ENV=test`; run the API suite (unit, integration and live HTTP, 11 files /
   105 tests), the web unit suite (2 files / 25 tests) and the web production
   build; validate `docker compose config`.
2. **E2E (blocking)** — its own MySQL/Redis/SeaweedFS, shared/db/api build, migrate
   and seed, Chromium install, then `npx playwright test`. Playwright starts the API
   on 3101 and the Nuxt server on 3100 from `playwright.config.ts`. There is no
   `continue-on-error` and no `--pass-with-no-tests`; a failing spec fails the
   workflow and the HTML report is uploaded.

The API suite includes live HTTP tests, so CI starts a real API process before
running it; `NODE_ENV=test` is what disables throttling for suite traffic.

Verified locally on 2026-11-30 before this document was updated:

| Check | Result |
|---|---|
| Typecheck shared/db/api/web | all exit 0 |
| API suite (unit, integration, live) | 11 files, 105/105 tests |
| Web unit suite | 2 files, 25/25 tests |
| API + web production build | both exit 0 |
| `db:seed` with `SEED_DEMO_PASSWORD` set | exit 0, idempotent |
| Full E2E against a private API/web pair | 13 passed, 4 skipped, 0 failed |
| actionlint 1.7.12 | exit 0 |
| `docker compose config --quiet` | exit 0 |

The four skips are intentional in the current specs. The commands above ran
locally with the repository `.env` present. CI has no `.env`; the workflow sets
every required variable explicitly, including `SEED_DEMO_PASSWORD` (the seed's
only `requireEnv` besides `DATABASE_URL`). CI itself has not been executed on
GitHub from this machine.

Locally, lint the workflow the same way CI does:

```powershell
docker run --rm -v "${PWD}:/repo" -w /repo rhysd/actionlint:latest
```

## 8. Production notes

- Terminate TLS at a reverse proxy (Caddy, nginx, ALB) and forward to `web:3000`
  and `api:3001`. Set `COOKIE_SECURE=true` and an exact `CORS_ORIGINS`; cookies are
  also forced secure whenever `NODE_ENV=production`.
- Run the proxy on the same origin as the web app so session cookies and the
  double-submit CSRF cookie stay first-party.
- Run at least two API replicas behind the proxy, one worker replica per queue
  concurrency budget, and one web replica minimum.
- Keep the database and object storage private. Only the proxy is public.
- Provide secrets through the platform secret store or an env file mounted at
  runtime; never bake them into images.
- Pin image digests and base images in production. `node:22-alpine` floats within
  22.x; the verified runtime was 22.23.5.
- `docker compose down` removes containers, not named volumes. `down -v` deletes
  `mysql-data`, `redis-data` and `s3-data`. Treat it as a destructive command.

## 9. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `port is already allocated` | Host dev API/web on 3000/3001 | Stop the dev server, or set `API_PORT`/`WEB_PORT` |
| API exits with `Invalid API configuration` | Missing `DATABASE_URL`, `REDIS_URL`, S3 keys, or a short secret | Compare with `.env.example`; secrets need 32/16 chars |
| `/health/ready` shows `db: fail` | MySQL not healthy, wrong `DATABASE_URL`, or password mismatch | `docker compose ps`, `docker compose logs mysql` |
| `Access denied for user` during backup | `.env` password differs from the running container | Recreate the mysql container after changing credentials |
| `docker compose config` warns about `.env` | `env_file` is optional by design | Safe to ignore; copy `.env.example` to silence |
| Web build fails on `@aftercare/shared` | Shared package not built | `npm run build -w @aftercare/shared` |
| `Cannot find module dist/worker.js` | The image predates the worker entry, or the profile was not used | Rebuild the API image; start with `docker compose --profile worker up -d worker` |
| `npm ci` fails after a dependency edit | Lockfile out of sync | Restore the lockfile; do not run `npm install` |
| PowerShell blocks the scripts | Execution policy | `pwsh -ExecutionPolicy Bypass -File scripts/backup.ps1` |
| SeaweedFS unhealthy | Port 8333 busy or volume locked | `docker compose logs s3`, free the port, restart the service |
| Restore reports 0 tables | Dump missing or import target wrong | Check `backup.json`, verify the `.sql.gz` with `gzip -t` |
