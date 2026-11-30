# ADR-0004: Append-only inventory ledger with cached balances

Status: Accepted. Date: 2026-11-30. Owner: ORACLE. Reviewers: FORGE, VAULT, AEGIS.

## Context

Parts move between warehouses, get reserved for a work order, are consumed during a repair, returned, transferred and adjusted after a count. The business needs to answer "why is the quantity 3?" and "who took the last compressor?" without reconstructing history from application logs. Overselling a part that is reserved for another job is a visible failure.

## Decision

Keep `inventory_movements` as an append-only ledger and `inventory_balances` as a cached projection.

- Every stock change writes one movement with `type`, signed `quantity`, `balance_after`, reference and actor.
- The balance row is updated in the same transaction as the movement, after `SELECT ... FOR UPDATE`.
- Movement types: `RECEIPT`, `ISSUE`, `RESERVE`, `RELEASE`, `CONSUME`, `RETURN`, `TRANSFER_OUT`, `TRANSFER_IN`, `ADJUSTMENT`.
- `quantity_reserved` tracks active reservations. Availability is `quantity_on_hand - quantity_reserved`.
- A reservation checks availability under the lock, then increases reserved.
- Consumption decreases both on hand and reserved, and closes the reservation.
- Transfers write `TRANSFER_OUT` per line on dispatch and `TRANSFER_IN` per line on receive; the transfer has no line table, so movements are the line record.
- No endpoint writes a balance directly. There is no update or delete on movements.
- Both `quantity_on_hand` and `quantity_reserved` have a `CHECK >= 0`, and the service rejects a negative result with `409 INSUFFICIENT_STOCK`.

## Consequences

Positive:

- Every quantity is explainable by replaying movements in order.
- Overselling is prevented by the reservation counter and the row lock, not by a best-effort check.
- Adjustments and shrinkage are visible and attributable.
- Reconciliation can compare the cached balance with the sum of movements and alert on drift.

Negative and limits:

- Every stock change is at least two writes plus the movement, inside one transaction. Throughput is bounded by row locks on hot parts.
- A bug that writes the balance without a movement corrupts the projection. Mitigation: repository exposes only `applyMovement`, and a nightly reconciliation job compares balances to movement sums.
- Long transactions must not wrap network calls. The service takes the lock, computes, writes and commits.
- Transfer lines exist only as movements; partial receipts are not modeled. A future line table would be an additive migration.

## Alternatives considered

- **Mutable quantity column only.** Rejected: no history, no audit, impossible to explain shrinkage.
- **Full event sourcing for inventory.** Rejected: more machinery than needed; the ledger plus projection gives the same audit value.
- **Database triggers.** Rejected: hidden logic, hard to test, and inconsistent with the application transaction model.
- **Reserve by decrementing on hand.** Rejected: loses the distinction between physically present and promised stock.

## References

- `docs/ARCHITECTURE.md` sections 6 and 7.4.
- `docs/architecture/DATA_MODEL_CONTRACT.md` inventory tables.
- `packages/shared/src/domain.ts` `INVENTORY_MOVEMENT_TYPES`.
