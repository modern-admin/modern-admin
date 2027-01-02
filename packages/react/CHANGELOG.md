# @modern-admin/react

## 0.18.1

### Patch Changes

- [#202](https://github.com/modern-admin/modern-admin/pull/202) [`1f075e1`](https://github.com/modern-admin/modern-admin/commit/1f075e12eb0e673377d2aad234cd182da49c3bc4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the service template to Prisma CLI 8.0.2 and NestJS 12.8.0. Add support for
  GraphQL 17.2, BullMQ 6.9.13, AI SDK 7.1.23 and AWS SDK for S3 3.1200.0 while
  keeping previously supported peer versions. Refresh the form, editor, icon,
  Markdown, HTML sanitization and JOSE dependencies.
- Updated dependencies [[`1f075e1`](https://github.com/modern-admin/modern-admin/commit/1f075e12eb0e673377d2aad234cd182da49c3bc4)]:
  - @modern-admin/documents@0.18.1
  - @modern-admin/ui@0.18.1

## 0.18.0

### Patch Changes

- [#199](https://github.com/modern-admin/modern-admin/pull/199) [`6868a18`](https://github.com/modern-admin/modern-admin/commit/6868a18dcfd103f29977cdcc5ab526976c6e87a2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update NestJS, Better Auth, BullMQ, the AI SDK, A2UI, Radix UI, TanStack, and Vite
  to newer stable releases. Keep previously supported peer versions and add the
  new versions to the supported ranges. Refresh the corresponding scaffold dependencies.
  
  Keep the AI assistant panel open when reopened during its exit animation, and
  restore keyboard focus to the launcher when the panel closes.
- Updated dependencies [[`6868a18`](https://github.com/modern-admin/modern-admin/commit/6868a18dcfd103f29977cdcc5ab526976c6e87a2)]:
  - @modern-admin/documents@0.18.0
  - @modern-admin/ui@0.18.0

## 0.17.2

### Patch Changes

- [#197](https://github.com/modern-admin/modern-admin/pull/197) [`5f84162`](https://github.com/modern-admin/modern-admin/commit/5f841626427b68330e4dc283bb19a763d5c5449a) Thanks [@zingerman-dev](https://github.com/zingerman-dev)! - Show the label of an `availableValues` option in lists and on the record page instead of the stored value.

- [#191](https://github.com/modern-admin/modern-admin/pull/191) [`76d0443`](https://github.com/modern-admin/modern-admin/commit/76d044362eaf8dd0c3eaef87774b23f71cb6db29) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the NestJS, Better Auth, BullMQ, Redis, AI SDK, S3, and WebSocket dependencies.
  Refresh Radix UI, Tiptap, form tooling, and Vite, including the versions used by new
  scaffolds. Update TypeScript and Bun types across the workspaces.

- [#193](https://github.com/modern-admin/modern-admin/pull/193) [`24a3e43`](https://github.com/modern-admin/modern-admin/commit/24a3e435d07af8b7db22e34b31e582a47539008a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Keep dashboard group tabs on one row with horizontal scrolling when they overflow.

- [#194](https://github.com/modern-admin/modern-admin/pull/194) [`a240989`](https://github.com/modern-admin/modern-admin/commit/a2409898812634313b60e783764b23579d675c7a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Use a shorter localized label for the saved views button and show it on mobile.
- Updated dependencies [[`3722c42`](https://github.com/modern-admin/modern-admin/commit/3722c42b36cb3f2aa0eb49aa0e2f14e0f7152e8b), [`76d0443`](https://github.com/modern-admin/modern-admin/commit/76d044362eaf8dd0c3eaef87774b23f71cb6db29), [`a240989`](https://github.com/modern-admin/modern-admin/commit/a2409898812634313b60e783764b23579d675c7a)]:
  - @modern-admin/core@0.17.2
  - @modern-admin/documents@0.17.2
  - @modern-admin/i18n@0.17.2
  - @modern-admin/ui@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [[`69a8f82`](https://github.com/modern-admin/modern-admin/commit/69a8f822e5c4fd7feb6c10bffd6e9e91c6a59198)]:
  - @modern-admin/core@0.17.1
  - @modern-admin/documents@0.17.1

## 0.17.0

### Minor Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Create, preview, revise and download HTML reports and slide decks from AI assistant chat. Documents support themes, grid layouts, authorized data visualizations, offline playback and browser printing.
  
  Keep report navigation inside the preview and fit each slide to a single PDF page. Match comparison rows and percentage units consistently, and scope assistant history and document lookup to the active organization before applying limits.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add an activity side panel with unread notifications and recent background exports, bulk edits, assistant tasks, and media tasks. Open it from the notification bell on any admin screen. Existing job permissions apply to cancellation, retry, reports, and downloads.
  
  Add per-user analytics alerts with consecutive measurement windows, recovery notifications, and a configurable repeat interval. Alerts use the dashboard metric's source aggregation and a current identity resolved with `analyticsAlerts.resolveCurrentAdmin` or the background export resolver. Alert rules and read markers use the existing configuration store's atomic writes. Hosts can inject `AnalyticsAlertsService` to provision example rules.
  
  Wrap tab strips to fit narrow layouts without scrollbars.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add background bulk edit for selected or filtered records. Preview a fixed set of records and sample changes, exclude records, apply edits through normal action hooks, and inspect per-record outcomes including concurrency conflicts.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fill empty count and sum buckets with zero by default at minute and hour resolution. Open the resource list from an observed count point with the point's UTC interval and group filters, and keep the dashboard tab in browser history.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add CSV import with column mapping, write-free validation, duplicate handling, and per-row results. Add durable CSV and JSON export jobs with progress, cancellation, retry, and expiring downloads. Export files use standard CSV and JSON formats.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in organization context, row ownership checks for Prisma and Drizzle, and a per-tab organization picker. Scope resource actions, configuration, audit and history reads, analytics, cached responses, data transfers, and realtime delivery to the verified organization. Existing single-organization hosts keep their schema. For tenant audit logs and webhooks, add the corresponding nullable `tenantId` columns in Prisma or use `tenantSystemTables()` in Drizzle before enabling those stores.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add developer diagnostics, safe CLI generators, and dependency upgrade plans. Export runner-neutral adapter contract tests. Add opt-in optimistic record versions and a resource recycle bin with restore and attachment preservation.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in Kanban and Calendar resource views. Preserve resource filters and saved layouts, group records into Kanban lanes with optional permission-aware moves, and browse records by calendar month.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add a role permissions matrix with wildcard inheritance, change review, and effective access previews for individual records. Add server-backed personal and shared list views with reusable links, filters, column layouts, sorting, and page sizes.
  
  Shared view publication defaults to the `admin` role and can be configured with `savedViewShareRoles` in the Nest module.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Resize the AI assistant panel from its left edge on wider screens using a pointer or the keyboard.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add a shared media library to file fields. Editors can upload to a persistent catalog, search and reuse files, and check references in records they can access.

### Patch Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Keep focus rings visible in the permissions matrix and drop target highlights visible on Kanban boards.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Polish resource list controls, Kanban cards, and the calendar agenda. Improve the CSV import, export, and bulk edit dialogs for narrow and wide layouts.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Isolate cached role permissions per deployment and use organization context when computing action access and activity features. Check archive permissions against the target record, verify previewed CSV targets before updating, reject unsafe numeric import keys, and protect shared media files when editing or deleting JSON-backed records.
  
  Use the verified organization for property access in API responses and transfers. Separate background export and bulk edit queues by deployment namespace. Reject CSV numeric cells that would lose precision, use draft role permissions in nested access checks, validate media providers during late resource registration, and reuse loaded archive rows during permission checks.
  
  Resolve foreign keys that include the organization column within the verified organization. Isolate AI assistant queues and task claims by deployment namespace. Use the standard workspace range for the new documents dependencies.
  
  Translate the accessible names of close buttons in the new admin dialogs.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Resolve roles in generated Prisma apps and deny access when a configured role matrix is missing. Invalidate resource caches after custom submissions by default. Use atomic storage for shared dashboard saves and reject conflicting revisions. Track pending uploads in a shared store, scope drafts to the signed-in operator, and export standard JSON and CSV.
  
  Existing users with role enforcement need a registered roles resource and a permission matrix for each assigned role. Dashboard API callers should send the quoted revision from GET in the If-Match header on PUT. Hosts can use pendingStore to enable multi-replica upload cleanup.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Keep the admin session during temporary API outages. Retry the session check and share demo sign-in recovery across concurrent requests. Keep saved demo credentials when recovery fails temporarily.
- Updated dependencies [[`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346)]:
  - @modern-admin/core@0.17.0
  - @modern-admin/documents@0.17.0
  - @modern-admin/i18n@0.17.0
  - @modern-admin/ui@0.17.0

## 0.16.1

### Patch Changes

- Updated dependencies [[`705f340`](https://github.com/modern-admin/modern-admin/commit/705f340450ecc23d0489a6166c381a84b80e4635)]:
  - @modern-admin/core@0.16.1

## 0.16.0

### Minor Changes

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Allow the AI assistant to present summaries, steps, notices, choices, forms, metrics, tables and charts in chat through A2UI. Validate replies against the original prompt and use data from the current turn's authorized queries for analytics. Restore previous cards with chat history.
  
  The assistant can attach up to 10 MiB of downloadable Markdown reports and notes per chat reply, including tables from authorized queries. Downloads remain available in chat history.

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Stage assistant dashboard edits in a private draft for each turn. The A2UI review card shows individual changes and the full dashboard before and after the edit. Only the requesting dashboard editor can apply, discard or undo the proposal. A later dashboard save invalidates outstanding actions.
  
  Built-in configuration stores support conditional writes across workers. Custom stores can implement `compareAndSet` for the same protection across processes. Custom clients can use `reviewAssistantDashboard` to open a task's preview and send decisions.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add stat, gauge and bar gauge panels and a dashboard layout editor with drag, resize and keyboard controls. Existing charts retain their initial order and width until a grid layout is saved.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Support live monitoring dashboards with sub-day windows, first/last readings, deltas, per-second rates, percentiles, boolean availability, compact heartbeat strips, state timelines, heatmaps, thresholds and explicit missing-data policies.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in daily and hourly dashboard rollups, scheduled backfill, scoped reads and targeted invalidation. To persist rollups, apply the new MaAnalyticsState and MaAnalyticsRollup models or the corresponding Drizzle tables and pass the system analyticsRollupStore to Modern Admin.

### Patch Changes

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Let the AI assistant inspect chart sources, preview aggregate series and manage all dashboard chart settings, tabs and grid positions with dashboard editing permissions. Share field selection, time windows and grid calculations with the chart builder.

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Disable horizontal scrolling in dashboard chart cards when chart content overflows.

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - When a dashboard chart grows wider, shift neighboring charts to the right while they fit. Move a chart down only when it reaches the edge and needs more space.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Aggregate full chart windows beyond 100,000 rows, rank grouped series in SQL, and use disjoint comparison periods. Adapt chart granularity to long date ranges and display the effective step.

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fix assistant search and pagination, scope tool metadata to accessible resources, and protect chat history and provider settings. Deduplicate chat submissions and worker deliveries, and ignore late replies after switching chats. Custom queue workers that schedule retries should pass `true` as the second argument to `runChatJob` on attempts that will be retried.
  
  Use the optional `aiAssistant.resolveCurrentAdmin` callback to refresh roles and tenant claims before processing a queued chat request.
  
  Finish stalled assistant jobs with a failure if the worker has already started executing tools, and record a diagnostic status in the worker logs.

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Keep dragged dashboard charts under the pointer and animate the final snap without jumping toward the grid origin. Show the drop target, reduce jitter near cell boundaries, and move neighboring charts without re-rendering their contents on every grid step. Honor reduced motion preferences.
- Updated dependencies [[`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4)]:
  - @modern-admin/core@0.16.0
  - @modern-admin/i18n@0.16.0
  - @modern-admin/ui@0.16.0

## 0.15.2

### Patch Changes

- [#173](https://github.com/modern-admin/modern-admin/pull/173) [`7ac941c`](https://github.com/modern-admin/modern-admin/commit/7ac941c1a9ba53118dda148ac2d5beceabfe0005) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Refresh stable dependencies across the framework. This includes Better Auth,
  the AI SDK, BullMQ, ioredis, GraphQL WebSocket support, Radix UI, Tiptap, and Vite.
  Align generated projects and custom UI workspaces with the updated dependencies,
  and use Redis 8.12.1 in the generated Compose configuration.

- [#175](https://github.com/modern-admin/modern-admin/pull/175) [`950075c`](https://github.com/modern-admin/modern-admin/commit/950075c4d225fd43ced2693ba4d5f0b25791b260) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the AI SDK integrations, BullMQ, S3 support, GraphQL WebSocket transport,
  form resolvers, icons, and date picker. The scaffold now uses Redis 8.12.2.
- Updated dependencies [[`7ac941c`](https://github.com/modern-admin/modern-admin/commit/7ac941c1a9ba53118dda148ac2d5beceabfe0005), [`950075c`](https://github.com/modern-admin/modern-admin/commit/950075c4d225fd43ced2693ba4d5f0b25791b260)]:
  - @modern-admin/ui@0.15.2

## 0.15.1

### Patch Changes

- [#162](https://github.com/modern-admin/modern-admin/pull/162) [`cf49fc0`](https://github.com/modern-admin/modern-admin/commit/cf49fc059b9b72cfa25a0683e160ee2e1723ebcc) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update runtime and peer dependencies, including Better Auth, NestJS, the AI SDK,
  BullMQ, ioredis, Tiptap, and Vite. Align generated app and custom UI dependencies
  with the framework. New scaffolded projects use PostgreSQL 19 and Redis 8.12 for
  local development.
- Updated dependencies [[`cf49fc0`](https://github.com/modern-admin/modern-admin/commit/cf49fc059b9b72cfa25a0683e160ee2e1723ebcc)]:
  - @modern-admin/ui@0.15.1

## 0.15.0

### Minor Changes

- [#132](https://github.com/modern-admin/modern-admin/pull/132) [`4d87465`](https://github.com/modern-admin/modern-admin/commit/4d87465b3f02258f11496e0cabc625a25c84a5d4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add configurable OIDC SSO login with authentik setup instructions, verified ID tokens,
  explicit provisioning, provider display names, translated login errors and SSO-only
  password endpoint configuration in generated hosts.

### Patch Changes

- [#144](https://github.com/modern-admin/modern-admin/pull/144) [`e5e7034`](https://github.com/modern-admin/modern-admin/commit/e5e7034b7cdd81682bbcbdbdf86ceca92f27af52) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update Better Auth, NestJS, GraphQL WebSocket, React Hook Form, Tiptap, Vite, and the AI SDK.
  Keep the generated app's dependency pins aligned with the published packages.
- Updated dependencies [[`e5e7034`](https://github.com/modern-admin/modern-admin/commit/e5e7034b7cdd81682bbcbdbdf86ceca92f27af52), [`4d87465`](https://github.com/modern-admin/modern-admin/commit/4d87465b3f02258f11496e0cabc625a25c84a5d4)]:
  - @modern-admin/ui@0.15.0
  - @modern-admin/i18n@0.15.0

## 0.14.2

### Patch Changes

- [#130](https://github.com/modern-admin/modern-admin/pull/130) [`1ad00ac`](https://github.com/modern-admin/modern-admin/commit/1ad00ac0653a580f0d0ce27dd2b191ec64cc0e2d) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Generate host dependencies from each framework package's prepared release version
  instead of the CLI version, keeping independently versioned packages installable.
  Synchronize the generator's version catalog during release preparation and use it
  for custom UI setup defaults. Add leading action icons to the UI kit gallery.

## 0.14.1

### Patch Changes

- [#128](https://github.com/modern-admin/modern-admin/pull/128) [`c4a4411`](https://github.com/modern-admin/modern-admin/commit/c4a44111ac74b64fe2e7c23ebb5dd0898b43f7f8) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update external dependencies to their latest stable releases, including NestJS,
  GraphQL, Better Auth, BullMQ, the AI SDK, Tiptap, and the frontend toolchain. Keep
  peer requirements, generated host and custom UI dependencies, and installation
  instructions aligned. Refresh transitive dependencies and the ProseMirror model
  override; update Playwright and its matching CI image together.
- Updated dependencies [[`c4a4411`](https://github.com/modern-admin/modern-admin/commit/c4a44111ac74b64fe2e7c23ebb5dd0898b43f7f8), [`96b3665`](https://github.com/modern-admin/modern-admin/commit/96b36656d915a663d42ee7d6e901ecda31295205)]:
  - @modern-admin/ui@0.14.1

## 0.14.0

### Minor Changes

- [#125](https://github.com/modern-admin/modern-admin/pull/125) [`b9849af`](https://github.com/modern-admin/modern-admin/commit/b9849af66ad788f0ca12f4ce237666a4b386c49e) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Complete the UI kit with semantic status and chart colors, accessible composite
  fields, React 19 ref props, and shared alert, spinner/loading-button, pagination,
  radio/toggle group, input group, progress, slider, hover card and button group
  components. Replace duplicated controls in React and add a localized component
  gallery, interaction tests and automated accessibility checks.
  
  Preserve external slider labels and focus invalid many-to-many fields through
  both picker variants, including their validation descriptions.
  
  Theme migration: color tokens now contain complete CSS colors. Wrap existing bare
  HSL channel overrides in `hsl(...)` and remove `hsl(var(--token))` wrappers in custom
  CSS. The placeholder `VERSION` export is removed. Legacy label/ARIA props and the
  old Form layout helpers remain available as deprecated compatibility APIs; use
  `labels`, standard `aria-*` attributes and `Field` for new code.

### Patch Changes

- [#116](https://github.com/modern-admin/modern-admin/pull/116) [`4887e48`](https://github.com/modern-admin/modern-admin/commit/4887e4889c3cb6181d891717f0d0861e8a8c3835) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update React Hook Form to 7.91.0 and its validation resolvers to 7.0.2.

- [#117](https://github.com/modern-admin/modern-admin/pull/117) [`62d49c0`](https://github.com/modern-admin/modern-admin/commit/62d49c0d580cf2170c86bc1ebc75d260f3e2a45e) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update TanStack Query to 5.105.3 and Router to 1.170.46 across the React integrations and web bundles.

- [#119](https://github.com/modern-admin/modern-admin/pull/119) [`4e38081`](https://github.com/modern-admin/modern-admin/commit/4e38081103a9ec826385f13dcbefd6df8e38b065) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update runtime dependencies and Bun/Node development types, keeping queue peers and generated host dependencies aligned.
- Updated dependencies [[`73efe60`](https://github.com/modern-admin/modern-admin/commit/73efe608d2dd40a821b0c842ded54223e8e35672), [`4887e48`](https://github.com/modern-admin/modern-admin/commit/4887e4889c3cb6181d891717f0d0861e8a8c3835), [`e1bbb6a`](https://github.com/modern-admin/modern-admin/commit/e1bbb6a795b2fb46c3706a7c8849f5a664fa1bef), [`4e38081`](https://github.com/modern-admin/modern-admin/commit/4e38081103a9ec826385f13dcbefd6df8e38b065), [`b9849af`](https://github.com/modern-admin/modern-admin/commit/b9849af66ad788f0ca12f4ce237666a4b386c49e)]:
  - @modern-admin/ui@0.14.0
  - @modern-admin/core@0.14.0
  - @modern-admin/i18n@0.14.0

## 0.13.1

### Patch Changes

- Updated dependencies [[`1ff58a6`](https://github.com/modern-admin/modern-admin/commit/1ff58a6be1712941ceb4e25ed8dc199c389c4489)]:
  - @modern-admin/ui@0.13.1

## 0.13.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [[`adb5486`](https://github.com/modern-admin/modern-admin/commit/adb5486a838e49e7f565aa19334e745fcad6447b)]:
  - @modern-admin/core@0.13.0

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

- [#102](https://github.com/modern-admin/modern-admin/pull/102) [`ed92ce8`](https://github.com/modern-admin/modern-admin/commit/ed92ce8a8ecd35cf5a5d535dfcb4d2dfc73b75f4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - `isRecordActionAllowed` now prefers the per-record verdict over the resource snapshot instead of requiring both.
  
  `ResourceJSON.actions` is serialized without a record, so a record-dependent
  predicate such as
  `isAccessible: ({ record }) => record?.params.ownerId === currentAdmin.id`
  evaluates false there and the action is dropped for the whole resource. AND-ing
  that with `RecordJSON.recordActions` blanked out row menus (show/edit/delete)
  and raised a forbidden page on the edit route for records the server would have
  happily acted on.
  
  `recordActions` is computed by `invoke()` from the principal gates (api-key
  allowlist, role matrix) _and_ `isVisible`/`isAccessible` resolved against that
  record, so it already covers everything the resource-level list covers. It is
  now authoritative when present; the resource snapshot remains the fallback for
  records that never went through `invoke()` and carry no verdict.

- [#99](https://github.com/modern-admin/modern-admin/pull/99) [`eeba169`](https://github.com/modern-admin/modern-admin/commit/eeba1699048de5faf635a35f5e1e032237337fd1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Persist the active related-records tab and each related table's filters, pagination,
  page size, and sorting in the record URL so they survive navigation back and reloads.
  Keep locked parent filters authoritative over URL filters for related tables and exports.
- Updated dependencies [[`29c3a22`](https://github.com/modern-admin/modern-admin/commit/29c3a220a81cfa7018eada015fa6644edadab720), [`b0fc742`](https://github.com/modern-admin/modern-admin/commit/b0fc742d9d41fbee10ad18ee3d827cecd342496a), [`f26698c`](https://github.com/modern-admin/modern-admin/commit/f26698cc8743e222bf1442fd982da22783530e6f), [`6a24e6d`](https://github.com/modern-admin/modern-admin/commit/6a24e6d6e0fcfac2f17b38191ac7543912773ed1)]:
  - @modern-admin/core@0.12.0
  - @modern-admin/i18n@0.12.0
  - @modern-admin/ui@0.12.0

## 0.11.0

### Minor Changes

- [#76](https://github.com/modern-admin/modern-admin/pull/76) [`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811) Thanks [@SergiyIva](https://github.com/SergiyIva)! - `AdminClient.logout()`: complete RP-initiated logout instead of dropping it. Better Auth's `/sign-out` answers with `{ url, redirect }` when the session came from an OIDC provider that exposes an end-session endpoint — the client discarded that body, so signing out of the panel left the IdP session alive and the next social-login click silently signed the user back in. The client now navigates to the provider's end-session URL when one comes back (the `Location` header Better Auth sets alongside it is inert on a 200, so the navigation has to happen client-side). Email/password sessions get no URL and behave exactly as before. `logout()` and `useLogout()` accept an optional `callbackURL`, forwarded as `post_logout_redirect_uri`; it is omitted by default so the provider's own registered URL wins.

- [#76](https://github.com/modern-admin/modern-admin/pull/76) [`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811) Thanks [@SergiyIva](https://github.com/SergiyIva)! - `RelatedRecordsTabs`: keep the Export button in the embedded list toolbar. Each related-records tab can now download its rows as CSV/JSON through the usual export dialog; `ResourceListPage` merges the tab's locked foreign-key filter into the query it hands the dialog, so the file holds only the open record's related rows (and the embedded `Query:` preamble documents the filter).

### Patch Changes

- [#61](https://github.com/modern-admin/modern-admin/pull/61) [`6b3490f`](https://github.com/modern-admin/modern-admin/commit/6b3490ff10549c0e586a8a92267c11a5920c1f64) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update react to 19.3.0, react-dom to 19.3.0, @types/react to 19.3.0, @types/react-dom to 19.3.0, react-hook-form to 7.88.0 and validate compatibility with the current stable releases.

- [#62](https://github.com/modern-admin/modern-admin/pull/62) [`177d2e1`](https://github.com/modern-admin/modern-admin/commit/177d2e197e39c4769e8e167d710379a1cd49a964) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update @tanstack/react-router to 1.170.38 and validate compatibility with the current stable releases.

- [#63](https://github.com/modern-admin/modern-admin/pull/63) [`f0aa056`](https://github.com/modern-admin/modern-admin/commit/f0aa0564aae700ca7b83746087bf6fb7911e3dc6) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update @types/bun to 1.4.2, bullmq to 6.3.8, @types/node to 26.6.2, @changesets/changelog-github to 1.0.1, @changesets/cli to 3.0.3, zod to 4.6.5, jose to 6.2.12, @scalar/nestjs-api-reference to 1.2.19, lucide-react to 1.47.0, dompurify to 3.4.15, marked to 18.0.13 and validate compatibility with the current stable releases.

- [#74](https://github.com/modern-admin/modern-admin/pull/74) [`afdb6ef`](https://github.com/modern-admin/modern-admin/commit/afdb6eff2ddd0399ce81425cafa94bb2f7ec1109) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update @tanstack/react-query to 5.103.1 and validate compatibility with the current stable releases.

- [#76](https://github.com/modern-admin/modern-admin/pull/76) [`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Wrap unbreakable record values instead of letting them overflow the card. Values with no break opportunity (api keys, hashes, urls without hyphens, pasted long words) ran past the container on narrow viewports and were clipped: show-view text, textarea values, the rich-text body and reference badges now use `wrap-anywhere`.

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
- Updated dependencies [[`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811), [`be19e9e`](https://github.com/modern-admin/modern-admin/commit/be19e9e9b331bafe23702ee2244b7b29db68c772), [`6b3490f`](https://github.com/modern-admin/modern-admin/commit/6b3490ff10549c0e586a8a92267c11a5920c1f64), [`f0aa056`](https://github.com/modern-admin/modern-admin/commit/f0aa0564aae700ca7b83746087bf6fb7911e3dc6), [`afdb6ef`](https://github.com/modern-admin/modern-admin/commit/afdb6eff2ddd0399ce81425cafa94bb2f7ec1109), [`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811), [`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811), [`9ec58d8`](https://github.com/modern-admin/modern-admin/commit/9ec58d8945d3b2aa1f720d371cef371900db1def)]:
  - @modern-admin/ui@0.11.0
  - @modern-admin/core@0.11.0
  - @modern-admin/i18n@0.11.0

## 0.10.0

### Minor Changes

- [#44](https://github.com/modern-admin/modern-admin/pull/44) [`86b07c4`](https://github.com/modern-admin/modern-admin/commit/86b07c45dc99542f0377d86847c3b9636666e16a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add full operator controls to dashboard chart filters, including negated and empty reference filters and empty/non-empty date filters. Keep Drizzle null checks type-safe for non-string columns.

- [#44](https://github.com/modern-admin/modern-admin/pull/44) [`86b07c4`](https://github.com/modern-admin/modern-admin/commit/86b07c45dc99542f0377d86847c3b9636666e16a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add collision-free structured filter criteria across core, REST, React, dashboards, and GraphQL. New clients keep operators separate from user values, while core continues to read legacy operator-prefixed strings. Structured numeric and date ranges are translated consistently by both ORM adapters. Prisma empty/non-empty filters now respect database nullability, including required references. GraphQL replaces the legacy `filter` argument with a typed `where` argument. Remove the unused server-branding `logo` and `theme` options.

### Patch Changes

- [#42](https://github.com/modern-admin/modern-admin/pull/42) [`d7ba345`](https://github.com/modern-admin/modern-admin/commit/d7ba3455830e56f86409c912609e22014e04f802) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Move the toolchain to TypeScript 7 and replace ESLint with oxlint + Prettier.
  Dropping `typescript-eslint` (whose peer pinned `typescript <6.1`) unblocked the
  TypeScript 7 native compiler, which now handles both typecheck and build emit.
  This is a build-time change only — no runtime or public API changes; packages
  are rebuilt with the TS 7 compiler.

- [#43](https://github.com/modern-admin/modern-admin/pull/43) [`7e04782`](https://github.com/modern-admin/modern-admin/commit/7e047823c592fde503da83319815820a89c92967) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Keep refresh and resource-scoped custom actions available in the resource list toolbar when the
  resource has no records.

- [#40](https://github.com/modern-admin/modern-admin/pull/40) [`cd7e365`](https://github.com/modern-admin/modern-admin/commit/cd7e3659dd1a9c08438edbce726694e4244db32c) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Refresh the monorepo to the latest stable dependency lines. Headline: NestJS
  11 -> 12 across every transport package (`nest`, `graphql`, `queue`,
  `realtime`, `feature-upload`) — including `@nestjs/swagger` 12 and
  `@nestjs/bullmq` 12 — which raises the `@nestjs/*` peer range to `^12`, so
  consumers must move to NestJS 12 as well. Also on bun 1.4 (`@types/bun` 1.4).
  
  Other lines bumped to current stable: Prisma 7.10, BullMQ 6.3, better-auth
  1.7.2, Zod 4.5, jose 6.2, TanStack Query/Router/Table, lucide-react 1.37,
  react-hook-form 7.86, TipTap 3.30.5, Vite 8.2.2, and the AI SDK (`ai` 7.0.84).
  Prisma stays on the 7.x stable line (8.0 is still a release candidate).
- Updated dependencies [[`86b07c4`](https://github.com/modern-admin/modern-admin/commit/86b07c45dc99542f0377d86847c3b9636666e16a), [`d7ba345`](https://github.com/modern-admin/modern-admin/commit/d7ba3455830e56f86409c912609e22014e04f802), [`cd7e365`](https://github.com/modern-admin/modern-admin/commit/cd7e3659dd1a9c08438edbce726694e4244db32c), [`86b07c4`](https://github.com/modern-admin/modern-admin/commit/86b07c45dc99542f0377d86847c3b9636666e16a)]:
  - @modern-admin/core@0.10.0
  - @modern-admin/i18n@0.10.0
  - @modern-admin/ui@0.10.0

## 0.9.0

### Minor Changes

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add API Stock as the built-in AI assistant provider and expose a provider-specific API key signup link in assistant settings.

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add webhook-driven API Stock image and video generation, dynamic model forms, private task updates, explicit paid-request confirmation, upload-backed record application, product-card actions, and AI assistant media drafts.

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Gate creation UI by the server-advertised `new` action and show a forbidden state for direct creation URLs when the action is unavailable.
  
  Add creation-specific property visibility and ordering through `isVisible.new` and `newProperties`, with backwards-compatible fallback to the edit view, and replace empty creation/edit forms with a localized empty state without a submit action.

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Remove the standalone Media Generation section from the admin Settings hub. The
  media generation provider key is configured via the `API_STOCK_KEY` environment
  variable (shared with the AI assistant); the in-record generation studio is
  unaffected.

### Patch Changes

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Hint the separator for array parameters in the media generation form. Fields
  that accept multiple values (e.g. reference image URLs) now show "Separate
  values with a comma or a new line." below the description, matching how the
  input is parsed. Translated in all locales.

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Show a human-readable message when media generation fails. The form now runs
  server error bodies through `parseApiError` instead of surfacing the raw JSON
  response (e.g. a `412` body was shown verbatim in the toast).

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Replace the native `<select>` elements in the media generation form (model +
  enum params) with the Radix `Select` dropdown so they match the rest of the
  kit and the chevron sits inside the trigger padding instead of jamming against
  the edge. Adds a `common:none` string for an optional param's "unset" choice
  (Radix forbids an empty-string item value, so it rides a sentinel).
- Updated dependencies [[`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`e6d85ae`](https://github.com/modern-admin/modern-admin/commit/e6d85ae69aa955b56f385fa20b451cb3766d3c29), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`eb83e7a`](https://github.com/modern-admin/modern-admin/commit/eb83e7a9544faef49416d4510a8d21ed6ea6b565), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db)]:
  - @modern-admin/i18n@0.9.0
  - @modern-admin/core@0.9.0
  - @modern-admin/ui@0.9.0

## 0.8.0

### Minor Changes

- [#21](https://github.com/modern-admin/modern-admin/pull/21) [`b8ad7c2`](https://github.com/modern-admin/modern-admin/commit/b8ad7c2f97a84fe02c66c6992d4d11d0b65e44b9) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add injectable LLM, admin-client, authentication-route, telemetry, and AI queue
  boundaries; move the shared framework DI token to core; decouple GraphQL from
  the REST transport; and make upload transport dependencies optional peers.

### Patch Changes

- Updated dependencies [[`b8ad7c2`](https://github.com/modern-admin/modern-admin/commit/b8ad7c2f97a84fe02c66c6992d4d11d0b65e44b9)]:
  - @modern-admin/core@0.8.0
  - @modern-admin/i18n@0.8.0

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
  - @modern-admin/i18n@0.7.0
  - @modern-admin/ui@0.7.0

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
  - @modern-admin/i18n@0.6.0
  - @modern-admin/ui@0.6.0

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

### Patch Changes

- [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Added localized text search for resources on the admin home page and hid the
  native search reset control when an Input provides its own clear button. Select
  menus now retain their height after the down-scroll indicator disappears.
  JSON properties in the show view now offer a copy button.
- Updated dependencies [[`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5), [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5), [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5), [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5)]:
  - @modern-admin/core@0.5.0
  - @modern-admin/i18n@0.5.0
  - @modern-admin/ui@0.5.0

## 0.4.2

### Patch Changes

- [`21f3457`](https://github.com/modern-admin/modern-admin/commit/21f3457c8260279be5055bc1f7a76be3ea5fee46) Thanks [@SergiyIva](https://github.com/SergiyIva)! - modal action title

- [`3ad467e`](https://github.com/modern-admin/modern-admin/commit/3ad467edaf7f219843d5468f39ceb1a9a09b0383) Thanks [@SergiyIva](https://github.com/SergiyIva)! - fix(ui): keep floating layers usable on mobile

  Floating content (Popover, Select, DropdownMenu incl. submenus, Tooltip) now
  portals into the enclosing Dialog / AlertDialog / Sheet instead of
  `document.body`. Radix wraps modal content in `react-remove-scroll`, which only
  lets touch gestures through inside that subtree — a dropdown portaled to the
  body rendered fine but could not be scrolled with a finger while the filter
  sheet was open.

  They also get a default `collisionPadding` that folds in the mobile browser's
  visual-viewport insets (URL bar, on-screen keyboard), so a layer that flips
  above its trigger no longer lands behind browser chrome, and they cap their
  height to the available viewport space — the reference combobox and the column
  filter popover now shrink their list instead of overflowing off-screen, keeping
  the search field visible.

- [`3ad467e`](https://github.com/modern-admin/modern-admin/commit/3ad467edaf7f219843d5468f39ceb1a9a09b0383) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Added user friendly chart's filters and selector component adoptation for mobile view

- [`21f3457`](https://github.com/modern-admin/modern-admin/commit/21f3457c8260279be5055bc1f7a76be3ea5fee46) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Confirm dialogs no longer default to the delete wording. A guarded custom action now shows a neutral "Confirm action" title with a "Confirm" button; only destructive confirms keep "Delete this record?" / "Delete". Adds `common:confirmAction` and `common:confirm` to every locale.

- Updated dependencies [[`21f3457`](https://github.com/modern-admin/modern-admin/commit/21f3457c8260279be5055bc1f7a76be3ea5fee46), [`3ad467e`](https://github.com/modern-admin/modern-admin/commit/3ad467edaf7f219843d5468f39ceb1a9a09b0383), [`3ad467e`](https://github.com/modern-admin/modern-admin/commit/3ad467edaf7f219843d5468f39ceb1a9a09b0383), [`21f3457`](https://github.com/modern-admin/modern-admin/commit/21f3457c8260279be5055bc1f7a76be3ea5fee46)]:
  - @modern-admin/i18n@0.4.2
  - @modern-admin/ui@0.4.2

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

- [`d39e559`](https://github.com/modern-admin/modern-admin/commit/d39e559e5e1cdf9fdbba9cd53f3cdf386af6baee) Thanks [@SergiyIva](https://github.com/SergiyIva)! - fixed timezone gap, filter list by default

- Updated dependencies [[`d39e559`](https://github.com/modern-admin/modern-admin/commit/d39e559e5e1cdf9fdbba9cd53f3cdf386af6baee), [`d39e559`](https://github.com/modern-admin/modern-admin/commit/d39e559e5e1cdf9fdbba9cd53f3cdf386af6baee)]:
  - @modern-admin/ui@0.4.1
  - @modern-admin/core@0.4.1

## 0.4.0

### Minor Changes

- [`48edd1d`](https://github.com/modern-admin/modern-admin/commit/48edd1da4dee37357d6c550f1e0a5df0e2e54cdc) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fix styling and bundling for apps that build their own copy of the admin SPA.

  Three bugs made a custom SPA impossible to build against the published
  packages, forcing consumers to fork `@modern-admin/web` wholesale:

  - **Tailwind classes went missing.** `@modern-admin/ui/styles.css` scanned its
    sibling with `@source "../../react/src/**"`, a relative hop that only
    resolves when node_modules is hoisted. Under bun's isolated store (or pnpm)
    it matched zero files and every class used only by `@modern-admin/react` —
    the whole login page — was dropped from the bundle. Each package now scans
    itself, and apps import the new `@modern-admin/react/styles.css`, which
    composes `@modern-admin/ui/styles.css` on top. `@import` resolves package
    specifiers; `@source` never could.
  - **The published output was unimportable.** The shared React tsconfig used
    `jsx: "preserve"`, so `tsc` wrote `foo.jsx` to disk while rewriting import
    specifiers to `foo.js` — bundlers building against `dist/` failed with
    unresolved imports. Now `jsx: "react-jsx"`.
  - **No supported way to build a custom bundle.** `@modern-admin/web/vite` now
    exports `defineAdminAppConfig()` with the dev server, the
    `dist/standalone/` layout `ModernAdminStaticUiModule` expects, precompressed
    assets and prefetch hints. `packages/web` uses the same factory, so the two
    cannot drift.

  **Breaking:** `mount()` no longer imports the stylesheet — a second Tailwind
  root would compile the framework CSS twice and without the app's own
  `@source`. Apps calling `mount()` directly must now import
  `@modern-admin/react/styles.css` themselves, ideally from their own Tailwind
  root. The prebuilt standalone bundle is unaffected.

### Patch Changes

- Updated dependencies [[`48edd1d`](https://github.com/modern-admin/modern-admin/commit/48edd1da4dee37357d6c550f1e0a5df0e2e54cdc)]:
  - @modern-admin/ui@0.4.0

## 0.3.5

### Patch Changes

- Updated dependencies [[`fecfa57`](https://github.com/modern-admin/modern-admin/commit/fecfa57a818df221ed21c4bc7ecc12f0a99dbd83), [`fecfa57`](https://github.com/modern-admin/modern-admin/commit/fecfa57a818df221ed21c4bc7ecc12f0a99dbd83)]:
  - @modern-admin/core@0.3.5

## 0.3.4

### Patch Changes

- [`596ad7d`](https://github.com/modern-admin/modern-admin/commit/596ad7dd27ec3da2538afcbeb342cac1e707c8e5) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fixed sidebar animations performance and resource actions config

- Updated dependencies [[`596ad7d`](https://github.com/modern-admin/modern-admin/commit/596ad7dd27ec3da2538afcbeb342cac1e707c8e5)]:
  - @modern-admin/core@0.3.4
  - @modern-admin/i18n@0.3.4
  - @modern-admin/ui@0.3.4

## 0.3.3

### Patch Changes

- [`e92a998`](https://github.com/modern-admin/modern-admin/commit/e92a9983cdd14125ebb4dd0cd9f8062216d18a5c) Thanks [@SergiyIva](https://github.com/SergiyIva)! - column order fix

- Updated dependencies [[`e92a998`](https://github.com/modern-admin/modern-admin/commit/e92a9983cdd14125ebb4dd0cd9f8062216d18a5c)]:
  - @modern-admin/core@0.3.3

## 0.3.2

### Patch Changes

- [`cdc8639`](https://github.com/modern-admin/modern-admin/commit/cdc86393f211e8d10b856d9091baa910a11e739f) Thanks [@SergiyIva](https://github.com/SergiyIva)! - enhanced chart builder functionality

- Updated dependencies [[`cdc8639`](https://github.com/modern-admin/modern-admin/commit/cdc86393f211e8d10b856d9091baa910a11e739f)]:
  - @modern-admin/core@0.3.2
  - @modern-admin/i18n@0.3.2
  - @modern-admin/ui@0.3.2

## 0.3.1

### Patch Changes

- [`545c473`](https://github.com/modern-admin/modern-admin/commit/545c4732c1c488e903017f218b80ed4a97a5a5e8) Thanks [@SergiyIva](https://github.com/SergiyIva)! - locale time ui shows

## 0.3.0

### Minor Changes

- [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - harden search fallback scan, avoid payload mutation in json-by-key, paginate cache invalidateTags, and make history writes fire-and-forget

### Patch Changes

- Updated dependencies [[`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2), [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2), [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2)]:
  - @modern-admin/core@0.3.0
  - @modern-admin/i18n@0.3.0
  - @modern-admin/ui@0.3.0

## 0.2.1

### Patch Changes

- [`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Republish with correct internal dependency ranges. 0.2.0 was published with internal `@modern-admin/*` dependencies pinned to the stale exact version `0.1.1` (bun substitutes `workspace:` ranges from a bun.lock that `changeset version` had not refreshed), which broke consumers with nested-copy resolution errors (`Export named 'recordsTag' not found`). Internal ranges are now published as `^<version>` (`workspace:^`), the release pipeline syncs bun.lock workspace versions after versioning, and publishing aborts if a packed tarball carries a wrong internal range.

- [`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92) Thanks [@SergiyIva](https://github.com/SergiyIva)! - fixed changeset version upgrade of packages

- Updated dependencies [[`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92)]:
  - @modern-admin/core@0.2.1
  - @modern-admin/i18n@0.2.1
  - @modern-admin/ui@0.2.1

## 0.2.0

### Minor Changes

- [`64f17a6`](https://github.com/modern-admin/modern-admin/commit/64f17a63626ab2990aee38fb035469aed8992e99) Thanks [@SergiyIva](https://github.com/SergiyIva)! - cache layer, realtime updates and bundle enhanced

### Patch Changes

- Updated dependencies [[`64f17a6`](https://github.com/modern-admin/modern-admin/commit/64f17a63626ab2990aee38fb035469aed8992e99)]:
  - @modern-admin/core@0.2.0
  - @modern-admin/ui@0.2.0

## 0.1.1

### Patch Changes

- [`c151019`](https://github.com/modern-admin/modern-admin/commit/c151019f159f41c1574ae6993f582bfd21987983) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add npm package metadata: a per-package README (install + links back to the Modern Admin repo) plus `homepage` and `keywords` fields for better discoverability on npm.

- Updated dependencies [[`c151019`](https://github.com/modern-admin/modern-admin/commit/c151019f159f41c1574ae6993f582bfd21987983)]:
  - @modern-admin/core@0.1.1
  - @modern-admin/i18n@0.1.1
  - @modern-admin/ui@0.1.1
