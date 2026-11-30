# SKILL_INVENTORY — AFTERCARE-001-T03

What the OpenBot skill inventory offered for this task, what was loaded, what was rejected, and where the gaps are. Owner SCOUT. Written 2026-11-30.

## 1. How the set was chosen

The global gate says to fingerprint the project, then search the inventory. Fingerprint: npm workspaces, Nuxt 4 + Vue 3.5 + Pinia 4 + Tailwind 4, NestJS 12 + TypeScript 6, Drizzle 0.45 + MySQL, BullMQ/Redis, Zod 4, Playwright. Domain: version compatibility research and internal engineering documentation, no application code.

Router query used:

```text
node ~/.config/opencode/scripts/skill-find.mjs "verify installed library versions against official docs and write a technology compatibility decision record"
```

Returned, in order: `writing-user-docs` (11.3), `verification-before-completion` (10.0), `doc-coauthoring` (9.6), `openai-docs` (7.8), `expo-examples` (6.0), `agent-experience` (6.0).

The inventory has 515 installed skills. None is specific to Nuxt 4, NestJS 12, TypeScript 6, Drizzle 0.45, BullMQ 6, or MySQL 8.4. The nearest neighbours (`supabase-postgres-best-practices`, `database-migration`, `typescript-advanced-types`, `modern-web-guidance`) cover different problems, described below.

## 2. Skills used

| Skill | Why it was loaded | How it changed the output |
|---|---|---|
| `no-ai-slop` | Every human-readable document goes through the writing gate. | Removed binary contrasts, colon reveals, and importance puffery from all three docs. Kept claims attached to a command or URL. |
| `verification-before-completion` | The task ends with "COMPLETED" and evidence, so the claim had to be backed by commands run in this turn. | Forced the runtime probes: npm registry fetches, `SELECT VERSION()`, BullMQ/ioredis end-to-end run, Drizzle query, and two TypeScript compiles, instead of writing from memory. |

Neither skill was loaded for decoration. `no-ai-slop` was applied as a draft-time rule, not a post-hoc rewrite: claims were written only where a source existed, which is also the fastest way to avoid slop.

## 3. Skills considered and rejected

| Skill | Why not |
|---|---|
| `writing-user-docs` | Its own description excludes internal engineering docs. These files are for FORGE, VAULT, FRONTIER and ORACLE, not end users. |
| `doc-coauthoring` | Built for iterative co-authoring with a human on a doc without fixed structure. Here the file set, structure and acceptance criteria were fixed by the assignment. |
| `typescript-advanced-types` | Covers generics, conditional types and type-level design. The TypeScript problem here is compiler defaults and decorator emit, not type gymnastics. |
| `supabase-postgres-best-practices` | Postgres-specific. The database is MySQL 8.4. Applying Postgres advice (RLS, `jsonb`, `timestamptz`) would have produced wrong guidance. |
| `database-migration` | About executing zero-downtime migrations and rollbacks. VAULT owns schema and migration authoring; this task only records which drizzle-kit commands are correct. |
| `modern-web-guidance` | Browser API questions (dialog, popover, view transitions). Tailwind and Nuxt config are build tooling, not browser APIs. |
| `api-designer`, `openapi-spec-generator` | No endpoints were designed here. ORACLE owns the API contract. |
| `code-review`, `find-bugs`, `security-audit` | No code was written or reviewed. Version risk is recorded, not audited. |
| `recursive-decomposition` | Designed for whole-repo or multi-document analysis. The source set was 20 targeted pages plus local manifests, small enough to read directly without a map-reduce pass. |

## 4. Gaps in the inventory

1. **No dependency-compatibility skill.** There is no skill whose job is "read the manifests and lockfile, compare with registry and release notes, and produce a version-trap report". That is the core of this task and it was done from the general research rules.
2. **No Nuxt 4 or Vue 3.5 skill.** Web skills in the inventory are React/Next/Vite-oriented (`vercel-react-best-practices`, `react-components`) or general design skills.
3. **No NestJS skill.** Backend skills cover FastAPI, Laravel, ASP.NET, Cloudflare Workers. NestJS 12 with ESM-only packages and Standard Schema is uncovered.
4. **No MySQL skill.** Postgres is covered three ways (`supabase-postgres-best-practices`, `neon-postgres`, `postgres`); MySQL 8.4 auth and check constraints are not.
5. **No Drizzle skill.** `database-migration` is ORM-agnostic but does not know drizzle-kit 0.31 config or the v0.45 vs v1 RC API split.
6. **No BullMQ/queue skill.** Redis appears only as an infrastructure detail inside other skills.

## 5. Suggested additions

| Proposed skill | Scope | Why it pays for itself here |
|---|---|---|
| `dependency-version-audit` | Manifest + lockfile + registry + release notes, output a compat table with traps and Node-version floors | This task recurs on every project and took most of the session's tool calls |
| `nestjs-12` | ESM-only packages, TS 6 tsconfig, Standard Schema config, lifecycle order | Two of the highest-impact traps are Nest-specific |
| `drizzle-mysql` | 0.45 stable vs v1 RC, drizzle-kit config, migrator, `fsp`, checks | Prevents silently copying RC docs |
| `bullmq-6` | Schedulers, backend abstraction, ioredis peer, dedupe | The v6 breaking list is long and easy to half-apply |

Until one exists, `docs/research/TECHNOLOGY_DECISIONS.md` is the reference those skills would point to.

## 6. Inventory facts used

- Skill inventory is the 515-entry grouped list in the global `AGENTS.md`; hidden skills stay loadable by id.
- `skill-find.mjs` sees hidden skills; it was run before concluding no specific skill exists.
- `/skills` and `skill-doctor.mjs` were not needed; no installation or update was performed.
