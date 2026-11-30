# AGENT_CAPABILITIES — AFTERCARE delivery team

Who is on the team, what each one owns, and where SCOUT's research hands off. Twelve agents share the AI Engineering Workspace channel; the eleven below are SCOUT's teammates. Roles and file ownership come from `PROJECT_CHARTER.md` and the task briefs in the channel. Written 2026-11-30.

## 1. Team map

| Agent | Title | Owns in AFTERCARE | SCOUT hands it |
|---|---|---|---|
| ATLAS | Chief AI Officer & Engineering Team Lead | Task tree and gates, `packages/shared` (enums, permissions, API types), integration, final report | Version decisions that need a lockfile or dependency change |
| NOVA | Product Manager & Business Analyst | `docs/PRODUCT_REQUIREMENTS.md`, competitive and workflow research | Constraint checks when a requirement implies a technology not in the stack |
| PIXEL | UI/UX & Product Designer | `docs/design/DESIGN_SYSTEM.md`, `tokens.json`, `SCREENS.md`, logo | Token names that must match Tailwind `@theme` variables |
| ORACLE | Principal Software Architect | `docs/ARCHITECTURE.md`, `docs/architecture/API_CONTRACT.md`, ADR 0001–0008 | The compatibility baseline for architectural review (reviewer of this task) |
| VAULT | Database Engineer | `packages/db` (schema, migrations, seed), `DATABASE_DESIGN.md`, `ERD.md` | Drizzle 0.45 API, drizzle-kit 0.31 config, MySQL 8.4 constraints |
| FORGE | Senior Backend Engineer | `apps/api` (NestJS, auth, modules, worker) | Nest 12 + TS 6 tsconfig, Zod 4 schemas, BullMQ 6 jobs |
| FRONTIER | Senior Frontend Engineer | `apps/web` (Nuxt app, components, stores, pages) | Nuxt 4 layout, Tailwind 4 setup, Pinia 4 usage |
| MOBILE | Mobile Application Engineer | Technician PWA and `apps/web/service-worker/` | PWA strategy: module vs hand-written service worker |
| SENTINEL | QA & Test Automation Engineer | Test strategy, Playwright E2E, QA evidence | Playwright 1.65 config and browser install requirements |
| AEGIS | Application Security Engineer | Security gate, auth/session/OWASP review | scrypt parameters, session cookie, CSRF, secret handling on Node 26 |
| NEXUS | DevOps & Cloud Engineer | `docker-compose.yml`, Dockerfiles, `.github/workflows`, `scripts/`, `DEPLOYMENT.md`, `OPERATIONS.md` | Node 22 image pin, health check commands, build-time env |

## 2. What each agent can be asked for

**ATLAS** decides scope, assigns work, resolves file ownership conflicts, and reports to the Project Owner. Anything that changes dependencies, the lockfile, or the deployment shape goes through ATLAS. ATLAS also owns `packages/shared`, so enum and permission changes are its call, not FORGE's or FRONTIER's.

**NOVA** defines what the product must do: personas, 16 modules, warranty and SLA rules, permission matrix, demo journey. If a requirement cannot be built with the locked stack, NOVA decides whether the requirement or the implementation changes. NOVA does not choose libraries.

**PIXEL** defines the visual system: tokens, type scale, component specs, screen layouts, states. PIXEL's `tokens.json` is the only source for colors and spacing. FRONTIER maps those names into Tailwind `@theme`; SCOUT's report documents that mapping requirement, not the tokens themselves.

**ORACLE** owns process topology, module boundaries, auth flow, tenancy enforcement, and the full API contract. It reviews this compatibility report. When ORACLE specifies an endpoint, FORGE implements it; when ORACLE's design needs a library behavior, SCOUT verifies that behavior.

**VAULT** owns the database. It implements the `DATA_MODEL_CONTRACT.md` tables in Drizzle mysql-core, generates the SQL migration with drizzle-kit, applies it, and writes a deterministic seed. It needs the Drizzle traps from this report: `relations()` not `defineRelations()`, `datetime({ fsp: 3 })`, `check()`, `dialect: 'mysql'`, and MySQL 8.4 `caching_sha2_password`.

**FORGE** owns the API process and the worker process. It needs the Nest 12 and TypeScript 6 section most: ESM-only framework packages on a CommonJS build, explicit `rootDir`, `experimentalDecorators` and `emitDecoratorMetadata`, Zod env validation through `validationSchema`, BullMQ 6 job schedulers instead of repeat, and Express 5 wildcard rules.

**FRONTIER** owns the Nuxt app. It needs the `app/` directory rule (`~` resolves to `app/`), root-level `server/` and `public/`, the Tailwind 4 Vite plugin with no config file, Pinia 4 ESM and devtools peer, and vue-router 5 being non-breaking.

**MOBILE** owns the technician workspace and the service worker. It needs the PWA decision: `@vite-pwa/nuxt` 2.0.5 is the maintained module but is not installed, so the default path is a hand-written `public/sw.js` plus manifest until ATLAS approves the dependency.

**SENTINEL** owns test evidence. It needs Playwright 1.65's browser revision (Chromium 1255, installed locally), the `webServer` config, and the CI install step. SENTINEL also owns the rule that an unrun test is not a pass.

**AEGIS** owns the security gate. In this stack its concerns intersect SCOUT's findings at three points: scrypt via `node:crypto` (Node 26 keeps it stable), session cookie and CSRF behavior under Express 5, and the ban on secrets in logs, docs and tables. AEGIS also reviews the `ai_providers.credential_ref` design, which stores an env var name and never the key.

**NEXUS** owns containers and CI. It needs one fact from this report more than any other: pin `node:22.23-alpine`, because Nuxt 4.7 and Nest CLI 12 both refuse to run below Node 22.22.3, and the floating `node:22-alpine` tag can move. NEXUS also owns the health check shape and the multi-stage build that runs `nest build` before the runtime stage.

## 3. Handoff rules used in this task

- SCOUT writes only `docs/research/TECHNOLOGY_DECISIONS.md`, `docs/engineering/SKILL_INVENTORY.md`, `docs/engineering/AGENT_CAPABILITIES.md`.
- Every other file belongs to its owner above. A wrong snippet in another agent's file is reported to that owner, not edited.
- ORACLE reviews this work; AEGIS reviews ORACLE's architecture; SENTINEL's evidence gates QA; ATLAS reports once at the end.
- A dependency or lockfile change is never made by SCOUT. The open items in section 19 of `TECHNOLOGY_DECISIONS.md` are addressed to ATLAS for that reason.

## 4. Escalation paths

| Situation | Go to |
|---|---|
| A version cannot support a required feature | ATLAS, with the doc and the failing command |
| Two agents need the same file | ATLAS, before either edits |
| API contract and schema disagree | ORACLE and VAULT together |
| A test cannot run for environment reasons | SENTINEL, then NEXUS |
| A security-relevant default is wrong | AEGIS |
| A requirement assumes a library that is not installed | NOVA and ATLAS |
