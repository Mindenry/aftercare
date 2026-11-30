# ADR-0007: S3 adapter with SeaweedFS locally

Status: Accepted. Date: 2026-11-30. Owner: ORACLE. Reviewers: NEXUS, AEGIS.

## Context

The product stores case photos, signatures, product documents, knowledge files and generated PDF reports. Files must not pass through the API as multipart bodies: a 25 MiB upload would hold a Node request open and complicate timeouts and memory. Production should use a managed object store. The local environment needs an S3-compatible service, and the MinIO community images are unavailable in this environment.

## Decision

Define one storage port with an S3 implementation and use SeaweedFS locally.

- Bucket `aftercare`, created on boot if missing.
- `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`, `S3_FORCE_PATH_STYLE` from the environment. Local uses path style against `http://localhost:8333`.
- Clients upload through a presigned PUT valid for 15 minutes, then call `POST /files/complete`. The API performs a HEAD, checks size and SHA-256, and only then marks the `files` row complete.
- Downloads use a presigned GET valid for 10 minutes, issued only after an organization and entity permission check.
- Objects are private. There is no public bucket policy and no public URL in the API.
- Key layout: `org/{organizationId}/{purpose}/{yyyy}/{mm}/{fileId}-{safeName}`.
- The `files` table is the authorization record; an orphan object is not reachable through the API.
- Limits: 25 MiB, MIME allowlist, checksum verification, `Content-Disposition: attachment`.
- A daily maintenance job removes incomplete rows older than 24 hours and their objects.

Production swaps environment variables to AWS S3, MinIO or another S3-compatible service. No application code changes.

## Consequences

Positive:

- The API stays stateless and small; uploads do not consume request memory.
- Local and production use the same code path and the same SDK.
- Files are private by default and require an authorization check for every link.
- A storage provider can be replaced without touching domain modules.

Negative and limits:

- Two calls are needed (presign, complete) and the client must handle a failed upload.
- SeaweedFS differs from AWS in edge behavior (multipart thresholds, ACL support, metadata). The adapter sticks to the common subset: put, get, head, delete, presign.
- No antivirus scan in v1. Files are served as attachments, never inline; scanning is a recorded release risk.
- Signed URLs are bearer secrets for their short lifetime. They must not be logged.

## Alternatives considered

- **Local disk volume.** Rejected: does not survive multiple API instances and complicates backup.
- **Store files in MySQL.** Rejected: backup size, memory pressure, and poor streaming.
- **MinIO locally.** Rejected: community images are unavailable in this environment; the S3 API is what matters, not the vendor.
- **Upload through the API.** Rejected: memory, timeouts and duplicate buffering.

## References

- `docs/ARCHITECTURE.md` section 10.
- `docs/DEPLOYMENT.md` for environment values (NEXUS).
- `docs/research/TECHNOLOGY_DECISIONS.md` for the S3 SDK version.
