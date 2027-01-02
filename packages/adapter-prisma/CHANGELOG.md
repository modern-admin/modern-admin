# @modern-admin/adapter-prisma

## 0.18.2

### Patch Changes

- [#205](https://github.com/modern-admin/modern-admin/pull/205) [`7d086fc`](https://github.com/modern-admin/modern-admin/commit/7d086fcb24aa4bb50a09bb74e43532e98a888a81) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Allow Prisma 8 read-only queries to end with a SQL line comment without hiding the closing parenthesis of the generated query.

## 0.18.0

### Minor Changes

- [#201](https://github.com/modern-admin/modern-admin/pull/201) [`5f9e311`](https://github.com/modern-admin/modern-admin/commit/5f9e311fed7987baa7f68a461ba28fbaa3e3ac22) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add support for Prisma 8 PostgreSQL contracts in the resource adapter and system stores. Scaffold new services with Prisma 8 migrations and connect Better Auth directly to the shared PostgreSQL pool.

## 0.17.2

### Patch Changes

- [#191](https://github.com/modern-admin/modern-admin/pull/191) [`76d0443`](https://github.com/modern-admin/modern-admin/commit/76d044362eaf8dd0c3eaef87774b23f71cb6db29) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the NestJS, Better Auth, BullMQ, Redis, AI SDK, S3, and WebSocket dependencies.
  Refresh Radix UI, Tiptap, form tooling, and Vite, including the versions used by new
  scaffolds. Update TypeScript and Bun types across the workspaces.
- Updated dependencies [[`3722c42`](https://github.com/modern-admin/modern-admin/commit/3722c42b36cb3f2aa0eb49aa0e2f14e0f7152e8b), [`76d0443`](https://github.com/modern-admin/modern-admin/commit/76d044362eaf8dd0c3eaef87774b23f71cb6db29)]:
  - @modern-admin/core@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [[`69a8f82`](https://github.com/modern-admin/modern-admin/commit/69a8f822e5c4fd7feb6c10bffd6e9e91c6a59198)]:
  - @modern-admin/core@0.17.1

## 0.17.0

### Minor Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add background bulk edit for selected or filtered records. Preview a fixed set of records and sample changes, exclude records, apply edits through normal action hooks, and inspect per-record outcomes including concurrency conflicts.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in organization context, row ownership checks for Prisma and Drizzle, and a per-tab organization picker. Scope resource actions, configuration, audit and history reads, analytics, cached responses, data transfers, and realtime delivery to the verified organization. Existing single-organization hosts keep their schema. For tenant audit logs and webhooks, add the corresponding nullable `tenantId` columns in Prisma or use `tenantSystemTables()` in Drizzle before enabling those stores.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add developer diagnostics, safe CLI generators, and dependency upgrade plans. Export runner-neutral adapter contract tests. Add opt-in optimistic record versions and a resource recycle bin with restore and attachment preservation.

### Patch Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add CSV import with column mapping, write-free validation, duplicate handling, and per-row results. Add durable CSV and JSON export jobs with progress, cancellation, retry, and expiring downloads. Export files use standard CSV and JSON formats.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in Kanban and Calendar resource views. Preserve resource filters and saved layouts, group records into Kanban lanes with optional permission-aware moves, and browse records by calendar month.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Isolate cached role permissions per deployment and use organization context when computing action access and activity features. Check archive permissions against the target record, verify previewed CSV targets before updating, reject unsafe numeric import keys, and protect shared media files when editing or deleting JSON-backed records.
  
  Use the verified organization for property access in API responses and transfers. Separate background export and bulk edit queues by deployment namespace. Reject CSV numeric cells that would lose precision, use draft role permissions in nested access checks, validate media providers during late resource registration, and reuse loaded archive rows during permission checks.
  
  Resolve foreign keys that include the organization column within the verified organization. Isolate AI assistant queues and task claims by deployment namespace. Use the standard workspace range for the new documents dependencies.
  
  Translate the accessible names of close buttons in the new admin dialogs.
- Updated dependencies [[`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346)]:
  - @modern-admin/core@0.17.0

## 0.16.1

### Patch Changes

- Updated dependencies [[`705f340`](https://github.com/modern-admin/modern-admin/commit/705f340450ecc23d0489a6166c381a84b80e4635)]:
  - @modern-admin/core@0.16.1

## 0.16.0

### Minor Changes

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Support live monitoring dashboards with sub-day windows, first/last readings, deltas, per-second rates, percentiles, boolean availability, compact heartbeat strips, state timelines, heatmaps, thresholds and explicit missing-data policies.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in daily and hourly dashboard rollups, scheduled backfill, scoped reads and targeted invalidation. To persist rollups, apply the new MaAnalyticsState and MaAnalyticsRollup models or the corresponding Drizzle tables and pass the system analyticsRollupStore to Modern Admin.

### Patch Changes

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Aggregate full chart windows beyond 100,000 rows, rank grouped series in SQL, and use disjoint comparison periods. Adapt chart granularity to long date ranges and display the effective step.
- Updated dependencies [[`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4)]:
  - @modern-admin/core@0.16.0

## 0.14.0

### Patch Changes

- [#119](https://github.com/modern-admin/modern-admin/pull/119) [`4e38081`](https://github.com/modern-admin/modern-admin/commit/4e38081103a9ec826385f13dcbefd6df8e38b065) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update runtime dependencies and Bun/Node development types, keeping queue peers and generated host dependencies aligned.
- Updated dependencies [[`4e38081`](https://github.com/modern-admin/modern-admin/commit/4e38081103a9ec826385f13dcbefd6df8e38b065)]:
  - @modern-admin/core@0.14.0

## 0.13.0

### Patch Changes

- [#104](https://github.com/modern-admin/modern-admin/pull/104) [`adb5486`](https://github.com/modern-admin/modern-admin/commit/adb5486a838e49e7f565aa19334e745fcad6447b) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add a refresh button to record show pages that bypasses browser, HTTP and action caches,
  reads current database values, and invalidates stale related scopes when data changes.
  Fence older in-flight reads and mutations during revalidation so stale responses cannot
  overwrite refreshed cache entries.
  
  Keep custom record-action descriptors available until dynamic access predicates can be
  evaluated against the loaded record. Preserve role, API-key and static access denials.
  
  Resolve relation filters using the actual referenced unique column in Prisma and Drizzle,
  with independent lookup memoization and property access checks. Reject composite mappings
  that scalar relation traversal cannot preserve.
  Normalize Drizzle schema keys to declared column paths on reads and map them back on writes,
  so mapped unique columns and primary keys work through actual database queries.
- Updated dependencies [[`adb5486`](https://github.com/modern-admin/modern-admin/commit/adb5486a838e49e7f565aa19334e745fcad6447b)]:
  - @modern-admin/core@0.13.0

## 0.12.0

### Patch Changes

- [#98](https://github.com/modern-admin/modern-admin/pull/98) [`29c3a22`](https://github.com/modern-admin/modern-admin/commit/29c3a220a81cfa7018eada015fa6644edadab720) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update external dependencies to the latest stable releases and pin the tested
  versions across packages and generated projects. Refresh the lockfile, move form
  resolvers to v6, and keep TypeScript 7 declaration builds working with the
  TypeScript 6 API alias and an updated unplugin-dts patch.
  
  Align Better Auth lookup indexes across the canonical Prisma and Drizzle
  schemas, reference app, and CLI scaffold. Existing installations should add
  missing indexes through their ORM migration workflow; the Prisma generator
  preserves existing models. The 1.7.5 → 1.7.12 upgrade itself adds no columns.
  
  Include `prisma.config.ts` in generated hosts so Prisma 7 database commands
  receive `DATABASE_URL` and the configured migration directory.

- [#101](https://github.com/modern-admin/modern-admin/pull/101) [`6a24e6d`](https://github.com/modern-admin/modern-admin/commit/6a24e6d6e0fcfac2f17b38191ac7543912773ed1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Support virtual related tables and typed filters through chains of scalar references, preserving permissions, hooks, pagination and export. Recheck relation membership on reads and refresh dependent client lists after mutations. Add translated labels and validation errors in all locales.
- Updated dependencies [[`29c3a22`](https://github.com/modern-admin/modern-admin/commit/29c3a220a81cfa7018eada015fa6644edadab720), [`6a24e6d`](https://github.com/modern-admin/modern-admin/commit/6a24e6d6e0fcfac2f17b38191ac7543912773ed1)]:
  - @modern-admin/core@0.12.0

## 0.11.0

### Patch Changes

- [#63](https://github.com/modern-admin/modern-admin/pull/63) [`f0aa056`](https://github.com/modern-admin/modern-admin/commit/f0aa0564aae700ca7b83746087bf6fb7911e3dc6) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update @types/bun to 1.4.2, bullmq to 6.3.8, @types/node to 26.6.2, @changesets/changelog-github to 1.0.1, @changesets/cli to 3.0.3, zod to 4.6.5, jose to 6.2.12, @scalar/nestjs-api-reference to 1.2.19, lucide-react to 1.47.0, dompurify to 3.4.15, marked to 18.0.13 and validate compatibility with the current stable releases.
- Updated dependencies [[`f0aa056`](https://github.com/modern-admin/modern-admin/commit/f0aa0564aae700ca7b83746087bf6fb7911e3dc6), [`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811), [`9ec58d8`](https://github.com/modern-admin/modern-admin/commit/9ec58d8945d3b2aa1f720d371cef371900db1def)]:
  - @modern-admin/core@0.11.0

## 0.10.0

### Patch Changes

- [#44](https://github.com/modern-admin/modern-admin/pull/44) [`86b07c4`](https://github.com/modern-admin/modern-admin/commit/86b07c45dc99542f0377d86847c3b9636666e16a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add collision-free structured filter criteria across core, REST, React, dashboards, and GraphQL. New clients keep operators separate from user values, while core continues to read legacy operator-prefixed strings. Structured numeric and date ranges are translated consistently by both ORM adapters. Prisma empty/non-empty filters now respect database nullability, including required references. GraphQL replaces the legacy `filter` argument with a typed `where` argument. Remove the unused server-branding `logo` and `theme` options.

- [#42](https://github.com/modern-admin/modern-admin/pull/42) [`d7ba345`](https://github.com/modern-admin/modern-admin/commit/d7ba3455830e56f86409c912609e22014e04f802) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Move the toolchain to TypeScript 7 and replace ESLint with oxlint + Prettier.
  Dropping `typescript-eslint` (whose peer pinned `typescript <6.1`) unblocked the
  TypeScript 7 native compiler, which now handles both typecheck and build emit.
  This is a build-time change only — no runtime or public API changes; packages
  are rebuilt with the TS 7 compiler.

- [#40](https://github.com/modern-admin/modern-admin/pull/40) [`cd7e365`](https://github.com/modern-admin/modern-admin/commit/cd7e3659dd1a9c08438edbce726694e4244db32c) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Refresh the monorepo to the latest stable dependency lines. Headline: NestJS
  11 -> 12 across every transport package (`nest`, `graphql`, `queue`,
  `realtime`, `feature-upload`) — including `@nestjs/swagger` 12 and
  `@nestjs/bullmq` 12 — which raises the `@nestjs/*` peer range to `^12`, so
  consumers must move to NestJS 12 as well. Also on bun 1.4 (`@types/bun` 1.4).
  
  Other lines bumped to current stable: Prisma 7.10, BullMQ 6.3, better-auth
  1.7.2, Zod 4.5, jose 6.2, TanStack Query/Router/Table, lucide-react 1.37,
  react-hook-form 7.86, TipTap 3.30.5, Vite 8.2.2, and the AI SDK (`ai` 7.0.84).
  Prisma stays on the 7.x stable line (8.0 is still a release candidate).
- Updated dependencies [[`86b07c4`](https://github.com/modern-admin/modern-admin/commit/86b07c45dc99542f0377d86847c3b9636666e16a), [`d7ba345`](https://github.com/modern-admin/modern-admin/commit/d7ba3455830e56f86409c912609e22014e04f802), [`cd7e365`](https://github.com/modern-admin/modern-admin/commit/cd7e3659dd1a9c08438edbce726694e4244db32c)]:
  - @modern-admin/core@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [[`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`e6d85ae`](https://github.com/modern-admin/modern-admin/commit/e6d85ae69aa955b56f385fa20b451cb3766d3c29), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`eb83e7a`](https://github.com/modern-admin/modern-admin/commit/eb83e7a9544faef49416d4510a8d21ed6ea6b565)]:
  - @modern-admin/core@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [[`b8ad7c2`](https://github.com/modern-admin/modern-admin/commit/b8ad7c2f97a84fe02c66c6992d4d11d0b65e44b9)]:
  - @modern-admin/core@0.8.0

## 0.7.0

### Minor Changes

- [#26](https://github.com/modern-admin/modern-admin/pull/26) [`18a001e`](https://github.com/modern-admin/modern-admin/commit/18a001e875d4c5fa4b56592fbe9b1b54f9191558) Thanks [@zingerman-dev](https://github.com/zingerman-dev)! - Implement the 22 findings from the v0.5.0 audit: supported whitelabeling and UI-string
  overrides, an access-filtered and authenticated `/admin/api/config`, accessible names on the
  record editor, and the removal of nine declared-but-never-read public options.
  
  Contains behaviour changes that need a conscious upgrade:
  
  - `GET /admin/api/config` now requires a session. Its anonymous branch also no longer skips
    the `isAccessible` / `isVisible` filtering the authenticated branch performed, so an
    anonymous caller can never see more of the schema than an authenticated one. Opt back into
    anonymous access with `ModernAdminModule.forRoot({ publicConfig: true })`.
  - `ModernAdminModule.forRootAsync` takes an explicit `aiAssistant?: boolean` and throws at
    boot when it disagrees with the options the factory returned. Hosts that configure the AI
    assistant asynchronously must add `aiAssistant: true`.
  - `?sortBy=` is validated against `isSortable()` and returns 400 instead of reaching the ORM.
  - `IQueryableLogStore.list()` defaults to 50 rows in both shipped stores.
  - Production source maps are off by default (`AdminAppConfigOptions.sourcemap`), and `.map`
    files are excluded from the `@modern-admin/web` tarball.
  - `ModernAdminStaticUiModule` rejects a root mount (`path: '/'`) at boot.
  - The HTTP cache interceptor is bound to the admin controllers instead of `APP_INTERCEPTOR`.
  - `TimeSeriesQuery.filters` is removed and `StreamOptions.cursor` throws in the offset-based
    base implementation, rather than both being silently ignored.
  
  Covered by 30 new tests across core, nest, adapter-prisma and system-prisma.

### Patch Changes

- Updated dependencies [[`18a001e`](https://github.com/modern-admin/modern-admin/commit/18a001e875d4c5fa4b56592fbe9b1b54f9191558)]:
  - @modern-admin/core@0.7.0

## 0.6.0

### Patch Changes

- [`3d2a207`](https://github.com/modern-admin/modern-admin/commit/3d2a2077a466e87da55bf162dcafdb9a8b9bd652) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Refresh the monorepo to the latest stable dependency lines, including
  TypeScript 7, Vite 8.2, TanStack Table 9, BullMQ 6, ioredis 6, Prisma 7.9,
  NestJS 11.2, and the current React/UI toolchain. The table integration now
  uses TanStack Table 9's explicit feature API, and the queue lock processor uses
  BullMQ 6's backend client API. TypeScript 6 remains installed only as the
  temporary JavaScript Compiler API compatibility layer required by ESLint and
  declaration tooling while project compilation runs on TypeScript 7.
- Updated dependencies [[`3d2a207`](https://github.com/modern-admin/modern-admin/commit/3d2a2077a466e87da55bf162dcafdb9a8b9bd652)]:
  - @modern-admin/core@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [[`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5), [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5), [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5)]:
  - @modern-admin/core@0.5.0

## 0.4.2

### Patch Changes

- [`3ad467e`](https://github.com/modern-admin/modern-admin/commit/3ad467edaf7f219843d5468f39ceb1a9a09b0383) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Added user friendly chart's filters and selector component adoptation for mobile view

- [`3ad467e`](https://github.com/modern-admin/modern-admin/commit/3ad467edaf7f219843d5468f39ceb1a9a09b0383) Thanks [@SergiyIva](https://github.com/SergiyIva)! - fix: map Prisma 7 driver-adapter constraint errors to 400 instead of 500

  `toValidationError` only understood the legacy Rust engine's `meta.target`
  (P2002) and `meta.field_name` (P2003). With a driver adapter (`@prisma/adapter-pg`
  and friends) Prisma 7 reports constraints under
  `meta.driverAdapterError.cause.constraint` instead, so both branches missed and
  every unique/foreign-key conflict surfaced as an internal server error. All
  three constraint shapes (`{ fields }`, `{ index }`, `{ foreignKey }`) are now
  resolved to Prisma field names — honouring `@map` and composite indexes — with a
  record-level 400 when the constraint carries no usable detail.

  `delete()` also no longer bypasses the mapper: delete-restrict raises P2003 and
  now yields a 400 explaining the record is still referenced, rather than a 500.

## 0.4.1

### Patch Changes

- [`d39e559`](https://github.com/modern-admin/modern-admin/commit/d39e559e5e1cdf9fdbba9cd53f3cdf386af6baee) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Build the filter panel from the filter view instead of the list columns.

  `ResourceListPage` fed `FilterControl` the same property set it fed the table,
  so everything the server computed for the `filter` view was discarded by the
  SPA. `filterProperties` and `isVisible: { filter: … }` read as working config —
  documented, typed, Zod-validated, merged with replace semantics — while having
  no effect at all, and a property hidden from the table was silently
  unfilterable. The panel (and the per-column header filters) now render
  `propertyOrder.filter`, which the API has been serialising all along.

  Two consequences of the old behaviour are fixed with it:

  - **Filtering by id works when you ask for it.** The filter view drops id
    columns by default; listing one in `filterProperties` (or setting
    `isVisible: { filter: true }`) now actually surfaces it, so a record can be
    looked up by an id pasted from a log or a support ticket.
  - **A field excluded from filtering can no longer reach the adapter.** Virtual
    properties marked `isVisible: { filter: false }` used to stay in the panel and
    emit a `where` clause against a column that doesn't exist.

  Two adjacent defects surfaced while verifying the above, both of which made the
  id filter useless even once it rendered:

  - Adapters return no distinct values for non-string columns, and the string
    filter field read an _empty_ distinct list as "low cardinality" — switching to
    a checkbox picker with nothing to check, so the value could not be typed.
  - `@modern-admin/adapter-prisma` gated `contains`/`startsWith`/`endsWith` on the
    core property _type_, so on a `String @id` (surfaced as `uuid`) the clause was
    dropped and the unfiltered list came back. The gate now asks the underlying
    DMMF field. `eq`/`neq` deliberately stay exact on those columns — the
    case-insensitive branch costs the btree index, and id/FK equality is the hot
    path.

- [`d39e559`](https://github.com/modern-admin/modern-admin/commit/d39e559e5e1cdf9fdbba9cd53f3cdf386af6baee) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Stop `datetime` values drifting by the browser↔server timezone offset on save.

  `DatePicker` in `mode="datetime"` emitted browser-local wall time with no
  offset (`2026-08-04T15:00`). Per spec, `new Date(...)` resolves an offset-less
  date-time in the _running process's_ timezone, so the Prisma adapter stored a
  different instant than the user picked whenever the two timezones differed —
  and because the show/edit views render the instant back in browser-local time,
  re-saving an untouched record shifted it again. With a browser on UTC+3 and an
  API on UTC (the default in a plain Docker image), three hours were added per
  round trip.

  - `@modern-admin/ui` now emits a full UTC instant (`toISOString()`) for
    datetime. The visible text input keeps its human-readable
    `yyyy-MM-dd HH:mm` shape; only the wire format changed. `mode="date"` is
    unaffected — a bare `yyyy-MM-dd` is already spec'd to parse as UTC midnight.
  - `@modern-admin/core` exports `parseDateValue`, which reads an offset-less
    date-time as UTC instead of inheriting `process.env.TZ`, and uses it when
    coercing filter values. `@modern-admin/adapter-prisma` uses it when
    normalising `DateTime` writes. Explicit offsets (`Z`, `+03:00`) are honoured
    as given. This keeps older clients, form posts and hand-written API calls
    correct without depending on deployment config.

- [`d39e559`](https://github.com/modern-admin/modern-admin/commit/d39e559e5e1cdf9fdbba9cd53f3cdf386af6baee) Thanks [@SergiyIva](https://github.com/SergiyIva)! - fixed timezone gap, filter list by default

- Updated dependencies [[`d39e559`](https://github.com/modern-admin/modern-admin/commit/d39e559e5e1cdf9fdbba9cd53f3cdf386af6baee), [`d39e559`](https://github.com/modern-admin/modern-admin/commit/d39e559e5e1cdf9fdbba9cd53f3cdf386af6baee)]:
  - @modern-admin/core@0.4.1

## 0.3.5

### Patch Changes

- Updated dependencies [[`fecfa57`](https://github.com/modern-admin/modern-admin/commit/fecfa57a818df221ed21c4bc7ecc12f0a99dbd83), [`fecfa57`](https://github.com/modern-admin/modern-admin/commit/fecfa57a818df221ed21c4bc7ecc12f0a99dbd83)]:
  - @modern-admin/core@0.3.5

## 0.3.4

### Patch Changes

- Updated dependencies [[`596ad7d`](https://github.com/modern-admin/modern-admin/commit/596ad7dd27ec3da2538afcbeb342cac1e707c8e5)]:
  - @modern-admin/core@0.3.4

## 0.3.3

### Patch Changes

- Updated dependencies [[`e92a998`](https://github.com/modern-admin/modern-admin/commit/e92a9983cdd14125ebb4dd0cd9f8062216d18a5c)]:
  - @modern-admin/core@0.3.3

## 0.3.2

### Patch Changes

- Updated dependencies [[`cdc8639`](https://github.com/modern-admin/modern-admin/commit/cdc86393f211e8d10b856d9091baa910a11e739f)]:
  - @modern-admin/core@0.3.2

## 0.3.0

### Minor Changes

- [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - harden search fallback scan, avoid payload mutation in json-by-key, paginate cache invalidateTags, and make history writes fire-and-forget

### Patch Changes

- [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Deduplicate adapter and system-store internals into shared `@modern-admin/core`
  helpers. The Prisma and Drizzle adapters no longer keep byte-identical copies of
  the filter-value coercion (`coerceScalar`, `isRangeValue`, `between` parsing) or
  the time-series utilities (`isoDate`, `toNumber`, `stringifyKey`, `toDate`,
  `sumValues`, `buildDisplaySql`, row cap) — these now live in
  `core/src/adapters/filter-coerce.ts` and `core/src/adapters/time-series.ts`.
  Likewise the six ORM-backed system stores share one set of row → domain mappers
  in `core/src/system/row-mappers.ts` instead of maintaining duplicates in
  `system-prisma` and `system-drizzle`. Behaviour is unchanged; adapter-specific
  pieces (Prisma `where` objects, Drizzle SQL builders, top-N/`__other__`
  bucketing, the config scope-id sentinel) stay in their adapters.
- Updated dependencies [[`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2), [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2), [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2)]:
  - @modern-admin/core@0.3.0

## 0.2.1

### Patch Changes

- [`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Republish with correct internal dependency ranges. 0.2.0 was published with internal `@modern-admin/*` dependencies pinned to the stale exact version `0.1.1` (bun substitutes `workspace:` ranges from a bun.lock that `changeset version` had not refreshed), which broke consumers with nested-copy resolution errors (`Export named 'recordsTag' not found`). Internal ranges are now published as `^<version>` (`workspace:^`), the release pipeline syncs bun.lock workspace versions after versioning, and publishing aborts if a packed tarball carries a wrong internal range.

- [`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92) Thanks [@SergiyIva](https://github.com/SergiyIva)! - fixed changeset version upgrade of packages

- Updated dependencies [[`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92)]:
  - @modern-admin/core@0.2.1

## 0.2.0

### Patch Changes

- Updated dependencies [[`64f17a6`](https://github.com/modern-admin/modern-admin/commit/64f17a63626ab2990aee38fb035469aed8992e99)]:
  - @modern-admin/core@0.2.0

## 0.1.1

### Patch Changes

- [`c151019`](https://github.com/modern-admin/modern-admin/commit/c151019f159f41c1574ae6993f582bfd21987983) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add npm package metadata: a per-package README (install + links back to the Modern Admin repo) plus `homepage` and `keywords` fields for better discoverability on npm.

- Updated dependencies [[`c151019`](https://github.com/modern-admin/modern-admin/commit/c151019f159f41c1574ae6993f582bfd21987983)]:
  - @modern-admin/core@0.1.1
