# References

Version 1.0 · 30 November 2026 · Owner: NOVA
All sources accessed **30 November 2026**. Numbers match bracketed citations in [COMPETITIVE_ANALYSIS.md](./COMPETITIVE_ANALYSIS.md) and [INDUSTRY_WORKFLOWS.md](./INDUSTRY_WORKFLOWS.md).

## How these sources were read

Two access methods are recorded honestly per entry:

- **Direct** — the page or PDF was fetched and its text was read in full.
- **Search index** — the page content was returned by the web search integration's page index. The publisher renders the page client-side (Salesforce Help, ServiceNow Docs, RepairQ Confluence) or blocks anonymous fetches (Salesforce Developers, some PDFs), so a direct fetch returned a loading shell or an HTTP error. The URL, title, and content are the publisher's; the access method is noted so the claim can be re-checked.

No source was reconstructed from memory, and no citation exists that was not actually returned by a search or fetch on the access date.

## Vendor documentation

| # | Source | URL | Supports | Access |
|---|---|---|---|---|
| 1 | Salesforce Help — *Field Service overview* (Agentforce Field Service and Operations) | https://help.salesforce.com/s/articleView?id=sf.fs_overview.htm&type=5 | Work orders, service appointments, service resources, territories, skills, inventory, maintenance plans, service reports, Agentforce/Einstein [1] | Search index |
| 2 | Salesforce Help — *Field Service Key Concepts and Glossary* | https://help.salesforce.com/s/articleView?id=service.fs_key_concepts.htm&language=en_US&type=5 | Skill and skill level, service resource, operating hours, service objective, service report, work order definition [2] | Search index |
| 3 | Salesforce Help — *Report on Field Service* | https://help.salesforce.com/s/articleView?id=service.fs_create_reports.htm&language=en_US&type=5 | Custom report types; Field Service Analytics App; object milestones [3] | Search index |
| 4 | Salesforce Developers — *Field Service Core Data Model* | https://developer.salesforce.com/docs/service/field-service-dev/guide/fsl-dev-soap-core.html | Assets, cases, accounts, entitlements and service contracts; work order vs. service appointment; work types and skill requirements [4] | Search index (direct fetch returned HTTP 403) |
| 5 | ServiceNow Docs — *Field Service Management* (Brazil release) | https://www.servicenow.com/docs/r/field-service-management/fsm-application-landing-page.html | Work orders, tasks, resources, skills, assets, locations; dispatch; mobile; analytics; Now Assist [5] | Search index |
| 6 | ServiceNow Docs — *Use Field Service Management* | https://www.servicenow.com/docs/r/field-service-management/use-fsm.html | Skills/territory/inventory matching; dispatch; appointments; customer self-service; mobile completion [6] | Search index |
| 7 | ServiceNow Docs — *Set up work orders and tasks* | https://www.servicenow.com/docs/r/field-service-management/work-order-management/setting-up-work-orders-and-tasks.html | Task-driven work orders; required skills and parts; questionnaires; time recording; states [7] | Search index |
| 8 | ServiceNow Docs — *Source parts* | https://www.servicenow.com/docs/r/field-service-management/work-order-management/c_SourceParts.html | Part requirements, stockrooms, transfer orders, role-based sourcing, consumables [8] | Search index |
| 9 | ServiceNow Docs — *Request inventory* | https://www.servicenow.com/docs/r/field-service-management/work-order-management/request-inventory.html | Peer stockroom requests, warehouse transfer orders, approvals [9] | Search index |
| 10 | Microsoft Learn — *Overview of Dynamics 365 Field Service* | https://learn.microsoft.com/en-us/dynamics365/field-service/overview | Work order lifecycle, schedule board/assistant/RSO, mobile offline download, photos/video/signature, inventory and invoicing, Copilot, roles [10] | Direct |
| 11 | Microsoft Learn — *Universal Resource Scheduling for Dynamics 365 Field Service overview* | https://learn.microsoft.com/en-us/dynamics365/field-service/universal-resource-scheduling-for-field-service | Requirements, bookable resources, skills/territories as constraints, manual/semi-automated/automated scheduling [11] | Direct |
| 12 | Microsoft Learn — *Overview of inventory, purchasing, and returns* | https://learn.microsoft.com/en-us/dynamics365/field-service/inventory-purchasing-returns-overview | Warehouses incl. trucks, available/allocated/on-hand, transfers, work order consumption, POs, RMAs, inventory journals, negative stock not enforced by default [12] | Direct |
| 13 | Odoo 20.0 documentation — *Field service* | https://www.odoo.com/documentation/20.0/applications/services/planning/field_service.html | Shifts as interventions, creation from sales/helpdesk, manual "Under warranty" pricing to zero, worksheets, geolocation, customer report and signature, products and default warehouse [13] | Direct |
| 14 | Odoo 19.0 documentation — *Product management* (Field Service) | https://www.odoo.com/documentation/19.0/applications/services/field_service/product_management.html | Product catalog on tasks, default warehouse, stock update when task is done [14] | Search index |
| 15 | ERPNext documentation — *Warranty Claim* | https://docs.frappe.io/erpnext/user/manual/en/warranty-claim | Serial-driven coverage lookup, warranty/AMC statuses, claim statuses Open/Work In Progress/Closed/Cancelled, resolution fields, maintenance visit link [15] | Direct |
| 16 | ERPNext documentation — *Maintenance Visit* | https://docs.frappe.io/erpnext/maintenance-visit | Maintenance types (scheduled/unscheduled/breakdown), completion status, engineer, work done, customer feedback [16] | Direct |
| 17 | ERPNext documentation — *Service Level Agreement* | https://docs.frappe.io/erpnext/user/manual/en/service-level-agreement | Priorities, response/resolution targets, support hours, holiday list, pause-on-status, reset rules [17] | Direct |
| 18 | MaintainX Help Center — *About Work Orders* | https://help.getmaintainx.com/about-work-orders | Work order content, parent/sub work orders, preventive vs. reactive, external work orders, MaintainX Assist capabilities and limits (cannot set status/parts in some flows) [18] | Direct |
| 19 | MaintainX Help Center — *Working Offline* | https://help.getmaintainx.com/offline-mode | Offline cache scope, cache limit, manual/automatic sync, multi-org behaviour, workstation limitations [19] | Direct |
| 20 | MaintainX Help Center — *Order and Restock Parts* | https://help.getmaintainx.com/order-and-restock-parts | Purchase orders from a part, approvals, restocking, multi-location parts [20] | Search index |
| 21 | Syncron — *Warranty Management* | https://www.syncron.com/solutions/warranty-management | End-to-end warranty, supplier recovery, multi-level approval, registration foundation, claim automation, analytics [21] | Direct |
| 22 | Syncron — *Warranty product sheet* (PDF) | https://www.syncron.com/hubfs/Syncron_2025/Document/Syncron-Warranty-Product-Sheet.pdf | Registration and plans, extended warranties, component-level coverage, BOM, policy variation, supplier recovery, recall campaigns, reporting, AI/ML data prep [22] | Search index (PDF text) |
| 23 | RepairQ Knowledge Base — *Create a Repair Ticket* | https://servicecentral.atlassian.net/wiki/spaces/RQKB/pages/1933803723/Create+a+Repair+Ticket | Repair ticket contents, statuses, device and customer records, parts/labour, reporting [23] | Search index (direct fetch returned a JS shell) |
| 24 | RepairQ Knowledge Base — *Performing a Return Repair (Rework) Ticket* | https://servicecentral.atlassian.net/wiki/spaces/RQKB/pages/1933705307/Performing+a+Return+Repair+Rework+Ticket | Rework ticket from original, replacement parts from inventory, defective/damaged disposition [24] | Search index (direct fetch returned a JS shell) |
| 25 | RepairQ Knowledge Base — *Managing Service Programs* | https://servicecentral.atlassian.net/wiki/spaces/RQKB/pages/1936687196/Managing+Service+Programs | Service authorizers/programs, claim tickets, billing agent, scoped forms and notifications [25] | Search index (direct fetch returned a JS shell) |

## Warranty terms and transfer rules

| # | Source | URL | Supports | Access |
|---|---|---|---|---|
| 26 | Siam Daikin Sales — *Warranty Policy* (Thailand) | https://daikin.co.th/en/article/warrantyPolicy | 1 year from installation or 18 months from invoice, whichever comes first; parts-only quality coverage; exclusions (misuse, unauthorised repair, non-standard power, flood/fire, relocation abroad); service hours Mon–Sat 08:00–17:00; 90-day repair guarantee; 15-day cleaning guarantee [26] | Search index |
| 27 | Carrier — *Limited Warranty* (ACHPVS-C-02WAR, PDF) | https://www.shareddocs.com/hvac/docs/1009/Public/06/ACHPVS-C-02WAR.pdf | Subsequent-owner coverage, registration window, original installation location, exclusions incl. faulty installation and unauthorised alteration [27] | Search index (PDF text) |
| 28 | Trane — *HVAC Warranties and Registration* | https://www.trane.com/residential/en/resources/warranty-and-registration | Transfer within 90 days, one-time transfer fee, registration-dependent coverage [28] | Search index |

## No-fault-found and warranty-return evidence

| # | Source | URL | Supports | Access |
|---|---|---|---|---|
| 29 | Wu, S. (2014). *Warranty return policies for products with unknown claim causes and their optimisation.* International Journal of Production Economics 156, 52–61. | https://www.sciencedirect.com/science/article/pii/S0925527314001790 | NFF can exceed 40% of reported service faults in electronics; 38–45% figures from cited studies [29] | Search index (abstract and introduction) |
| 30 | Erkoyuncu, J. A., Khan, S., Hussain, S. M. F., Roy, R. (2016). *A framework to estimate the cost of No-Fault Found events.* International Journal of Production Economics 173, 207–222. | https://www.sciencedirect.com/science/article/pii/S0925527315005381 | NFF cost drivers across supply chain, OEM, and customer; difficulty of quantification [30] | Search index (abstract) |
| 31 | Rail Delivery Group — *Fleet Management Good Practice Guide, Issue 14: No Fault Found Warranty Claims* (PDF) | https://www.raildeliverygroup.com/files/Publications/New-Folder/Section15NoFaultFoundWarrantyClaims.pdf | NFF as a process problem across claimant, maintainer, logistics, and supplier; need for shared data [31] | Search index (PDF text) |
| 32 | Diginomica — *Bedeviled by no fault found? You can blame the data* (2016) | https://diginomica.com/bedeviled-by-no-fault-found-you-can-blame-the-data | Estimates of ~20% of B2B service calls NFF, range one in ten to one in three; data and incentive causes [32] | Search index |
| 33 | Syncron — *Unlock the Power of an Optimized Warranty Management Solution* (eBook, PDF) | https://www.syncron.com/hubfs/Syncron_2026/Pdf/Syncron-eBook-Unlock-Power-Optimized-Warranty-Management-Solution.pdf | Registration, claims, returns, supplier recovery, service plans; self-service registration and service requests; policy variation; BOM; reporting [33] | Search index (PDF text) |

## Notes on use

- Product capabilities change with releases. The matrix reflects the documentation above, not a live trial. Re-check before using this analysis in a sales comparison.
- Pricing is intentionally absent: none of the reviewed official documentation publishes a comparable price for these configurations, and inventing one would be misleading.
- Where a vendor could support a capability through customisation, the matrix marks `—` and the vendor profile says so explicitly. This is a statement about shipped product, not about what a partner could build.
- Thai-language warranty text on the Daikin page was read in the English section where provided and in the Thai terms where the English summary omitted detail. The 1-year/18-month rule, service hours, and exclusions are stated in both.
