# Modern Admin

Universal, modern, performant admin panel framework — inspired by
[AdminJS](https://adminjs.co/) and built on a contemporary stack with a focus on
DX, customization, persistent system stores, and production-grade caching.

> Modern Admin is an independent project, not affiliated with or endorsed by
> AdminJS / SoftwareBrothers.

## Why

AdminJS pioneered an elegant adapter/decorator model for auto-generating CRUD
admin panels from ORM schemas. Modern Admin keeps that model but addresses its
weaknesses:

- Outdated UI library and styling story → **shadcn/ui + Tailwind 4**
- Weak component customization, slow runtime bundling → **Vite + dynamic
  imports, no runtime bundler**
- No built-in caching → **Redis on the backend (`@modern-admin/cache-redis`),
  in-process `MemoryCacheProvider` in core, TanStack Query on the frontend;
  per-resource TTL config, split `list`/`record` tag invalidation, in-flight
  request deduplication**
- No GraphQL → **REST + GraphQL (queries, mutations, DataLoader, uploads)
  in parallel over the same decorated resources**
- Limited auth → **Better Auth (OAuth, passkeys, 2FA, magic links, API keys)**
- No realtime → **NestJS WebSocket gateway with Redis pub/sub**
- No persistent ops surface → **system-prisma / system-drizzle packages with
  pre-built models for action logs, history, webhooks, AI tasks, config, cache**
- No background work → **`@modern-admin/queue` (BullMQ + cron + distributed locks)**

## Dashboard analytics

Enable `analytics: { rollups: true }` on a resource to reuse completed hours
and days. The [rollup guide](docs/analytics-rollups.md) covers persistence,
precomputation, tenant isolation and external writes.

## AI assistant

Ask for a date range form, a chart of daily orders and a downloadable
Markdown report in one conversation. The built-in chat renders A2UI cards
and keeps reports in history. Markdown files share a 10 MiB limit per reply.

For a styled document, ask for an HTML report or a 16:9 presentation and
specify the desired sections, data and theme. Open its preview from chat,
download the standalone HTML, or print to PDF from the viewer. Slide navigation
works in the downloaded file offline. Use **Edit** on the document card to
request a revision in the same conversation. Each revision is saved in history.

Charts in chat leave the shared dashboard unchanged. For dashboard edits,
compare the proposed layout with the current one and apply or discard the
draft. Undo is available until the next dashboard save.

See the [assistant guide](https://docs.modernadminpro.com/en/docs/ai-assistant)
for setup and [client integration](https://docs.modernadminpro.com/en/docs/ai-assistant-architecture)
for queued jobs, form submissions and dashboard review.

## Stack

| Layer        | Choice                                            |
| ------------ | ------------------------------------------------- |
| Runtime / pm | [Bun](https://bun.com)                            |
| Frontend     | Vite 8 + React 19 + TanStack Router 1.x           |
| UI           | shadcn/ui, Tailwind CSS 4 (CSS-first), Recharts 3 |
| Backend      | NestJS 12+ (REST + GraphQL + WebSocket + OpenAPI) |
| ORMs         | Prisma 8, Drizzle 0.45+                           |
| Auth         | Better Auth 1.7+ (cookies + API keys)             |
| Cache        | Redis (backend) + TanStack Query 5 (frontend)     |
| Queue        | BullMQ + `@nestjs/bullmq` (jobs, cron, webhooks)  |
| Validation   | Zod 4 end-to-end                                  |
| Language     | TypeScript 7 (strict)                             |

> Dependency policy: this project always pins to the latest stable release of
> each library. Code is adapted for breaking changes, not held back.

## Repository layout

```
modern-admin/
├── apps/
│   ├── _shared/                   — shared admin config for the reference apps
│   ├── api-prisma/                — NestJS reference app (Postgres + Prisma 8)
│   ├── web/                       — Vite + React 19 reference SPA
│   └── e2e/                       — Playwright e2e tests
├── packages/
│   ├── core/                      — adapters, decorators, actions, ports, system subsystems
│   ├── nest/                      — REST controllers + OpenAPI + WS bootstrap
│   ├── graphql/                   — schema builder (queries + mutations + DataLoader + uploads)
│   ├── realtime/                  — WebSocket gateway, Redis pub/sub
│   ├── queue/                     — BullMQ module + cron decorator + distributed locks
│   ├── react/                     — components, hooks, AdminClient, dashboard
│   ├── ui/                        — 40+ i18n-unaware shadcn primitives + charts + themes
│   ├── web/                       — pre-built React SPA (mountable or standalone)
│   ├── i18n/                      — 9 locales (~480 keys each)
│   ├── adapter-prisma/            — Prisma ORM adapter
│   ├── adapter-drizzle/           — Drizzle 0.45 adapter
│   ├── auth-better-auth/          — Better Auth integration
│   ├── cache-redis/               — Redis cache + pub/sub invalidation
│   ├── system-prisma/             — persistent system stores (logs/history/webhooks/AI/config/cache)
│   ├── system-drizzle/            — same for Drizzle
│   ├── feature-upload/            — Local + S3 file uploads, busboy, multipart
│   ├── feature-history/           — revision history + field diff
│   ├── feature-m2m/               — many-to-many junction tables
│   ├── feature-password/          — argon2/bcrypt password hashing
│   ├── feature-json-by-key/       — declarative JSON sub-properties
│   ├── license/                   — license-gate (jose, Ed25519/JWS) for Pro packages
│   ├── telemetry/                 — anonymous usage telemetry
│   ├── create/                    — scaffold, schema-generation, and custom-UI CLI
│   └── tsconfig/                  — shared TS presets
├── .changeset/                    — Changesets workflow
├── .github/workflows/             — CI, release preparation, protected npm publish
├── scripts/                       — dev.sh orchestrator, release.ts
├── CONTRIBUTING.md                — contribution and branch workflow
├── RELEASING.md                   — full release procedure
├── docker-compose.yml             — Postgres + Redis for development
└── package.json                   — bun workspaces root
```

## Architecture in one diagram

```
                        ┌─────────────────────────────────┐
                        │            Frontend             │
                        │  Vite + React 19 + shadcn/ui    │
                        │  TanStack Query + Recharts      │
                        └──────────────┬──────────────────┘
                                       │ HTTP / GraphQL / WS
                        ┌──────────────▼──────────────────┐
                        │      @modern-admin/nest         │
                        │  REST · GraphQL · WS · OpenAPI  │
                        │  Auth Guard · Cache · Queue     │
                        └──────────────┬──────────────────┘
                                       │
                        ┌──────────────▼──────────────────┐
                        │      @modern-admin/core         │
                        │  ModernAdmin · ResourcesFactory │
                        │  Decorators · Actions · Filter  │
                        │  Ports · Subsystems · Dashboard │
                        └────┬─────────┬──────────┬───────┘
                             │         │          │
        ┌────────────────────▼─┐ ┌─────▼──────┐ ┌─▼──────────────┐
        │ adapter-{prisma,     │ │ system-    │ │ feature-*      │
        │  drizzle}            │ │  {prisma,  │ │ (upload,       │
        │ auth-better-auth     │ │   drizzle} │ │  logging,      │
        │ cache-redis          │ │            │ │  history, …)   │
        └──────────────────────┘ └────────────┘ └────────────────┘
```

Core defines abstractions (`BaseDatabase`, `BaseResource`, `BaseProperty`,
`BaseRecord`), Zod-validated decorator options, an action system with
`before`/`after` hooks, and **ports** for auth/cache/realtime/components,
plus **subsystem stores** (action logs, history, webhooks, AI tasks,
config, SQL cache) shared by feature plugins. Core also ships a
`MemoryCacheProvider` (in-process, TTL + tag-index) and `NoopCacheProvider`
for zero-config dev/test use. Adapters, system packages, and transports
plug in without leaking ORM- or framework-specific types into core.

## Feature plugins

Two scopes — both transform `ResourceOptions`:

1. **Local `FeatureFn`** — per-resource, declared in
   `ResourceWithOptions.features`. Example: `uploadFeature`,
   `actionLoggingFeature`, `historyFeature`, `passwordsFeature`,
   `m2mFeature`, `jsonByKeyFeature`, `aiFillFeature`.
2. **Global `GlobalPlugin`** — process-wide, registered once in
   `ModernAdmin({ plugins: [...] })`. Example: `actionLoggingPlugin`,
   `historyPlugin`, `webhookPlugin`.

All plugins chain hooks (never overwrite) and any port the plugin
needs (`ILogStore`, `IHistoryStore`, `IWebhookStore`, `IAiTaskStore`, …)
has an in-memory default plus a real Prisma / Drizzle implementation
in the `system-*` packages.

Custom actions support an optional **`guard`** field — a confirmation
prompt shown before the action fires. The `confirmGuard(action, dialogs)`
helper in `@modern-admin/react` wires this across every invoke call-site
(toolbar, bulk bar, row dropdown, show-page). Translations for
`relatedResources` tab labels are now part of `metadataTranslations`
(key = resource id), resolved via `localizeRelatedResources()`.

The sidebar supports a configurable option to **show resource IDs**
alongside resource names, useful during development.

## Getting started

Prerequisites: **Bun ≥ 1.4**, **Node 20+**, **Docker** for the dev databases.

```bash
# Install all workspaces
bun install

# Bring up Postgres + Redis
bun run docker:up

# Configure apps/api-prisma/.env using its .env.example first
bun run db:migrate       # apply checked-in Prisma migrations
bun run db:generate      # generate the Prisma client
bun run dev:start        # launch API and Vite with demo dashboards

# Workspace-wide checks
bun run typecheck        # all workspace projects
bun test                 # workspace unit tests
bun run e2e              # Playwright (PLAYWRIGHT_CHANNEL=chrome on Ubuntu 26.04)
```

Reference API listens on `http://localhost:3001` (`/health` for a smoke check).
The demo SPA started by `dev:start` listens on `http://localhost:5173`.
See the [Prisma demo setup](apps/api-prisma/README.md) for dashboard examples
and adopting migrations on an existing database.

If your local Compose volume already contains PostgreSQL 18 data, migrate the
cluster before starting the PostgreSQL 19 image. You can dump the database while
PostgreSQL 18 is running and restore it into PostgreSQL 19 on a new volume.
Keep the old volume until you verify the restore.
See the [PostgreSQL upgrade guide](https://www.postgresql.org/docs/19/upgrading.html).

Scaffold a new project:

```bash
bun create @modern-admin my-admin
```

Extend an existing host project:

```bash
bunx @modern-admin/create generate   # add ma_* system tables
bunx @modern-admin/create setup-ui   # create and connect a custom UI bundle
```

## Documentation

Full documentation lives at **<https://docs.modernadminpro.com/docs/getting-started>**.

- [Record versions and recycle bin](docs/record-lifecycle.md)
- [CLI developer commands](packages/create/README.md#developer-commands)
- [Adapter contract tests](packages/core/README.md#adapter-contract-tests)

## Development conventions

- Validation is Zod everywhere — option schemas, DTOs, form resolvers.
- Identifier policy: **UUID v7 everywhere** via `uuidv7()` from
  `@modern-admin/core` — never `crypto.randomUUID()`, `nanoid`, or ORM
  defaults.
- Tests live next to packages in `<pkg>/test/` and run with `bun test`.
- Workspace test sweep: `bun --filter '*' test`
  (e2e suite is opted out because it uses non-`test` script names).
- Tailwind 4 uses CSS-first config (`@theme`, `@import "tailwindcss"`); there
  is no `tailwind.config.js`. Each package scans its own sources from its own
  `styles.css` and composes upward via `@import "@modern-admin/<pkg>/styles.css"`
  — never `@source` across package boundaries, since that path breaks under a
  non-hoisted node_modules layout. Apps import
  `@modern-admin/react/styles.css` and add one `@source` for their own files.
  `border` requires an explicit color in Tailwind 4 — pair with
  `border-border`.
- TypeScript 7 (native compiler) carries the stricter TypeScript 6 checks
  forward: use `as unknown as T` for variance/abstract constructor casts. The
  same `tsc` handles both `--noEmit` typecheck and `-p` build emit, but tooling
  that needs the TS JavaScript API (unplugin-dts, in the web build) uses the
  side-by-side `@typescript/typescript6` dev dependency — keep it installed.
- React 19: use `import type { ReactElement } from 'react'` instead of
  `JSX.Element`.
- Mobile-first UI: base classes target small viewports, `sm:`/`md:`/`lg:`
  enhance progressively. Verify any new screen at ~375px width.
- i18n is mandatory — no hardcoded user-visible strings. UI components are
  i18n-unaware (accept `labels?` prop), `@modern-admin/react` is the
  translation boundary.
- Action buttons get a leading `lucide-react` icon when semantics map
  cleanly (e.g. `Plus`=create, `Trash2`=delete, `Pencil`=edit, `Eye`=view).
- Custom actions support `guard?: string` — a description shown in a confirm
  dialog before the action fires. Use `confirmGuard(action, dialogs)` from
  `@modern-admin/react` at every invoke call-site.
- `relatedResources[].label` is translatable: set `relatedResources` map in
  `metadataTranslations`; `localizeRelatedResources()` resolves the labels.
- Cache behavior is configurable per resource via `ResourceOptions.cache`:
  `{ list/show/search/http?: { enabled, ttl, jitterRatio, crossReplicaLock } }`.
  Core ships bounded-LRU `MemoryCacheProvider` and the default
  `NoopCacheProvider`; Redis is in `@modern-admin/cache-redis`. HTTP entries
  are scoped per principal, invalidated with role-permission changes, and
  bypassed when functional action/property `isAccessible` rules make a cached
  filtered response unsafe to replay. Action and HTTP caches share versioned
  keys, tag-generation fencing, targeted invalidation, positive TTL jitter,
  fail-open reads/writes, and invalidation quarantine.
- Commit messages follow Angular Conventional Commits:
  `<type>(<scope>): <subject>` with a per-package body.
- Contributions merge into **`develop`**; prepared releases are promoted to
  **`main`** and published through Changesets + GitHub Actions. See
  [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`RELEASING.md`](./RELEASING.md).

## License

[MIT](./LICENSE). Every published `@modern-admin/*` package declares
`"license": "MIT"` in its `package.json`; the canonical text lives in
`LICENSE` at the repo root.
