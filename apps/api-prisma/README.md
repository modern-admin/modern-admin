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

Use `bun run demo:start` from the repository root to launch the regular and
organization demos with isolated PostgreSQL and Redis instances.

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

### Notifications, jobs, and alerts

Open **Notifications** using the bell in the header. From **Customers**,
start a CSV or JSON export, then open the **Background jobs** tab to see
its progress and download the result. Completed exports and bulk edits
also appear in **Notifications**. Read status persists after signing in again.

With `SEED_DEMO_DASHBOARD=1`, the seeded demo admin gets a **Checks** rule
under **Analytics alerts**. It triggers when two consecutive five-minute
intervals contain no probe readings, then reports recovery when readings
resume. A demo seed adds probe readings through the current interval.
You can edit or remove the example rule, or create one for another
dashboard metric without a breakdown.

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

## CSV import and background export

The Customers list supports CSV import. Choose a UTF-8 file with a header
(up to 2 MiB, 500 data rows, and 100 columns), map the columns, and select how
to handle existing customers. Email identifies the customer and is normalized
to lowercase. The preview checks the mapped values without saving. Apply the
valid rows, then download the row report as needed. For corrections, upload
the corrected file and choose **Skip existing records** to preserve rows
that were imported successfully. **Update existing records** changes only
the mapped fields other than the matching key. Repeated keys within one
file are reported as errors. Updates require a preview of the target record.
For resources with optimistic locking, edits made after preview require a
fresh preview before retrying.

For other resources, register a writable, filterable, database-unique
text or numeric property as `dataTransfer.imports[resourceId].matchBy`. Use
`normalizeKey` if write hooks normalize that property. Import rejects numeric
cells outside JavaScript's safe integer range and decimals that would change
when converted to a JavaScript number. Use a text field for exact identifiers
that exceed those limits. Import applies the
same property validation rules as the React form and calls the usual
`new` or `edit` action when saving. Use an action's read-only `validate`
callback for domain checks that should run during both preview and saving.
Database constraints and mutation hooks run during saving.

The Export dialog queues CSV or JSON using the current list filters, sort,
and visible columns. Reopen it to see progress, cancel, retry, or download.
Exports read live data in pages. Concurrent writes can change which rows
or values appear. Files are limited to 100,000 rows or 16 MiB and expire
after 24 hours by default.

Deployments that use tenancy and share Redis must set a distinct
`tenancy.namespace` for each application. Run every worker and API replica
of an application with the same namespace. The namespace also scopes the
export and bulk edit queues, so tasks from an older unscoped queue need to be
started again from the application.

To enable background export in another Nest host, configure the Redis-backed
`QueueModule.forRoot` and provide `dataTransfer.export.resolveCurrentAdmin`
to rehydrate the active admin and the same claims as the request's auth
provider. The worker checks access between pages, and the download checks it
again. Configure `retentionSeconds` for file lifetime. Async module wiring
also sets `backgroundExport: true` in `ModernAdminModule.forRootAsync`.

## Bulk edit

In Customers, select rows or use **Select all matching records** in the
selection bar. In the all-matches mode, clear individual checkboxes to
exclude records across pages. Open **Bulk edit** to set or clear one or
more fields. Preview to see the number of matches, eligible edits, skipped
records, and sample changes. Confirm to queue that exact set of record IDs.
The worker checks permissions again and skips a record if an edited field
changed after the preview. It calls the ordinary edit action and its hooks.

Reopen the dialog for job progress and the per-record CSV report. Cancelling
stops before the next row. Resuming a cancelled or interrupted job processes
the remaining rows from the same confirmed set. The report marks interrupted
writes with an uncertain result for review. The preview expires after 15
minutes, and jobs and reports are available for 24 hours. Filter the list to
at most 5,000 matches per preview.

Configure `dataTransfer.bulkEdit.resources` with the stored fields each
resource supports. The worker uses the background export principal resolver,
or `dataTransfer.bulkEdit.resolveCurrentAdmin`. Use the built-in edit handler
with Prisma or Drizzle to apply conditional writes and preserve edit hooks.
Set `bulkEdit: true` in `ModernAdminModule.forRootAsync` when the factory
configures the feature.

## Kanban and Calendar

Use the layout selector on a configured resource list. Customers has a
Kanban board grouped by plan. Cards can move between plans through the card
menu or by dragging. Posts has a publication-status board and a Calendar
based on the publication date. Click a date to see its records and open a
record from a card or from the daily list.

The alternate views keep the list filters. Calendar also applies the
displayed month's date range, using local time for timestamps and calendar
dates for date-only fields. Use **Load more** when the current results span
several server pages. Resource links keep the layout and calendar month
through a refresh. Saved views retain the selected layout and filters.

Configure these layouts through a resource's `views` option:

```ts
views: {
  kanban: { groupBy: 'status', allowMove: true },
  calendar: { dateProperty: 'scheduledAt' },
}
```

Kanban derives columns from the grouping property's available values. Set
`columns` with explicit values and labels for other stored scalar fields.
Records with unmapped values go into an Other column. Moves use the standard
edit action, including its access checks, confirmation guard, and hooks.
Calendar requires a stored date or datetime property. It displays the
configured dates of existing records.
