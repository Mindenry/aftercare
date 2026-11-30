# ADR-0005: Deterministic warranty engine with a rule trace

Status: Accepted. Date: 2026-11-30. Owner: ORACLE. Reviewers: AEGIS, NOVA.

## Context

Warranty eligibility decides whether a repair is free, discounted or chargeable. A customer dispute can end up in front of a regulator. An answer such as "the model said it was covered" is not defensible. The same inputs must produce the same answer months later, even if the policy has been edited since.

The inputs are all stored: product, purchase date, manufacture date, registration date, policy duration and exclusions, prior claims, transfer history.

## Decision

Implement eligibility as a pure, ordered function over stored data, and persist the trace.

Evaluation order:

1. The registration exists, is `ACTIVE`, and belongs to the organization.
2. A `warranty_registrations` row exists and is not `VOID`.
3. Start date comes from `policy.start_from` (`PURCHASE_DATE`, `MANUFACTURE_DATE`, `REGISTRATION_DATE`); end date is start plus `duration_months` with end-of-month clamping.
4. The claim date is inside `[start_date, end_date]`, inclusive.
5. Policy exclusions do not match the claimed category or part codes.
6. `covers_parts` and `covers_labor` cover what is requested.
7. Approved, non-rejected claims are below `max_claims` when set.
8. A transfer keeps the original dates unless the exclusions contain `transferable: false`.

The function returns `{ eligible, policyId, startDate, endDate, reasons[], ruleTrace[] }`. Each trace entry is `{ rule, input, outcome, message }` in evaluation order. The decision row stores the trace and is immutable.

Policy selection is explicit or default. The request may name a `policyId`; otherwise the API uses `organizations.settings.defaultWarrantyPolicyId` and records `source = AUTO`. Extended warranty is a second `warranty_registrations` row with `source = EXTENDED`; the latest end date wins. The data model has no policy-to-product-model mapping, so the engine never guesses from a model code.

## Consequences

Positive:

- The same registration, policy and date always produce the same result.
- A warranty officer can show the customer which rule decided the case.
- Unit tests are table-driven fixtures with no network or model dependency.
- Decisions remain explainable after a policy edit because the trace is stored at decision time.

Negative and limits:

- Policy edits do not retroactively change past decisions. That is intentional but must be explained to operations.
- `max_claims` counts claims, not repair events; a partially approved claim counts as a claim.
- Month arithmetic needs explicit end-of-month tests (Jan 31 plus one month).
- No policy-to-model mapping means the default policy is an organization setting, not a per-model rule. A future mapping table is additive.

## Alternatives considered

- **LLM adjudication.** Rejected: nondeterministic, unexplainable, and impossible to audit against a policy.
- **Manual decision only.** Rejected: inconsistent between officers and slow at volume. Manual override remains possible through a decision with a reason code.
- **Rules in a database stored procedure.** Rejected: hard to test, hard to version, and invisible to TypeScript.
- **Rules in JSON configured per organization and evaluated dynamically.** Rejected for v1: a second rule language, more failure modes, and no clear product need beyond the fixed policy fields.

## References

- `docs/ARCHITECTURE.md` section 7.1.
- `docs/architecture/API_CONTRACT.md` sections 4.7 and 4.8.
- `packages/shared/src/domain.ts` `WARRANTY_STARTS`, `WARRANTY_STATUSES`.
