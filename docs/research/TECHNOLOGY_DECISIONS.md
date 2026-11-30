# TECHNOLOGY_DECISIONS — verified API baseline

Status: verified 2026-11-30. Owner SCOUT, reviewer ORACLE.
Scope: the exact versions installed in this repo and the correct usage for them. Every version claim below is traced to the npm registry, an official documentation page, or a command run on this machine. Nothing here is from memory.

Read this before writing code in `apps/api`, `apps/web`, `packages/db`, or `packages/shared`.

## 1. Method and evidence base

Checked:

- Root `package.json` and the four workspace manifests, then the real version in `node_modules/<pkg>/package.json`.
- npm registry `latest` dist-tag for each package, fetched 2026-11-30.
- Official docs and release notes: Nuxt, Tailwind, NestJS, TypeScript, Drizzle, BullMQ, ioredis, Zod, Playwright, Node.js, Express, Vue.
- Runtime probes on this machine: Node 26.13.0, npm 11.20.0, MySQL 8.4.13, Redis 7.4.12, Docker image `node:22-alpine` = v22.23.5.
- `node_modules` type declarations for API surface (BullMQ 6, Drizzle 0.45, drizzle-kit 0.31).

Two sources could not be read directly: `dev.mysql.com` returns HTTP 403 to this network. MySQL and Redis claims therefore come from queries against the running servers, which is stronger evidence than a doc page, plus the Docker image tags. Everything else is a page that was opened.

## 2. Verified version table

`Declared` is the range in the manifest. `Installed` is what npm actually resolved.

| Package | Declared | Installed | Registry latest | Engines / peer notes |
|---|---|---|---|---|
| node (local) | `>=22` | 26.13.0 | 26.x current | local verification runtime |
| node (container) | Dockerfile (planned) | 22.23.5 (`node:22-alpine`) | 22.x LTS | must stay >= 22.22.3 for Nuxt and Nest CLI |
| npm | — | 11.20.0 | — | lockfile v3 |
| nuxt | `^4.7.0` | 4.7.0 | 4.7.0 | `^22.22.3 \|\| ^24.15.0 \|\| >=26.0.0` |
| vue | `^3.5.46` | 3.5.46 | 3.5.46 | — |
| vue-router | transitive | 5.5.3 | 5.5.3 | v5 is non-breaking vs v4 |
| pinia | `^4.1.0` | 4.1.0 | 4.1.0 | ESM only; peer `vue ^3.5.11`, `@vue/devtools-api ^8.2.1` |
| @pinia/nuxt | `^1.0.3` | 1.0.3 | 1.0.3 | peer `pinia ^4.1.0` |
| @vue/devtools-api | transitive | 8.2.1 | 8.x | required peer of Pinia 4 |
| tailwindcss | `^4.3.5` | 4.3.5 | 4.3.5 | no config file |
| @tailwindcss/vite | `^4.3.5` | 4.3.5 | 4.3.5 | peer `vite ^5.2 \|\| ^6 \|\| ^7 \|\| ^8` |
| vite | transitive | 8.4.0 | 8.4.0 | `^20.19.0 \|\| >=22.12.0` |
| rolldown | transitive | 1.2.19 | 1.3.4 | Nuxt 4.7 peer is `~1.2.1`, so do not bump to 1.3 |
| @nestjs/core, common, platform-express | `^12.6.3` | 12.6.3 | 12.6.3 | `node >= 20`; packages are ESM-only |
| @nestjs/config | `^12.1.1` | 12.1.1 | 12.1.1 | validates with any Standard Schema (Zod) |
| @nestjs/swagger | `^12.1.3` | 12.1.3 | 12.1.3 | — |
| @nestjs/throttler | `^6.8.0` | 6.8.0 | 6.8.0 | separate major from Nest core |
| @nestjs/cli | `^12.0.15` | 12.0.15 | 12.0.15 | `node >= 20.11` |
| @nestjs/schematics | `^12.0.17` | 12.0.17 | 12.0.17 | requires TypeScript 6 peer |
| typescript | `^6.0.3` | 6.0.3 | **7.0.2** | 6.0.3 exists; latest tag moved to 7 |
| @types/node | `^24.10.1` | 24.19.4 | **26.6.11** | mismatch with local Node 26 |
| drizzle-orm | `^0.45.4` | 0.45.4 | 0.45.4 | classic `relations()` API, not v1 RC |
| drizzle-kit | `^0.31.11` | 0.31.11 | 0.31.11 | `dialect: 'mysql'` required |
| mysql2 | `^3.25.0` | 3.25.0 | 3.25.0 | supports `caching_sha2_password` |
| bullmq | `^6.7.10` | 6.7.10 | 6.7.10 | peer `ioredis >=5` (optional, must install) |
| ioredis | `^6.1.0` | 6.1.0 | 6.1.0 | `node >= 20`; RESP3 by default |
| zod | `^4.6.7` | 4.6.7 | 4.6.7 | v4 API |
| @playwright/test | `^1.65.1` | 1.65.1 | 1.65.1 | `node >= 20`; Chromium r1255 present |
| vitest | `^5.1.2` | 5.1.2 | 5.1.2 | `^22.12 \|\| ^24 \|\| >=26` |
| socket.io | `^4.8.3` | 4.8.4 | 4.8.4 | — |
| express | transitive | 5.3.0 | 5.3.0 | Express 5 semantics |
| @aws-sdk/client-s3 | `^3.1180.0` | 3.1180.0 | 3.1180.0 | `node >= 20` |
| MySQL server | image `mysql:8.4` | 8.4.13 | 8.4.x LTS | `caching_sha2_password` |
| Redis server | image `redis:7.4-alpine` | 7.4.12 | 7.4.x | — |

Freshness note: `typescript@latest` is now 7.0.2, the Go rewrite. This repo pins 6.0.3 on purpose, because `@nestjs/schematics` v12 declares TypeScript 6 as its peer. Do not "upgrade to latest TypeScript" in this project.

## 3. Nuxt 4.7

### Confirmed behavior

- Nuxt 4's default `srcDir` is `app/`. `~` and `@` resolve to `app/`, so `~/components` is `app/components`, `~/pages` is `app/pages`.
- `server/`, `public/`, `shared/`, `layers/`, `modules/` and `content/` stay at the repo root, not inside `app/`.
- `dir.app` exists (defaults to `srcDir`) and is where `router.options.ts` and `spa-loading-template.html` are looked up.
- `nuxt.config.ts` still sits at the app root, next to `package.json`.
- Nuxt 4.7 can optionally build with Nitro v3 if `nitro` is a dependency. It is experimental and is not installed here. Leave it out.

Sources: Nuxt upgrade guide ([S1]), directory structure ([S2]).

### Correct config shape for this repo

```ts
// apps/web/nuxt.config.ts
import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-11-30',
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'], // app/assets/css/main.css
  vite: { plugins: [tailwindcss()] },
  modules: ['@pinia/nuxt'],
  typescript: { strict: true, typeCheck: false },
  runtimeConfig: {
    apiBase: process.env.NUXT_API_BASE ?? 'http://localhost:3001',
  },
  nitro: {
    devProxy: { '/api': { target: 'http://localhost:3001/api', changeOrigin: true } },
  },
})
```

Do not set `future.compatibilityVersion: 5`. It opts into Nuxt 5 behavior (Vite Environment API, case-sensitive routing, client payload extraction) and is not part of this build.

### PWA approach

The Nuxt module directory entry for PWA is `@vite-pwa/nuxt` ([S3]). Current release is 2.0.5, published 2026-11-28, with peers `magicast ^0.5.0`, `rolldown ^1.0.0-0`, `@vite-pwa/assets-generator`. The older `@nuxtjs/pwa` (3.3.5) is the Nuxt 2 era module and is not a fit.

`@vite-pwa/nuxt` is **not installed**, and adding it means a dependency and lockfile change. Two workable paths:

1. Ask ATLAS to approve adding `@vite-pwa/nuxt@2.0.5` plus `@vite-pwa/assets-generator`. Gives Workbox precache, manifest generation, update prompts.
2. No new dependency: hand-written service worker in `public/sw.js` plus `public/manifest.webmanifest`, registered from a client plugin. Enough for the technician workspace (offline shell, queue replay), with cache versioning done by hand. MOBILE owns `service-worker/` per the charter.

Recommendation: path 2 for the first build. Path 1 only if offline asset precaching becomes a hard requirement.

## 4. Vue 3.5.46 and Pinia 4.1.0

Vue 3.5 gives stable reactive props destructure, `useTemplateRef()`, `onWatcherCleanup()`, and `useId()` ([S4]). Nothing in this build needs a 3.4 workaround.

Pinia 4 changes ([S5]):

- ESM only: the package publishes no CommonJS entry. Node 22.12+ can still load it through `require(esm)` (verified: `require('pinia')` returns `defineStore` on Node 26), but tooling that hard-codes a CJS entry (old Jest transforms, CJS-only bundler configs) will break.
- `@vue/devtools-api` v8 must be installed alongside Pinia. It is present as a resolved peer (8.2.1), but it is not in `apps/web/package.json`. Add it explicitly if the package manager stops auto-installing peers.
- New diagnostics via Nostics, better error messages for store misuse.
- `storeToRefs` skips nullish values instead of throwing.

```ts
// app/stores/session.ts
export const useSessionStore = defineStore('session', () => {
  const user = ref<User | null>(null)
  const ready = ref(false)
  async function load() {
    const { data } = await $fetch<{ data: User }>('/api/v1/auth/me', { credentials: 'include' })
    user.value = data
    ready.value = true
  }
  const isAuthed = computed(() => user.value !== null)
  return { user, ready, isAuthed, load }
})
```

`@pinia/nuxt` 1.0.3 is the Nuxt module for this major. It auto-imports `defineStore`; `stores/` is resolved per layer.

vue-router 5.5.3 ships with Nuxt 4.7. Vue Router 5 merges `unplugin-vue-router` into core and the release notes say there are no breaking changes ([S6]). Keep using `useRoute`, `navigateTo`, `definePageMeta`.

## 5. Tailwind CSS 4.3.5 with @tailwindcss/vite

Tailwind 4 is CSS-first: no `tailwind.config.js` is generated or required, content detection is automatic, and configuration lives in CSS with `@theme` ([S7], [S8]).

Correct setup for Nuxt, from the official guide ([S9]):

```ts
// nuxt.config.ts
import tailwindcss from '@tailwindcss/vite'
export default defineNuxtConfig({
  css: ['~/assets/css/main.css'],
  vite: { plugins: [tailwindcss()] },
})
```

```css
/* app/assets/css/main.css */
@import "tailwindcss";

@theme {
  --color-ink-900: oklch(0.22 0.02 250);
  --color-accent-500: oklch(0.72 0.14 65);
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
}
```

Traps:

- A `tailwind.config.js` with `theme.extend` silently does nothing in v4 unless explicitly loaded with `@config`. Do not create one.
- There is no `postcss.config.js` step for Tailwind 4 with the Vite plugin. Do not add one.
- PIXEL's `tokens.json` maps to `@theme` variables, not to a JS config. Keep token names identical to the CSS variable names in `docs/design/tokens.json`.
- No `content` array. If a class is built by string concatenation, safelist it with `@source inline(...)`; otherwise it will not be generated.

## 6. NestJS 12.6.3 with TypeScript 6.0.3

### The two facts that break builds

1. **Nest 12 packages are ESM-only.** A CommonJS app still works because Node supports `require(esm)`, but only from Node 20.19+, 22.12+, or 24+. The 21.x line never got it. ([S10])
2. **TypeScript 6 requires an explicit `rootDir`.** Without it, `tsc` fails with `TS5011` instead of inferring the common source directory. Verified locally:

```text
error TS5011: The common source directory of 'tsconfig.json' is './src'.
The 'rootDir' setting must be explicitly set to this or another path to adjust your output's file layout.
```

Other TypeScript 6 defaults that changed ([S11]): `strict` is now true, `module` defaults to `esnext`, `target` floats to the current ES year (es2025), `noUncheckedSideEffectImports` is true, and the `types` array should be set explicitly (`["node"]`) or type resolution changes.

`baseUrl` is deprecated in TypeScript 6 and stops working in 7. Verified locally:

```text
error TS5101: Option 'baseUrl' is deprecated and will stop functioning in TypeScript 7.0.
Specify compilerOption '"ignoreDeprecations": "6.0"' to silence this error.
```

Do not build new path aliases on `baseUrl`. Use the workspace package names (`@aftercare/shared`, `@aftercare/db`) and package `exports` instead. If an existing config needs it, add `"ignoreDeprecations": "6.0"` with a removal date.

### Required `apps/api/tsconfig.json`

The installed `@nestjs/schematics@12.0.17` application template sets these, and this is what `nest build` expects:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "target": "ES2023",
    "types": ["node"],
    "rootDir": "./src",
    "outDir": "./dist",
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "strictPropertyInitialization": false,
    "removeComments": true,
    "incremental": true
  },
  "include": ["src/**/*.ts"]
}
```

Verified failure mode when the decorator flags are missing: TypeScript 6 compiles the decorators as stage-3 ECMAScript decorators, exits 0, and emits **no** `design:paramtypes` metadata. Nest then cannot resolve constructor dependencies at runtime. The probe output with the flags contains `__metadata("design:paramtypes", [Repo])`; without them it emits `__esDecorate` and no metadata.

So: omit `experimentalDecorators` and `emitDecoratorMetadata` and you get a green build that fails on boot with `Nest can't resolve dependencies`.

`strictPropertyInitialization: false` is needed for DTO classes with decorator-validated fields.

### Build and run

```json
{ "build": "nest build", "start": "node dist/main.js", "start:dev": "nest start --watch" }
```

`nest build` reads `nest-cli.json` (`sourceRoot: "src"`, `deleteOutDir: true`). Keep CommonJS output. Switching `apps/api` to `"type": "module"` is optional under Nest 12 and adds work in the worker entry and Vitest config; do it only if someone needs top-level await.

Verified on this machine: `require('@nestjs/core')` from a CommonJS script succeeds on Node 26.13.0, and `nest --version` reports 12.0.15.

### Config validation with Zod

Nest 12 replaces Joi-specific validation with Standard Schema; `validationSchema` accepts a Zod object ([S10]):

```ts
import { z } from 'zod'

ConfigModule.forRoot({
  isGlobal: true,
  validationSchema: z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().default(3001),
    DATABASE_URL: z.url(),
    REDIS_URL: z.url(),
    SESSION_SECRET: z.string().min(32),
  }),
})
```

Note `z.url()`, not `z.string().url()`, in Zod 4.

If Joi is ever used, it must be v18+ and library options move under `validationOptions.libraryOptions`.

### Other Nest 12 behavior changes ([S10])

- Lifecycle hooks now run by component hierarchy level, so `onModuleInit` order between related providers can change. Do not depend on cross-provider init order; use explicit bootstrapping in `main.ts` or `OnApplicationBootstrap` with an ordering flag.
- `@Optional()` is no longer inherited by a subclass that declares its own constructor. Redeclare the marker.
- `class-validator`/`class-transformer` DTOs and `ValidationPipe` still work. `StandardSchemaValidationPipe` is the alternative when a schema library drives validation.
- New projects generated by the CLI default to oxlint and, for ESM, Vitest. This repo already uses Vitest.

## 7. Drizzle ORM 0.45.4, drizzle-kit 0.31.11, mysql2 3.25.0

The docs site now advertises Drizzle v1.0 RC in its install snippets (`npm i drizzle-orm@rc`). This repo runs 0.45.4 stable, which uses the classic relational API. Copying current docs snippets can therefore import APIs that do not exist here.

Verified in the installed package:

- `drizzle-orm/mysql2` exports `drizzle`, `migrator`.
- `drizzle-orm` exports `relations()` (classic). `defineRelations` is **not** present in 0.45.4.
- `mysql-core` has `datetime({ fsp: 3 })`, `decimal`, `check()`, `uniqueIndex()`, `index()`.

Correct connection:

```ts
// packages/db/src/client.ts
import mysql from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import * as schema from './schema/index.js'

export const pool = mysql.createPool({
  uri: process.env.DATABASE_URL,
  connectionLimit: 10,
  timezone: 'Z',
  dateStrings: false,
})

export const db = drizzle({ client: pool, schema, mode: 'default' })
```

`timezone: 'Z'` keeps `datetime` round-trips in UTC, which matches the contract's `datetime(3)` UTC rule.

Column shapes:

```ts
import { datetime, decimal, int, mysqlTable, varchar, check } from 'drizzle-orm/mysql-core'
import { sql } from 'drizzle-orm'

export const inventoryBalances = mysqlTable('inventory_balances', {
  id: varchar('id', { length: 36 }).primaryKey(),
  organizationId: varchar('organization_id', { length: 36 }).notNull(),
  quantityOnHand: int('quantity_on_hand').notNull(),
  quantityReserved: int('quantity_reserved').notNull(),
  updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
}, (t) => [
  check('inventory_balances_qty_positive', sql`${t.quantityOnHand} >= 0`),
])
```

The third parameter of `mysqlTable` returns an array of builders. That is the current API in 0.45.4; returning an object is deprecated. The two snippets above typecheck against the installed package.

`drizzle.config.ts`:

```ts
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'mysql',
  schema: './src/schema/**/*.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL! },
  verbose: true,
  strict: true,
})
```

Commands: `drizzle-kit generate` writes SQL plus snapshots, then apply with `migrator(db)` from `drizzle-orm/mysql2/migrator` inside `src/migrate.ts`. Do not use `drizzle-kit push` against shared data.

Probe result: `drizzle 0.45.4` + `mysql2 3.25.0` against the running MySQL returned `[{"ok":1,"v":"8.4.13"}]`.

Relations: use

```ts
export const casesRelations = relations(serviceCases, ({ one, many }) => ({
  customer: one(users, { fields: [serviceCases.customerUserId], references: [users.id] }),
  comments: many(caseComments),
}))
```

and pass the schema object to `drizzle()`. If someone reads the v1 RC docs and writes `defineRelations(schema, ...)`, it will not compile here.

## 8. MySQL 8.4.13

Verified against the running container, not a doc page (`dev.mysql.com` blocked this network):

```text
@@version        8.4.13
@@version_comment MySQL Community Server - GPL
sql_mode          ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION
authentication_policy  *,,
mysql_native_password  DISABLED
default user plugin    caching_sha2_password
```

Consequences:

- New users must use `caching_sha2_password` or `sha256_password`. `CREATE USER ... IDENTIFIED WITH mysql_native_password` fails. mysql2 3.25 handles `caching_sha2_password`; the probe above proves it.
- `@@default_authentication_plugin` is gone; querying it returns `ERROR 1193 (HY000): Unknown system variable`. Use `authentication_policy`.
- Strict mode and `ONLY_FULL_GROUP_BY` are on. Every non-aggregated selected column must be grouped.
- `CHECK` constraints are enforced (8.0.16+), so the ledger and non-negative stock rules can live in the schema as well as the service.
- Charset `utf8mb4` / collation `utf8mb4_0900_ai_ci`, matching the compose command.
- `datetime(3)` and `decimal(14,2)` are native; `JSON` is native and validated on insert.

## 9. BullMQ 6.7.10

Breaking changes in v6 that matter here ([S12]):

- High-level classes no longer expose Redis internals. `Queue#client`, `Queue#redisVersion`, `Queue#databaseType`, `Worker#blockingClient`, `FlowProducer#client` are removed. Raw access is through the backend: `queue.backend` (a `RedisQueueBackend`).
- The optional `Connection` constructor argument is replaced by an optional `BackendFactory`. Passing `{ connection: { host, port } }` still works and is the documented form ([S13]).
- Legacy repeatable jobs are gone: no `repeat` option, no `Queue#getRepeatableJobs`, no `removeRepeatable`. Use Job Schedulers: `queue.upsertJobScheduler(id, { every } | { pattern, tz })` ([S14]).
- `ioredis` is an optional peer, not a dependency. It must be in the app's own dependencies. It is (`6.1.0`).
- `Worker#resume()` is async and must be awaited.
- Job `debounce` and `Job#debounceId` are removed; use deduplication (`deduplication: { id }`) and the `deduplicated` event.
- `Job#discard()` is removed; throw `UnrecoverableError`.
- The `paused` job state is removed from counts; paused-queue jobs count as `waiting`.
- `RepeatOptions` no longer takes `currentDate`, `utc`, or `nthDayOfWeek`. Use `tz: 'UTC'`.
- `Scripts`, `createScripts`, `JobJsonRaw`, `RedisJobOptions` exports were removed from the public surface.

Working pattern for `apps/api/src/worker.ts`:

```ts
import { Worker, Queue } from 'bullmq'

const connection = { host: process.env.REDIS_HOST, port: Number(process.env.REDIS_PORT ?? 6379) }

export const outboxQueue = new Queue('outbox', { connection })

new Worker('outbox', async (job) => {
  // idempotent handler keyed by job.id
}, { connection, concurrency: 5 })
```

Each class creates its own connection; `Worker` and `QueueEvents` duplicate internally, so do not pass a single shared ioredis instance unless you know it supports `duplicate()`.

End-to-end probe on this machine: BullMQ 6.7.10 + ioredis 6.1.0 (RESP3 default) + Redis 7.4.12 accepted `queue.add`, processed the job, and returned the result. The RESP3 default is therefore not a blocker for the plain queue/worker path.

## 10. ioredis 6.1.0

Breaking change ([S15]): Node 20+ required, and **RESP3 is the default protocol**. Set `protocol: 2` only if a client library misreads replies.

Other notes:

- `maxRetriesPerRequest` must be `null` for blocking consumers; BullMQ overrides it and warns.
- Cluster, Sentinel, and sharded pub/sub are present; 6.1 adds maintenance handoff for Redis Enterprise/Cloud, not needed locally.
- Use one shared client for cache and health checks, separate connections for pub/sub.

The health check in `apps/api` should ping through its own ioredis client, not through BullMQ, because the queue no longer exposes `client`.

## 11. Zod 4.6.7

Changes from v3 that will bite while writing DTOs and env schemas ([S16]):

- Error customization is one `error` param. `message` still works but is deprecated; `invalid_type_error`, `required_error`, and `errorMap` are gone.
- String formats moved to the top level: `z.email()`, `z.uuid()`, `z.url()`, `z.iso.datetime()`. Method forms still run but are deprecated.
- `z.uuid()` is strict RFC 9562/4122. Use `z.guid()` for a loose 8-4-4-4-12 pattern.
- `.default()` takes the output type and short-circuits. Old input-typed behavior is `.prefault()`.
- Defaults inside optional fields now apply: `z.object({ a: z.string().default('x').optional() }).parse({})` returns `{ a: 'x' }`. Verified on 4.6.7.
- `z.any()` and `z.unknown()` keys are required. Since 4.4 they also fail at parse time when absent: `z.object({ a: z.any() }).parse({})` throws. Verified on 4.6.7. Add `.optional()` where a key may be missing.
- `z.record()` requires both key and value schemas. Use `z.partialRecord()` for optional enum keys.
- `.merge()` is deprecated; use `.extend()` or object spread of `.shape`.
- `.errors` is removed (use `.issues`), `.format()` and `.flatten()` are deprecated (use `z.treeifyError()`), `ctx.path` is gone inside `superRefine`.
- `z.number().int()` accepts only safe integers; `z.int()` is the dedicated integer schema.
- `z.nativeEnum()` is deprecated; `z.enum(TSEnum)` works.

API error mapping, matching the charter envelope:

```ts
const parsed = dto.safeParse(body)
if (!parsed.success) {
  throw new BadRequestException({
    code: 'VALIDATION_FAILED',
    message: 'Request validation failed',
    details: parsed.error.issues.map((i) => ({ path: i.path.join('.'), code: i.code, message: i.message })),
  })
}
```

## 12. Playwright 1.65.1

- Requires Node 20+.
- Chromium revision 1255 is installed in the local browser cache and matches `playwright-core` 1.65.1.
- 1.65 highlights ([S17]): test runner can run under Bun (`--bun`, irrelevant here), a `failures` reporter, `onlyFailures` for HTML/JSON/JUnit reporters, an `-exclusive-` test lock, and a description-only annotation form for `test.skip()` / `fixme()` / `fail()` / `slow()`. The conditional form `test.skip(condition, description)` still exists in the 1.65.1 typings.
- Config to use for this repo:

```ts
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: [['html', { onlyFailures: true }], ['list']],
  use: { baseURL: 'http://localhost:3000', trace: 'on-first-retry' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev:web',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
```

CI must run `npx playwright install --with-deps chromium`; the local cache does not travel with the repo.

## 13. Node 26 local vs Node 22 containers

Local: 26.13.0. Container: `node:22-alpine` resolves to 22.23.5 today. The charter allows Node 22+, but three floors matter:

| Tool | Minimum | Container 22.23.5 |
|---|---|---|
| Nuxt 4.7 | 22.22.3 | OK |
| Nest CLI / schematics | 22.22.3 | OK |
| Nest runtime (require(esm)) | 22.12 | OK |
| Vitest 5 | 22.12 | OK |
| Vite 8 | 22.12 | OK |
| ioredis 6 | 20 | OK |

Pin the container to `node:22.23-alpine` (or a digest), not floating `node:22-alpine`. If the base image rolls back below 22.22.3, Nuxt refuses to run.

Node 26 removals that matter ([S18]):

- `--experimental-transform-types` is removed. You cannot run Nest source with decorators through Node's built-in type stripping. Use `nest build`/`tsx`, which is what the scripts already do.
- `http.Server.prototype.writeHeader()` removed. Nothing in this stack calls it; only relevant if a custom adapter does.
- Legacy `_stream_*` modules removed.
- `module.register()` is runtime-deprecated (loader hooks).
- `Temporal` is global by default in Node 26. **Do not use it in application or shared code**, because the Node 22 containers do not have it. Store UTC and format with `Intl.DateTimeFormat` and the organization timezone; use Temporal only behind a runtime feature check.

Type surface: `@types/node` 24.19.4 does not describe Node 26 APIs. It will not fail today, but new Node 26 globals and signatures are missing. Recommend bumping all four workspaces to `@types/node ^26.6.11` in one change, by whoever owns the lockfile (ATLAS/NEXUS), and not as a drive-by edit.

## 14. Express 5.3.0 (arrives through @nestjs/platform-express)

Not in the charter, but it changes routing ([S19]):

- Wildcards need a name: `/*splat`, or `/{*splat}` to include `/`. A bare `*` is invalid syntax.
- Optional segments use braces: `/:file{.:ext}` replaces `/:file.:ext?`.
- Regex in path strings is not supported; register an array of paths instead.
- `app.del()` is gone; use `app.delete()`.
- `req.param()` is gone; read `req.params`, `req.query`, `req.body`.

Static paths from `API_CONTRACT.md` are unaffected. Only catch-all routes and file downloads need care.

## 15. Breaking-change traps, ranked

| # | Trap | Symptom | Fix | Owner |
|---|---|---|---|---|
| 1 | Nest decorator flags missing under TS 6 | build passes, boot fails with unresolved dependencies | set `experimentalDecorators`, `emitDecoratorMetadata` | FORGE |
| 2 | TS 6 without `rootDir` | `TS5011` at build | `"rootDir": "./src"` | FORGE, VAULT |
| 3 | Drizzle v1 RC docs copied into 0.45 | `defineRelations is not exported` | use `relations()` | VAULT |
| 4 | BullMQ 5 `repeat` option | silently no scheduled jobs / type error | `upsertJobScheduler` | FORGE |
| 5 | BullMQ without explicit ioredis | runtime `Cannot find module 'ioredis'` | keep `ioredis` in api deps | FORGE |
| 6 | MySQL native password attempt | `Plugin 'mysql_native_password' is not loaded` | `caching_sha2_password` | VAULT |
| 7 | Pages placed at `apps/web/pages` | routes 404, no error | move under `app/pages` | FRONTIER |
| 8 | `tailwind.config.js` created | theme changes do nothing | `@theme` in CSS | FRONTIER |
| 9 | Zod `z.any()` key treated as optional | 400 on payloads that omit the key | `.optional()` | FORGE |
| 10 | `z.string().email()` with TS strict deprecation lint | lint noise | `z.email()` | FORGE |
| 11 | `Temporal` used in shared code | works locally, crashes on Node 22 | `Intl.DateTimeFormat` + org timezone | FORGE, FRONTIER |
| 12 | `@types/node` 24 with Node 26 | missing types, odd `any` | bump to 26.x in one PR | ATLAS |
| 13 | Bare `*` route in Express 5 | throws at startup | `/*splat` | FORGE |
| 14 | `queue.client` or `Worker#blockingClient` | undefined | `queue.backend` | FORGE |
| 15 | Node 22 image below 22.22.3 | Nuxt refuses to start | pin `node:22.23-alpine` | NEXUS |
| 16 | `baseUrl` path aliases under TS 6 | `TS5101` at build | use package exports, or `ignoreDeprecations: "6.0"` | FORGE, FRONTIER |

## 16. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| TypeScript 7 becomes `latest` and someone upgrades | high | Nest schematics peer conflict, build churn | pin `6.0.3` exactly in all workspaces; add a note in the PR template |
| `@types/node` drift hides Node 26 incompatibilities | medium | runtime bug on containers | bump to 26.x, keep `engines` at `>=22` |
| PWA module added late | medium | offline technician flow slips | build the hand-written SW now; upgrade later if needed |
| BullMQ 6 backend abstraction invites custom backends | low | unnecessary complexity | stay on Redis backend; no factory injection |
| MySQL auth plugin drift on a fresh volume | low | seed fails to connect | init script creates user with `caching_sha2_password` |
| Express 5 wildcard rules break attachment download | medium | 500 on download route | explicit `/:id/download` route, no wildcards |
| Nuxt/Tailwind token mismatch | medium | design drift | PIXEL's tokens.json is the only source; map to `@theme` 1:1 |
| Drizzle migration applied with `push` | low | data loss | only `generate` + `migrate.ts`; `push` banned in docs |

## 17. Sources

All accessed 2026-11-30.

- [S1] Nuxt upgrade guide, https://nuxt.com/docs/4.x/getting-started/upgrade
- [S2] Nuxt directory structure, https://nuxt.com/docs/4.x/guide/directory-structure and https://nuxt.com/docs/4.x/guide/directory-structure/app
- [S3] Nuxt modules PWA entry, https://nuxt.com/modules/pwa ; Vite PWA Nuxt page, https://vite-pwa-org.netlify.app/frameworks/nuxt
- [S4] Announcing Vue 3.5, https://blog.vuejs.org/posts/vue-3-5
- [S5] Pinia v4.0.0 release, https://api.github.com/repos/vuejs/pinia/releases/tags/v4.0.0
- [S6] Vue Router v5.0.0 release, https://api.github.com/repos/vuejs/router/releases/tags/v5.0.0
- [S7] Tailwind CSS v4 announcement, https://tailwindcss.com/blog/tailwindcss-v4
- [S8] Tailwind theme variables, https://tailwindcss.com/docs/theme
- [S9] Install Tailwind with Nuxt, https://tailwindcss.com/docs/installation/framework-guides/nuxt
- [S10] NestJS migration guide v11 to v12, https://docs.nestjs.com/migration-guide
- [S11] Announcing TypeScript 6.0, https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/
- [S12] BullMQ v6.0.0 release notes, https://api.github.com/repos/taskforcesh/bullmq/releases/tags/v6.0.0
- [S13] BullMQ connections, https://docs.bullmq.io/guide/connections
- [S14] BullMQ job schedulers, https://docs.bullmq.io/guide/job-schedulers
- [S15] ioredis v6.0.0 release notes, https://api.github.com/repos/redis/ioredis/releases/tags/v6.0.0
- [S16] Zod v4 migration guide, https://zod.dev/v4/changelog
- [S17] Playwright release notes, https://playwright.dev/docs/release-notes
- [S18] Node.js 26.0.0 release, https://nodejs.org/en/blog/release/v26.0.0
- [S19] Express 5 migration guide, https://expressjs.com/en/guide/migrating-5.html
- [S20] npm registry metadata, `https://registry.npmjs.org/<package>` for every package in the table
- [S21] Drizzle MySQL and generate docs, https://orm.drizzle.team/docs/get-started-mysql and https://orm.drizzle.team/docs/drizzle-kit-generate
- [S22] Nuxt v4.7.0 release, https://api.github.com/repos/nuxt/nuxt/releases/tags/v4.7.0

## 18. Commands used as evidence

```text
node -v                                   v26.13.0
npm -v                                    11.20.0
docker run --rm node:22-alpine node -p    v22.23.5
docker exec aftercare-mysql-1 mysql ...   VERSION() 8.4.13
docker exec aftercare-redis-1 ...         Redis 7.4.12
node -e "…bullmq+ ioredis probe…"         processed probe 1 / result ok
drizzle + mysql2 probe                    [{"ok":1,"v":"8.4.13"}]
tsc 6.0.3, no rootDir                     error TS5011
tsc 6.0.3, no decorator flags             exit 0, no design:paramtypes
tsc 6.0.3, decorator flags                design:paramtypes emitted
```

## 19. Open items for ATLAS

1. `@types/node` bumped to `^26.6.11` across workspaces (lockfile change, owner decision).
2. PWA: approve `@vite-pwa/nuxt@2.0.5` or accept the hand-written service worker.
3. Pin NEXUS's base image to `node:22.23-alpine` rather than `node:22-alpine`.
4. Decide whether `apps/api` stays CommonJS (recommended) or migrates to ESM.
