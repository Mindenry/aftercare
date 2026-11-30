# ADR-0006: Transactional outbox dispatched by BullMQ

Status: Accepted. Date: 2026-11-30. Owner: ORACLE. Reviewers: FORGE, AEGIS.

## Context

A committed case transition must produce a notification, a webhook, a realtime event and an SLA update. Publishing to Redis or sending email inside the request is unsafe: the transaction may still roll back, or the process may die after commit but before publish. Either way the system ends up with a change nobody was told about, or a message about a change that never happened.

The worker also needs retries, backoff and visibility into failures.

## Decision

Use a transactional outbox with BullMQ as transport.

1. The business transaction inserts an `outbox_events` row (`PENDING`) in the same commit as the domain change.
2. A `outbox-dispatch` job runs every two seconds, selects up to 100 pending rows with `SELECT ... FOR UPDATE SKIP LOCKED`, enqueues one BullMQ job per row with `jobId = outbox:{eventId}`, and marks the row `PROCESSED`.
3. Consumers handle the event: create notifications, send email, deliver webhooks, publish to Redis for Socket.IO.
4. A failed consumer increments `attempts`, sets `available_at` with exponential backoff, and after 8 attempts marks the row `FAILED` and raises an alert.
5. Processed rows are deleted after 30 days. Failed rows stay until an operator retries them from `/admin/outbox`.

Handlers are idempotent by event id. Notification delivery rows use a unique key per notification and channel, so a replay does not send twice. Webhook deliveries use the event id as the receiver-side idempotency key.

## Consequences

Positive:

- No lost events after commit and no phantom events after rollback.
- Retries, backoff and a dead-letter view exist without building a broker.
- Redis is not a system of record; the outbox row is.
- The same pattern serves notifications, webhooks, realtime and SLA escalation.

Negative and limits:

- Delivery is at-least-once and eventually consistent. A user may see a case change before the notification arrives.
- An extra table, a dispatcher job and handler idempotency are required. This is the cost of correctness.
- `SKIP LOCKED` requires MySQL 8, which is the chosen baseline.
- The dispatcher is a single point of lag. It is cheap to scale; two workers can drain safely.

## Alternatives considered

- **Publish inline after commit.** Rejected: process death between commit and publish loses the event.
- **Publish inside the transaction.** Rejected: a rollback leaves a message for a change that did not happen.
- **Poll the domain tables directly.** Rejected: every consumer needs its own change detection and cursor.
- **Kafka or RabbitMQ.** Rejected for v1: another service to operate, when Redis is already required for queues.
- **Database triggers writing to a queue table.** Rejected: hidden logic and poor testability.

## References

- `docs/ARCHITECTURE.md` section 8.2.
- `docs/architecture/DATA_MODEL_CONTRACT.md` `outbox_events`.
- BullMQ 6 documentation on job ids and retries.
