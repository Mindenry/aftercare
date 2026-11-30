# ADR-0001: Modular monolith with three processes

Status: Accepted. Date: 2026-11-30. Owner: ORACLE. Reviewers: AEGIS, ATLAS.

## Context

AFTERCARE has four surfaces, one product team and a domain built on transactions: stock, warranty decisions, case and work-order state. The expected load is a few hundred organizations, not internet-scale. The team must ship a complete platform, not operate a distributed system.

The forces:

- Stock and status changes span several tables and must commit or roll back together.
- Warranty decisions must be reproducible from stored data.
- The technician PWA needs offline-tolerant reads, not a separate backend.
- Reporting, notifications and PDF rendering are slow and should not block HTTP requests.
- The product must be extractable later if a module outgrows the monolith, without a rewrite.

## Decision

Build one repository, one domain model and one deployable API, split into three processes:

1. `web` - Nuxt SSR and static assets.
2. `api` - NestJS REST and Socket.IO, all synchronous domain work.
3. `worker` - BullMQ consumers for outbox dispatch, notifications, SLA ticks, report rendering, reservation expiry and webhooks.

Inside the API, enforce modules with table ownership:

- A module owns its tables; no other module writes them.
- Only exported providers are callable across modules.
- No module imports another module's repository or DTOs.
- Cycles are resolved with a port interface owned by the consumer.
- `packages/shared` holds pure enums, permissions and state machines.
- `packages/db` owns schema and migrations.

Reporting is the one read-only exception: `ReportsModule` may query across tables, never write, and never join a business transaction.

## Consequences

Positive:

- Stock, warranty and state transitions use one ACID transaction. No saga, no compensating action, no distributed lock.
- One schema, one migration stream, one authorization model and one audit trail.
- Local development is a single Compose file.
- Module boundaries are real enough that a module can be extracted behind its exported provider later.

Negative and limits:

- One deploy unit: a bad migration affects every surface. Mitigation: expand/contract migrations and a review gate.
- Module discipline is social until lint rules enforce it. Mitigation: code review plus a dependency-cruiser rule in CI.
- The API and worker scale together at first. Mitigation: separate worker replicas when queue lag appears.
- A noisy report query can slow the primary. Mitigation: statement timeout and a read replica when reporting load grows.

## Alternatives considered

- **Microservices per domain.** Rejected: distributed transactions for stock, extra operational surface, and no team-size justification.
- **Single process with jobs run inline.** Rejected: PDF rendering and email would block requests and complicate timeouts.
- **Serverless functions per endpoint.** Rejected: cold starts, connection pooling to MySQL, and Socket.IO do not fit.
- **Full event sourcing.** Rejected: the audit log and inventory ledger already provide the history the business needs.

## References

- `docs/ARCHITECTURE.md` sections 3 and 4.
- `docs/architecture/API_CONTRACT.md`.
