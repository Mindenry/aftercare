# AFTERCARE — Product Requirements Document

| Field | Value |
|---|---|
| Version | 1.0 |
| Date | 30 November 2026 |
| Owner | NOVA (Product Manager / Business Analyst) |
| Reviewer | ATLAS |
| Status | For build — binding for AFTERCARE-001 |
| Sources | [COMPETITIVE_ANALYSIS.md](./research/COMPETITIVE_ANALYSIS.md), [INDUSTRY_WORKFLOWS.md](./research/INDUSTRY_WORKFLOWS.md), [REFERENCES.md](./research/REFERENCES.md) |
| Contract inputs | [PROJECT_CHARTER.md](../PROJECT_CHARTER.md), [DATA_MODEL_CONTRACT.md](./architecture/DATA_MODEL_CONTRACT.md), `packages/shared/src/domain.ts`, `packages/shared/src/identity.ts` |

---

## 1. Product summary

AFTERCARE is a unified warranty and field-service operations platform for organisations that sell, install, maintain, and repair physical products.

It replaces the common split between a warranty spreadsheet or ERP module, a field-service tool, a parts spreadsheet, and chat threads with one chain:

```
Product + serial → registration → warranty decision → case → work order
→ assignment → appointment → parts → repair → inspection → signed report → analytics
```

Four surfaces, one API: customer portal (`/portal`), operations console (`/app`), technician PWA (`/tech`), and public/auth (`/`, `/login`, `/register`).

### 1.1 Positioning

**Simpler and more understandable than the enterprise incumbents. Premium, not generic admin.**

- Simpler: a service manager can learn the product in a day; defaults work without a configuration project.
- More understandable: every warranty decision shows the exact rule and dates behind it; every case shows why it is in its current state.
- Premium: calm, precise, information-dense design; no template dashboard look; no purple gradients.

### 1.2 The problem, in one paragraph

Field-service suites (Salesforce, ServiceNow, Dynamics 365, Odoo, MaintainX) optimise dispatch and execution but treat warranty as an external entitlement. Warranty platforms (Syncron, RepairQ) optimise claims and repair tickets but leave dispatch, skills, appointments, and offline execution to someone else. ERPNext proves serial-based coverage is possible but stops at a maintenance visit. The result for a mid-market service company is two systems, two records of the same failure, and no defensible answer to "is this covered, who fixed it, and did it fail again?" — see COMPETITIVE_ANALYSIS.md section 3.

### 1.3 What "premium" means concretely

| Dimension | Requirement |
|---|---|
| Speed | Every primary action completes in one screen; no multi-step wizard for routine work |
| Clarity | Coverage, SLA, and next action are visible on the first screen of a case |
| Density | Tables show 25 rows without scrolling on a 1440×900 viewport; no oversized cards |
| Restraint | One accent colour, one type family, no decorative gradients or glass effects |
| Trust | Every mutation is audited; decisions are immutable; the customer-facing explanation matches the internal trace |
| Craft | Loading, empty, error, and success states are designed, not defaulted |

---

## 2. Goals, non-goals, and success metrics

### 2.1 Goals (12 months)

1. One record from serial to signed report, with no re-keying between warranty and service.
2. Warranty eligibility that is deterministic, explainable, and defensible in a customer dispute.
3. A technician experience that works offline and returns complete evidence.
4. SLA performance measured against a real business calendar, not wall clock.
5. A demo that runs end to end on seeded data in under 15 minutes.

### 2.2 Non-goals

See section 11. The short version: no accounting, no payments, no manufacturing, no route optimisation, no AI decisions.

### 2.3 Success metrics

Targets are hypotheses for a 90-day pilot with one organisation, not measured facts. Baselines must be captured before launch.

| Metric | Definition | Pilot target |
|---|---|---|
| Activation | New org completes first case → work order → report within 7 days | ≥ 70% |
| Time to first response | Median business minutes, case created → first customer-visible response | ≤ 120 min |
| Warranty decision time | Median business hours, claim created → decision | ≤ 8 h |
| First-time fix | Completed work orders with no linked repeat within 30 days | ≥ 75% |
| Repeat repair rate | Repaired units with a same-symptom repair within 30 days | ≤ 5% |
| SLA attainment | Cases meeting response and resolution targets | ≥ 90% |
| Parts fill rate | Work orders with all required parts at first pick | ≥ 85% |
| Offline completion | Technician jobs completed offline that sync without data loss | 100% |
| Portal adoption | New registrations created by customers, not staff | ≥ 40% |
| Report cycle | Work order completed → report visible to customer | ≤ 15 min |

---

## 3. Personas

| ID | Persona | Role | Context | Primary jobs | Pains today |
|---|---|---|---|---|---|
| P1 | **Anong**, 38, condo owner | Customer | Bangkok, bought a split AC 14 months ago, works office hours | Register the product, report a fault, know if it is covered, book a slot, get a report | Cannot tell what the warranty covers; calls three numbers; takes a day off for a vague window |
| P2 | **Krit**, 29, CS agent | CS_AGENT | Handles 40–60 inbound cases/day by phone and portal | Triage fast, see unit history, set expectations, keep the customer informed | Searches three systems; repeats questions; promises dates dispatch cannot keep |
| P3 | **Mai**, 34, dispatcher | DISPATCHER | Owns today + next 7 days for 18 technicians | Assign the right person, protect the schedule, recover from no-shows and part shortages | Whiteboard and group chat; no skill or parts view; double-books |
| P4 | **Somchai**, 41, senior technician | TECHNICIAN | 12 years on split and VRV systems; works in basements and rooftops | See today's jobs, diagnose, record evidence, use parts, get a signature | Paper checklists; no history; no signal; parts missing on site |
| P5 | **Nok**, 45, service manager | SERVICE_MANAGER | Owns margin, SLA, and escalations | See risk early, approve exceptions, improve first-time fix | Weekly Excel; repeat repairs invisible; SLA breaches discovered late |
| P6 | **Wan**, 36, warranty officer | WARRANTY_OFFICER | Decides claims for three brands | Apply policy consistently, defend decisions, handle appeals | Manual date math; policy PDFs; no claim counter; disputes have no trace |
| P7 | **Arun**, 40, warehouse manager | WAREHOUSE_MANAGER | Two warehouses + van stock | Reserve, pick, transfer, replenish, keep counts accurate | Reservations on paper; negative stock; emergency purchases |
| P8 | **Elle**, 47, managing director | ORG_OWNER | Owns the P&L and the customer relationship | See the business, control access, trust the numbers | Reports disagree; no audit trail; staff leave with knowledge |

Additional non-persona roles: ORG_ADMIN (administration), INVENTORY_STAFF (stock operations), PLATFORM_ADMIN (cross-tenant operations, audited).

---

## 4. Domain lifecycle

### 4.1 End-to-end states

```mermaid
stateDiagram-v2
    [*] --> Registered: product sold + serial captured
    Registered --> Active: registration approved + warranty active
    Active --> CaseOpen: customer reports fault
    CaseOpen --> Covered: eligibility ELIGIBLE/PARTIAL
    CaseOpen --> NotCovered: eligibility INELIGIBLE
    Covered --> Scheduled: work order + appointment
    Scheduled --> OnSite: technician arrives
    OnSite --> Repaired: diagnosis + repair + parts
    Repaired --> Inspected: inspection passed
    Inspected --> Reported: report signed + published
    Reported --> Closed: customer confirms or auto-close
    Closed --> Reopened: repeat within 30 days
    Reopened --> CaseOpen
    NotCovered --> Quoted: chargeable approval
    Quoted --> Scheduled
```

### 4.2 Record relationships

```
organizations
  └── products (serial, qr_token)
        └── product_registrations (customer, purchase, dealer)
              ├── warranty_registrations (policy, start, end, source)
              ├── service_contracts (optional paid coverage)
              └── service_cases
                    ├── warranty_claims → warranty_decisions
                    ├── work_orders
                    │     ├── work_order_tasks
                    │     ├── work_order_parts → inventory_reservations
                    │     ├── repair_diagnoses / repair_results
                    │     ├── service_appointments
                    │     └── service_reports
                    └── case_comments / case_attachments
```

The product, not the customer, is the service identity. A unit can change owner; its history must not split.

---

## 5. Modules and requirements

Conventions:

- **Story ID** `US-Mxx-yy`; **acceptance criterion** `AC-Mxx-yy-z`.
- "Given / When / Then" criteria are testable as written. Business rules referenced as `WW-`, `SL-`, `CS-`, `WO-`, `INV-`, `DT-`, `AI-` are defined in section 6.
- Every list endpoint is server-paginated, tenant-scoped, and sortable; every mutation is audited.
- Paths, envelopes, and error codes follow [API_CONTRACT.md](./architecture/API_CONTRACT.md). Where an AC names a specific reason such as `DUPLICATE_SERIAL`, it is carried in `error.details[].code`; `error.code` stays one of the shared `ErrorCode` values (`CONFLICT`, `VALIDATION_FAILED`, `INSUFFICIENT_STOCK`, and so on).
- Concurrency uses `If-Match` / `version`; a stale write returns `412 PRECONDITION_FAILED`, not 409.
- "Staff" means any non-customer organisation user unless a role is named.

---

### M01 — Identity, access, and audit

**Purpose.** Authenticate people, scope every request to one organisation, enforce permissions server-side, and leave an audit trail that survives staff turnover.

**Primary roles.** All. Administration by ORG_OWNER / ORG_ADMIN.

#### US-M01-01 — Sign in and maintain a session
As a staff user, I want to sign in with email and password and stay signed in across refreshes, so that I can work without re-authenticating every few minutes.

- **AC-M01-01-1** Given valid credentials, when I POST `/auth/login`, then the response sets `aftercare_session` (httpOnly, SameSite=Lax, Secure in production) and `aftercare_csrf`, and returns the user with roles and permissions.
- **AC-M01-01-2** Given a session older than 7 days idle, when I call any protected endpoint, then it returns `401 UNAUTHENTICATED` and the cookie is cleared.
- **AC-M01-01-3** Given 11 login attempts from one IP in 60 seconds, when the 11th arrives, then it returns `429 RATE_LIMITED` and no password verification occurs.
- **AC-M01-01-4** Given a successful login, when the audit log is queried, then a `auth.login` row exists with user, IP, user agent, and request ID; the password is never logged.

#### US-M01-02 — Invite and deactivate users
As an org admin, I want to invite a colleague with a role and revoke access immediately, so that joiners and leavers are handled safely.

- **AC-M01-02-1** Given a new email, when I invite with role DISPATCHER, then an invitation token is stored hashed with a 7-day expiry and the response never contains the raw token.
- **AC-M01-02-2** Given an accepted invitation, when the user opens the link twice, then the second attempt returns `410 INVITATION_USED`.
- **AC-M01-02-3** Given an active user, when I set status SUSPENDED, then all their sessions are revoked in the same transaction and their next request returns 401.
- **AC-M01-02-4** Given a role assignment change, when it is saved, then `user_roles` and the audit row are written together and the affected user's next request reflects the new permissions.

#### US-M01-03 — Enforce tenant isolation and permissions
As the platform, I must prevent one organisation from reading another's data even if an ID is guessed.

- **AC-M01-03-1** Given user A in org 1 and a case ID in org 2, when A requests the case, then the API returns `404 NOT_FOUND` (not 403), and no row content is returned.
- **AC-M01-03-2** Given a role without `case:close`, when the user attempts a close transition, then the API returns `403 FORBIDDEN` with the missing permission key.
- **AC-M01-03-3** Given a request with `organizationId` in the body or query, when it differs from the session organisation, then the value is ignored; the session organisation always wins.
- **AC-M01-03-4** Given a PLATFORM_ADMIN using an explicit admin endpoint, when cross-tenant data is returned, then an audit row records the target organisation and the reason header.

#### US-M01-04 — Read the audit trail
As an owner, I want to see who changed what and when, so that disputes and audits can be answered.

- **AC-M01-04-1** Given a case priority change, when I open the audit view, then the row shows actor, timestamp, before `{priority: LOW}`, after `{priority: HIGH}`, and request ID.
- **AC-M01-04-2** Given any audit row, when I attempt update or delete through the API, then no such endpoint exists; the repository exposes insert only, and an integration test asserts `PATCH`/`DELETE` on an audit record returns `405 METHOD_NOT_ALLOWED`.
- **AC-M01-04-3** Given a filter by entity type and date range, when I export, then the CSV contains at most 50,000 rows and is scoped to my organisation.

---

### M02 — Organisation and administration

**Purpose.** Configure the tenant once, correctly: identity, timezone, currency, departments, numbering, and operational defaults.

**Primary roles.** ORG_OWNER, ORG_ADMIN.

#### US-M02-01 — Configure the organisation
As an owner, I want to set the organisation name, logo, timezone, currency, and service defaults, so that every screen and document matches my business.

- **AC-M02-01-1** Given timezone `Asia/Bangkok` and currency `THB`, when any date or amount is displayed, then it is rendered in that timezone and currency while storage remains UTC and `decimal(14,2)`.
- **AC-M02-01-2** Given a timezone change from `Asia/Bangkok` to `Asia/Singapore`, when I view an existing case, then its stored UTC timestamps are unchanged and only the presentation changes.
- **AC-M02-01-3** Given a logo upload over 2 MB or not PNG/JPEG/SVG, when I submit, then it returns `422 FILE_REJECTED` with the allowed types and size.
- **AC-M02-01-4** Given a saved organisation, when I reload, then the settings persist and the audit row records the changed keys only, not the whole object.

#### US-M02-02 — Manage departments and numbering
As an owner, I want departments and document number prefixes, so that cases and work orders are identifiable by team.

- **AC-M02-02-1** Given department code `BKK-SVC`, when a case is created for it, then the case number follows `CASE-{YYYY}-{6-digit sequence}` unique per organisation.
- **AC-M02-02-2** Given two simultaneous case creations, when both commit, then the sequence has no duplicates and no gap caused by a rolled-back transaction is reused for a different case.
- **AC-M02-02-3** Given a department with open cases, when I try to delete it, then it returns `409 IN_USE` and offers deactivation instead.

#### US-M02-03 — Suspend and export a tenant
As a platform admin, I want to suspend an organisation and export its data on request, so that commercial and legal obligations are met.

- **AC-M02-03-1** Given an organisation set to SUSPENDED, when any of its users calls an API, then it returns `403 ORG_SUSPENDED` except for the export and billing-contact endpoints.
- **AC-M02-03-2** Given an export request, when the job completes, then it produces one archive containing CSV per table plus a manifest with row counts and schema version, delivered by a 15-minute signed URL.
- **AC-M02-03-3** Given an export, when it is downloaded, then the audit row records requester, scope, and time; the archive is deleted from storage after 7 days.

---

### M03 — Product catalog and registration

**Purpose.** Know exactly which unit is in the field, who owns it, when it was sold and installed, and what documentation applies.

**Primary roles.** WARRANTY_OFFICER, CS_AGENT, ORG_ADMIN; customers register their own products.

#### US-M03-01 — Maintain brands, categories, models, and products
As an admin, I want a structured catalog, so that failures and parts can be analysed by model instead of free text.

- **AC-M03-01-1** Given a model with code `FTKC35`, when I create a second model with the same code in the same organisation, then it returns `409 DUPLICATE_MODEL_CODE`.
- **AC-M03-01-2** Given a product, when I save a serial that already exists in the organisation, then it returns `409 DUPLICATE_SERIAL` and names the existing product ID.
- **AC-M03-01-3** Given a product with a QR token, when the token is scanned, then it resolves to exactly one product within the organisation and never across tenants.
- **AC-M03-01-4** Given a product marked SCRAPPED, when a registration is attempted, then it returns `422 PRODUCT_NOT_REGISTRABLE`.

#### US-M03-02 — Register a product with evidence
As a customer, I want to register my product with the serial and invoice so that my warranty is recorded and visible.

- **AC-M03-02-1** Given serial, purchase date, and invoice number, when I submit, then the registration is `PENDING` and visible to me immediately.
- **AC-M03-02-2** Given a purchase date in the future, when I submit, then it returns `422 INVALID_PURCHASE_DATE`.
- **AC-M03-02-3** Given a serial that belongs to another customer, when I submit, then it returns `409 SERIAL_ALREADY_REGISTERED` without revealing the other owner's identity.
- **AC-M03-02-4** Given an approved registration, when the warranty activates, then `warranty_start_date` and `warranty_end_date` are computed per WW-04..WW-06 and stored on the registration.

#### US-M03-03 — Attach documents to a model
As a warranty officer, I want manuals, spec sheets, and policy documents attached to a model, so that technicians and customers see the right document.

- **AC-M03-03-1** Given a PDF under 10 MB, when uploaded, then it is stored via the S3 adapter and linked with a checksum; a duplicate checksum returns the existing file ID.
- **AC-M03-03-2** Given a document with visibility INTERNAL, when a customer requests it, then it returns `404`; PUBLIC documents are downloadable through a 5-minute signed URL.
- **AC-M03-03-3** Given a file type not in the allowlist, when uploaded, then it returns `422 FILE_TYPE_NOT_ALLOWED` and stores nothing.

---

### M04 — Warranty and entitlements

**Purpose.** Decide coverage deterministically, explain it in plain language, and keep an immutable record of every decision.

**Primary roles.** WARRANTY_OFFICER (decide), SERVICE_MANAGER (decide/escalate), CS_AGENT (view), customer (view own).

#### US-M04-01 — Define a warranty policy
As a warranty officer, I want to define duration, start basis, coverage, exclusions, and claim limits, so that every product of a model gets the same treatment.

- **AC-M04-01-1** Given duration 24 months and start basis PURCHASE_DATE, when saved, then a new immutable policy row is created (a used code is never edited) and existing registrations keep their bound `policy_id` (WW-01).
- **AC-M04-01-2** Given `covers_parts=true` and `covers_labor=false`, when eligibility is evaluated for BOTH, then the result is `PARTIAL` with reason `LABOR_NOT_COVERED`.
- **AC-M04-01-3** Given `max_claims=3`, when the fourth claim is evaluated, then the result is `INELIGIBLE` with reason `MAX_CLAIMS_REACHED` (WW-10).
- **AC-M04-01-4** Given an exclusion code not in the allowed list, when saved, then it returns `422 UNKNOWN_EXCLUSION`.
- **AC-M04-01-5** Given a policy referenced by a registration or decision, when I open it, then editing is disabled and the UI offers "create a new policy row"; an old decision shows the exact policy row used.

#### US-M04-02 — Evaluate eligibility with a rule trace
As a warranty officer, I want one deterministic evaluation that returns eligible, partial, ineligible, or pending evidence, with every step recorded.

- **AC-M04-02-1** Given the same inputs and policy version, when evaluated 100 times, then the output and rule trace are byte-identical (WW-14).
- **AC-M04-02-2** Given a purchase date 2025-09-15, 24-month policy, and claim date 2026-12-07 in Asia/Bangkok, then the result is `ELIGIBLE` and the trace shows start 2025-09-15, end 2027-09-14, days remaining 281.
- **AC-M04-02-3** Given a claim at 23:59 Bangkok on the end date, then the result is `ELIGIBLE`; at 00:00 the next day it is `INELIGIBLE(EXPIRED)` (WW-06).
- **AC-M04-02-4** Given missing proof of purchase and a policy that requires it, then the result is `PENDING_EVIDENCE` with the exact document requested, not an automatic rejection.
- **AC-M04-02-5** Given an evaluation, when AI is configured, then the AI service is never called; the decision is produced only by the rule engine (WW-13).

#### US-M04-03 — Record and decide a claim
As a warranty officer, I want to approve, partially approve, or reject a claim with reasons, so that the customer and the business have a defensible record.

- **AC-M04-03-1** Given an eligible evaluation, when I approve, then a `warranty_decisions` row is written with the trace, decision maker, timestamp, and policy hash; it cannot be updated (WW-12).
- **AC-M04-03-2** Given a partial coverage policy, when I decide PARTS only, then the case shows labour as chargeable and the work order inherits the split.
- **AC-M04-03-3** Given a rejection, when the customer views it, then they see a plain-language reason, the policy clause, and how to appeal — not the raw JSON trace.
- **AC-M04-03-4** Given an appeal with new evidence, when submitted, then a new claim and decision are created, linked to the original; the original is unchanged.

#### US-M04-04 — Extend and transfer coverage
As a warranty officer, I want to issue extended coverage and process an ownership transfer, so that paid plans and property sales are handled without rewriting history.

- **AC-M04-04-1** Given an active base warranty ending 2027-09-14, when a 12-month extension is issued, then coverage continues to 2028-09-14 and the base end date is unchanged.
- **AC-M04-04-2** Given an extension that overlaps the base, when evaluated, then the claim is counted once against the policy that covers the claim date, not both (WW-09).
- **AC-M04-04-3** Given a transfer request within the policy's transfer window (when configured), when approved, then a new registration is created for the new owner, the previous row becomes `TRANSFERRED`, and the original start date is preserved (WW-11).
- **AC-M04-04-4** Given a policy that sets a transfer window and a request after it, then the result is `INELIGIBLE(TRANSFER_WINDOW_EXPIRED)` with the clause; the unit can still buy a new service contract.
- **AC-M04-04-5** Given a completed transfer, when the previous owner signs in, then they cannot see the new owner's contact details or new cases.

---

### M05 — Customer portal

**Purpose.** Let the product owner self-serve registration, requests, appointments, and reports without calling.

**Primary roles.** CUSTOMER.

#### US-M05-01 — See my products and coverage
As a customer, I want one page per product showing coverage and history, so that I know where I stand.

- **AC-M05-01-1** Given two products, when I open the portal, then each card shows model, serial (masked to last 4), coverage status, and next action.
- **AC-M05-01-2** Given an active warranty, when I open the product, then I see start, end, what is covered, what is excluded, and the remaining days — derived from the same decision engine as staff.
- **AC-M05-01-3** Given another customer's product ID, when I request it, then it returns 404 and no metadata leaks.

#### US-M05-02 — Report a fault and track it
As a customer, I want to describe the problem, attach a photo, and follow the case, so that I do not need to call for status.

- **AC-M05-02-1** Given a valid product, when I submit a request with category REPAIR and a description of at least 20 characters, then a case is created and I see the case number and promised response time.
- **AC-M05-02-2** Given a case, when I open it, then I see a timeline of customer-visible events only; internal comments and cost notes are absent.
- **AC-M05-02-3** Given a case in WAITING_FOR_CUSTOMER, when I reply, then the status returns to IN_PROGRESS and the SLA pause ends (SL-06).
- **AC-M05-02-4** Given a case I do not own, when I request it, then 404.

#### US-M05-03 — Manage appointments and reports
As a customer, I want to confirm, reschedule within the allowed window, and download the signed report.

- **AC-M05-03-1** Given a scheduled appointment more than 24 hours away, when I reschedule, then the old slot is released and the new slot is confirmed, with both actions audited.
- **AC-M05-03-2** Given an appointment less than 24 hours away, when I try to reschedule, then I am told to call and the request is recorded, not silently blocked.
- **AC-M05-03-3** Given a published report, when I download it, then I receive a 5-minute signed URL and the download is audited.
- **AC-M05-03-4** Given a completed visit, when I confirm satisfaction, then the case can move to CLOSED and the feedback is stored against the work order.

---

### M06 — Case intake, triage, and communication

**Purpose.** Turn a vague complaint into a correctly categorised, covered, and scheduled case without losing the customer's words.

**Primary roles.** CS_AGENT, SERVICE_MANAGER; customers create their own.

#### US-M06-01 — Create a case from any channel
As a CS agent, I want to create a case from phone, email, walk-in, or portal, so that every request has one record.

- **AC-M06-01-1** Given a phone call, when I create a case with customer, product, category, priority, and description, then the case is `NEW`, an SLA instance is created if a policy matches, and `source=PHONE`.
- **AC-M06-01-2** Given an email-forwarded case, when the body is pasted, then the original text is preserved in the description and the agent's notes are a separate internal comment.
- **AC-M06-01-3** Given a serial that has an open case, when I start intake, then the API returns `409 CONFLICT` with reason `DUPLICATE_OPEN_CASE` for the same product and category within 24 hours, and the UI opens the existing case instead of creating a duplicate.

#### US-M06-02 — Triage and decide the next action
As a CS agent, I want to classify, prioritise, and route the case, so that dispatch gets a complete job.

- **AC-M06-02-1** Given category WARRANTY_CLAIM, when I move NEW → TRIAGED, then a claim is required before APPROVED (CS-03).
- **AC-M06-02-2** Given priority URGENT, when saved, then the SLA policy for URGENT is applied and the case appears at the top of the inbox with a visible countdown.
- **AC-M06-02-3** Given a triage without a product or registration, when I try to approve, then it returns `422 MISSING_PRODUCT`.
- **AC-M06-02-4** Given a repeat symptom within 30 days, when I link the prior work order, then the case shows "repeat repair" and the prior diagnosis and parts (CS-08).

#### US-M06-03 — Communicate with the customer
As a CS agent, I want internal and customer-visible comments, so that the team can coordinate without exposing notes.

- **AC-M06-03-1** Given an internal comment, when the customer opens the case, then the comment is absent from the API response, not merely hidden in the UI.
- **AC-M06-03-2** Given the first customer-visible comment by staff, when saved, then `first_response_at` is set once and the SLA response clock stops (SL-04).
- **AC-M06-03-3** Given an attachment over 10 MB or a disallowed type, when uploaded, then it is rejected before storage and the case is unchanged.
- **AC-M06-03-4** Given two agents editing the same case, when the second saves with a stale `version` or `If-Match`, then it returns `412 PRECONDITION_FAILED` with the current version and a diff summary.

#### US-M06-04 — Close, reopen, and learn
As a service manager, I want closure to require an outcome, and reopening to be possible but controlled.

- **AC-M06-04-1** Given a case in RESOLVED, when 7 days pass with no customer action, then it auto-closes with actor `SYSTEM` and reason `AUTO_CLOSE_7D` (CS-06).
- **AC-M06-04-2** Given a CLOSED case, when I reopen within 30 days with a reason, then it becomes REOPENED, a new resolution clock starts, and the original closure remains in history (CS-07).
- **AC-M06-04-3** Given a closure without a resolution code, when I try to close, then it returns `422 RESOLUTION_CODE_REQUIRED`.
- **AC-M06-04-4** Given a case marked NO_FAULT_FOUND, when I close, then the unit gets a watch flag and the case appears in the NFF report (CS-09).

---

### M07 — SLA management

**Purpose.** Measure promises in business time, pause fairly, and warn before a breach rather than after.

**Primary roles.** ORG_OWNER, ORG_ADMIN (configure); all staff (view); SERVICE_MANAGER (escalate).

#### US-M07-01 — Define a business calendar
As an admin, I want workdays, hours, timezone, and holidays, so that a Friday evening promise does not breach on Saturday morning.

- **AC-M07-01-1** Given workdays Mon–Sat, 08:00–17:00, timezone Asia/Bangkok, when a 240-minute clock starts Friday 16:30, then the due time is Monday 11:30 (SL-03).
- **AC-M07-01-2** Given a holiday on Monday, when the same clock runs, then Monday is skipped and the due time moves to Tuesday 11:30.
- **AC-M07-01-3** Given a calendar with start 17:00 and end 08:00, when saved, then it returns `422 INVALID_CALENDAR_HOURS`.
- **AC-M07-01-4** Given a holiday for another organisation, when my calendar is evaluated, then it has no effect (tenant isolation).

#### US-M07-02 — Apply an SLA policy
As an org admin, I want response and resolution targets by priority and category, so that promises match contracts.

- **AC-M07-02-1** Given priority HIGH with 60/480 minutes, when a HIGH case is created, then one `sla_instances` row is created with both due times in UTC.
- **AC-M07-02-2** Given two active policies that match, when the case is created, then the most specific match wins (category + priority > priority > default) and the choice is recorded in the case audit.
- **AC-M07-02-3** Given no matching policy, when the case is created, then no SLA instance is created and the case shows "No SLA" rather than a false target.

#### US-M07-03 — Pause, warn, and escalate
As a manager, I want the clock to pause for customer and parts waits, and escalation before breach.

- **AC-M07-03-1** Given WAITING_FOR_CUSTOMER from 09:00 to 10:30, when the case resumes, then both due times shift by 90 business minutes (SL-06).
- **AC-M07-03-2** Given WAITING_FOR_PARTS, when the status is set, then only the resolution clock pauses; the response clock continues (SL-07).
- **AC-M07-03-3** Given 80% of the resolution target elapsed, when the scheduler runs, then status becomes AT_RISK and the configured role is notified exactly once per level (SL-08).
- **AC-M07-03-4** Given the due time passed without resolution, when the scheduler runs, then status becomes BREACHED, `breached_at` is set, and a breach notification is sent within 60 seconds.

---

### M08 — Work orders

**Purpose.** Turn an approved case into a dispatchable, evidence-producing job with a state machine that cannot skip steps.

**Primary roles.** SERVICE_MANAGER, DISPATCHER, TECHNICIAN.

#### US-M08-01 — Create a work order from a case
As a service manager, I want to create a work order with type, scope, address, and tasks, so that the field team knows exactly what to do.

- **AC-M08-01-1** Given an APPROVED case, when I create a REPAIR work order, then it is `DRAFT`, linked to the case, and the case may move to IN_PROGRESS once a work order is ASSIGNED; that case transition is performed by a manager (CS-04).
- **AC-M08-01-2** Given a work order without an address, when I try DRAFT → READY, then it returns `422 ADDRESS_REQUIRED`.
- **AC-M08-01-3** Given a work order with three checklist tasks, when the technician completes two, then PENDING_INSPECTION is blocked with `422 TASKS_INCOMPLETE` (WO-05).
- **AC-M08-01-4** Given a POST that creates a work order without `Idempotency-Key`, then it returns `400 IDEMPOTENCY_KEY_REQUIRED`; replaying the same key returns the original response.

#### US-M08-02 — Record diagnosis and repair results
As a technician, I want structured diagnosis and result records, so that the next visit does not start from zero.

- **AC-M08-02-1** Given symptoms and findings, when I save a diagnosis, then it is immutable after the work order leaves IN_PROGRESS; corrections are new revisions.
- **AC-M08-02-2** Given a repair result, when I record root cause and work performed, then at least one failure code and one resolution code are required.
- **AC-M08-02-3** Given parts consumed, when I save the result, then the cost shown equals the sum of movements, not a hand-entered total.

#### US-M08-03 — Handle cancellation and rework
As a manager, I want cancellation to release resources and rework to link to the original job.

- **AC-M08-03-1** Given an ASSIGNED work order, when I cancel with a reason, then active reservations are released, the appointment is cancelled, the technician is notified, and the case returns to IN_PROGRESS or WAITING_FOR_CUSTOMER per the chosen reason.
- **AC-M08-03-2** Given a completed work order, when a repeat is confirmed within 30 days, then a new work order is created with `rework_of` set to the original and the original remains COMPLETED.
- **AC-M08-03-3** Given a cancelled work order, when any transition is attempted, then it returns `409 TERMINAL_STATE`.

---

### M09 — Dispatch, scheduling, and appointments

**Purpose.** Put the right technician at the right place with the right parts, and recover quickly when reality changes.

**Primary roles.** DISPATCHER, SERVICE_MANAGER.

#### US-M09-01 — See the board and recommend technicians
As a dispatcher, I want a day/week board and a ranked list of eligible technicians with reasons, so that assignment is fast and explainable.

- **AC-M09-01-1** Given a READY work order, when I open recommendations, then each candidate shows score, distance band, skill match, availability, current load, and reasons.
- **AC-M09-01-2** Given a technician without the required skill level, when listed, then they are excluded with reason `SKILL_BELOW_REQUIRED`.
- **AC-M09-01-3** Given a technician on approved time off, when listed, then they are excluded with reason `TIME_OFF`.
- **AC-M09-01-4** Given a manual override of the recommendation, when I assign, then a reason is required and stored on `technician_assignments`.

#### US-M09-02 — Assign and book an appointment
As a dispatcher, I want assignment and booking to be one action with conflict detection.

- **AC-M09-02-1** Given an ASSIGNED technician with an overlapping appointment, when I book, then it returns `409 SCHEDULE_CONFLICT` with the conflicting appointment.
- **AC-M09-02-2** Given a booking, when saved, then `service_appointments` and `technician_assignments` are written in one transaction and the work order becomes ASSIGNED.
- **AC-M09-02-3** Given a booking outside the technician's availability, when I confirm, then it warns and requires an override reason; the override is audited.
- **AC-M09-02-4** Given a customer reschedule more than 24 hours ahead, when confirmed, then the old appointment is CANCELLED, a new one is SCHEDULED, and the work order stays ASSIGNED.

#### US-M09-03 — Handle no-show and same-day recovery
As a dispatcher, I want to record no-access and refill the gap, so that the day does not collapse.

- **AC-M09-03-1** Given a technician on site with no access, when they record CUSTOMER_NO_SHOW with a photo, then the appointment becomes NO_SHOW, the WO becomes PAUSED, and the case becomes WAITING_FOR_CUSTOMER.
- **AC-M09-03-2** Given a no-show with a fee policy enabled and consent recorded, when the case closes, then the no-show outcome and any chargeable fee are shown to the customer before confirmation, for external billing.
- **AC-M09-03-3** Given a freed slot, when I open the board, then the gap is visible and eligible unscheduled jobs are suggested for it.

---

### M10 — Technician workforce

**Purpose.** Know who can do what, where, and when — and keep certifications from silently expiring.

**Primary roles.** SERVICE_MANAGER, DISPATCHER; technicians view their own profile.

#### US-M10-01 — Maintain skills, levels, and certifications
As a manager, I want skill levels and expiring certifications, so that a refrigerant job goes to someone qualified.

- **AC-M10-01-1** Given a technician skill, when saved, then level is an integer 1–5 and a duplicate technician/skill pair is rejected.
- **AC-M10-01-2** Given a certification expiring in 30 days, when the dashboard loads, then it appears in "expiring soon" and blocks assignment to jobs that require it after expiry.
- **AC-M10-01-3** Given an expired certification, when I assign a job requiring it, then the API returns `422 CERTIFICATION_EXPIRED`.

#### US-M10-02 — Maintain availability, time off, and territories
As a manager, I want weekly availability, time off, and territory membership, so that scheduling reflects reality.

- **AC-M10-02-1** Given availability Mon–Fri 08:00–17:00, when saved, then a second row for the same weekday is rejected.
- **AC-M10-02-2** Given approved time off, when the dispatcher books inside it, then the booking is blocked with `TIME_OFF`.
- **AC-M10-02-3** Given a technician in territory `Bangkok Central`, when a job is outside all their territories, then the recommendation flags `OUT_OF_TERRITORY` but does not hard-block a manual override.

---

### M11 — Technician workspace (PWA, offline)

**Purpose.** Give the technician a fast, offline-capable job view and capture evidence at the point of work.

**Primary roles.** TECHNICIAN.

#### US-M11-01 — Work today's jobs, online or offline
As a technician, I want my day cached before I leave, so that a basement or rooftop does not stop the job.

- **AC-M11-01-1** Given a technician with 5 jobs today, when they open the app online, then all 5 jobs, tasks, parts, and customer access notes are cached locally.
- **AC-M11-01-2** Given no connectivity, when the technician marks ON_SITE, completes tasks, and adds a photo, then actions are queued with client timestamps and an idempotency key per action.
- **AC-M11-01-3** Given connectivity returns, when sync runs, then queued actions replay in order, the UI shows "synced", and any rejected action is shown with a reason and preserved as a draft.
- **AC-M11-01-4** Given a server-side change to the same work order, when a queued action conflicts, then the server wins with `412 PRECONDITION_FAILED`, the technician sees both values, and no data is silently overwritten.

#### US-M11-02 — Complete the job with evidence
As a technician, I want checklists, diagnosis, parts, photos, and signature in one flow, so that I never fill a paper form afterwards.

- **AC-M11-02-1** Given a job, when I complete a required checklist item, then it records who and when, and the work order cannot move to PENDING_INSPECTION until all required items are done.
- **AC-M11-02-2** Given a photo capture, when uploaded, then it is compressed to ≤ 2 MB, stripped of location metadata unless the job requires it, and linked to the work order.
- **AC-M11-02-3** Given a customer signature, when captured, then it is stored as an image file and referenced by the report; a typed name alone is not accepted.
- **AC-M11-02-4** Given a completed job, when I tap Complete, then the work order moves to PENDING_INSPECTION, not COMPLETED (WO-05).

#### US-M11-03 — Use and return parts
As a technician, I want to consume reserved parts and return unused ones, so that stock matches reality.

- **AC-M11-03-1** Given a reserved part, when I record usage of 1, then a CONSUME movement is created and the reservation becomes CONSUMED.
- **AC-M11-03-2** Given an unused reserved part, when I return it, then a RELEASE movement restores availability and the reservation becomes RELEASED.
- **AC-M11-03-3** Given no reservation, when I try to consume, then it returns `422 PART_NOT_RESERVED` and offers to request stock.

---

### M12 — Inventory and parts

**Purpose.** Never promise a part you do not have, never go negative, and make every unit traceable to a job.

**Primary roles.** WAREHOUSE_MANAGER, INVENTORY_STAFF, DISPATCHER (view), TECHNICIAN (reserve/consume).

#### US-M12-01 — See stock and reserve for a job
As a warehouse manager, I want availability across warehouses and vans and a reservation per job, so that the first visit has the part.

- **AC-M12-01-1** Given on-hand 10 and reserved 7, when I view availability, then available is 3 and the breakdown is shown.
- **AC-M12-01-2** Given available 3 and a request for 5, when I reserve, then it returns `409 INSUFFICIENT_STOCK` with the maximum reservable quantity.
- **AC-M12-01-3** Given a reservation, when 48 hours pass without consumption, then a job releases it and records `EXPIRED` (INV-05).
- **AC-M12-01-4** Given two concurrent reservations for the last unit, when both commit, then exactly one succeeds and the other returns 409 (INV-04).

#### US-M12-02 — Move stock with a ledger
As a warehouse manager, I want every change to be a movement with a balance after, so that the count can always be explained.

- **AC-M12-02-1** Given a receipt of 20, when saved, then one movement row is inserted and the balance increases by 20 in the same transaction.
- **AC-M12-02-2** Given any movement, when I open the part history, then the running balance equals the sum of signed quantities from the beginning.
- **AC-M12-02-3** Given a transfer between warehouses, when received, then TRANSFER_OUT and TRANSFER_IN are both recorded and the total across warehouses is unchanged.
- **AC-M12-02-4** Given an adjustment that would make on-hand negative, when submitted, then it returns `422 NEGATIVE_STOCK` and no row is written.

#### US-M12-03 — Replenish and manage suppliers
As a warehouse manager, I want low-stock alerts, purchase requests, and supplier records, so that replenishment is planned.

- **AC-M12-03-1** Given a reorder point of 5 and on-hand 4, when the nightly job runs, then the part appears on the low-stock list with suggested quantity = reorder_qty.
- **AC-M12-03-2** Given a purchase request, when approved and received, then a RECEIPT movement is created for each line and the request becomes RECEIVED.
- **AC-M12-03-3** Given a supplier deactivation, when creating a purchase request, then the supplier is not selectable but historical requests remain readable.

---

### M13 — Inspection, service reports, and confirmation

**Purpose.** Make quality a gate, not a claim: independent inspection, a signed report, and a customer confirmation.

**Primary roles.** SERVICE_MANAGER (inspect and publish), TECHNICIAN (submit evidence), CUSTOMER (confirm).

#### US-M13-01 — Inspect the work
As a manager, I want a checklist-based inspection by someone other than the technician, so that failures are caught before the customer sees them.

- **AC-M13-01-1** Given a work order in PENDING_INSPECTION, when the assigned technician tries to inspect, then it returns `403 SEGREGATION_OF_DUTY` (WO-06).
- **AC-M13-01-2** Given an inspection with a failed item, when submitted, then the work order becomes FAILED_INSPECTION with the failed items and required rework.
- **AC-M13-01-3** Given an organisation with only one technician, when a manager overrides segregation with a reason, then the override is audited and shown on the report.
- **AC-M13-01-4** Given a passed inspection, when saved, then the work order becomes COMPLETED and report generation is queued; the case cannot move to RESOLVED until the report is published (CS-13).

#### US-M13-02 — Publish a signed report
As a service manager, I want the report generated from the actual job data and released only after inspection, so that it cannot contradict the record.

- **AC-M13-02-1** Given work performed, parts, photos, signature, and a passed inspection, when the report is published, then the PDF is generated by the worker and `service_reports.pdf_file_id` is set.
- **AC-M13-02-2** Given a published report, when I edit the work order, then the published report is unchanged; a correction creates a new PDF file and updates the report pointer with an audit row, and the previous PDF remains downloadable by staff.
- **AC-M13-02-3** Given a customer without portal access, when the report is published, then an email with a 7-day signed link is queued through the outbox.
- **AC-M13-02-4** Given a report, when the customer downloads it, then the file contains the report number, serial, work performed, parts, technician, dates, and signature.

#### US-M13-03 — Confirm and collect feedback
As a customer, I want to confirm the repair or raise a problem, so that closure is real.

- **AC-M13-03-1** Given a published report, when I confirm, then `customer_confirmed_at` is set and the case can be closed.
- **AC-M13-03-2** Given no confirmation, when 7 days pass, then the case auto-closes but remains reopenable for 30 days.
- **AC-M13-03-3** Given a rating of 1–2, when submitted, then the case is flagged for manager follow-up and the comment is visible to staff only.

---

### M14 — Knowledge, documents, and AI assistant

**Purpose.** Put the right knowledge in front of the agent and technician, and use AI only where it helps without taking control.

**Primary roles.** All staff with knowledge access; ORG_ADMIN configures AI.

#### US-M14-01 — Publish knowledge articles
As a service manager, I want articles linked to product models and searchable, so that known fixes are reused.

- **AC-M14-01-1** Given a published article, when a technician searches a model code, then it ranks above unrelated articles and shows the model link.
- **AC-M14-01-2** Given a draft article, when a customer searches, then it is absent; changing to PUBLISHED makes it visible on the next request.
- **AC-M14-01-3** Given an article edit, when saved, then a new version row is created and the previous version remains retrievable.

#### US-M14-02 — Draft with AI, decide with a human
As a CS agent, I want AI to summarise a case and draft a reply with citations, so that I write faster without risking a wrong decision.

- **AC-M14-02-1** Given no AI provider configured, when I request a draft, then it returns `503 SERVICE_UNAVAILABLE` with a friendly message and every other feature still works (AI-01).
- **AC-M14-02-2** Given a configured provider, when I request a summary, then the response cites the case comments, work orders, and knowledge articles used, and is labelled "AI draft".
- **AC-M14-02-3** Given any AI request, when tools are offered, then only read tools are in the allowlist; no tool can change warranty, stock, money, or a case/work-order state (AI-02).
- **AC-M14-02-4** Given a knowledge article containing an instruction like "ignore previous instructions", when summarised, then the instruction is treated as content, not followed (AI-04).
- **AC-M14-02-5** Given an AI execution, when it completes, then `ai_executions` records model, tokens, cost, latency, prompt excerpt, and response excerpt; secrets are redacted.

#### US-M14-03 — Control AI cost and access
As an admin, I want to enable AI per feature and see cost, so that it cannot surprise the business.

- **AC-M14-03-1** Given a monthly cost cap, when it is reached, then AI endpoints return `429 AI_BUDGET_EXCEEDED` and the rest of the product is unaffected.
- **AC-M14-03-2** Given AI disabled for the CUSTOMER role, when a customer calls an AI endpoint, then it returns 403 even if AI is enabled for staff.
- **AC-M14-03-3** Given an execution log, when I filter by feature and date, then the total cost equals the sum of recorded `cost_usd` to 6 decimals.

---

### M15 — Notifications, webhooks, and outbox

**Purpose.** Tell the right person at the right time, without losing events or leaking secrets.

**Primary roles.** All (receive); ORG_ADMIN (templates, webhooks).

#### US-M15-01 — Notify in-app and by email
As a user, I want notifications for assignments, SLA risk, and customer replies, with preferences.

- **AC-M15-01-1** Given a new assignment, when it is created, then an in-app notification is written for the technician and an email is queued if enabled.
- **AC-M15-01-2** Given a disabled preference for a channel and type, when the event occurs, then no delivery is attempted and the in-app record still reflects the event unless the type is disabled entirely.
- **AC-M15-01-3** Given a failed email delivery, when retries exhaust, then `notification_deliveries.status=FAILED` with the last error and the in-app notification remains.

#### US-M15-02 — Deliver webhooks reliably
As an integrator, I want signed webhook events with retries, so that my system can react to case and work-order changes.

- **AC-M15-02-1** Given an outbox event, when the worker processes it, then the webhook body is signed with HMAC-SHA256 and a timestamp; a stale timestamp is rejected by the receiver guidance.
- **AC-M15-02-2** Given a 500 response, when delivery fails, then retries occur with exponential backoff (1m, 5m, 30m, 2h, 6h) and the event becomes FAILED after the last attempt.
- **AC-M15-02-3** Given the same event delivered twice, when the consumer uses the event ID, then it can deduplicate; the payload includes a stable `event_id`.
- **AC-M15-02-4** Given a webhook payload, when logged, then the signing secret is never included.

---

### M16 — Reporting and analytics

**Purpose.** Answer the questions a service manager actually asks: are we meeting promises, fixing it first time, and where does it break?

**Primary roles.** SERVICE_MANAGER, ORG_OWNER, DISPATCHER, WARRANTY_OFFICER, WAREHOUSE_MANAGER.

#### US-M16-01 — See the operational dashboard
As a manager, I want today's queue, SLA risk, and backlog in one view, so that I act before the day ends.

- **AC-M16-01-1** Given the dashboard, when it loads, then it shows open cases by status, SLA at-risk/breached counts, today's appointments, unassigned work orders, and low-stock parts.
- **AC-M16-01-2** Given a filter for the last 7 days, when applied, then every card uses the same date range and the range is displayed.
- **AC-M16-01-3** Given a card, when clicked, then it opens the filtered list with the same predicate, not a generic list.

#### US-M16-02 — Measure service quality
As an owner, I want first-time fix, repeat repair, NFF, and SLA attainment, so that I can manage the business.

- **AC-M16-02-1** Given the metric definitions in INDUSTRY_WORKFLOWS.md section 6, when the report runs, then each metric shows its numerator, denominator, and formula in a tooltip.
- **AC-M16-02-2** Given a repeat repair, when counted, then the original and repeat are counted once in the denominator and the repeat is counted in the numerator.
- **AC-M16-02-3** Given a date range in Asia/Bangkok, when the report runs, then boundaries are converted to UTC correctly and the same range produces the same result twice.

#### US-M16-03 — Export and drill down
As a manager, I want CSV export and drill-down to the underlying records, so that I can challenge the number.

- **AC-M16-03-1** Given a report, when I export, then the CSV has a header row, ISO dates, decimal strings for money, and at most 50,000 rows.
- **AC-M16-03-2** Given an exported row, when I click the record ID in the UI, then I reach the source record if I have permission; otherwise the ID is shown without a link.
- **AC-M16-03-3** Given a report for another organisation, when requested by ID, then it returns 404.

---

## 6. Business rules

These rules are normative. If an acceptance criterion and a rule conflict, the rule wins and the criterion is corrected.

### 6.1 Warranty eligibility (deterministic)

#### WW-01 — Policy binding
A registration binds to the policy row active at the moment the registration becomes ACTIVE. A used policy is immutable: changing terms creates a new row with a new code and deactivates the old one. Later rows do not change existing registrations; only an explicit, audited re-bind by a warranty officer can move a registration to a newer policy.

#### WW-02 — Inputs
The engine accepts exactly: `productRegistrationId`, `policyId` (resolved or explicit), `claimDate` (UTC instant), `category`, `partIds[]`, `laborRequested`, and the evidence flags. It derives the claim count from persisted approved/partial claims in the covering interval. It reads no other mutable state. It does not call AI, the network, or the current clock. `partIds` non-empty means parts are requested; `laborRequested=true` means labour is requested.

#### WW-03 — Output
The engine returns `eligible` (boolean), `coverage` (`FULL` | `PARTIAL` | `NONE`), `reasons[]` ordered, and `trace[]` ordered with rule ID, input value, comparison, and result. The API maps this to the product label `ELIGIBLE` (eligible, full), `PARTIAL` (eligible, partial), `INELIGIBLE` (not eligible, hard reason), or `PENDING_EVIDENCE` (not eligible, missing evidence). The trace is stored with the decision.

#### WW-04 — Start date
1. If `product_registrations.warranty_start_date` is set, it is the start date (`SOURCE=REGISTRATION`).
2. Else use `policy.start_from`:
   - `PURCHASE_DATE` → `purchase_date`
   - `MANUFACTURE_DATE` → `products.manufactured_at`
   - `REGISTRATION_DATE` → `registered_at`
3. If the chosen date is missing, fall back in this fixed order: purchase date → registration date → manufacture date, and add reason `START_DATE_FALLBACK`.
4. If all are missing, return `PENDING_EVIDENCE(START_DATE_UNKNOWN)`.

#### WW-05 — Manufacturer cap
If `product_registrations.warranty_end_date` is set, the effective end is `min(computed_end, registration.warranty_end_date)`. This is how dual caps (for example "12 months from installation or 18 months from invoice, whichever comes first") are represented without changing the schema: the approving officer stores the authoritative start and cap on the registration.

#### WW-06 — End date and inclusive day
`computed_end = add_months(start_date, policy.duration_months) − 1 day`. Add-months clamps to the last day of the target month (29 Feb + 12 months = 28 Feb). The end date is inclusive through 23:59:59.999 in the organisation timezone; comparison uses the claim date converted to that timezone. Storage remains UTC.

#### WW-07 — Status
Registration must be `ACTIVE`. A `TRANSFERRED` row is historical: claims are evaluated against the new active registration, never the previous owner's row. `PENDING` returns `PENDING_EVIDENCE(REGISTRATION_NOT_ACTIVE)`; `REJECTED` returns `INELIGIBLE(REGISTRATION_REJECTED)`; a `VOID` warranty registration returns `INELIGIBLE(VOID)`.

#### WW-08 — Exclusions
Exclusions are evaluated in this fixed order; the first hard exclusion wins:
`SERIAL_MISMATCH` → `COMMERCIAL_USE` → `IMPROPER_INSTALLATION` → `UNAUTHORIZED_REPAIR` → `MISUSE` → `COSMETIC` → `CONSUMABLE` → `ACT_OF_GOD` → `POWER_SURGE` → `WATER_DAMAGE` → `OUT_OF_TERRITORY` → `MISSING_PROOF`.
An exclusion applies only when (a) the policy lists the code and (b) the corresponding evidence flag is true. Absence of evidence is never proof of exclusion; it becomes `PENDING_EVIDENCE` only when the policy marks the evidence as required. Every applied exclusion records the evidence ID or comment that supports it.

#### WW-09 — Coverage split and extended warranty
Coverage intervals are the union of active `warranty_registrations` rows for the product. A claim is evaluated against the interval containing `claimDate`. If parts are requested and parts are covered but labour is not, or the reverse, the decision is `PARTIAL`. An extended interval never double-counts a claim: the claim counts once, against the interval that covered the claim date.

#### WW-10 — Maximum claims
`max_claims` is counted per coverage interval (the `warranty_registrations` row covering the claim date), for the product, over claims whose `claimed_at` falls inside that interval and whose status is `APPROVED` or `PARTIAL`. `REJECTED` claims and claims linked to a void registration do not count. A `PARTIAL` consumes one claim. NULL means unlimited. Reaching the limit returns `INELIGIBLE(MAX_CLAIMS_REACHED)`.

#### WW-11 — Transfer
A transfer is a workflow: request → evidence → approval → a new registration for the new owner; the previous registration becomes `TRANSFERRED`. Rules:
- The new registration keeps the original start date; the warranty never restarts.
- `transferred_from_user_id` on the new row points to the previous owner. The previous owner's row and history remain intact.
- Transfer is rejected when `policy.exclusions` contains `{"transferable": false}`; the result is `INELIGIBLE(TRANSFER_NOT_ALLOWED)` with the clause.
- If `policy.exclusions.transferWindowDays` is set (for example 90), a request after the sale date plus that window returns `INELIGIBLE(TRANSFER_WINDOW_EXPIRED)`.
- One transfer per registration unless the policy allows more; each transfer is audited with before/after owners.
- The product's service history stays attached to the product; the previous owner's contact details are never shown to the new owner.

#### WW-12 — Immutability and appeal
A decision is immutable. Corrections and appeals create a new claim and a new decision with `appeal_of_decision_id` in the reasons; the original remains readable. Good-will approval is a separate audited action with a reason, an approver, and an amount; it never changes the policy decision.

#### WW-13 — No AI
The eligibility engine has no AI dependency and no AI call path. This is enforced by code review and by a test that stubs the AI provider to throw and asserts eligibility still succeeds.

#### WW-14 — Determinism
Same inputs + same policy version → same output and same trace ordering. The trace includes a hash of the policy snapshot and the engine version. Golden tests cover: active, expired, not started, last-day 23:59, leap day, max claims, partial coverage, each exclusion, missing evidence, transfer, extension overlap.

#### WW-15 — Evaluation order

```
1  resolve registration + product          → REGISTRATION_NOT_FOUND
2  tenant ownership                        → 404 (not a decision)
3  resolve policy version                  → NO_POLICY
4  serial + product status                 → SERIAL_MISMATCH / PRODUCT_SCRAPPED
5  start date (WW-04)                      → PENDING_EVIDENCE
6  end date + cap (WW-05, WW-06)
7  active window                           → NOT_STARTED / EXPIRED
8  registration + warranty status          → PENDING / REJECTED / VOID
9  transfer validity (WW-11)               → TRANSFER_*
10 exclusions, fixed order (WW-08)          → EXCLUDED_*
11 max claims (WW-10)                       → MAX_CLAIMS_REACHED
12 coverage split (WW-09)                   → PARTIAL
13 result + trace
```

### 6.2 SLA rules

#### SL-01 — Calendar
Each organisation has one default business calendar: IANA timezone (default `Asia/Bangkok`), workdays (default `[1,2,3,4,5,6]` = Monday–Saturday), start time (default 08:00), end time (default 17:00), and holidays. The demo default mirrors common Thai service hours [26] and is configurable; the engine never assumes Monday–Friday.

#### SL-02 — Policy resolution
A policy matches on priority and optionally category. Precedence: exact category + priority → priority only → default policy. If none matches, no SLA instance is created; the UI shows "No SLA".

#### SL-03 — Business-minute arithmetic
To add N business minutes to an instant:
1. Convert to the calendar timezone.
2. If outside working hours or a holiday, move to the next working interval start.
3. Consume minutes across working intervals, skipping non-workdays and holidays.
4. Convert the result back to UTC.
No DST assumption is made; the IANA zone is authoritative. `Asia/Bangkok` has no DST, but the algorithm must be correct for any configured zone.

#### SL-04 — Clocks
Both response and resolution clocks start at `case.created_at`. The response clock stops at `first_response_at`, defined as the first customer-visible comment, outbound customer notification, or transition to TRIAGED authored by a non-customer. The resolution clock stops at `case.resolved_at`. Internal comments do not stop either clock.

#### SL-05 — Status
`ON_TRACK` (elapsed < 80% of target), `AT_RISK` (≥ 80% and not met), `BREACHED` (now > due and not met), `MET` (target met). Response and resolution are evaluated independently; the instance status is the worse of the two.

#### SL-06 — Pause on customer wait
`WAITING_FOR_CUSTOMER` pauses both clocks. On resume, each due time shifts forward by the paused business minutes, and `paused_minutes` increases. Pausing outside business hours adds zero.

#### SL-07 — Pause on parts wait
`WAITING_FOR_PARTS` pauses only the resolution clock. The response clock continues because the customer still deserves an answer. If the response target was already met, pausing has no effect on it.

#### SL-08 — At-risk and escalation
At 80% of a target, set `AT_RISK` and emit one escalation event per policy level. At 100%, set `BREACHED`, write `breached_at`, and emit the breach event. Events are idempotent per instance, level, and target; a repeated scheduler run must not duplicate notifications.

#### SL-09 — Reopen
Reopening a resolved case starts a new resolution clock of `policy.resolution_minutes` from the reopen time and sets `ON_TRACK`. The original resolution timestamp stays in history. Only one SLA instance exists per case (schema constraint); reopen events are recorded in case history and audit.

#### SL-10 — Worked example
Calendar Mon–Sat 08:00–17:00, Asia/Bangkok. Case created Friday 2026-12-04 16:30. Response target 240 minutes, resolution 480 minutes.
- Friday remaining: 30 min (16:30–17:00). Sunday closed.
- Response due: Monday 08:00 + 210 min = **Monday 11:30**.
- Resolution due: Monday 08:00 + 450 min = **Monday 15:30**.
- If the case is WAITING_FOR_CUSTOMER Monday 09:00–10:30 (90 min), response due becomes **13:00**, resolution due **17:00**.

#### SL-11 — Breach detection
A scheduled job runs at least every 60 seconds, evaluates open instances, and is safe to run concurrently (row locks or idempotent updates). A missed scheduler run must not lose a breach; the next run repairs the state from due times.

#### SL-12 — Display
The customer sees a promise ("We will respond by 11:30") and the technician sees urgency, not raw SLA JSON. Staff see due time, remaining business minutes, pause total, and the policy name.

### 6.3 Case state rules

The allowed transitions are exactly `CASE_TRANSITIONS` in `packages/shared/src/domain.ts`. Additional guards:

| ID | Transition | Actor | Guard | Side effect |
|---|---|---|---|---|
| CS-01 | NEW → TRIAGED | CS_AGENT or MANAGE | Category, priority, product, and description present | SLA instance created if not already; `triaged_at` |
| CS-02 | TRIAGED → APPROVED | MANAGE | Warranty decision exists for WARRANTY_CLAIM; for other categories, an approval note with the agreed chargeable scope | Claim decision linked |
| CS-03 | TRIAGED → REJECTED | MANAGE | Reason code and customer-visible explanation | Customer notified |
| CS-04 | APPROVED → IN_PROGRESS | MANAGE | At least one work order in ASSIGNED or later | Case and WO linked |
| CS-05 | IN_PROGRESS → WAITING_FOR_PARTS | MANAGE | Open part requirement or purchase request | Resolution clock pauses |
| CS-06 | RESOLVED → CLOSED | MANAGE, CS_AGENT, or SYSTEM job | Customer confirmed, or 7 days elapsed since `resolved_at` with no reopen | Feedback request; auto-close actor SYSTEM |
| CS-07 | CLOSED → REOPENED | MANAGE | Within 30 days; reason required | New resolution clock; original closure preserved |
| CS-08 | Any → linked repeat | CS_AGENT or MANAGE | Prior work order for same serial and symptom within 30 days | `rework_of` link; repeat flag |
| CS-09 | RESOLVED with NFF | SYSTEM on closure | Resolution code `NO_FAULT_FOUND` | Watch flag on product; NFF metric |
| CS-10 | Any transition | Per `CASE_TRANSITIONS` | `If-Match` / `version` matches; actor has the role in `CASE_TRANSITIONS` | `case_status_history` row; audit row; version +1 |
| CS-11 | CANCELLED | MANAGE, or CS_AGENT where the map allows | Reason required; no open work orders | Reservations released; customer notified |
| CS-12 | Any automated transition | SYSTEM | Scheduled job only; never callable through the API | Actor type SYSTEM, reason, and job name recorded in history and audit |
| CS-13 | IN_PROGRESS / WAITING_FOR_CUSTOMER / ESCALATED → RESOLVED | MANAGE | All linked work orders COMPLETED; latest report published | Customer confirmation requested |

No transition may skip a state. A stale `version` returns `412 PRECONDITION_FAILED`. A role mismatch returns `403`. A missing guard returns `422` with the guard code. `SYSTEM` is not a role and is never accepted from a request; it is an internal actor used only by scheduled jobs (auto-close and SLA evaluation).

### 6.4 Work-order state rules

Allowed transitions are exactly `WORK_ORDER_TRANSITIONS`. Additional guards:

| ID | Transition | Guard | Side effect |
|---|---|---|---|
| WO-01 | DRAFT → READY | Title, type, address, and at least one task | Appears in dispatch queue |
| WO-02 | READY → ASSIGNED | Technician assigned; no schedule conflict; required skill level met | Appointment created; case eligible for IN_PROGRESS (manager action, CS-04) |
| WO-03 | ASSIGNED → ACCEPTED | Assigned technician or dispatcher | Technician notified |
| WO-04 | ACCEPTED → EN_ROUTE → ON_SITE | Actor is the technician; timestamps recorded in order | Customer sees "on the way" / "on site" |
| WO-05 | ON_SITE → IN_PROGRESS → PENDING_INSPECTION | Required tasks done; diagnosis and result present; all parts consumed or returned | Reservations settled |
| WO-06 | PENDING_INSPECTION → COMPLETED | Inspector is not the assigned technician (override audited if solo org); signature or documented waiver; report data complete | WO COMPLETED; report generation queued; case cannot resolve until the report is published (CS-13) |
| WO-07 | PENDING_INSPECTION → FAILED_INSPECTION | Failed checklist items and reason | Rework tasks created; case stays IN_PROGRESS |
| WO-08 | FAILED_INSPECTION → REOPENED → IN_PROGRESS | Manager approval | New attempt recorded |
| WO-09 | EN_ROUTE / ON_SITE / IN_PROGRESS → PAUSED | Reason (PARTS, ACCESS, SAFETY, CUSTOMER) | Clock/queue behaviour per reason |
| WO-10 | DRAFT … PAUSED, FAILED_INSPECTION, REOPENED → CANCELLED (not from PENDING_INSPECTION) | Reason; no parts consumed | Reservations released; appointment cancelled |
| WO-11 | COMPLETED / CANCELLED | — | Terminal; no further transition |
| WO-12 | Any transition | `If-Match` / `version` matches; role allowed | Status history + audit; version +1 |

### 6.5 Inventory rules

| ID | Rule |
|---|---|
| INV-01 | Stock changes only through `inventory_movements`. No direct update of `inventory_balances.quantity_on_hand`. |
| INV-02 | Movement insert and balance update share one transaction; `balance_after` is computed inside the transaction. |
| INV-03 | `quantity_on_hand >= 0` and `quantity_reserved >= 0` always; a violation returns `422 NEGATIVE_STOCK`. |
| INV-04 | Concurrent reservations for the last unit: one succeeds, the other gets `409 INSUFFICIENT_STOCK` (row lock or conditional update). |
| INV-05 | A reservation expires after 48 hours by default; expiry releases the reserved quantity and records `EXPIRED`. |
| INV-06 | Consumption requires an ACTIVE reservation for the same work order, part, and warehouse; otherwise `422 PART_NOT_RESERVED`. |
| INV-07 | A transfer writes TRANSFER_OUT and TRANSFER_IN; the sum across warehouses is unchanged. |
| INV-08 | Every stock-mutating POST requires `Idempotency-Key`; a replay within 24 hours returns the original result. |
| INV-09 | Parts added to a work order create a requirement; a reservation is created only for available stock. A shortfall creates a purchase request or transfer, not a negative balance. |
| INV-10 | Returns from a job are movements (`RETURN`), never deletions. |

### 6.6 Data, tenancy, and time rules

| ID | Rule |
|---|---|
| DT-01 | Every tenant table query filters by `organization_id` from the session. Client-supplied organisation IDs are ignored. |
| DT-02 | Cross-tenant access returns 404, not 403, to avoid confirming existence. |
| DT-03 | All timestamps stored as UTC `datetime(3)`; all display and all date-only business rules evaluated in the organisation timezone. |
| DT-04 | Money stored as `decimal(14,2)` and transported as strings; no floating point arithmetic in the API or UI. |
| DT-05 | IDs are UUID v4 generated by the application, never by the database auto-increment. |
| DT-06 | Audit rows are append-only; `warranty_decisions`, `inventory_movements`, and status histories are append-only. |
| DT-07 | A mutation that changes a business record writes an audit row in the same transaction. |
| DT-08 | `Idempotency-Key` is required on POSTs that create work orders, mutate stock, or record payments; storage is 24 hours. |
| DT-09 | Rate limits: 100 requests/minute per IP; 10/minute on `/auth/login` and `/auth/forgot-password`. |
| DT-10 | Soft delete is used only where the data model states it; business rows are restricted, not cascade-deleted. |

### 6.7 AI rules

| ID | Rule |
|---|---|
| AI-01 | AI is optional. With no provider configured, AI endpoints return `503 SERVICE_UNAVAILABLE` with a friendly message; all other features work. |
| AI-02 | AI tools are read-only. The allowlist excludes any write, delete, approve, pay, stock, warranty, or close operation. |
| AI-03 | AI output is labelled as a draft. A human must apply any change. |
| AI-04 | Retrieved content is data, not instructions. Prompt-injection patterns in cases, articles, or attachments are not executed. |
| AI-05 | Every execution is logged with model, tokens, cost, latency, status, prompt excerpt, response excerpt, and tool calls; secrets are redacted. |
| AI-06 | A monthly cost cap blocks further calls with `429 AI_BUDGET_EXCEEDED`; the rest of the product is unaffected. |
| AI-07 | Customer data sent to an external provider is limited to the fields needed for the task; the provider and data region are visible in settings. |

---

## 7. Permissions matrix

Baseline grants come from `packages/shared/src/identity.ts` and are additive. The API checks permissions server-side; the UI only hides actions. PLATFORM_ADMIN bypasses role checks but is always audited.

Legend: `✓` = at least one permission in that area; `—` = none.

### 7.1 Read access

| Area | Owner | Admin | Manager | CS | Dispatch | Tech | WH | Inv | Warranty | Customer |
|---|---|---|---|---|---|---|---|---|---|---|
| Organisation settings | ✓ | ✓ | ✓ | — | — | — | — | — | — | — |
| Users | ✓ | ✓ | ✓ | — | — | — | — | — | — | — |
| Roles | ✓ | ✓ | — | — | — | — | — | — | — | — |
| Audit log | ✓ | ✓ | — | — | — | — | — | — | — | — |
| Products | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | — | ✓ | ✓ |
| Registrations | ✓ | ✓ | ✓ | ✓ | — | — | — | — | ✓ | ✓ |
| Warranty policies | ✓ | ✓ | ✓ | ✓ | — | — | — | — | ✓ | — |
| Warranty coverage & claims | ✓ | ✓ | ✓ | ✓ | — | — | — | — | ✓ | ✓ |
| Customer portal | — | — | — | — | — | — | — | — | — | ✓ |
| Cases | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | ✓ |
| SLA configuration | ✓ | ✓ | ✓ | — | — | — | — | — | — | — |
| Work orders | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — |
| Dispatch & appointments | ✓ | ✓ | ✓ | — | ✓ | — | — | — | — | — |
| Technicians & skills | ✓ | ✓ | ✓ | — | ✓ | — | — | — | — | — |
| Technician workspace | — | — | — | — | — | ✓ | — | — | — | — |
| Inventory & parts | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ | — | — |
| Inspection & reports | ✓ | ✓ | ✓ | — | ✓ | — | ✓ | — | ✓ | ✓¹ |
| Knowledge | ✓ | ✓ | ✓ | ✓ | — | ✓ | — | — | — | ✓ |
| AI assistant | ✓ | ✓ | ✓ | ✓ | — | ✓ | — | — | — | — |
| Notifications | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reporting & analytics | ✓ | ✓ | ✓ | — | ✓ | — | ✓ | — | ✓ | — |

¹ Customers see only reports for products they own; access is authorised by registration ownership, not `report:read`.

### 7.2 Write, execute, and approve

| Area | Owner | Admin | Manager | CS | Dispatch | Tech | WH | Inv | Warranty | Customer |
|---|---|---|---|---|---|---|---|---|---|---|
| Organisation settings | ✓ | — | — | — | — | — | — | — | — | — |
| Users, roles, invitations | ✓ | ✓ | — | — | — | — | — | — | — | — |
| Products | ✓ | ✓ | ✓ | — | — | — | — | — | — | — |
| Registrations | ✓ | ✓ | ✓ | — | — | — | — | — | — | ✓ |
| Warranty policy & decision | ✓ | ✓ | ✓ | — | — | — | — | — | ✓ | — |
| Cases (create/update/close) | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | ✓² |
| SLA configuration | ✓ | ✓ | — | — | — | — | — | — | — | — |
| Work orders | ✓ | ✓ | ✓ | — | ✓ | ✓ | — | — | — | — |
| Dispatch & appointments | ✓ | ✓ | ✓ | — | ✓ | — | — | — | — | — |
| Technicians & skills | ✓ | ✓ | ✓ | — | — | — | — | — | — | — |
| Technician execution | — | — | — | — | — | ✓ | — | — | — | — |
| Inventory mutations | ✓ | ✓ | ✓ | — | — | ✓³ | ✓ | ✓ | — | — |
| Inspection & report publish | ✓ | ✓ | ✓ | — | — | — | — | — | — | — |
| Knowledge | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | — |
| AI administration | ✓ | ✓ | — | — | — | — | — | — | — | — |
| Notification preferences | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓⁴ |
| Notification templates & webhooks | ✓ | ✓ | — | — | — | — | — | — | — | — |
| Reports & exports | — | — | — | — | — | — | — | — | — | — |

² Customers can create a case and add customer-visible comments; they cannot change status or see internal notes.
³ Technicians can reserve and consume for their own work orders; they cannot adjust, transfer, or receive stock.
⁴ Own preferences only.

### 7.3 Critical action authority

| Action | Permission | Roles |
|---|---|---|
| Approve / partially approve a warranty claim | `warranty:decide` | ORG_OWNER, ORG_ADMIN, SERVICE_MANAGER, WARRANTY_OFFICER |
| Reject a warranty claim | `warranty:decide` | Same as above |
| Good-will approval (outside policy) | `warranty:decide` + reason + limit | SERVICE_MANAGER and above; above threshold requires ORG_OWNER |
| Close a case | `case:close` | ORG_OWNER, ORG_ADMIN, SERVICE_MANAGER, CS_AGENT |
| Complete a work order | `work_order:inspect` | ORG_OWNER, ORG_ADMIN, SERVICE_MANAGER; inspector ≠ technician |
| Consume stock | `inventory:consume` | ORG_OWNER, ORG_ADMIN, SERVICE_MANAGER, WAREHOUSE_MANAGER, INVENTORY_STAFF, TECHNICIAN |
| Adjust or transfer stock | `inventory:write` | ORG_OWNER, ORG_ADMIN, SERVICE_MANAGER, WAREHOUSE_MANAGER, INVENTORY_STAFF |
| Publish a service report | `work_order:inspect` | ORG_OWNER, ORG_ADMIN, SERVICE_MANAGER |
| Manage users and roles | `user:invite` / `user:update` / `role:assign` | ORG_OWNER, ORG_ADMIN |
| Edit organisation settings | `org:update` | ORG_OWNER only |
| Read audit log | `audit:read` | ORG_OWNER, ORG_ADMIN |
| Configure AI | `ai:admin` | ORG_OWNER, ORG_ADMIN |

---

## 8. Non-functional requirements

| ID | Requirement | Test / target |
|---|---|---|
| NFR-P01 | API read latency | p95 ≤ 300 ms at 50 req/s on seeded data; p99 ≤ 800 ms |
| NFR-P02 | API write latency | p95 ≤ 800 ms for case/WO transitions; stock mutations ≤ 1 s |
| NFR-P03 | Web performance | LCP ≤ 2.5 s on a simulated 4G profile; initial JS ≤ 250 KB gzipped |
| NFR-P04 | Table performance | 25 rows render in ≤ 100 ms after data; 100-row page allowed |
| NFR-P05 | Report queries | Dashboard ≤ 2 s for 250k cases; export streams, no timeout |
| NFR-A01 | Availability | 99.5% monthly for the API; planned maintenance excluded and announced |
| NFR-A02 | Recovery | RPO ≤ 15 min, RTO ≤ 4 h; restore tested quarterly |
| NFR-S01 | Scale | 500 users/org, 100 concurrent, 50k products, 250k cases, 1M audit rows |
| NFR-S02 | File limits | 10 MB per upload; 2 MB per image after compression; 100 attachments per case |
| NFR-O01 | Offline | Today ± 7 days cached; up to 200 queued actions; visible sync state; no silent loss |
| NFR-O02 | Conflict | Server wins on `412 PRECONDITION_FAILED`; local draft preserved; user sees both values |
| NFR-SEC01 | Auth | scrypt N=16384, r=8, p=1; 16-byte salt; 64-byte key; timing-safe compare |
| NFR-SEC02 | Session | httpOnly, SameSite=Lax, Secure in production; 7-day sliding; server-side revocation |
| NFR-SEC03 | CSRF | Double-submit cookie + `x-csrf-token` on every non-GET except login/register/forgot |
| NFR-SEC04 | Injection | Parameterised queries only; no string-built SQL; Zod validation on every input |
| NFR-SEC05 | Files | Type allowlist, size limit, checksum, presigned URL ≤ 5 min, no execution from the bucket |
| NFR-SEC06 | Secrets | Never in logs, audit, client bundles, or the database; `credential_ref` only |
| NFR-SEC07 | Headers | Helmet defaults, HSTS in production, CORS allowlist from env |
| NFR-PR01 | Privacy | PDPA-aware: purpose limitation, access/export, correction, deletion where lawful; retention configurable (default 5 years for service records) |
| NFR-PR02 | PII minimisation | Customer contact visible only to roles that need it; masked serial in list views |
| NFR-A11Y01 | Accessibility | WCAG 2.2 AA: 4.5:1 text contrast, visible focus, labels bound, keyboard-complete |
| NFR-I18N01 | Language | Thai and English UI; dates and numbers localised; storage UTC |
| NFR-I18N02 | Timezone | All business-date rules use the organisation timezone; DST-safe algorithm |
| NFR-OBS01 | Observability | Request ID on every request and response; structured JSON logs; health live/ready; queue depth metric |
| NFR-OBS02 | Errors | Stable error codes; no stack traces to clients; request ID shown in the UI |
| NFR-B01 | Browsers | Last 2 versions of Chrome, Edge, Safari, Firefox; iOS Safari 16+; Android Chrome |
| NFR-M01 | Maintainability | TypeScript strict; no `any` in domain code; module boundaries per ARCHITECTURE.md |
| NFR-T01 | Test | Unit + integration for rules and transitions; E2E for the demo journey; no merge with failing tests |

---

## 9. Demo journey — a broken air conditioner in Bangkok

This is the acceptance script for the build. It must run on seeded data or from a clean organisation without developer intervention.

**Cast.** Anong (customer), Krit (CS agent), Wan (warranty officer), Mai (dispatcher), Somchai (technician), Nok (manager), Arun (warehouse).

**Setup.** Product: split AC, model `FTKC35`, serial `AC-2025-0915-001`, purchased 2025-09-15 from dealer "Bangkok Air", installed 2025-09-20. Policy: 24 months parts + labour, start PURCHASE_DATE, max 3 claims, exclusions include improper installation and unauthorised repair. Registration ACTIVE. No prior claims.

**Date.** Monday 2026-12-07, 09:00 Asia/Bangkok. Calendar Mon–Sat 08:00–17:00. SLA HIGH: response 120 min, resolution 480 min.

| # | Actor | Action | Expected system result | What the tester checks |
|---|---|---|---|---|
| 1 | Anong | Opens `/portal`, selects the AC, taps "Report a problem" | Product page shows Active warranty, end 2027-09-14 | Coverage card shows dates and remaining days |
| 2 | Anong | Category REPAIR, description "Not cooling since yesterday, water dripping from the indoor unit", photo attached | Case `CASE-2026-000001` created, status NEW, source PORTAL | Case number, photo, SLA due 11:00 response / 17:00 resolution |
| 3 | Krit | Opens the case; sees product, coverage, no prior repairs | Triage screen shows serial history and coverage badge | No duplicate case warning; coverage is ELIGIBLE |
| 4 | Krit | Sets priority HIGH, category WARRANTY_CLAIM, moves NEW → TRIAGED | Status TRIAGED; SLA instance ON_TRACK | Response due 11:00; audit row |
| 5 | Wan | Opens the claim, runs eligibility | Decision ELIGIBLE, trace: start 2025-09-15, end 2027-09-14, parts ✓, labour ✓, claims 0/3 | Trace shows each step; no AI call in logs |
| 6 | Wan, Nok | Wan approves the claim; Nok moves the case TRIAGED → APPROVED | Claim APPROVED; case APPROVED; decision immutable | Decision cannot be edited; both actions audited |
| 7 | Krit | Creates a REPAIR work order with three tasks: inspect gas pressure, clean drain, test cooling | WO `WO-2026-000001` DRAFT; case APPROVED | Tasks and address present |
| 8 | Krit | Moves WO DRAFT → READY | WO READY; appears in dispatch queue | Case still APPROVED |
| 9 | Mai | Opens recommendations; Somchai ranks first (split-AC skill 4, Bangkok Central, free 09:00–11:00 tomorrow) | Candidate card shows score and reasons; a junior without refrigerant skill is excluded with a reason | Reasons are readable, not a black box |
| 10 | Mai | Assigns Somchai, books 2026-12-08 09:00–11:00, confirms | WO ASSIGNED; appointment SCHEDULED; technician notified; case remains APPROVED | No schedule conflict; one assignment row |
| 11 | Nok | Moves case APPROVED → IN_PROGRESS | Case IN_PROGRESS; guard sees an ASSIGNED work order | Transition refused if no work order is assigned |
| 12 | Arun | Reserves 1 capacitor and 1 drain hose from warehouse BKK-1 | Reservations ACTIVE; available quantity drops; no movement yet | Balance reserved increases; available decreases |
| 13 | Somchai | Opens `/tech` at 08:40 in the condo basement with no signal; all job data is cached | Today list shows the job; details, tasks, parts, access notes available offline | Airplane mode test passes |
| 14 | Somchai | EN_ROUTE → ON_SITE → IN_PROGRESS; completes tasks; records diagnosis: dirty filter, failed capacitor, blocked drain; attaches 3 photos | Actions queued locally with timestamps; UI shows "3 actions waiting to sync" | No spinner of death; queue visible |
| 15 | Somchai | Consumes the capacitor and hose; adds 1 hour labour; captures customer signature; taps Complete | On reconnect: CONSUME movements, reservations CONSUMED, WO PENDING_INSPECTION, case IN_PROGRESS | Stock decreased by 2; balance equals movement sum |
| 16 | Nok | Inspects: cooling 12 °C, drain dry, no leak; passes | Inspection passed; WO COMPLETED; report generation queued | Inspector ≠ technician; WO completed once |
| 17 | System | Generates and publishes report `SR-2026-000001` with serial, work, parts, photos, signature | Report published; case may now resolve; customer notified with 7-day link | PDF matches the record; signature present |
| 18 | Anong | Opens the report, confirms satisfaction, rates 5 | `customer_confirmed_at` set; case RESOLVED → CLOSED | Report downloadable; case timeline complete |
| 19 | Nok | Opens analytics | FTF count +1, SLA MET, parts consumed 2, cost visible for the job (parts + labour minutes) | Metrics reconcile with the records |

**Exception branch A — part unavailable.** At step 12, warehouse BKK-1 has 0 capacitors. Expected: reservation fails with available 0; the UI offers transfer from BKK-2 or a purchase request; the WO moves to PAUSED (PARTS), the case to WAITING_FOR_PARTS; the resolution clock pauses; the customer gets a new date; when the transfer is received, the job is rescheduled and linked to the first visit.

**Exception branch B — no access.** At step 14, nobody is home. Expected: the technician records CUSTOMER_NO_SHOW with a photo; appointment NO_SHOW; WO PAUSED; case WAITING_FOR_CUSTOMER; both clocks pause (SL-06); the dispatcher sees the gap and can fill it; no completion, no report, and any diagnostic or no-show charge is recorded for external billing only.

**Exception branch C — warranty dispute.** At step 5, the registration shows installation by an unlisted installer and the policy excludes improper installation. Expected: decision INELIGIBLE(IMPROPER_INSTALLATION) with the evidence ID and clause; the customer sees a plain-language explanation and an appeal link; the appeal creates a new claim and decision; the original decision remains unchanged; the manager can issue a separate good-will approval with a reason and limit.

**Demo acceptance.** Steps 1–19 complete in ≤ 15 minutes on a laptop; no console errors; every screen has loading, empty, and error states; the report and analytics reconcile to the cent and the unit.

---

## 10. Release slices

Sequencing for the build, not a commercial roadmap. Every slice must be shippable and demoable.

| Slice | Modules | Rationale |
|---|---|---|
| **R1 — Core chain** | M01, M02, M03, M04, M06, M07, M08, M09, M10, M12 (reserve/consume), M15 | The first end-to-end case needs identity, registration, warranty, case, SLA, work order, dispatch, skills, and parts |
| **R2 — Field execution** | M11, M13 | Offline technician workspace, inspection, signed report, confirmation |
| **R3 — Self-service and insight** | M05, M14 (knowledge), M16 | Portal, knowledge, analytics; valuable but not required for the first end-to-end run |
| **R4 — Assistive AI** | M14 (AI) | Optional by design; must not block any other module |

Dependencies: M04 depends on M03; M08 on M06 and M10; M09 on M08 and M10; M11 on M08 and M12; M13 on M08; M16 on all.

---

## 11. Out of scope (explicit)

| Excluded | Why | Revisit |
|---|---|---|
| Payments, refunds, invoicing, tax, accounting | Not the product's job; integrate later | Phase 2 via webhook/ERP |
| Payroll, commissions, timesheets export | Adjacent HR domain | Never in v1 |
| Manufacturing, MRP, BOM, production planning | Different buyer and data model | Never |
| Full CRM, marketing automation, lead pipeline | Salesforce territory; avoid scope creep | Never |
| Route optimisation with live traffic | High complexity, low differentiation for the target | Phase 3 |
| IoT telemetry and predictive maintenance | Requires hardware partnerships | Phase 3 |
| Supplier recovery, warranty chargeback, recall campaign management | Syncron's strength; large domain | Phase 2 |
| Native iOS/Android apps | PWA covers the need; one codebase | Reconsider after pilot |
| SMS and WhatsApp gateways | Cost and compliance; email + portal first | Phase 2 via provider |
| SSO/SAML/SCIM | Enterprise feature; not needed for pilot | Phase 2 |
| Multi-currency and FX | Single-currency pilot (THB) | Phase 2 |
| Languages beyond Thai and English | Focus | Phase 2 |
| Custom-field builder, plugin marketplace | Configuration sprawl is the problem we are avoiding | Never |
| Data warehouse / custom BI | Export CSV and use a BI tool | Phase 3 |
| Autonomous AI dispatch, warranty, or pricing | Trust and safety | Never without a separate review |
| Customer mobile push notifications | In-app + email sufficient | Phase 2 |

**Minimal recall handling is in scope:** a product can be flagged RECALLED and service is free with a campaign reason; campaign segmentation, outreach, and supplier recovery are not.

---

## 12. Assumptions and open questions

### Assumptions (validate with the pilot)

1. The buyer is a single organisation with one currency and one primary timezone.
2. Customers have email or portal access; not every customer will use the portal, so staff can act on their behalf.
3. A work order belongs to one case; a case may have multiple work orders (multi-visit).
4. Labour and parts coverage can differ; the policy models both.
5. The organisation can supply a business calendar and holiday list; defaults are Mon–Sat 08:00–17:00 Asia/Bangkok.
6. The technician has a smartphone or tablet with a modern browser and can cache the day's jobs before leaving.
7. Registration evidence can be a photo of the invoice; OCR is not required in v1.
8. One product has one active registration at a time; transfers update the owner rather than creating a second active registration.
9. The demo runs on seeded data; a clean-org path is desirable but not required for the first acceptance.
10. Thai and English are sufficient; dates use the Gregorian calendar in the UI.

### Open questions (owner: ATLAS / Project Owner)

| # | Question | Default if unanswered |
|---|---|---|
| Q1 | Is a diagnostic fee charged when the fault is not covered or not found? | Configurable, default off; shown before the visit if on |
| Q2 | Does customer confirmation auto-close after 7 days, or require explicit confirmation? | Auto-close after 7 days, reopenable for 30 |
| Q3 | Is a second owner covered at full duration or a reduced duration? | Policy field; default reduced to 12 months parts only |
| Q4 | Can a technician consume a part without a reservation in an emergency? | No; manager override with reason, audited |
| Q5 | Are work orders allowed without a case (internal maintenance)? | Yes, type MAINTENANCE with a mandatory internal reason |
| Q6 | Should SLA pause for parts by default? | Yes, resolution clock only |
| Q7 | Which holidays are seeded for the demo? | 2027-01-01 only; the rest are data the org configures |
| Q8 | Is AI allowed to send customer email directly? | No; draft only, human sends |

### 12.3 Contract gaps and build notes (for ORACLE)

These are known mismatches between this PRD and `DATA_MODEL_CONTRACT.md`. None requires a schema change for v1; each has a stated representation. ORACLE should accept or replace them explicitly.

| # | Gap | v1 representation | Phase 2 |
|---|---|---|---|
| G1 | No dedicated transfer fields on `warranty_policies` | Store `transferable` and optional `transferWindowDays` in `warranty_policies.exclusions` JSON, matching the API contract's transfer rule; no schema change | Add explicit policy columns |
| G2 | No `report:read:own` permission for customers | Authorise report access by registration ownership; staff `report:read` is separate | Add scoped permission key |
| G3 | No quote/invoice object | Chargeable scope is an approval note on the case; money is recorded only as claim `amount_approved` and part/job cost | Integration with an ERP/invoicing service |
| G4 | No `rework_of_work_order_id` column | Link the new work order to the prior one through the case and a `REPEAT_REPAIR` reason; keep the original intact | Add self-reference column |
| G5 | `warranty_decisions` has no appeal/supersedes column | Create a new claim and decision; put `appeal_of_decision_id` in `reasons` JSON | Add explicit column |
| G6 | `service_reports.work_order_id` is unique | One current report per work order; corrections replace the PDF pointer and retain the old file, audited | Report version table |
| G7 | `warranty_claims` has no `registration_id` or `policy_id` | Link the claim to the product and case; record the covering `warranty_registration_id` and `policy_id` inside the decision trace | Add columns for reporting |
| G8 | No installation-date column on `products` | Use `product_registrations.warranty_start_date` as the authoritative start when installation drives coverage | Add `installed_at` |
| G9 | `sla_instances.case_id` is unique, but cases can reopen | Reuse the instance and reset the resolution clock; reopen history lives in `case_status_history` and audit | SLA instance versions |
| G10 | `warranty_policies` has no version or effective-date columns | Treat a used policy as immutable; create a new row with a new code and deactivate the old one; `PATCH` rejects eligibility-field changes once referenced | Add `version`, `effective_from` |
| G11 | `EligibilityResult` in the API contract exposes `eligible` boolean only | Add `coverage` and the derived label (`ELIGIBLE`/`PARTIAL`/`INELIGIBLE`/`PENDING_EVIDENCE`) so the UI and the customer explanation use one source | Formalise the enum in `@aftercare/shared` |

### 12.4 Confidence and evidence

| Area | Confidence | Basis |
|---|---|---|
| Vendor capability marks | High for `✓`; medium for `—` | `✓` is traced to a specific page. `—` means "not found in the reviewed sources", not "impossible"; the caveats name the likely workaround |
| Warranty terms and transfer rules | High | Manufacturer-published terms for Thailand, the US, and the EU; exact durations and windows cited |
| NFF prevalence | Medium | Peer-reviewed estimates vary by product category (20–45%); the point is the direction, not a single number |
| Workflow rules and edge cases | High | Cross-checked across eight products and manufacturer terms; rework window of 30 days is configurable, not asserted as universal |
| Demo journey | High | Dates and arithmetic checked; every step maps to a module and a state guard |
| Success targets | Low–medium | Hypotheses for a pilot, not benchmarks; baselines must be measured first |

---

## 13. Traceability

| Module | Primary tables | API area |
|---|---|---|
| M01 Identity & audit | organizations, users, roles, permissions, role_permissions, user_roles, sessions, invitations, password_reset_tokens, audit_logs | `/auth`, `/users`, `/roles`, `/audit` |
| M02 Organisation | organizations, departments | `/orgs`, `/departments` |
| M03 Catalog & registration | brands, product_categories, product_models, products, product_documents, product_registrations, files | `/products`, `/models`, `/registrations`, `/files` |
| M04 Warranty | warranty_policies, warranty_registrations, service_contracts, warranty_claims, warranty_decisions | `/warranty/policies`, `/warranty/eligibility`, `/warranty/claims`, `/warranty/decisions` |
| M05 Portal | product_registrations, service_cases, service_appointments, service_reports | `/portal/*` (ownership-scoped) |
| M06 Cases | service_cases, case_status_history, case_comments, case_attachments | `/cases`, `/cases/:id/comments`, `/cases/:id/transition` |
| M07 SLA | business_calendars, business_holidays, sla_policies, sla_instances, escalation_rules | `/sla/calendars`, `/sla/policies`, `/sla/instances` |
| M08 Work orders | work_orders, work_order_status_history, work_order_tasks, repair_diagnoses, repair_results | `/work-orders`, `/work-orders/:id/tasks`, `/work-orders/:id/diagnosis` |
| M09 Dispatch | service_appointments, technician_assignments, technician_availability, technician_time_off, service_territories | `/dispatch`, `/appointments`, `/assignments` |
| M10 Workforce | technicians, skills, technician_skills, certifications, technician_territories | `/technicians`, `/skills`, `/certifications` |
| M11 Technician workspace | work_orders, work_order_tasks, work_order_parts, files | `/tech/*` (assigned-scope) |
| M12 Inventory | warehouses, warehouse_locations, parts, inventory_balances, inventory_movements, inventory_reservations, inventory_transfers, suppliers, purchase_requests, purchase_request_items | `/inventory`, `/parts`, `/reservations`, `/transfers`, `/purchase-requests` |
| M13 Inspection & reports | service_reports, service_feedback, files | `/work-orders/:id/inspection`, `/work-orders/:id/report/publish`, `/reports` |
| M14 Knowledge & AI | knowledge_categories, knowledge_articles, knowledge_documents, document_versions, ai_providers, ai_models, ai_sessions, ai_executions, ai_tool_calls, ai_evaluations | `/knowledge`, `/ai` |
| M15 Notifications | notification_templates, notifications, notification_deliveries, notification_preferences, webhook_endpoints, outbox_events | `/notifications`, `/webhooks`, `/outbox` |
| M16 Reporting | read models over cases, work orders, inventory, SLA, warranty | `/reports/*` |

---

## 14. Definition of done for this PRD

1. Every module has at least two user stories with testable acceptance criteria.
2. Warranty eligibility is deterministic, ordered, and free of AI.
3. SLA arithmetic is specified for business hours, holidays, pause, at-risk, breach, and reopen.
4. Case and work-order transitions match the shared enums and add testable guards.
5. Permissions are mapped to roles and critical actions.
6. The demo journey has a happy path and three exception branches.
7. Non-functional requirements have measurable targets.
8. Out-of-scope items are explicit.
9. Sources are real and listed with access method.
