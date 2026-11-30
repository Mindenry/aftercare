# Operating AFTERCARE

Version 1.1, 2026-11-30. Day-two operations for the API, worker, web app, MySQL,
Redis and S3 storage. Deployment instructions live in `docs/DEPLOYMENT.md`.

Business hours and SLA calculations use `Asia/Bangkok` (UTC+7). Infrastructure
timestamps in this document are UTC unless stated.

## 1. Service inventory

| Service | Image | Port | Health | State |
|---|---|---|---|---|
| `mysql` | `mysql:8.4` | 3306 | `mysqladmin ping` | `mysql-data` volume |
| `redis` | `redis:7.4-alpine` | 6379 | `redis-cli ping` | `redis-data` volume (AOF on) |
| `s3` | `chrislusf/seaweedfs` | 8333 | `GET /status` | `s3-data` volume |
| `api` | `aftercare/api:local` | 3001 | `GET /health/live` | stateless |
| `worker` | `aftercare/api:local` | — | process check | stateless; profile `worker` |
| `web` | `aftercare/web:local` | 3000 | `GET /` | stateless |

Public routes: web `/`, `/portal`, `/app`, `/tech`, `/login`; API `/api/v1`,
Swagger `/api/docs`, health `/health/live` and `/health/ready`.

The worker shares the API image and is profile-gated by choice, so a development
host does not run a second outbox consumer next to `npm run worker:dev`. Start it
with `docker compose --profile worker up -d worker`; it consumes the
`aftercare-outbox` BullMQ queue and logs `AFTERCARE outbox worker is running`.

## 2. Daily checks (five minutes)

```powershell
docker compose ps
docker compose logs --since 24h --tail 100 api
docker compose --profile worker logs --since 24h --tail 100 worker
Invoke-RestMethod http://localhost:3001/health/ready
```

Expected: every service `Up (healthy)`, readiness reports `db`, `redis` and `s3`
as `ok`, and no repeating 5xx or connection-refused lines in the API log.

Weekly:

- confirm last night's backup folder exists and its `backup.json` has a dump hash
- check free disk on the Docker data drive (MySQL and S3 grow)
- check MySQL table sizes for unexpected growth (`information_schema.tables`)
- review audit log volume and failed-login counts for spikes
- confirm the certificate expiry date on the public proxy

## 3. Logs and diagnostics

```powershell
docker compose logs -f api
docker compose logs --since 30m mysql
docker compose logs --tail 200 worker
docker stats --no-stream
docker system df
```

The API writes to stdout/stderr; Docker keeps the log. For a production host,
ship container logs to a central store and keep at least 14 days. Never log
passwords, session tokens or CSRF values; the audit interceptor already redacts
before/after payloads.

Request correlation: every response carries `x-request-id` (generated if absent).
Grep the API log for that id when investigating a reported error.

Useful SQL:

```sql
SELECT table_schema, ROUND(SUM(data_length + index_length) / 1024 / 1024, 1) AS mb
FROM information_schema.tables
WHERE table_schema = 'aftercare'
GROUP BY table_schema;

SELECT status, COUNT(*) FROM aftercare.service_cases GROUP BY status;
SELECT COUNT(*) FROM aftercare.outbox_events WHERE status = 'PENDING';
SHOW PROCESSLIST;
```

## 4. Deploy and roll back

### Deploy (Docker Compose)

1. Record the current image IDs: `docker compose images`.
2. Back up: `pwsh ./scripts/backup.ps1`.
3. Build: `docker compose build api web`.
4. Run migrations from a host with DB access: `npm run db:migrate`.
5. Roll out: `docker compose --profile worker up -d api web worker`.
6. Verify: `docker compose ps`, `/health/ready`, one login, one list screen.
7. Watch logs and error rate for 15 minutes.

Migrations are forward-only. Take the backup before step 4 and keep the previous
image tags so a code rollback is possible; a schema rollback needs a reviewed
down-migration or a restore.

### Roll back

```powershell
docker compose stop api worker web
docker tag aftercare/api:<previous> aftercare/api:local
docker tag aftercare/web:<previous> aftercare/web:local
docker compose up -d api web
```

Only roll back the schema with `scripts/restore.ps1` after confirming the data
loss window with the owner. Restore is destructive to the target schema.

## 5. Backup and restore runbook

Backup:

```powershell
pwsh ./scripts/backup.ps1 -OutputDir D:\aftercare-backups -RetentionDays 14
```

Output per run: `aftercare-<stamp>.sql.gz`, `s3/` with `manifest.json`, and
`backup.json` (SHA-256, byte counts). The dump is created inside the MySQL
container with `--single-transaction`, so InnoDB tables are consistent without
locking writes. The S3 copy is object-level and works against SeaweedFS, MinIO or
AWS.

Restore drill (never into production without approval):

```powershell
pwsh ./scripts/restore.ps1 -BackupDir D:\aftercare-backups\20261130-130844 `
  -TargetDatabase aftercare_restore_drill -Recreate -SkipS3 -Force
```

Verify row counts and a known record, then drop the drill schema. For a real
restore, omit `-TargetDatabase` and `-SkipS3`, and run the confirmation prompt
instead of `-Force`.

### Verified drill, 2026-11-30 (phase 2)

| Step | Result |
|---|---|
| Created `aftercare._t10_phase2_probe` with 3 rows | ok |
| `backup.ps1` | dump 202.6 KB, gzip integrity ok, S3 16 objects / 59,295 B |
| `restore.ps1 -TargetDatabase aftercare_t10_p2_restore -Recreate` | exit 0 |
| Restored schema | 78 base tables |
| Restored probe rows | 3 (`one,two,three`) |
| Restored users | 22 |
| Cleanup | drill schema, probe table and backup folder removed |

The phase-1 drill also proved an S3 delete + restore + read round trip with an
identical object body. RPO is the backup interval (daily = up to 24 h). RTO for
this dataset is minutes: dump and restore each took seconds at seed scale.
Re-measure at production volume.

## 6. Failure runbooks

### API unhealthy or 5xx spike

1. `docker compose ps api`; check `Up (healthy)`.
2. `docker compose logs --since 15m api`; look for DB/Redis/S3 connection errors.
3. Check `/health/ready`. A single failing dependency narrows the cause.
4. If a bad deploy is suspected, roll back the image.
5. If the process is wedged, `docker compose restart api`; capture logs first.
6. Escalate if error rate stays above baseline after one restart.

### MySQL down or full

1. `docker compose ps mysql`; `docker compose logs mysql`.
2. Disk full: free space, then restart. MySQL refuses writes when the volume is full.
3. Corrupt data: stop API and worker, preserve the volume, restore the latest
   verified dump into a new schema, then swap.
4. Never delete `mysql-data` to "fix" a startup error.

### Redis down or queue stalled

Redis holds BullMQ state and cache. A restart is usually safe; jobs already
acknowledged are not replayed.

1. `docker compose ps redis`; `docker compose exec redis redis-cli ping`.
2. Check memory: `redis-cli info memory`; eviction of queue keys is data loss.
3. Inspect pending jobs: `redis-cli --scan --pattern 'aftercare:*'`.
4. Clear a poison job only after identifying it; do not `FLUSHALL` on production.

### S3 unavailable

Uploads and downloads fail; the rest of the product should keep working.

1. `curl http://localhost:8333/status` (or the configured endpoint).
2. `docker compose logs s3`; check free space on `s3-data`.
3. For SeaweedFS, restart the container; it recovers its volume index on boot.
4. If objects are lost, restore the S3 payload from the latest backup with
   `node scripts/s3-sync.mjs restore --dir <backup>/s3`.

### Web returns 502 from the proxy

1. `docker compose ps web api`.
2. Confirm `NUXT_API_INTERNAL=http://api:3001` inside the web container.
3. Check the proxy upstream and TLS certificate.
4. A healthy web container returning 500 usually means a server route failed;
   read `docker compose logs web`.

### Worker will not start

Check the profile first: without `--profile worker`, compose does not create the
service. `Cannot find module dist/worker.js` means the image predates the worker
entry; rebuild the API image. `ECONNREFUSED` means Redis is down or `REDIS_URL` is
wrong. A healthy worker logs `Outbox worker started on queue aftercare-outbox` and
`AFTERCARE outbox worker is running`.

## 7. Monitoring and alerting

Minimum signals to collect:

| Signal | Warning | Critical |
|---|---|---|
| API `/health/ready` | one dependency failing | repeated failure, 2 min |
| 5xx rate | > 1% for 5 min | > 5% for 5 min |
| p95 latency `/api/v1` | > 800 ms | > 2 s |
| MySQL connections | > 70% of max | > 90% |
| MySQL disk | > 75% | > 90% |
| Redis memory | > 70% of limit | > 85%, or evictions |
| Queue depth | growing 30 min | no consumer progress 15 min |
| Backup age | > 26 h | > 48 h |

Alert on symptoms users feel (errors, latency, failed logins, backup age), not on
container restarts alone. Page only for critical rows; route warnings to a channel.

## 8. Security operations

- Rotate `SESSION_SECRET`, `CSRF_SECRET`, DB and S3 credentials on a schedule and
  after any suspected exposure. Rotating the session secret invalidates sessions.
- Keep the MySQL root password out of application env; the app uses its own user.
- Production should use separate migration and runtime DB users; append-only
  tables are enforced by code today, not by grants.
- Do not expose MySQL, Redis or S3 ports publicly. Bind them to localhost or a
  private network in production.
- Review `audit_logs` for privilege changes, login failures and warranty decisions.
- Never place secrets in tickets, chat, docs or commit messages.

## 9. Disaster recovery

| Scenario | Action | Target |
|---|---|---|
| Single container lost | Restart or recreate from compose | minutes |
| Host lost | Rebuild host, restore DB + S3, deploy images | < 1 day |
| Database corrupted | Restore latest dump into a clean schema | RPO = backup interval |
| Ransomware / compromise | Isolate host, rotate all credentials, restore from off-host backup | per incident plan |

Off-host copies are mandatory. Keep at least one daily backup outside the Docker
host and one monthly archive. Test a restore monthly and record the result.

## 10. Housekeeping and known gaps

- Named volumes persist across `docker compose down`; `down -v` deletes data.
- Remove old images with `docker image prune`, not `docker system prune -a` on a
  production host.
- The worker, rate limiting, Socket.IO gateway and mail delivery now exist; confirm
  their metrics and log lines on the first production host.
- MinIO community images are unavailable; SeaweedFS is the local store. Revisit
  the production object store choice before launch.
- Backups are verified at seed scale only. Re-run the drill after the first
  production-sized dataset and record the new timing.
