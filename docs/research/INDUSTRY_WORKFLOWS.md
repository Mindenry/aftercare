# Industry Workflows — After-Sales Service for Installed Products

Version 1.0 · 30 November 2026 · Owner: NOVA · Reviewer: ATLAS
Companion documents: [COMPETITIVE_ANALYSIS.md](./COMPETITIVE_ANALYSIS.md), [REFERENCES.md](./REFERENCES.md), [PRODUCT_REQUIREMENTS.md](../PRODUCT_REQUIREMENTS.md)

## 1. Purpose and scope

This document describes how after-sales service actually runs in a company that sells, installs, maintains, and repairs physical products — with air conditioners as the reference case, because they combine installation quality, refrigerant work, parts availability, seasonal demand, and consumer warranty rules.

It is written for the people who will build and test AFTERCARE. It defines the real lifecycle, the roles, the handoffs where information is lost, the edge cases that break naive software, and the specific points where the eight products reviewed in COMPETITIVE_ANALYSIS.md fail.

The scope is service for installed products: consumer and light-commercial equipment, sold directly or through dealers, serviced by an internal team or a contractor network.

## 2. The real service lifecycle

The charter's lifecycle is accurate. What it hides is that a service job is two parallel tracks — the **customer/claim track** and the **physical work track** — that must stay linked.

| # | Stage | Accountable role | Input | Output | System record | Typical failure |
|---|---|---|---|---|---|---|
| 1 | Sell and install | Dealer / installer | Order, site survey, installation | Installed unit, commissioning record | Product, serial, installation date, photos | Installation date never captured; warranty start defaults to invoice |
| 2 | Register | Customer or dealer | Serial, invoice, installation proof | Active registration | Product registration, warranty registration | Registration is optional, late, or duplicated; dealer name is free text |
| 3 | Report a problem | Customer | Symptom, photos, availability | Case | Case, attachment, SLA instance | Symptom is vague; the same unit gets a second case instead of a linked one |
| 4 | Triage | CS agent | Case, coverage, history | Category, priority, coverage decision, next action | Case status, warranty claim, decision | Agent guesses coverage; no history of the previous repair |
| 5 | Plan the visit | Dispatcher | Case, address, skills, parts | Work order, technician, appointment | Work order, assignment, appointment | Wrong skill or no part; promise made before checking stock |
| 6 | Prepare parts | Warehouse | Work order parts | Reservation, pick, transfer | Reservation, movement, transfer | Part reserved on paper but not physically picked; no substitute rule |
| 7 | Travel and arrive | Technician | Appointment, route, access notes | On-site, check-in | Work order status, timestamps | No access code or contact; customer not home; no arrival update |
| 8 | Diagnose | Technician | Symptoms, unit history, measurements | Diagnosis, findings, proposed fix | Diagnosis record | Diagnosis written in free text; no failure code; no photos |
| 9 | Approve extra work | Service manager / customer | Diagnosis, cost, coverage | Approval or decline | Case comment, approval, revised quote | Verbal approval; customer later disputes the charge |
| 10 | Repair | Technician | Parts, tools, procedure | Work performed, parts consumed | Result, parts usage, movements | Part consumed without reservation; serial of replaced part not recorded |
| 11 | Inspect | Senior technician / QA | Work order, checklist, photos | Pass or fail | Inspection, status transition | Technician inspects own work; failure found by the customer |
| 12 | Confirm and report | Technician / system | Signature, report | Signed report, customer confirmation | Service report, feedback | Report sent days later; no signature; customer cannot find it |
| 13 | Close and learn | CS agent / manager | Confirmation, outcome | Closed case, analytics | Case closed, metrics | Case closed without resolution code; repeat repair invisible |
| 14 | Maintain | Service manager | Installed base, contracts | Preventive visits, renewals | Maintenance plan, appointments | No installed-base view; maintenance sold blindly |

### 2.1 Two tracks that must not diverge

```
Customer / claim track          Physical work track
-------------------------       -------------------------
Case opened                     (nothing yet)
Warranty decision               
Work order created      ------>  Job planned
Appointment booked      ------>  Technician assigned
Waiting for parts       <-----   Part shortage found
Customer notified       <-----   Appointment moved
Resolution accepted     <-----   Repair completed, inspected
Case closed                      Report signed, parts consumed
```

The most common structural defect in service software is letting one track advance without the other: a case marked "resolved" while the work order is still open, or a work order completed while the warranty claim is still pending.

## 3. Roles and what each one actually needs

| Role | Owns | Decisions | Needs from the system | Common workaround |
|---|---|---|---|---|
| Customer / product owner | The product and the outcome | Whether to accept a charge, book a slot, confirm the repair | Status without calling; coverage explained; arrival window; report | Phone calls, LINE chat, photos on personal phone |
| CS agent | Intake and communication | Category, priority, whether to raise a claim | Full unit history, coverage, promised response time | Sticky notes, spreadsheet of promises |
| Warranty officer | Coverage and claim outcome | Eligible / partial / rejected; exclusions; good-will | Policy version, dates, evidence, claim count, rule trace | Printed policy, manual date math |
| Dispatcher | Today's and next week's schedule | Who goes, when, with which parts | Skills, availability, territory, travel, parts, priority | Whiteboard, group chat |
| Technician | The visit and the evidence | Diagnosis, parts used, additional work needed | Offline job detail, history, checklist, parts, camera, signature | Paper checklist, phone photos, WhatsApp |
| Service manager | Service quality and margin | Escalation, rework, approval limits, staffing | Queue health, SLA risk, first-time fix, repeat repairs, utilisation | Weekly export to Excel |
| Warehouse / inventory | Stock accuracy and availability | Reserve, issue, transfer, purchase | Reservations by job, low stock, transfers, receipts | Separate inventory system, phone calls |
| Dealer / installer | Installation quality and local relationship | Installation method, handover | Registration on behalf of customer, installation evidence | Paper warranty card |
| Platform admin | Tenant and access | Org settings, roles, integrations | Audit, health, impersonation controls | Direct database access |

### 3.1 Handoff map

| Handoff | What must cross | What usually gets lost | Consequence |
|---|---|---|---|
| Installer → registration | Serial, installation date, installer identity, site photos, commissioning readings | Installation date and installer | Warranty starts from invoice; installation defects become manufacturer claims |
| Customer → CS agent | Exact symptom, when it started, what changed, access constraints | Timeline and environment | Technician arrives without the right part or ladder |
| CS agent → warranty officer | Purchase evidence, serial, prior claims, photos | Prior repair and claim count | Duplicate claim or wrongly rejected claim |
| Warranty officer → dispatcher | Coverage decision, approved scope, chargeable items | Scope limit ("parts only") | Technician performs unpaid labour or bills a covered part |
| Dispatcher → warehouse | Part, quantity, job, needed-by time | Priority and substitute approval | Part is out, or reserved for the wrong job |
| Warehouse → technician | Picked parts, bin, serial/lot, shortfall | Shortfall discovered at the job | Second visit; customer waits |
| Technician → inspector | Diagnosis, work done, photos, measurements | Evidence and failure code | Inspection is a rubber stamp |
| Inspector → customer | What was fixed, what was not, cost, next step | Exclusions and recommendations | Dispute at invoice; repeat call |
| Case → analytics | Resolution code, root cause, repeat linkage | Outcome coding | Reporting counts volume, not quality |

## 4. Edge cases that decide whether the product is trustworthy

Each case below states what happens, the correct handling, the data required, how software usually fails, and the requirement it implies. These are not hypothetical; they are the daily exceptions of the trade.

### 4.1 Repeat repair (the same unit fails again)

**Scenario.** A unit was repaired 11 days ago for "not cooling". The customer calls again with the same symptom, possibly a different agent.

**Why it happens.** Misdiagnosis, a part that failed early, a system-level cause (dirty condenser, undersized wiring), or an incomplete repair.

**Correct handling.**
1. Intake searches by serial and surfaces the previous case and work order before a new one is created.
2. The new case is linked to the prior work order as a repeat/rework, with the original failure code and parts pre-filled.
3. Policy: a repeat within the rework window (industry practice: 30 days for the same symptom and same unit; the manufacturer may define 90 days for a repaired part) is handled as rework, not a new chargeable job, unless the cause is different.
4. The original technician and inspector are visible. The manager decides whether to reassign.
5. The repeat is counted in first-time-fix and repeat-repair metrics; it is not hidden by closing the first case as resolved.

**Data required.** Serial, original case, original work order, failure code, parts replaced, technician, inspection result, dates.

**How software fails.** A new case starts from a blank form; the agent does not search; the prior repair is a comment, not a relation; the rework is billed as new; metrics count two successes.

**Requirement.** Serial search at intake; `rework_of` link; repeat-repair reason; rework window rule; repeat metrics by product model and technician.

### 4.2 No-fault-found (NFF) / no-trouble-found (NTF)

**Scenario.** The customer reports intermittent noise or a water leak. The technician cannot reproduce it. The unit works during the visit.

**Why it happens.** Intermittent electrical faults, installation-related vibration, user error, a genuine fault that only appears under load or at a certain ambient temperature. This is not rare: published estimates put NFF at roughly 20–45% of returned or reported electronics depending on category, with studies reporting 38–45% of service faults [29][30][32]. An industry guide treats NFF as a process problem, not a customer problem [31].

**Correct handling.**
1. The technician records what was tested, under which conditions, and what was observed — not just "no fault".
2. The outcome is `NO_FAULT_FOUND`, not `COMPLETED` with no diagnosis.
3. The case is closed with a clear explanation to the customer, and a watch flag on the serial (e.g., "if it recurs, capture a video and ambient temperature").
4. The unit is not charged as a repair if it is under warranty; a diagnostic fee policy must be explicit and shown before the visit.
5. NFF is reported by model, symptom, and technician, because it is a product-quality and training signal.

**Data required.** Tests performed, conditions, measurements, photos/video, ambient temperature, outcome code, customer communication.

**How software fails.** The only closure option is "completed"; there is no NFF outcome; the diagnostic narrative is a single text box; NFF disappears from reporting.

**Requirement.** Explicit `NO_FAULT_FOUND` resolution outcome; structured test fields; watch flag; diagnostic-fee rule; NFF analytics.

### 4.3 Parts unavailable

**Scenario.** Diagnosis says the compressor capacitor is failed. The van has none; the central warehouse has none; the supplier needs three days.

**Why it happens.** Intermittent demand, model proliferation, supplier lead times, and reservations that are not physically picked.

**Correct handling.**
1. The technician records the required part and quantity at diagnosis; the system checks all warehouses and van stock.
2. If unavailable, the work order moves to `PAUSED` with reason `PARTS_UNAVAILABLE`; the case moves to `WAITING_FOR_PARTS`; the SLA resolution clock pauses (the response clock does not).
3. Options are offered in order: substitute (if approved for the model), transfer from another warehouse/branch, emergency purchase, or customer choice to wait.
4. A reservation is created only for stock that exists; a purchase request is created for the shortfall.
5. The customer receives a new expected date and the reason; the dispatcher sees the job in a "waiting for parts" queue with an ageing timer.
6. When the part arrives, the job is re-scheduled with the same technician where possible; the second visit is linked to the first.

**Data required.** Part requirement, stock by location, substitute list, transfer, purchase request, promised date, customer notification.

**How software fails.** Parts are a free-text note; the job stays "in progress" for a week; the SLA breaches and nobody knows why; the second visit is a new work order with no link.

**Requirement.** Part requirements per work order; availability check; reservation with expiry; substitute approval; transfer and purchase request; `WAITING_FOR_PARTS` with pause; ageing queue; linked follow-up visit.

### 4.4 Customer no-show / access failure

**Scenario.** The technician arrives; nobody is home, the wrong address was recorded, the building requires an access card, or the customer cancels at the door.

**Why it happens.** Address quality, condo access rules, work schedules, and appointments booked without confirmation.

**Correct handling.**
1. The appointment has a confirmation step (portal or link) and a reminder; access notes are captured at booking.
2. On arrival, the technician records `NO_ACCESS` or `CUSTOMER_NO_SHOW` with a photo of the location/time and a call attempt.
3. The job moves to `PAUSED` (not `COMPLETED`), the case to `WAITING_FOR_CUSTOMER`, and the SLA pauses.
4. A no-show fee applies only if the policy says so and the customer was informed; otherwise the visit is rescheduled free.
5. The dispatcher sees the technician's day has a gap and can fill it.
6. Repeat no-shows are visible on the customer record without shaming the customer in the UI.

**Data required.** Appointment confirmation, access notes, arrival timestamp, geolocation (optional), call attempts, outcome code, fee policy.

**How software fails.** The technician marks the job complete to clear the queue; no outcome code; SLA breaches; the visit is billed; the customer complains.

**Requirement.** Appointment confirmation and reminders; `NO_ACCESS`/`NO_SHOW` outcome; pause rule; fee rule with consent; dispatcher gap view.

### 4.5 Warranty dispute

**Scenario.** The customer says the unit is under warranty. The dealer says it was installed by an unlicensed third party. The manufacturer's policy excludes improper installation. The unit is 14 months old on a 12-month labour / 24-month parts policy.

**Why it happens.** Ambiguous policy wording, missing installation evidence, dealer/customer disagreement, and coverage that differs by component (compressor 5 years, PCB 1 year, labour 1 year — a real pattern in Thailand [26]).

**Correct handling.**
1. The decision is made by a warranty officer, not the technician at the door, using a deterministic evaluation.
2. The system shows: policy version, start-date basis, end date, component coverage, exclusions, prior claims, and the exact rule that failed.
3. The customer receives a plain-language explanation with the evidence required to appeal.
4. A partial decision is allowed: parts covered, labour not; or compressor covered, labour chargeable.
5. Good-will approval is a separate, audited action with a reason and a limit; it does not rewrite the policy.
6. An appeal creates a new decision linked to the original, with new evidence; the original stays immutable.

**Data required.** Policy snapshot, registration, purchase/installation evidence, component, claim count, exclusion flags, decision trace, appeal link.

**How software fails.** The agent chooses "under warranty" from a dropdown; no trace; the policy changes later and the old decision cannot be explained; partial coverage is not representable; the appeal overwrites the decision.

**Requirement.** Deterministic engine with rule trace; immutable decisions; partial outcome; good-will as a separate audited action; appeal as a new decision; plain-language customer explanation.

### 4.6 Transfer of ownership

**Scenario.** The owner sells the condo and the air conditioner. The new owner calls for service eight months later.

**Why it happens.** Property sales, rentals, dealer refurbishment, and office moves. Manufacturer rules vary: some warranties are not transferable at all, some transfer only within 90 days with a fee, some transfer to a subsequent owner with reduced duration, and some require the unit to remain in its original installation location [27][28].

**Correct handling.**
1. Transfer is a workflow, not an edit of the customer field: request → evidence (sale/lease document, serial, new owner) → approval → new registration link.
2. The warranty continues from the **original** start date; it does not restart. The remaining duration may be reduced by policy.
3. The transfer window (e.g., 90 days from sale) and fee are policy fields; the system enforces the window and records the fee decision.
4. If the policy forbids transfer, the decision is `INELIGIBLE(TRANSFER_NOT_ALLOWED)` with the clause cited; the customer can still buy a new service contract.
5. The previous owner's personal data is not exposed to the new owner; service history is shown without contact details.
6. The product's service history stays with the serial, not the person.

**Data required.** Transfer request, sale evidence, dates, old/new owner, policy transfer rules, fee, approval, history visibility rules.

**How software fails.** Support edits the customer name on the registration; the start date resets; the original owner keeps receiving notifications; the history is split or duplicated.

**Requirement.** Transfer workflow with evidence and approval; `transferred_from_user_id`; original start preserved; policy window and fee; history attached to product; privacy-scoped views.

### 4.7 Related edge cases to specify and test

| Case | Correct behaviour | Requirement |
|---|---|---|
| Duplicate registration of the same serial | Reject or merge with an audited exception; never create two active warranties | Unique serial per org; duplicate detection at intake |
| Claim submitted before the start date | Not started; schedule the claim for the start date or reject with reason | Date comparison in org timezone |
| Claim on the last day, 23:59 Bangkok | Covered; end date is inclusive to 23:59:59.999 local, stored as UTC | End-of-day rule |
| Leap-day start (29 Feb) | Add months with end-of-month clamping; document the result | Month arithmetic test |
| Policy changed after sale | The registration keeps the policy version bound at activation; a new policy does not retroactively change coverage | Policy snapshot |
| Extended warranty overlaps the base warranty | Extended coverage starts when the base ends, or extends the end date; never double-counts claims | Extension rule |
| Max claims reached but the failure is safety-related | Safety recall/campaign path, not a warranty claim; escalate | Recall exception |
| Product recalled | Service campaign, free repair/replacement, not an eligibility rejection | Campaign flag |
| Customer bought from a dealer that is no longer a partner | Coverage follows the manufacturer policy, not the dealer relationship | Dealer-independent eligibility |
| Unit moved to another country | Policy may terminate; capture installation location and territory | Territory rule |
| Unauthorised repair by a third party | Exclusion only if evidenced and the policy says so; record evidence, allow appeal | Exclusion evidence |
| Cosmetic damage vs. functional failure | Separate outcome; cosmetic may be chargeable | Component/category coverage |
| Consumables (filters, batteries) | Excluded by default unless the policy says otherwise | Exclusion code |
| Commercial use of a residential product | Exclusion if policy says so; usage type captured at registration | Usage classification |
| Customer cannot provide proof of purchase | Pending evidence, not automatic rejection; manufacturer may use serial/manufacture date | Evidence workflow |
| Technician finds a second, unrelated fault | New diagnosis line and customer approval; do not bundle silently | Additional-work approval |
| Customer refuses the repair after diagnosis | Diagnostic fee per policy; case closed as declined, not resolved | Outcome code |
| Technician injured / unsafe site | Stop work, incident report, no charge, escalate | Safety outcome |
| Wrong part delivered | Return to warehouse via movement; re-reserve correct part; no stock loss | Return movement |
| Price change during the job | Quote versioning; customer approval before extra work | Approval record |
| Case reopened after closure | Allowed within 30 days with reason; new resolution clock; linked to prior closure | Reopen rule |
| Customer sells the product mid-claim | Transfer pauses the claim; new owner consents; decision re-issued | Transfer + claim link |

## 5. Where software usually fails

These are the recurring failure patterns across the products reviewed, and the design response in AFTERCARE.

| # | Failure pattern | What it looks like | Why it persists | AFTERCARE response |
|---|---|---|---|---|
| 1 | **The serial is not the key** | The customer is the record; the same unit appears twice under two phone numbers | CRM models start from the person, not the product | Product/serial is the primary service identity; customer is a role on the registration |
| 2 | **Warranty is a status, not a decision** | A dropdown says "in warranty"; nobody can prove why | Status is cheap; a rule engine is work | Versioned policy, ordered rule trace, immutable decision |
| 3 | **The case and the visit drift apart** | Case resolved while the work order is open; report missing | Separate modules with weak linkage | Case transitions guarded by work-order state |
| 4 | **SLA is wall-clock** | A ticket opened Friday 17:00 breaches Saturday morning | Due dates computed with `now + hours` | Business calendar with workdays, hours, holidays, and pause |
| 5 | **Parts are a note** | "Need capacitor" in the description; no reservation | Inventory lives in another system | Part requirements, reservations, movements, substitutes |
| 6 | **Offline is an error state** | The app shows a spinner in a basement; the technician writes on paper | Mobile built as a thin client | Designed offline cache, queue, visible sync state |
| 7 | **Skills are a free-text tag** | "AC tech" on every profile; the wrong person is sent | Matching is hard to explain | Skill + level + territory + availability with a score and reasons |
| 8 | **The report is a PDF afterthought** | The customer receives it days later, unsigned | Reporting is treated as export | Report is part of completion; signature is a gate |
| 9 | **Outcomes are not coded** | Everything closes as "done"; NFF and repeat repairs vanish | Coding slows agents down | Required resolution codes only where they change a decision or a metric |
| 10 | **Configuration is the product** | A six-month implementation before the first case | Enterprise platforms sell breadth | Defaults, demo data, and a working journey on day one |
| 11 | **AI is bolted on** | A chat panel that cannot see the job or cites nothing | AI added for demo value | Read-only tools, citations, drafts, no decisions |
| 12 | **Tenant isolation is a filter** | One missing `where organization_id` leaks another company's data | Hand-written queries | Central tenant guard; tests for cross-tenant access |

## 6. Service metrics that the workflow must make possible

Definitions matter more than dashboards. These are the definitions AFTERCARE will compute.

| Metric | Definition | Why it matters | Data required |
|---|---|---|---|
| First-time fix (FTF) | Work orders completed on the first visit without a linked repeat within 30 days ÷ completed work orders | The core cost and satisfaction driver | Work order visits, repeat link, completion |
| Repeat repair rate | Units with a second repair for the same symptom within 30 days ÷ units repaired | Reveals misdiagnosis and bad parts | Serial, symptom code, work order link |
| NFF rate | Work orders closed `NO_FAULT_FOUND` ÷ completed work orders | Product quality and diagnostic quality | Resolution outcome |
| Mean time to first response | Business minutes from case creation to first customer-visible response | The promise most SLAs actually make | SLA instance, comments |
| SLA attainment | Cases meeting both response and resolution targets ÷ cases with an SLA | Contractual and reputational risk | SLA instance |
| Warranty decision time | Business hours from claim creation to decision | Cash flow and customer trust | Claim, decision |
| Parts fill rate | Work orders with all required parts available at first pick ÷ work orders with parts | Predicts second visits | Part requirements, reservations |
| Schedule utilisation | Booked productive minutes ÷ available minutes | Margin | Appointments, availability |
| Backlog age | Open cases by age bucket and priority | Early warning | Case status, created_at |
| Reopen rate | Cases reopened within 30 days ÷ closed cases | Closure quality | Case history |
| Diagnostic fee conversion | Declined repairs that become paid work ÷ declined repairs | Revenue recovery | Outcome codes |
| Cost per visit | Labour + parts + travel ÷ visits | Margin by job type | Time, parts, cost |

## 7. Workflow design principles for AFTERCARE

1. **Every state change has an actor, a reason, and a timestamp.** If a state can change without a reason, the process is not auditable.
2. **The customer sees the promise, not the internal queue.** Show "we will contact you by 11:30" and "technician arrives 09:00–11:00", not "SLA instance 42".
3. **Pause is explicit.** Waiting for the customer or a part is a legitimate state with a clock effect, not a stagnant "in progress".
4. **The second visit is linked to the first.** Any model that cannot express "this is a continuation" will hide its own failures.
5. **Parts and labour are separate coverage decisions.** A policy can cover one and not the other; the UI must show the split before the work starts.
6. **Evidence is captured where it is created.** Photos, measurements, and signatures at the job; not reconstructed in the office.
7. **Offline is a mode, not an exception.** The technician should know what is cached, what is queued, and what failed to sync.
8. **No negative stock, ever.** A reservation that cannot be fulfilled becomes a shortage, not a negative balance.
9. **The rule trace is customer-safe.** The same decision object powers the internal audit view and a plain-language customer explanation.
10. **AI proposes, humans decide.** No AI output changes warranty, stock, money, or a closed state.

## 8. Sources

Numbers in brackets map to [REFERENCES.md](./REFERENCES.md). Key sources for this document: Daikin Thailand warranty terms and service hours [26], Carrier and Trane transfer rules [27][28], NFF prevalence and cost [29][30][31][32], ERPNext claim and SLA behaviour [15][17], ServiceNow parts sourcing [8][9], RepairQ rework [24], Dynamics inventory and returns [12].
