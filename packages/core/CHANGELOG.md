# @modern-admin/core

## 0.17.2

### Patch Changes

- [#196](https://github.com/modern-admin/modern-admin/pull/196) [`3722c42`](https://github.com/modern-admin/modern-admin/commit/3722c42b36cb3f2aa0eb49aa0e2f14e0f7152e8b) Thanks [@zingerman-dev](https://github.com/zingerman-dev)! - Publish complete relative import specifiers so the packages load in plain Node ESM and keep their types under `moduleResolution: nodenext`.

- [#191](https://github.com/modern-admin/modern-admin/pull/191) [`76d0443`](https://github.com/modern-admin/modern-admin/commit/76d044362eaf8dd0c3eaef87774b23f71cb6db29) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the NestJS, Better Auth, BullMQ, Redis, AI SDK, S3, and WebSocket dependencies.
  Refresh Radix UI, Tiptap, form tooling, and Vite, including the versions used by new
  scaffolds. Update TypeScript and Bun types across the workspaces.

## 0.17.1

### Patch Changes

- [#189](https://github.com/modern-admin/modern-admin/pull/189) [`69a8f82`](https://github.com/modern-admin/modern-admin/commit/69a8f822e5c4fd7feb6c10bffd6e9e91c6a59198) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Preview selected records for bulk edit by intersecting the selection with the current filters. Keep the 5,000-row limit for all-matching previews.
  
  Retire finished entries from the shared upload sweeper. Retain removal markers separately so late saves still reject deleted uploads without scanning their history.

## 0.17.0

### Minor Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Create, preview, revise and download HTML reports and slide decks from AI assistant chat. Documents support themes, grid layouts, authorized data visualizations, offline playback and browser printing.
  
  Keep report navigation inside the preview and fit each slide to a single PDF page. Match comparison rows and percentage units consistently, and scope assistant history and document lookup to the active organization before applying limits.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add an activity side panel with unread notifications and recent background exports, bulk edits, assistant tasks, and media tasks. Open it from the notification bell on any admin screen. Existing job permissions apply to cancellation, retry, reports, and downloads.
  
  Add per-user analytics alerts with consecutive measurement windows, recovery notifications, and a configurable repeat interval. Alerts use the dashboard metric's source aggregation and a current identity resolved with `analyticsAlerts.resolveCurrentAdmin` or the background export resolver. Alert rules and read markers use the existing configuration store's atomic writes. Hosts can inject `AnalyticsAlertsService` to provision example rules.
  
  Wrap tab strips to fit narrow layouts without scrollbars.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add background bulk edit for selected or filtered records. Preview a fixed set of records and sample changes, exclude records, apply edits through normal action hooks, and inspect per-record outcomes including concurrency conflicts.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add CSV import with column mapping, write-free validation, duplicate handling, and per-row results. Add durable CSV and JSON export jobs with progress, cancellation, retry, and expiring downloads. Export files use standard CSV and JSON formats.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in organization context, row ownership checks for Prisma and Drizzle, and a per-tab organization picker. Scope resource actions, configuration, audit and history reads, analytics, cached responses, data transfers, and realtime delivery to the verified organization. Existing single-organization hosts keep their schema. For tenant audit logs and webhooks, add the corresponding nullable `tenantId` columns in Prisma or use `tenantSystemTables()` in Drizzle before enabling those stores.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add developer diagnostics, safe CLI generators, and dependency upgrade plans. Export runner-neutral adapter contract tests. Add opt-in optimistic record versions and a resource recycle bin with restore and attachment preservation.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in Kanban and Calendar resource views. Preserve resource filters and saved layouts, group records into Kanban lanes with optional permission-aware moves, and browse records by calendar month.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add a role permissions matrix with wildcard inheritance, change review, and effective access previews for individual records. Add server-backed personal and shared list views with reusable links, filters, column layouts, sorting, and page sizes.
  
  Shared view publication defaults to the `admin` role and can be configured with `savedViewShareRoles` in the Nest module.

### Patch Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Polish resource list controls, Kanban cards, and the calendar agenda. Improve the CSV import, export, and bulk edit dialogs for narrow and wide layouts.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Isolate cached role permissions per deployment and use organization context when computing action access and activity features. Check archive permissions against the target record, verify previewed CSV targets before updating, reject unsafe numeric import keys, and protect shared media files when editing or deleting JSON-backed records.
  
  Use the verified organization for property access in API responses and transfers. Separate background export and bulk edit queues by deployment namespace. Reject CSV numeric cells that would lose precision, use draft role permissions in nested access checks, validate media providers during late resource registration, and reuse loaded archive rows during permission checks.
  
  Resolve foreign keys that include the organization column within the verified organization. Isolate AI assistant queues and task claims by deployment namespace. Use the standard workspace range for the new documents dependencies.
  
  Translate the accessible names of close buttons in the new admin dialogs.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Resolve roles in generated Prisma apps and deny access when a configured role matrix is missing. Invalidate resource caches after custom submissions by default. Use atomic storage for shared dashboard saves and reject conflicting revisions. Track pending uploads in a shared store, scope drafts to the signed-in operator, and export standard JSON and CSV.
  
  Existing users with role enforcement need a registered roles resource and a permission matrix for each assigned role. Dashboard API callers should send the quoted revision from GET in the If-Match header on PUT. Hosts can use pendingStore to enable multi-replica upload cleanup.

## 0.16.1

### Patch Changes

- [#181](https://github.com/modern-admin/modern-admin/pull/181) [`705f340`](https://github.com/modern-admin/modern-admin/commit/705f340450ecc23d0489a6166c381a84b80e4635) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Invalidate dependent analytics rollups after database cascades so charts drop deleted rows.

## 0.16.0

### Minor Changes

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Allow the AI assistant to present summaries, steps, notices, choices, forms, metrics, tables and charts in chat through A2UI. Validate replies against the original prompt and use data from the current turn's authorized queries for analytics. Restore previous cards with chat history.
  
  The assistant can attach up to 10 MiB of downloadable Markdown reports and notes per chat reply, including tables from authorized queries. Downloads remain available in chat history.

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Let the AI assistant inspect chart sources, preview aggregate series and manage all dashboard chart settings, tabs and grid positions with dashboard editing permissions. Share field selection, time windows and grid calculations with the chart builder.

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Stage assistant dashboard edits in a private draft for each turn. The A2UI review card shows individual changes and the full dashboard before and after the edit. Only the requesting dashboard editor can apply, discard or undo the proposal. A later dashboard save invalidates outstanding actions.
  
  Built-in configuration stores support conditional writes across workers. Custom stores can implement `compareAndSet` for the same protection across processes. Custom clients can use `reviewAssistantDashboard` to open a task's preview and send decisions.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add stat, gauge and bar gauge panels and a dashboard layout editor with drag, resize and keyboard controls. Existing charts retain their initial order and width until a grid layout is saved.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Support live monitoring dashboards with sub-day windows, first/last readings, deltas, per-second rates, percentiles, boolean availability, compact heartbeat strips, state timelines, heatmaps, thresholds and explicit missing-data policies.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in daily and hourly dashboard rollups, scheduled backfill, scoped reads and targeted invalidation. To persist rollups, apply the new MaAnalyticsState and MaAnalyticsRollup models or the corresponding Drizzle tables and pass the system analyticsRollupStore to Modern Admin.

### Patch Changes

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - When a dashboard chart grows wider, shift neighboring charts to the right while they fit. Move a chart down only when it reaches the edge and needs more space.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Aggregate full chart windows beyond 100,000 rows, rank grouped series in SQL, and use disjoint comparison periods. Adapt chart granularity to long date ranges and display the effective step.

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fix assistant search and pagination, scope tool metadata to accessible resources, and protect chat history and provider settings. Deduplicate chat submissions and worker deliveries, and ignore late replies after switching chats. Custom queue workers that schedule retries should pass `true` as the second argument to `runChatJob` on attempts that will be retried.
  
  Use the optional `aiAssistant.resolveCurrentAdmin` callback to refresh roles and tenant claims before processing a queued chat request.
  
  Finish stalled assistant jobs with a failure if the worker has already started executing tools, and record a diagnostic status in the worker logs.

## 0.14.0

### Patch Changes

- [#119](https://github.com/modern-admin/modern-admin/pull/119) [`4e38081`](https://github.com/modern-admin/modern-admin/commit/4e38081103a9ec826385f13dcbefd6df8e38b065) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update runtime dependencies and Bun/Node development types, keeping queue peers and generated host dependencies aligned.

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

## 0.12.0

### Minor Changes

- [#101](https://github.com/modern-admin/modern-admin/pull/101) [`6a24e6d`](https://github.com/modern-admin/modern-admin/commit/6a24e6d6e0fcfac2f17b38191ac7543912773ed1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Support virtual related tables and typed filters through chains of scalar references, preserving permissions, hooks, pagination and export. Recheck relation membership on reads and refresh dependent client lists after mutations. Add translated labels and validation errors in all locales.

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

## 0.11.0

### Minor Changes

- [#73](https://github.com/modern-admin/modern-admin/pull/73) [`9ec58d8`](https://github.com/modern-admin/modern-admin/commit/9ec58d8945d3b2aa1f720d371cef371900db1def) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Remove the periodic cache metrics log from `CacheRuntime`. The 10-minute
  interval called `stats(true)`, which silently reset the counters served by
  `GET /cache` and the admin cache page, and duplicated data that endpoint
  already exposes. The `metricsLogIntervalMs` option is gone; drop it from
  `ModernAdmin({ cacheRuntime })`.

### Patch Changes

- [#63](https://github.com/modern-admin/modern-admin/pull/63) [`f0aa056`](https://github.com/modern-admin/modern-admin/commit/f0aa0564aae700ca7b83746087bf6fb7911e3dc6) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update @types/bun to 1.4.2, bullmq to 6.3.8, @types/node to 26.6.2, @changesets/changelog-github to 1.0.1, @changesets/cli to 3.0.3, zod to 4.6.5, jose to 6.2.12, @scalar/nestjs-api-reference to 1.2.19, lucide-react to 1.47.0, dompurify to 3.4.15, marked to 18.0.13 and validate compatibility with the current stable releases.

- [#76](https://github.com/modern-admin/modern-admin/pull/76) [`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Render action controls according to the current principal's permissions.
  
  The role matrix and the API-key allowlist were only enforced inside
  `invoke()`, so `ResourceJSON.actions` and `RecordJSON.recordActions` still
  advertised actions the principal could not run — a read-only role saw New /
  Edit / Delete buttons that answered 403 on click.
  
  `ModernAdmin.toJSON(currentAdmin)` and the per-record annotation now run the
  same gates the pipeline does, and `annotateRecordActions` reports an empty
  array (instead of omitting the field) when every action is denied, so the
  client cannot fail open on it. On the client, list, show, edit and wizard
  pages consult the resulting verdict through the new `isRecordActionAllowed`
  helper: denied controls are not rendered, and a row whose record may be
  neither edited nor viewed is inert rather than navigating into a dead end.

## 0.10.0

### Minor Changes

- [#44](https://github.com/modern-admin/modern-admin/pull/44) [`86b07c4`](https://github.com/modern-admin/modern-admin/commit/86b07c45dc99542f0377d86847c3b9636666e16a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add collision-free structured filter criteria across core, REST, React, dashboards, and GraphQL. New clients keep operators separate from user values, while core continues to read legacy operator-prefixed strings. Structured numeric and date ranges are translated consistently by both ORM adapters. Prisma empty/non-empty filters now respect database nullability, including required references. GraphQL replaces the legacy `filter` argument with a typed `where` argument. Remove the unused server-branding `logo` and `theme` options.

### Patch Changes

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

## 0.9.0

### Minor Changes

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add webhook-driven API Stock image and video generation, dynamic model forms, private task updates, explicit paid-request confirmation, upload-backed record application, product-card actions, and AI assistant media drafts.

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Gate creation UI by the server-advertised `new` action and show a forbidden state for direct creation URLs when the action is unavailable.
  
  Add creation-specific property visibility and ordering through `isVisible.new` and `newProperties`, with backwards-compatible fallback to the edit view, and replace empty creation/edit forms with a localized empty state without a submit action.

- [#36](https://github.com/modern-admin/modern-admin/pull/36) [`e6d85ae`](https://github.com/modern-admin/modern-admin/commit/e6d85ae69aa955b56f385fa20b451cb3766d3c29) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Close media generation apply/cancel/budget race conditions.
  
  - **Apply is serialized per task.** Two overlapping apply requests for the same
    task could both pass the `output.applied` guard and upload/edit twice; they
    are chained in-process and the second observes the first's marker.
  - **Completion never overwrites cancellation.** `IAiTaskStore.updateStatus`
    gains an optional `expectedStatus` guard so a status write is applied
    atomically only while the task is still in one of the expected states (a
    `WHERE status IN (…)` predicate for SQL stores, a synchronous check-and-set
    in memory). `applyProviderResult` uses it, so a cancel that lands while a
    provider status request is in flight can no longer resurrect the task as
    succeeded/failed — including across nodes on the webhook path.
  - **The monthly budget reserves before it checks, one request at a time.** The
    task is enqueued with its estimated cost before the budget is summed, and
    per-user reservations are serialized so concurrent requests near the limit are
    admitted one-by-one — exactly one is accepted rather than all overspending or
    all rejecting. A rejected reservation is failed so its cost stops counting.

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Support media generation without a public webhook in local development. When
  `webhookBaseUrl` is not configured and `NODE_ENV` is not `production`, the
  server submits the provider request without a webhook and polls `getStatus`
  until the task finishes, instead of failing with a `412` Precondition Failed.
  In production the webhook remains mandatory: a missing `webhookBaseUrl` is
  rejected up front, before any task is created. `MediaGenerationCreateInput.webhookUrl`
  is now optional. The poll loop re-checks the task status before applying a
  provider result, so cancelling ("stop waiting") while a `getStatus` request is
  in flight can no longer resurrect the task into `succeeded`. On startup the
  service re-arms polling for any webhook-less task still `running`, so a process
  restart (frequent in local `--watch` dev) no longer freezes it forever.

- [#38](https://github.com/modern-admin/modern-admin/pull/38) [`eb83e7a`](https://github.com/modern-admin/modern-admin/commit/eb83e7a9544faef49416d4510a8d21ed6ea6b565) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Move persistent history pruning out of action hooks and into a BullMQ-backed
  retention cron task. Add equivalent `keepDays`/global `keepLast` retention for
  action logs, including memory, Prisma, and Drizzle store implementations.

## 0.8.0

### Minor Changes

- [#21](https://github.com/modern-admin/modern-admin/pull/21) [`b8ad7c2`](https://github.com/modern-admin/modern-admin/commit/b8ad7c2f97a84fe02c66c6992d4d11d0b65e44b9) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add injectable LLM, admin-client, authentication-route, telemetry, and AI queue
  boundaries; move the shared framework DI token to core; decouple GraphQL from
  the REST transport; and make upload transport dependencies optional peers.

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

## 0.6.0

### Patch Changes

- [`3d2a207`](https://github.com/modern-admin/modern-admin/commit/3d2a2077a466e87da55bf162dcafdb9a8b9bd652) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Refresh the monorepo to the latest stable dependency lines, including
  TypeScript 7, Vite 8.2, TanStack Table 9, BullMQ 6, ioredis 6, Prisma 7.9,
  NestJS 11.2, and the current React/UI toolchain. The table integration now
  uses TanStack Table 9's explicit feature API, and the queue lock processor uses
  BullMQ 6's backend client API. TypeScript 6 remains installed only as the
  temporary JavaScript Compiler API compatibility layer required by ESLint and
  declaration tooling while project compilation runs on TypeScript 7.

## 0.5.0

### Minor Changes

- [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Harden server caching across processes and expose cache observability.

  - Route all framework reads, writes, and invalidations through a fail-open
    `CacheRuntime` with tag-generation fencing, invalidation retry/quarantine,
    TTL jitter, metrics, and optional distributed single-flight locks.
  - Make Redis value/tag/reverse-index writes atomic, add cross-instance tag
    epochs, token-safe locks, exact delete/overwrite cleanup, and monotonic tag
    TTLs.
  - Version and canonicalize action and HTTP keys, fix bounded in-memory LRU tag
    semantics, and actively revoke cached role permissions across replicas.
  - Scope HTTP entries per principal, bypass dynamic access predicates, and tie
    cached responses to role-permission invalidation.
  - Add protected cache stats/reset/resource-invalidation endpoints and a
    localized Cache diagnostics screen.

- [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Harden server caching across processes and expose cache observability.

- [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5) Thanks [@SergiyIva](https://github.com/SergiyIva)! - List view refresh now bypasses the server cache

  The refresh button used to only refetch the client-side query — within the
  HTTP/action cache TTL the server replayed the very entry the user was trying
  to get past, so "refresh" could show stale rows.

  It now sends `Cache-Control: no-cache`, which the REST layer forwards as
  `ActionRequest.refresh`. The list action reads straight from the database,
  compares the result with what was cached, and — only when the rows actually
  moved — invalidates the resource's server-side caches (list, records and
  dependent resources) before storing the fresh response. Unchanged data is
  served as-is, so a refresh no longer costs neighbouring cached scopes.

  - `core`: `CacheRuntimeReadOptions` gains `refresh` / `onChanged`;
    `ActionRequest` gains `refresh`.
  - `nest`: the HTTP cache interceptor honours `Cache-Control: no-cache`
    (`x-cache: REVALIDATED`) instead of serving a HIT.
  - `react`: `AdminClient.list()` takes `{ refresh }`, and the new
    `useRefreshRecords()` hook drives the list view's refresh button and `R`
    hotkey.

## 0.4.1

### Patch Changes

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

## 0.3.5

### Patch Changes

- [`fecfa57`](https://github.com/modern-admin/modern-admin/commit/fecfa57a818df221ed21c4bc7ecc12f0a99dbd83) Thanks [@SergiyIva](https://github.com/SergiyIva)! - fixed flat array

- [`fecfa57`](https://github.com/modern-admin/modern-admin/commit/fecfa57a818df221ed21c4bc7ecc12f0a99dbd83) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fixed `unflatten()` destroying JSON objects with numeric keys. `{ '6': …, '10': …, default: … }` was rebuilt as an array (the first numeric segment decided the container type), and the remaining non-numeric keys landed in `arr[NaN]` — properties `JSON.stringify()` drops, so the values were lost on save. The container type is now decided per path over all of its children: an array only when every sibling segment is an index.

## 0.3.4

### Patch Changes

- [`596ad7d`](https://github.com/modern-admin/modern-admin/commit/596ad7dd27ec3da2538afcbeb342cac1e707c8e5) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fixed sidebar animations performance and resource actions config

## 0.3.3

### Patch Changes

- [`e92a998`](https://github.com/modern-admin/modern-admin/commit/e92a9983cdd14125ebb4dd0cd9f8062216d18a5c) Thanks [@SergiyIva](https://github.com/SergiyIva)! - column order fix

## 0.3.2

### Patch Changes

- [`cdc8639`](https://github.com/modern-admin/modern-admin/commit/cdc86393f211e8d10b856d9091baa910a11e739f) Thanks [@SergiyIva](https://github.com/SergiyIva)! - enhanced chart builder functionality

## 0.3.0

### Minor Changes

- [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - History revisions now support retention and redact secrets by default.

  - `IHistoryStore` gains an optional `prune(retention)` method and a new
    `HistoryRetention` type (`keepLast`, `keepDays`). `MemoryHistoryStore`
    takes a retention policy in its constructor and self-trims on append
    (per-record ring buffer + age cutoff), so the default in-memory store no
    longer grows unbounded — it previously kept two full snapshots per
    revision forever.
  - `historyFeature` / `historyPlugin` accept `keepLast` and `keepDays`,
    passed to the default store and enforced after every append on any store
    that implements `prune`.
  - The in-memory fallback now logs a one-time warning outside tests when no
    persistent store is configured.
  - Snapshots exclude secrets by default: `password`-typed properties and
    statically inaccessible properties (`isAccessible: false`) are stripped
    from `snapshot` / `snapshotBefore`. Opt back in with `includeSecrets: true`.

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

## 0.2.1

### Patch Changes

- [`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Republish with correct internal dependency ranges. 0.2.0 was published with internal `@modern-admin/*` dependencies pinned to the stale exact version `0.1.1` (bun substitutes `workspace:` ranges from a bun.lock that `changeset version` had not refreshed), which broke consumers with nested-copy resolution errors (`Export named 'recordsTag' not found`). Internal ranges are now published as `^<version>` (`workspace:^`), the release pipeline syncs bun.lock workspace versions after versioning, and publishing aborts if a packed tarball carries a wrong internal range.

## 0.2.0

### Minor Changes

- [`64f17a6`](https://github.com/modern-admin/modern-admin/commit/64f17a63626ab2990aee38fb035469aed8992e99) Thanks [@SergiyIva](https://github.com/SergiyIva)! - cache layer, realtime updates and bundle enhanced

## 0.1.1

### Patch Changes

- [`c151019`](https://github.com/modern-admin/modern-admin/commit/c151019f159f41c1574ae6993f582bfd21987983) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add npm package metadata: a per-package README (install + links back to the Modern Admin repo) plus `homepage` and `keywords` fields for better discoverability on npm.
