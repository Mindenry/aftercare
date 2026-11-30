# Competitive Analysis — AFTERCARE

Version 1.0 · 30 November 2026 · Owner: NOVA · Reviewer: ATLAS
Companion documents: [INDUSTRY_WORKFLOWS.md](./INDUSTRY_WORKFLOWS.md), [REFERENCES.md](./REFERENCES.md), [PRODUCT_REQUIREMENTS.md](../PRODUCT_REQUIREMENTS.md)

## 1. Purpose

This document decides what AFTERCARE must be good at, and what it should deliberately not copy, by comparing the products a buyer will actually shortlist:

- Four general field-service suites: Salesforce Field Service, ServiceNow Field Service Management (FSM), Microsoft Dynamics 365 Field Service, Odoo Field Service.
- One open-source ERP with after-sales modules: ERPNext.
- One maintenance-management product with strong technician UX: MaintainX.
- Two warranty/repair platforms: Syncron Warranty and RepairQ.

The comparison is built from vendor documentation, not from analyst reports, review sites, or memory. Every factual claim below is traced to a numbered source in REFERENCES.md.

## 2. Method and evidence limits

- Sources were read on 30 November 2026. Versions named by the vendors at that time: Salesforce "Agentforce Field Service and Operations", ServiceNow "Brazil" release, Dynamics 365 Field Service online, Odoo 20.0 (19.0 for product management), ERPNext current docs, MaintainX current help centre, Syncron current product pages, RepairQ current knowledge base.
- The capability table records **what the reviewed documentation shows as a product capability**. It does not record what a skilled partner could build with custom objects, plugins, or integrations. That distinction matters: almost every incumbent can be extended into warranty, but none of them ships warranty registration and eligibility as a first-class object model.
- `✓` means the capability is documented for that product. `—` means it is not shown in the sources reviewed, or exists only through configuration, an add-on, or custom development. Section 5 explains every `—` that could mislead.
- Salesforce Help, ServiceNow Docs, and the RepairQ knowledge base render content client-side. Direct anonymous fetches returned a loading shell, so their page content was read through the search integration's page index on the same date. The URLs are real and are listed in REFERENCES.md with that access method noted. No quote in this document is reconstructed from memory.

## 3. The market splits in two, and the customer sits in the gap

The eight products fall into two clusters that solve different halves of the same job.

| Cluster | Products | What they optimise | What they assume |
|---|---|---|---|
| Field-service suites | Salesforce, ServiceNow, Dynamics 365, Odoo, MaintainX (partly) | Getting the right technician, part, and appointment to the site; executing and reporting the visit | A case or work order already exists; entitlement is someone else's problem |
| Warranty / repair platforms | Syncron, RepairQ, ERPNext (support modules) | Claim intake, coverage, adjudication, repair ticket, return/rework | Field dispatch and workforce scheduling are external or unnecessary |

The overlap is thin. A manufacturer that sells through dealers needs warranty registration, deterministic coverage, claim adjudication, and supplier recovery (Syncron) **and** dispatch, scheduling, skills, parts, and a technician app (Salesforce/ServiceNow/Dynamics). Buying both means two data models, two case records, and a reconciliation project. A regional service company that installs and repairs its own products has the same problem at smaller scale: ERPNext or RepairQ tracks the claim, a spreadsheet or WhatsApp coordinates the visit, and nobody can answer "is this unit still covered, and did we fix it right the first time?" without opening three systems.

AFTERCARE's position follows from that gap: **one record from serial number to signed service report**, with warranty eligibility as a deterministic, auditable rule engine rather than a checkbox.

## 4. Capability matrix

Columns are the capabilities named in the assignment. Cells are `✓` or `—` per the rule in section 2.

| Product | Registration | Warranty eligibility | Cases | Work orders | Dispatch | Skills matching | Scheduling | Inventory / parts | SLA clocks | Mobile / offline | Customer portal | Analytics | AI |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Salesforce Field Service | — | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ |
| ServiceNow FSM | — | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| Dynamics 365 Field Service | — | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | — | ✓ | ✓ |
| Odoo Field Service | — | — | ✓ | ✓ | — | — | ✓ | ✓ | — | — | — | — | — |
| ERPNext | ✓ | ✓ | ✓ | — | — | — | — | ✓ | ✓ | — | — | — | — |
| MaintainX | — | — | — | ✓ | — | — | ✓ | ✓ | — | ✓ | — | ✓ | ✓ |
| Syncron Warranty | ✓ | ✓ | ✓ | — | — | — | — | ✓ | — | — | ✓ | ✓ | — |
| RepairQ | — | — | ✓ | ✓ | — | — | — | ✓ | — | — | — | ✓ | — |

### 4.1 What the marks mean, vendor by vendor

**Salesforce Field Service.** Registration and warranty eligibility are `—` because the documented core data model is account, asset, case, entitlement, service contract, work order, service appointment, and service resource [1][2][4]. An "asset" is a customer-purchased item, not a consumer warranty registration with purchase proof, policy, and claim counters. Warranty terms can be modelled with custom objects, but nothing in the reviewed docs ships that model. SLA is `✓` through entitlements, milestones, and service contracts [2][4]; reporting explicitly includes object milestones and the Field Service Analytics App [3]. Mobile is `✓` (iOS/Android app); offline sync is not documented in the sources reviewed, so the combined column marks mobile only. Customer portal is `—`: Experience Cloud can expose records, but no field-service customer portal is documented in the sources reviewed. AI is `✓` through Agentforce and Einstein [1].

**ServiceNow FSM.** Strongest enterprise dispatch story of the eight: work orders contain tasks, tasks carry skills and parts, and dispatch can be manual, dynamic, or optimized [5][6][7]. Inventory is genuinely operational — part requirements, peer stockroom requests, transfer orders, sourcing by radius and substitutes [8][9]. Customer self-service and appointment booking from the service portal are documented [6]. SLA is `—` because the reviewed FSM pages describe work-order states and templates, not response/resolution clocks; ServiceNow can attach SLAs through CSM/task SLA configuration, but that is not an FSM-native object in the pages reviewed. Registration and warranty eligibility are `—`; the product manages assets and configuration items, not consumer warranty policy. Mobile is `✓` (Mobile Agent), offline `—` (not documented in the pages reviewed). AI is `✓` through Now Assist [5].

**Dynamics 365 Field Service.** The clearest end-to-end operational documentation: work order → requirement → booking → mobile execution → inventory deduction → invoice [10][11][12]. Scheduling is the deepest of the group: schedule board, schedule assistant, and Resource Scheduling Optimization as a licensed add-on [11]. Offline is explicitly documented: technicians download work orders for offline work, capture photos/video/signature, and sync later [10]. Inventory supports warehouses including technician trucks, allocated vs. on-hand quantities, transfers, RMAs, and an inventory journal that acts as a ledger [12]. SLA `—`: the product has agreements that generate recurring work orders, but response/resolution timers are a Customer Service capability and were not documented for Field Service in the sources reviewed. Registration, warranty eligibility, and customer portal are `—` in those same sources. AI is `✓` through Copilot [10].

**Odoo Field Service.** A planning-first product, not a service-operations suite. Interventions are shifts in the Planning app, created manually, from sales orders, or from helpdesk tickets [13]. Warranty is a manual switch: ticking "Under warranty" zeroes the price of materials and services added from the shift [13]. There is no eligibility evaluation, no claim record, no policy engine. Inventory is real — products used on a shift draw from a default warehouse and update stock when the task is done [14]. Customer report with signature is built in [13]. Skills matching, dispatch console, SLA clocks, portal, analytics, and AI are `—` in the reviewed FSM docs. Odoo is the best example of "simple and understandable" in this set, and also the best example of where simplicity stops: warranty is a boolean.

**ERPNext.** The only product in the set whose support module starts from the serial number. Selecting a serial on a Warranty Claim auto-fetches item details, warranty/AMC status, and expiry dates; the claimant can be marked out of warranty if the unit was tampered with [15]. Maintenance Visits record scheduled, unscheduled, or breakdown work, completion status, the engineer, and customer feedback [16]. SLA is a first-class doctype: priorities, response and resolution targets, working hours, holiday list, pause-on-status [17]. What is missing is execution: there is no dispatcher console, no skills-based assignment, no appointment booking, and no technician mobile app in the reviewed docs. Work orders are `—` because a Maintenance Visit records an outcome, not a dispatchable job with states, parts reservations, and inspection. The warranty status is also coarse — under warranty / out of warranty / under AMC / out of AMC — with no rule trace, no max-claims counter, and no transfer workflow [15].

**MaintainX.** The strongest technician experience in the set. Work orders are simple and mobile-first, with procedures, parts, time and cost tracking, photo capture, and a documented offline cache with configurable scope, limits, and sync [18][19]. Parts inventory, purchase orders, multi-location stock, and restocking are documented [20]. AI (MaintainX Assist) creates, enriches, summarises, and translates work orders, and explicitly cannot set status or parts in some flows [18]. It is a CMMS: no warranty registration, no eligibility, no claim adjudication, no customer portal. Cases are `—`; work requests exist but not a case lifecycle with SLA and customer communication.

**Syncron Warranty.** The deepest warranty domain model of the eight. Registration covers pre-delivery inspection, product registration, and service plans; claims cover submission, adjudication, approval, payment, and returns; rules automate pre-approval; supplier recovery and recall campaigns are core [21][22]. The product sheet documents component-level warranties, as-manufactured and as-maintained BOMs, policy variation by product line and region, reserve modelling, and fraud detection [22]. Customer self-service for registration and service requests is documented [33]. Field execution is `—`: claims can attach or create service orders, but dispatch, scheduling, skills, and a technician app are not part of the warranty product reviewed. SLA clocks are `—`; the product optimises claim turnaround, not case response/resolution against a business calendar. AI/ML appears as data readiness for scoring and analytics, not as a shipped assistant, so AI is marked `—`.

**RepairQ.** A repair-shop operating system: repair tickets, device and customer records, ticket statuses, parts/labor, inventory, purchase orders, RMAs, service programs, and return/rework tickets [23][24][25]. The return-repair flow is a genuinely good pattern — a rework ticket is created from the original, replacement parts are pulled from inventory, and the original ticket remains the history [24]. Warranty is administered through service programs and authorizers, with claim tickets, scoped forms, and billing agents [25]; eligibility is manual or provider-driven, not a policy engine. Dispatch, scheduling, skills, SLA clocks, portal, and AI are `—` in the reviewed docs. Analytics is `✓` ("powerful reporting" and COGS/revenue/productivity reports) [23].

## 5. Where each product is strong, and what AFTERCARE should take or leave

### Salesforce Field Service
- **Take:** the work-order / service-appointment split. A work order is the job; appointments are the visits. AFTERCARE's `work_orders` + `service_appointments` follows the same separation, which keeps multi-visit repairs honest.
- **Take:** skill requirements on the work type, inherited by the job, with levels [2]. AFTERCARE stores `technician_skills.level` and should match on minimum level, not just presence.
- **Leave:** the object-model sprawl. A buyer should not need an admin to explain why an asset, an entitlement, a service contract, and a warranty registration are four different things.
- **Risk to AFTERCARE:** Salesforce can be extended to cover warranty. The defence is not feature count; it is a shipped, opinionated warranty model with a rule trace and a demo that works on day one.

### ServiceNow FSM
- **Take:** part sourcing from peer stockrooms and warehouses with transfer orders, and "search within radius / find substitutes" [8][9]. Parts unavailability is the most common reason a repair becomes a second visit; the sourcing flow should be a first-class screen, not a dropdown.
- **Take:** task-level assignment. One work order can have tasks with different skills and parts [7]. AFTERCARE keeps tasks as checklist items in v1; the data model already allows a future split.
- **Leave:** implementation weight. FSM is configured through plugins, roles, workspaces, and properties. AFTERCARE should ship with sane defaults and expose only the settings an operations manager can reason about.

### Dynamics 365 Field Service
- **Take:** the inventory ledger. "All inventory transactions are recorded in inventory journals" [12] is exactly the append-only `inventory_movements` rule in the AFTERCARE charter.
- **Take:** explicit offline behaviour and the booking status flow Scheduled → Traveling → In Progress → Completed [10][11]. AFTERCARE's work-order states are richer, but the technician-facing sequence should feel this simple.
- **Take:** the requirement/booking abstraction, without exposing it. Dispatchers think in jobs and people; the matching engine can still compute eligibility, travel, and skills behind one "recommended technicians" panel.
- **Leave:** negative stock. Dynamics explicitly does not enforce non-negative inventory by default [12]. AFTERCARE must reject it.

### Odoo Field Service
- **Take:** the "Under warranty" idea as a visible, one-glance state on the job. The mistake is making it a manual boolean; AFTERCARE should show a computed badge with the reasons behind it.
- **Take:** worksheets and a customer report with signature as part of the intervention, not a separate module [13].
- **Take:** the pricing discipline — one clear plan, no implementation project. This is the strongest commercial lesson in the set.
- **Leave:** warranty as a checkbox, and the assumption that a sales order is always the service context.

### ERPNext
- **Take:** serial-first claim intake. The moment a serial is entered, coverage should be visible [15]. AFTERCARE should do this and add the rule trace.
- **Take:** SLA with working hours, holidays, and pause-on-status [17]. This validates the business-calendar requirement and the WAITING_FOR_CUSTOMER pause.
- **Leave:** the coarse four-state warranty status and the missing execution layer. A claim that cannot be dispatched is only half a workflow.

### MaintainX
- **Take:** offline as a designed mode with a visible cache state, not an error fallback. Show "last synced", what is cached, and what is queued [19].
- **Take:** procedures/checklists attached to the job, and AI that drafts and summarises but does not change status or stock [18].
- **Leave:** the CMMS framing. AFTERCARE is customer-facing and warranty-aware; "asset" must mean a registered product owned by a customer, not a machine on a factory floor.

### Syncron Warranty
- **Take:** the breadth of the warranty domain as a roadmap, not as v1: supplier recovery, recall campaigns, component-level coverage, reserve modelling [22]. AFTERCARE v1 should do consumer product warranty well and leave supplier recovery out of scope.
- **Take:** the idea that registration quality drives claim quality [21][22]. Registration must validate serial, purchase evidence, and dealer before it becomes ACTIVE.
- **Leave:** the enterprise implementation model. Syncron is sold to OEM aftermarket organisations; a 40-person service company cannot adopt it.

### RepairQ
- **Take:** return/rework as a linked ticket, not a new unrelated case [24]. AFTERCARE's repeat-repair edge case should create a linked work order with `rework_of_work_order_id` semantics (implemented as a case link and reason in v1).
- **Take:** ticket statuses that match the physical device's journey (checked in, in repair, QA, ready for pickup). The technician UI should mirror the physical flow.
- **Leave:** shop-only assumptions. No dispatch, no travel, no on-site safety.

## 6. Cross-vendor findings

1. **Warranty and field execution are sold separately.** Every FSM suite treats entitlement as an input; every warranty platform treats execution as an output. The integration is left to the customer. This is the durable gap AFTERCARE addresses.
2. **"Warranty" usually means entitlement, not adjudication.** Salesforce, ServiceNow, and Dynamics model contracts and entitlements; they do not model a consumer registration, a policy with exclusions, a max-claims counter, or a transfer. ERPNext and Syncron do, but without dispatch.
3. **SLA clocks are rarer than expected.** Only Salesforce (milestones) and ERPNext (SLA doctype) document response/resolution timers in the reviewed sources. Most FSM products show due dates and priority, not a business-calendar clock with pause and breach states.
4. **Offline is a differentiator, not a commodity.** Only Dynamics and MaintainX document offline work in the sources reviewed. A technician in a Bangkok condominium basement or a rural site cannot rely on connectivity.
5. **Skills matching is an enterprise feature.** Salesforce, ServiceNow, and Dynamics document it; Odoo, ERPNext, MaintainX, Syncron, and RepairQ do not. For a mid-market service company, a simple, explainable match ("why this technician") is enough and is missing.
6. **Customer portals are uneven.** ServiceNow documents appointment booking and self-service; Syncron documents registration and service requests; the rest either leave it to a platform (Salesforce Experience Cloud, Dynamics Power Pages) or do not offer it. A clean portal is a low-effort differentiator.
7. **AI is arriving everywhere, but at the edges.** Vendors use AI for summaries, drafting, translation, scheduling suggestions, and analytics. None of the reviewed products lets AI make a warranty, stock, or payment decision, which matches AFTERCARE's guardrail.
8. **Complexity is the incumbents' moat and their weakness.** The capabilities are real, but they arrive as objects, plugins, add-ons, and implementation projects. The mid-market buyer does not want a platform; they want a service business that runs.
9. **Reporting is table stakes; diagnosis is not.** Every mature product reports volume and SLA. Few connect repeat repairs, no-fault-found, and parts consumption to a product model, which is what a manufacturer actually needs to improve quality.

## 7. Positioning

### 7.1 Statement

> AFTERCARE is the after-sales operations system for companies that sell, install, and repair physical products. It connects the serial number to the warranty decision, the case, the technician, the part, and the signed report — in one product that a service manager can learn in a day.

### 7.2 Pillars

| Pillar | What it means in the product | Proof in the demo |
|---|---|---|
| **One record, start to finish** | Product → registration → warranty → case → work order → report is one traceable chain, not an integration | Open a serial and see every event, decision, part, and visit |
| **Warranty you can defend** | Deterministic eligibility with a numbered rule trace, policy snapshot, and immutable decision | A claim shows exactly which rule passed or failed, with dates |
| **Built for the visit** | Dispatch, skills, appointments, parts reservation, offline checklist, photos, signature | A technician completes a job in a basement with no signal |
| **Calm by default** | Few settings, sensible defaults, no admin project; premium visual design, dense but readable | A new org is productive on day one |

### 7.3 What AFTERCARE is not

- Not a CRM, ERP, accounting, or payments product.
- Not a route-optimisation engine with live traffic.
- Not a supplier-recovery or recall-management platform in v1.
- Not an AI-first product. AI is optional and never decides warranty, stock, money, or closure.

### 7.4 Why a buyer chooses AFTERCARE over each alternative

| Buyer situation | Incumbent answer | AFTERCARE answer |
|---|---|---|
| 30–300 technicians, sells products with warranties | Salesforce/ServiceNow/Dynamics plus custom warranty objects, or a separate warranty system | One product with the warranty model included |
| Manufacturer selling through dealers | Syncron for claims, another system for service | One claim-to-visit chain; supplier recovery later |
| Small service company on spreadsheets | Odoo/ERPNext plus WhatsApp | Opinionated workflow, portal, and technician app without an implementation project |
| Repair shop wanting field service | RepairQ (shop) or MaintainX (CMMS) | Warranty-aware field execution for installed products |

## 8. Implications for the requirements

| Finding | Requirement decision |
|---|---|
| Warranty is not native in FSM suites | Make warranty a top-level module with its own policy, registration, claim, and decision objects (PRD M04) |
| SLA clocks are rare | Implement business-calendar SLA with pause, at-risk, breach, and escalation (PRD M07) |
| Offline is rare | Make offline a designed mode with visible cache and queued actions (PRD M11) |
| Skills matching is enterprise-only | Ship an explainable recommendation with score and reasons (PRD M09/M10) |
| Portals are uneven | Ship a customer portal for registration, requests, tracking, appointments, and reports (PRD M05) |
| AI at the edges | Read-only tools, drafting and summarisation only, hard guardrails (PRD M14) |
| Complexity is the moat | Defaults over configuration; one demo journey that works without setup (PRD section 9) |
| Parts cause second visits | Reservation, sourcing, transfer, and shortage handling as a first-class flow (PRD M12) |
| NFF and repeat repairs are invisible | Track repeat-repair linkage, NFF outcome, and product-level failure trends (PRD M13/M16) |

## 9. Risks to this positioning

| Risk | Why it matters | Mitigation |
|---|---|---|
| Incumbents bundle a "good enough" warranty module | Salesforce/ServiceNow can close the gap with configuration | Win on time-to-value and on the determinism/audit story, not on breadth |
| Buyers equate "simple" with "limited" | Premium price with fewer features can look weak | Lead with the end-to-end chain and the rule trace; publish a clear scope |
| Syncron or ERPNext moves into dispatch | The wedge closes from the other side | Keep the technician experience and offline quality ahead of ERP vendors |
| AI expectations outrun the guardrails | Buyers ask for autonomous triage | Offer assistive AI with citations and drafts; be explicit that decisions stay human |
| Mid-market buyers want an implementation partner | Direct sale may not fit | Productise onboarding: import, defaults, demo data, guided first case |

## 10. Sources

All URLs, access dates, and access methods are in [REFERENCES.md](./REFERENCES.md). Numbers in brackets above map to that list.
