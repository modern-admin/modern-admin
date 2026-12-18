# Dashboard rollups

Rollups store completed UTC hours and days. A weekly chart over 90 days can
reuse daily summaries and, when hourly rollups are enabled, summaries for
completed hours in the last partial day. It reads source rows for open or
unaligned intervals and builds missing summaries on demand. Index the source
date column, or use an index such as `(tenantId, createdAt)` for tenant-scoped
ranges.

Rollups cover count, sum, average, minimum, and maximum at hourly and coarser
resolutions, including totals. Minute charts and percentiles read from the
source. To see the difference locally, open **Checks by day** or **Mean latency**
on the demo dashboard and hover over the chart's refresh button.

## Enable a resource

```ts
const options = {
  analytics: { rollups: true },
} satisfies ResourceOptions
```

Use these options on a registered resource or pass them to its
`@AdminResource` decorator. In a single-organization deployment, Nest loads
the shared dashboard from `configStore` and precomputes compatible saved
charts on startup and after a save. Compatible definitions can serve multiple
time ranges, chart types, and groupings. In auto mode, unfiltered counts,
including counts by a boolean or enum, can populate summaries on first use.
With a custom single-organization dashboard store, call
`admin.analytics.setCharts(charts)` and `await admin.analytics.refresh()`
after loading or saving the definitions.

## Persistence

1. Add `MaAnalyticsState` and `MaAnalyticsRollup` from the
   [Prisma system schema](../packages/system-prisma/prisma/modern-admin.prisma)
   or import the [Drizzle PostgreSQL tables](../packages/system-drizzle/src/schema/pg.ts).
   Existing Prisma installations can run `bunx @modern-admin/create generate`.
   Inspect the schema diff, apply a migration with your usual deployment
   tooling, and regenerate the Prisma client.
2. Use `setupPrismaSystem(prisma)` or `setupDrizzleSystem(db, systemTables)`
   and pass the returned stores to the module.

```ts
if (!system.analyticsRollupStore) throw new Error('Missing analytics system tables')
ModernAdminModule.forRoot({
  ...options,
  configStore: system.configStore,
  analyticsRollupStore: system.analyticsRollupStore,
})
```

Use one shared system database for every replica serving the same resources.
Keep both tables private. Dimension values may contain customer data. Without
a store, each process uses a bounded in-memory cache that disappears on restart
and cannot invalidate other replicas. Use this default for development.

## Precompute selected aggregates

The resource option below adds an explicit plan to automatic discovery.
Set `mode` to `'manual'` to use only the declared plans. A numeric field
stores its sum, minimum, maximum and non-null count alongside the record count.
This lets one plan serve several metrics, including weighted averages.

```ts
const analytics = {
  rollups: {
    mode: 'auto',
    granularity: ['day', 'hour'],
    timezone: 'UTC',
    precompute: [
      {
        dateField: 'createdAt',
        dimensions: ['status', 'provider'],
        metrics: [
          { metric: 'count' },
          { metric: 'sum', field: 'cost' },
          { metric: 'avg', field: 'cost' },
        ],
      },
    ],
    refresh: { backfillDays: 90, reprocessLastDays: 3, reconcileDays: 30 },
    retentionDays: 3650,
    maxDefinitions: 32,
    maxGroups: 500,
    version: 'v1',
  },
} satisfies NonNullable<ResourceOptions['analytics']>
```

- The example adds a `precompute` plan and uses the defaults for the remaining
  settings. Use `['day']` to read the current day directly or `['hour']` to
  keep hourly summaries only.
  Hourly charts require hourly summaries. UTC chart boundaries match the
  time-series API. The IANA `timezone` determines when daily maintenance
  is due.
- Give a plan optional `filters` to precompute a fixed predicate. Matching
  equality and membership filters on stored enum, boolean, reference, UUID
  and numeric dimensions can reuse a broader plan. Keep dimensions small.
  The service ranks groups across the entire requested window before merging
  the tail. It falls back to the adapter when grouping exceeds the limit,
  filters cannot be reproduced, or a metric requires individual observations.
- Increase `version` when the underlying source or computation changes while
  resource and property names stay the same. Old entries age out automatically.
- The API returns `rollup.cached`, `rollup.computed` and, when available,
  `rollup.refreshedAt`. Counts include the comparison range. The timestamp
  describes the latest saved interval used. Hover over the chart's refresh
  button to inspect these values. A direct query omits `rollup`.

## Freshness and external writes

Built-in mutations invalidate affected intervals for all scopes when complete
record snapshots are available. With incomplete snapshots, they invalidate
the resource. Custom submissions invalidate their own resource by default.
Set `invalidates: false` for a read-only submission or pass an array of
resource IDs for writes that affect other resources. Include the action's
own resource in that array if it changes too. The rollup store checks the
resource version before publishing so an invalidation can discard an
in-flight result.

Send changes from external writers after the source transaction commits.
A change-data-capture consumer can await `notifyChange` before acknowledging
an event. Pass both full record images for updates and one for inserts or
deletes. Retry failed notifications.

```ts
await admin.analytics.notifyChange('generations', [before, after])

// An import changed three UTC days. Both dates are inclusive.
const range = { from: '2026-12-01', to: '2026-12-03' }
await admin.analytics.invalidate('generations', range)

// Alternatively, invalidate and recompute configured plans immediately.
await admin.analytics.rebuild('generations', range)
```

Nest uses `CronModule` when available (default `analyticsCron: '5 * * * *'`),
otherwise a local hourly timer. Set `analyticsCron: false` to disable periodic
runs. Startup and save still warm the cache. An external worker can call
`await admin.analytics.refresh({ maintenance: true })`. Daily maintenance
invalidates recent completed days and removes entries outside retention or
older than the reconciliation age. Without change notifications, historical
edits can remain invisible until maintenance. Redis is optional.

## Row scoping and organizations

The API checks resource and property access on every request. Use a trusted
server-side analytics scope for row policies implemented by the host. A
list action hook alone does not constrain the analytics endpoint.

```ts
const analytics = {
  rollups: true,
  scope(user) {
    const tenantId = authorizedTenantId(user) // throw ForbiddenError if access is denied
    return {
      key: tenantId,
      filters: { tenantId: { operator: 'in', values: [tenantId] } },
    }
  },
} satisfies NonNullable<ResourceOptions['analytics']>
```

Use stored scalar columns and nonempty membership lists. Both the scope key
and the predicates participate in the cache identity. The predicates apply
to the source aggregation even on a cache miss or direct query.

- With a custom analytics scope in a single-organization deployment, return
  authorized principals from `analyticsPrincipals(resourceId)` to precompute
  their rollups. Without the callback, rollups warm on demand.
- With built-in tenancy, the adapter scopes source rows to the verified
  organization. Nest loads chart definitions from that organization's
  dashboard. Supply `analyticsTenantPrincipals(resourceId)` for scheduled
  precomputation. It returns `{ principal, tenantId }` entries that are
  re-authorized before use.

Pass an authorized principal as the third argument of `rebuild` for either
kind of scoped resource.
