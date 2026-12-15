# `apps/api-prisma`

Reference deployment of `@modern-admin/nest` against a real **PostgreSQL**
database via **Prisma 7**. This is the canonical demo host — the
Playwright e2e suite (`apps/e2e/`) drives every spec against it.

## What it shows

- One `PrismaClient` shared between **Better Auth** (`prismaAdapter`),
  the Modern Admin **Prisma adapter**, and the **system stores**
  (`@modern-admin/system-prisma`). Single connection pool, single
  migration history.
- The `Ma*` system tables (`ma_log`, `ma_webhook`, `ma_config`, …) live
  in the host's own `schema.prisma`, prefixed with `ma_*` and `@@map`'d
  to lower-case names. Drop them in next to your business models — no
  separate database, no separate migration tool.
- `actionLoggingPlugin({ store: system.logStore })` writes to `ma_log`
  instead of stdout, demonstrating how feature plugins pick up a real
  persistent store.

History and audit-log retention run through the BullMQ maintenance queue.
Deletion is disabled until at least one bound is configured:

```sh
HISTORY_RETENTION_DAYS=90
HISTORY_RETENTION_KEEP_LAST=100
AUDIT_LOG_RETENTION_DAYS=365
AUDIT_LOG_RETENTION_KEEP_LAST=100000
SYSTEM_RETENTION_CRON="0 3 * * *"
```

`SYSTEM_RETENTION_CRON` defaults to daily at 03:00 UTC. History `keepLast`
is per record; audit-log `keepLast` is global.

## Setup

From the repository root, copy `apps/api-prisma/.env.example` to
`apps/api-prisma/.env`. Set `BETTER_AUTH_SECRET` and check that
`DATABASE_URL` points to the demo database.

```bash
bun install
bun run docker:up
bun run db:migrate
bun run db:generate
bun run dev:start
```

Open [the demo SPA](http://localhost:5173) and sign in as the seeded demo
admin (`admin@example.com / admin12345` when email sign-in is enabled).

When running Vite separately, open its `localhost` URL with the port it
prints. If Vite picks another port, add that exact origin to `WEB_ORIGIN`
in `apps/api-prisma/.env` and restart the API. Keep the frontend and API
on the same loopback host so login cookies also work on OAuth callbacks.

### Dashboard examples

`bun run dev:start` sets `SEED_DEMO_DASHBOARD=1`. For `bun run dev:api`,
set the same flag in `apps/api-prisma/.env`. The first run adds the
**Analytics** and **Monitoring** tabs and all ten chart types. Their
default windows cover the last seven days and the last 24 hours.
Each seed adds recent probe readings and preserves saved layouts.

Run `bun run db:seed` to refresh the business fixtures and probe samples
without rerunning migrations. The business fixtures use dates within the
last 90 days by default. Playwright pins `SEED_DEMO_DATE` for tests that
assert exact dates. Run `SEED_DEMO_DASHBOARD=0 bun run dev:start` to skip
the demo dashboard when launching both services.

The demo resource and Posts both use PostgreSQL rollup storage. Startup
precomputes compatible saved charts. Hover over the refresh button on
**Checks**, **Mean latency**, or **Checks by day** to see how many intervals
came from stored rollups. P95 and other sample-based metrics read the source
rows. See [Dashboard rollups](../../docs/analytics-rollups.md).

### Database migrations

`bun run db:migrate` applies pending migrations from
`apps/api-prisma/prisma/migrations`. Use `bun run db:status` to check the
history and `bun run db:generate` to regenerate the client after schema
changes. To author a migration against a development database, run
`bun run --cwd apps/api-prisma prisma:migrate --name describe_change`.
CI applies the checked-in migrations to a fresh PostgreSQL database.

#### Adopt migration history for an existing demo database

Prisma reports `P3005` when the database has tables and lacks migration
history. If you previously initialized the demo with `prisma db push`,
compare its schema with the matching checkpoint below. Run the commands from the
repository root with the demo database configured in `.env`.

```bash
checkpoint=$(mktemp --suffix=.prisma)
git show 6b8a9fc:apps/api-prisma/prisma/schema.prisma > "$checkpoint"
bun run --cwd apps/api-prisma prisma migrate diff \
  --from-config-datasource --to-schema "$checkpoint" --exit-code
unlink "$checkpoint"
```

If the diff is empty, record the baseline and apply the remaining migrations.

```bash
bun run --cwd apps/api-prisma prisma migrate resolve --applied 0_baseline
bun run db:migrate
bun run db:generate
```

If the database already includes the rollup tables from PR #177, repeat the
schema comparison with `0c3c16e` in place of `6b8a9fc`. On an empty diff,
record both `0_baseline` and `20261214000000_analytics_rollups` as applied,
then run `bun run db:migrate` and `bun run db:generate`. If neither
checkpoint matches, rerun the comparison with `--script` to see the SQL.
For example, older demo databases can be missing indexes on
`ma_apikey.key`, `ma_session.userId`, and `ma_verification.identifier`.
Check that the diff contains only the expected index additions from the
baseline migration, apply those statements, and repeat the comparison
before marking the baseline as applied. See [Prisma's baselining guide](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/baselining).

## Where things live

| Concern                  | File / module                                        |
| ------------------------ | ---------------------------------------------------- |
| PrismaClient singleton   | `src/db.ts`                                          |
| Better Auth config       | `src/auth.ts` (`prismaAdapter` + `apiKey` plugin)    |
| Modern Admin wiring      | `src/admin.module.ts` (`setupPrismaSystem`, plugins) |
| Nest bootstrap           | `src/main.ts` (mounts Better Auth at `/api/auth`)    |
| Schema (Auth + Ma + biz) | `prisma/schema.prisma`                               |

## Adding resources

Declare per-feature modules with `AdminController` subclasses (see the
existing modules exported by `@modern-admin/app-shared` for examples)
and import them in `src/admin.module.ts`. The Prisma adapter discovers
Prisma models from the shared `Prisma.dmmf` passed into
`ModernAdminModule.forRoot`.
