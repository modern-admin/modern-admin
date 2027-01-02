# @modern-admin/nest

## 0.18.1

### Patch Changes

- [#202](https://github.com/modern-admin/modern-admin/pull/202) [`1f075e1`](https://github.com/modern-admin/modern-admin/commit/1f075e12eb0e673377d2aad234cd182da49c3bc4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the service template to Prisma CLI 8.0.2 and NestJS 12.8.0. Add support for
  GraphQL 17.2, BullMQ 6.9.13, AI SDK 7.1.23 and AWS SDK for S3 3.1200.0 while
  keeping previously supported peer versions. Refresh the form, editor, icon,
  Markdown, HTML sanitization and JOSE dependencies.
- Updated dependencies [[`1f075e1`](https://github.com/modern-admin/modern-admin/commit/1f075e12eb0e673377d2aad234cd182da49c3bc4)]:
  - @modern-admin/feature-upload@0.18.1
  - @modern-admin/queue@0.18.1

## 0.18.0

### Patch Changes

- [#199](https://github.com/modern-admin/modern-admin/pull/199) [`6868a18`](https://github.com/modern-admin/modern-admin/commit/6868a18dcfd103f29977cdcc5ab526976c6e87a2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update NestJS, Better Auth, BullMQ, the AI SDK, A2UI, Radix UI, TanStack, and Vite
  to newer stable releases. Keep previously supported peer versions and add the
  new versions to the supported ranges. Refresh the corresponding scaffold dependencies.
  
  Keep the AI assistant panel open when reopened during its exit animation, and
  restore keyboard focus to the launcher when the panel closes.
- Updated dependencies [[`6868a18`](https://github.com/modern-admin/modern-admin/commit/6868a18dcfd103f29977cdcc5ab526976c6e87a2)]:
  - @modern-admin/auth-better-auth@0.18.0
  - @modern-admin/feature-upload@0.18.0
  - @modern-admin/queue@0.18.0

## 0.17.2

### Patch Changes

- [#195](https://github.com/modern-admin/modern-admin/pull/195) [`3ded7d5`](https://github.com/modern-admin/modern-admin/commit/3ded7d54ceff5845fd87c17ca0cdbb8e066bd6af) Thanks [@zingerman-dev](https://github.com/zingerman-dev)! - Honor `actions` declared in `@AdminResource`: decorated hooks, custom actions and overridden methods now extend them instead of replacing them.

- [#196](https://github.com/modern-admin/modern-admin/pull/196) [`3722c42`](https://github.com/modern-admin/modern-admin/commit/3722c42b36cb3f2aa0eb49aa0e2f14e0f7152e8b) Thanks [@zingerman-dev](https://github.com/zingerman-dev)! - Publish complete relative import specifiers so the packages load in plain Node ESM and keep their types under `moduleResolution: nodenext`.

- [#191](https://github.com/modern-admin/modern-admin/pull/191) [`76d0443`](https://github.com/modern-admin/modern-admin/commit/76d044362eaf8dd0c3eaef87774b23f71cb6db29) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the NestJS, Better Auth, BullMQ, Redis, AI SDK, S3, and WebSocket dependencies.
  Refresh Radix UI, Tiptap, form tooling, and Vite, including the versions used by new
  scaffolds. Update TypeScript and Bun types across the workspaces.
- Updated dependencies [[`3722c42`](https://github.com/modern-admin/modern-admin/commit/3722c42b36cb3f2aa0eb49aa0e2f14e0f7152e8b), [`76d0443`](https://github.com/modern-admin/modern-admin/commit/76d044362eaf8dd0c3eaef87774b23f71cb6db29), [`a240989`](https://github.com/modern-admin/modern-admin/commit/a2409898812634313b60e783764b23579d675c7a)]:
  - @modern-admin/core@0.17.2
  - @modern-admin/queue@0.17.2
  - @modern-admin/auth-better-auth@0.17.2
  - @modern-admin/feature-upload@0.17.2
  - @modern-admin/i18n@0.17.2

## 0.17.1

### Patch Changes

- [#189](https://github.com/modern-admin/modern-admin/pull/189) [`69a8f82`](https://github.com/modern-admin/modern-admin/commit/69a8f822e5c4fd7feb6c10bffd6e9e91c6a59198) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Preview selected records for bulk edit by intersecting the selection with the current filters. Keep the 5,000-row limit for all-matching previews.
  
  Retire finished entries from the shared upload sweeper. Retain removal markers separately so late saves still reject deleted uploads without scanning their history.
- Updated dependencies [[`69a8f82`](https://github.com/modern-admin/modern-admin/commit/69a8f822e5c4fd7feb6c10bffd6e9e91c6a59198)]:
  - @modern-admin/core@0.17.1
  - @modern-admin/feature-upload@0.17.1
  - @modern-admin/auth-better-auth@0.17.1
  - @modern-admin/queue@0.17.1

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

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Resolve roles in generated Prisma apps and deny access when a configured role matrix is missing. Invalidate resource caches after custom submissions by default. Use atomic storage for shared dashboard saves and reject conflicting revisions. Track pending uploads in a shared store, scope drafts to the signed-in operator, and export standard JSON and CSV.
  
  Existing users with role enforcement need a registered roles resource and a permission matrix for each assigned role. Dashboard API callers should send the quoted revision from GET in the If-Match header on PUT. Hosts can use pendingStore to enable multi-replica upload cleanup.

### Patch Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fill empty count and sum buckets with zero by default at minute and hour resolution. Open the resource list from an observed count point with the point's UTC interval and group filters, and keep the dashboard tab in browser history.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Polish resource list controls, Kanban cards, and the calendar agenda. Improve the CSV import, export, and bulk edit dialogs for narrow and wide layouts.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Isolate cached role permissions per deployment and use organization context when computing action access and activity features. Check archive permissions against the target record, verify previewed CSV targets before updating, reject unsafe numeric import keys, and protect shared media files when editing or deleting JSON-backed records.
  
  Use the verified organization for property access in API responses and transfers. Separate background export and bulk edit queues by deployment namespace. Reject CSV numeric cells that would lose precision, use draft role permissions in nested access checks, validate media providers during late resource registration, and reuse loaded archive rows during permission checks.
  
  Resolve foreign keys that include the organization column within the verified organization. Isolate AI assistant queues and task claims by deployment namespace. Use the standard workspace range for the new documents dependencies.
  
  Translate the accessible names of close buttons in the new admin dialogs.
- Updated dependencies [[`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346)]:
  - @modern-admin/core@0.17.0
  - @modern-admin/i18n@0.17.0
  - @modern-admin/feature-upload@0.17.0
  - @modern-admin/auth-better-auth@0.17.0
  - @modern-admin/queue@0.17.0

## 0.16.1

### Patch Changes

- Updated dependencies [[`705f340`](https://github.com/modern-admin/modern-admin/commit/705f340450ecc23d0489a6166c381a84b80e4635)]:
  - @modern-admin/core@0.16.1
  - @modern-admin/auth-better-auth@0.16.1
  - @modern-admin/feature-upload@0.16.1
  - @modern-admin/queue@0.16.1

## 0.16.0

### Minor Changes

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Allow the AI assistant to present summaries, steps, notices, choices, forms, metrics, tables and charts in chat through A2UI. Validate replies against the original prompt and use data from the current turn's authorized queries for analytics. Restore previous cards with chat history.
  
  The assistant can attach up to 10 MiB of downloadable Markdown reports and notes per chat reply, including tables from authorized queries. Downloads remain available in chat history.

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Let the AI assistant inspect chart sources, preview aggregate series and manage all dashboard chart settings, tabs and grid positions with dashboard editing permissions. Share field selection, time windows and grid calculations with the chart builder.

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Stage assistant dashboard edits in a private draft for each turn. The A2UI review card shows individual changes and the full dashboard before and after the edit. Only the requesting dashboard editor can apply, discard or undo the proposal. A later dashboard save invalidates outstanding actions.
  
  Built-in configuration stores support conditional writes across workers. Custom stores can implement `compareAndSet` for the same protection across processes. Custom clients can use `reviewAssistantDashboard` to open a task's preview and send decisions.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add stat, gauge and bar gauge panels and a dashboard layout editor with drag, resize and keyboard controls. Existing charts retain their initial order and width until a grid layout is saved.

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fix assistant search and pagination, scope tool metadata to accessible resources, and protect chat history and provider settings. Deduplicate chat submissions and worker deliveries, and ignore late replies after switching chats. Custom queue workers that schedule retries should pass `true` as the second argument to `runChatJob` on attempts that will be retried.
  
  Use the optional `aiAssistant.resolveCurrentAdmin` callback to refresh roles and tenant claims before processing a queued chat request.
  
  Finish stalled assistant jobs with a failure if the worker has already started executing tools, and record a diagnostic status in the worker logs.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Support live monitoring dashboards with sub-day windows, first/last readings, deltas, per-second rates, percentiles, boolean availability, compact heartbeat strips, state timelines, heatmaps, thresholds and explicit missing-data policies.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in daily and hourly dashboard rollups, scheduled backfill, scoped reads and targeted invalidation. To persist rollups, apply the new MaAnalyticsState and MaAnalyticsRollup models or the corresponding Drizzle tables and pass the system analyticsRollupStore to Modern Admin.

### Patch Changes

- Updated dependencies [[`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4)]:
  - @modern-admin/core@0.16.0
  - @modern-admin/i18n@0.16.0
  - @modern-admin/auth-better-auth@0.16.0
  - @modern-admin/feature-upload@0.16.0
  - @modern-admin/queue@0.16.0

## 0.15.2

### Patch Changes

- [#173](https://github.com/modern-admin/modern-admin/pull/173) [`7ac941c`](https://github.com/modern-admin/modern-admin/commit/7ac941c1a9ba53118dda148ac2d5beceabfe0005) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Refresh stable dependencies across the framework. This includes Better Auth,
  the AI SDK, BullMQ, ioredis, GraphQL WebSocket support, Radix UI, Tiptap, and Vite.
  Align generated projects and custom UI workspaces with the updated dependencies,
  and use Redis 8.12.1 in the generated Compose configuration.

- [#175](https://github.com/modern-admin/modern-admin/pull/175) [`950075c`](https://github.com/modern-admin/modern-admin/commit/950075c4d225fd43ced2693ba4d5f0b25791b260) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the AI SDK integrations, BullMQ, S3 support, GraphQL WebSocket transport,
  form resolvers, icons, and date picker. The scaffold now uses Redis 8.12.2.
- Updated dependencies [[`7ac941c`](https://github.com/modern-admin/modern-admin/commit/7ac941c1a9ba53118dda148ac2d5beceabfe0005), [`950075c`](https://github.com/modern-admin/modern-admin/commit/950075c4d225fd43ced2693ba4d5f0b25791b260)]:
  - @modern-admin/auth-better-auth@0.15.2
  - @modern-admin/feature-upload@0.15.2
  - @modern-admin/queue@0.15.2

## 0.15.1

### Patch Changes

- [#162](https://github.com/modern-admin/modern-admin/pull/162) [`cf49fc0`](https://github.com/modern-admin/modern-admin/commit/cf49fc059b9b72cfa25a0683e160ee2e1723ebcc) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update runtime and peer dependencies, including Better Auth, NestJS, the AI SDK,
  BullMQ, ioredis, Tiptap, and Vite. Align generated app and custom UI dependencies
  with the framework. New scaffolded projects use PostgreSQL 19 and Redis 8.12 for
  local development.
- Updated dependencies [[`cf49fc0`](https://github.com/modern-admin/modern-admin/commit/cf49fc059b9b72cfa25a0683e160ee2e1723ebcc)]:
  - @modern-admin/auth-better-auth@0.15.1
  - @modern-admin/feature-upload@0.15.1
  - @modern-admin/queue@0.15.1

## 0.15.0

### Patch Changes

- [#144](https://github.com/modern-admin/modern-admin/pull/144) [`e5e7034`](https://github.com/modern-admin/modern-admin/commit/e5e7034b7cdd81682bbcbdbdf86ceca92f27af52) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update Better Auth, NestJS, GraphQL WebSocket, React Hook Form, Tiptap, Vite, and the AI SDK.
  Keep the generated app's dependency pins aligned with the published packages.
- Updated dependencies [[`e5e7034`](https://github.com/modern-admin/modern-admin/commit/e5e7034b7cdd81682bbcbdbdf86ceca92f27af52), [`4d87465`](https://github.com/modern-admin/modern-admin/commit/4d87465b3f02258f11496e0cabc625a25c84a5d4)]:
  - @modern-admin/auth-better-auth@0.15.0
  - @modern-admin/feature-upload@0.15.0
  - @modern-admin/queue@0.15.0
  - @modern-admin/i18n@0.15.0

## 0.14.1

### Patch Changes

- [#128](https://github.com/modern-admin/modern-admin/pull/128) [`c4a4411`](https://github.com/modern-admin/modern-admin/commit/c4a44111ac74b64fe2e7c23ebb5dd0898b43f7f8) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update external dependencies to their latest stable releases, including NestJS,
  GraphQL, Better Auth, BullMQ, the AI SDK, Tiptap, and the frontend toolchain. Keep
  peer requirements, generated host and custom UI dependencies, and installation
  instructions aligned. Refresh transitive dependencies and the ProseMirror model
  override; update Playwright and its matching CI image together.
- Updated dependencies [[`c4a4411`](https://github.com/modern-admin/modern-admin/commit/c4a44111ac74b64fe2e7c23ebb5dd0898b43f7f8)]:
  - @modern-admin/auth-better-auth@0.14.1
  - @modern-admin/feature-upload@0.14.1
  - @modern-admin/queue@0.14.1

## 0.14.0

### Patch Changes

- [#112](https://github.com/modern-admin/modern-admin/pull/112) [`b10ce98`](https://github.com/modern-admin/modern-admin/commit/b10ce983c8ff82911666792abd79ae0f8319e411) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update the AI SDK to 7.0.162 and the OpenAI-compatible provider to 3.0.84, keeping optional Nest peers aligned with the reference host.

- [#119](https://github.com/modern-admin/modern-admin/pull/119) [`4e38081`](https://github.com/modern-admin/modern-admin/commit/4e38081103a9ec826385f13dcbefd6df8e38b065) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update runtime dependencies and Bun/Node development types, keeping queue peers and generated host dependencies aligned.

- [#120](https://github.com/modern-admin/modern-admin/pull/120) [`f229b9f`](https://github.com/modern-admin/modern-admin/commit/f229b9f556974b47f466cf980af78a534c5159f6) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update NestJS to 12.3.3 and Swagger to 12.1.0 across transports, optional peers, and generated hosts.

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
- Updated dependencies [[`4e38081`](https://github.com/modern-admin/modern-admin/commit/4e38081103a9ec826385f13dcbefd6df8e38b065), [`f229b9f`](https://github.com/modern-admin/modern-admin/commit/f229b9f556974b47f466cf980af78a534c5159f6), [`a97175b`](https://github.com/modern-admin/modern-admin/commit/a97175bfbcd54f51be5b2bc95812309ce0f67fc4), [`b9849af`](https://github.com/modern-admin/modern-admin/commit/b9849af66ad788f0ca12f4ce237666a4b386c49e)]:
  - @modern-admin/auth-better-auth@0.14.0
  - @modern-admin/core@0.14.0
  - @modern-admin/feature-upload@0.14.0
  - @modern-admin/i18n@0.14.0
  - @modern-admin/queue@0.14.0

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
  - @modern-admin/auth-better-auth@0.13.0
  - @modern-admin/feature-upload@0.13.0
  - @modern-admin/queue@0.13.0

## 0.12.0

### Patch Changes

- [#78](https://github.com/modern-admin/modern-admin/pull/78) [`b0fc742`](https://github.com/modern-admin/modern-admin/commit/b0fc742d9d41fbee10ad18ee3d827cecd342496a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fix API keys with an expiry, gate the time-series endpoint, and charge each
  API-key request once against the key's rate limit.
  
  - **`ApiKeysController` sent the expiry in milliseconds.** Better Auth's
    api-key plugin takes `expiresIn` in seconds, so every key with an expiry was
    rejected as `EXPIRES_IN_IS_TOO_LARGE` and surfaced as a 500. `expiresInDays`
    is now converted to seconds (`IApiKeyService` documents the unit), and a
    Better Auth 4xx rejection keeps its status and `code` instead of becoming a
    500 on create and update.
  - **`POST /admin/api/timeseries` checked no permissions.** It aggregated any
    resource for any signed-in user, bypassing the role matrix and
    `isAccessible`. It now requires `canAccess(resource, 'list')` and read access
    to `dateField` / `field` / `groupBy` (403 otherwise), and resolves FK labels
    only from resources the caller may list.
  - **Each API-key request consumed two rate-limit slots.** `getSession` already
    verifies the key; `BetterAuthProvider` then called `verifyApiKey` again,
    halving the plugin's limit and quota. The provider now reads the key's row by
    id through `auth.$context` and falls back to `verifyApiKey` only when the row
    is not in the database. A key that Better Auth rejects inside `getSession`
    (rate limit, expiry) now yields 401 instead of an unhandled error.

- [#78](https://github.com/modern-admin/modern-admin/pull/78) [`b0fc742`](https://github.com/modern-admin/modern-admin/commit/b0fc742d9d41fbee10ad18ee3d827cecd342496a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Security: API keys no longer act with their owner's full role outside the action gate.
  
  Better Auth's api-key plugin turns a key into a session of its owner; only the
  `apiKey` claim narrows that session, and only `ModernAdmin.invoke()` /
  `canAccess()` read it. Two paths let a scoped key escape:
  
  - **`BetterAuthProvider.getCurrentUser` failed open.** When `verifyApiKey`
    threw or reported the key invalid — which is exactly what happens once the
    plugin's rate limit or `remaining` quota trips, since `getSession` and
    `verifyApiKey` each consume a slot — the principal was returned without the
    claim, i.e. with the owner's unrestricted role. It now returns `null` in that
    case, when the api-key plugin is not mounted, and when the verified key is
    not the one the session was minted from. New `apiKeyHeaders` option mirrors
    the plugin's setting (default `'x-api-key'`).
  - **Endpoints outside `invoke()` ignored the key's scope.** Audit log, record
    history, webhooks, dashboard, analytics, AI assistant and media generation
    served a key like its owner's session. `ModernAdminAuthGuard` now answers 403
    to API-key principals unless the route is marked with the new
    `@AllowApiKey()` decorator; resource actions, global search and
    `GET /admin/api/auth/me` are marked. Host controllers behind the guard are
    closed to keys until they opt in.
  - **Better Auth's own endpoints accepted keys.** `createBetterAuthMiddleware`
    now answers 403 (`API_KEY_NOT_ALLOWED`) to any request presenting an API key
    on Better Auth paths, so a key can no longer read `/get-session`,
    `/list-sessions` (the owner's live session tokens) or mint an unrestricted
    key via `/api-key/create`. Pass `{ apiKeyHeaders }` for custom key headers,
    and mount Better Auth through this middleware rather than a bare
    `toNodeHandler(auth)`.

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

- [#78](https://github.com/modern-admin/modern-admin/pull/78) [`b0fc742`](https://github.com/modern-admin/modern-admin/commit/b0fc742d9d41fbee10ad18ee3d827cecd342496a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Recognize API-key requests through Better Auth's own plugin matchers, preventing
  custom header configuration mismatches from bypassing action scopes or reaching
  account-management endpoints. `createBetterAuthMiddleware` now requires the same
  Better Auth instance via `{ auth }`; update existing middleware mounts accordingly.
  
  Limit built-in API-key opt-ins to individual resource/search handlers, keeping
  future controller methods closed by default. Translate API-key and time-series
  permission errors using Accept-Language and all nine bundled locales.

- [#101](https://github.com/modern-admin/modern-admin/pull/101) [`6a24e6d`](https://github.com/modern-admin/modern-admin/commit/6a24e6d6e0fcfac2f17b38191ac7543912773ed1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Support virtual related tables and typed filters through chains of scalar references, preserving permissions, hooks, pagination and export. Recheck relation membership on reads and refresh dependent client lists after mutations. Add translated labels and validation errors in all locales.
- Updated dependencies [[`b0fc742`](https://github.com/modern-admin/modern-admin/commit/b0fc742d9d41fbee10ad18ee3d827cecd342496a), [`b0fc742`](https://github.com/modern-admin/modern-admin/commit/b0fc742d9d41fbee10ad18ee3d827cecd342496a), [`29c3a22`](https://github.com/modern-admin/modern-admin/commit/29c3a220a81cfa7018eada015fa6644edadab720), [`b0fc742`](https://github.com/modern-admin/modern-admin/commit/b0fc742d9d41fbee10ad18ee3d827cecd342496a), [`4b4553e`](https://github.com/modern-admin/modern-admin/commit/4b4553eb0c0fc974aef60e05935c41f7164bd528), [`6a24e6d`](https://github.com/modern-admin/modern-admin/commit/6a24e6d6e0fcfac2f17b38191ac7543912773ed1)]:
  - @modern-admin/auth-better-auth@0.12.0
  - @modern-admin/core@0.12.0
  - @modern-admin/feature-upload@0.12.0
  - @modern-admin/i18n@0.12.0
  - @modern-admin/queue@0.12.0

## 0.11.0

### Minor Changes

- [#76](https://github.com/modern-admin/modern-admin/pull/76) [`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811) Thanks [@SergiyIva](https://github.com/SergiyIva)! - `GET /admin/api/auth/me` no longer returns the role's `permissions` matrix — the response is now just `{ user }`.
  
  The field existed so the SPA could hide controls it could not use. That job now
  belongs to `/admin/api/config`, whose action descriptors are pruned per
  principal by `ModernAdmin.toJSON(currentAdmin)`, so the matrix was both unused
  and a second copy of the same verdict that could drift from it. Server-side
  enforcement was never affected either way — it runs in `invoke()`.
  
  Consumers that read `permissions` from this endpoint should derive the same
  answer from the action descriptors in `/admin/api/config`, or call
  `ModernAdmin.getRolePermissions(role)` directly, which is unchanged.

### Patch Changes

- [#63](https://github.com/modern-admin/modern-admin/pull/63) [`f0aa056`](https://github.com/modern-admin/modern-admin/commit/f0aa0564aae700ca7b83746087bf6fb7911e3dc6) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update @types/bun to 1.4.2, bullmq to 6.3.8, @types/node to 26.6.2, @changesets/changelog-github to 1.0.1, @changesets/cli to 3.0.3, zod to 4.6.5, jose to 6.2.12, @scalar/nestjs-api-reference to 1.2.19, lucide-react to 1.47.0, dompurify to 3.4.15, marked to 18.0.13 and validate compatibility with the current stable releases.

- [#74](https://github.com/modern-admin/modern-admin/pull/74) [`afdb6ef`](https://github.com/modern-admin/modern-admin/commit/afdb6eff2ddd0399ce81425cafa94bb2f7ec1109) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update @nestjs/common, @nestjs/core, @nestjs/platform-express, @nestjs/platform-socket.io, @nestjs/testing and @nestjs/websockets to 12.0.3 and validate compatibility with the current stable releases.

- [#46](https://github.com/modern-admin/modern-admin/pull/46) [`29cf9a8`](https://github.com/modern-admin/modern-admin/commit/29cf9a8293a94f3288ce5b372326187212cfd35c) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Switched to gemini-3.6-flash as default llm

- [#65](https://github.com/modern-admin/modern-admin/pull/65) [`eb7c2a1`](https://github.com/modern-admin/modern-admin/commit/eb7c2a12e8f2b617abc5cb20f6dc589e19add6a7) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Allow API key permission updates to remove previously stored grants for deleted resources, while continuing to reject new unknown resources and invalid actions.
- Updated dependencies [[`f0aa056`](https://github.com/modern-admin/modern-admin/commit/f0aa0564aae700ca7b83746087bf6fb7911e3dc6), [`afdb6ef`](https://github.com/modern-admin/modern-admin/commit/afdb6eff2ddd0399ce81425cafa94bb2f7ec1109), [`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811), [`9ec58d8`](https://github.com/modern-admin/modern-admin/commit/9ec58d8945d3b2aa1f720d371cef371900db1def)]:
  - @modern-admin/core@0.11.0
  - @modern-admin/feature-upload@0.11.0
  - @modern-admin/i18n@0.11.0
  - @modern-admin/queue@0.11.0

## 0.10.0

### Minor Changes

- [#44](https://github.com/modern-admin/modern-admin/pull/44) [`86b07c4`](https://github.com/modern-admin/modern-admin/commit/86b07c45dc99542f0377d86847c3b9636666e16a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add collision-free structured filter criteria across core, REST, React, dashboards, and GraphQL. New clients keep operators separate from user values, while core continues to read legacy operator-prefixed strings. Structured numeric and date ranges are translated consistently by both ORM adapters. Prisma empty/non-empty filters now respect database nullability, including required references. GraphQL replaces the legacy `filter` argument with a typed `where` argument. Remove the unused server-branding `logo` and `theme` options.

- [#40](https://github.com/modern-admin/modern-admin/pull/40) [`cd7e365`](https://github.com/modern-admin/modern-admin/commit/cd7e3659dd1a9c08438edbce726694e4244db32c) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Refresh the monorepo to the latest stable dependency lines. Headline: NestJS
  11 -> 12 across every transport package (`nest`, `graphql`, `queue`,
  `realtime`, `feature-upload`) — including `@nestjs/swagger` 12 and
  `@nestjs/bullmq` 12 — which raises the `@nestjs/*` peer range to `^12`, so
  consumers must move to NestJS 12 as well. Also on bun 1.4 (`@types/bun` 1.4).
  
  Other lines bumped to current stable: Prisma 7.10, BullMQ 6.3, better-auth
  1.7.2, Zod 4.5, jose 6.2, TanStack Query/Router/Table, lucide-react 1.37,
  react-hook-form 7.86, TipTap 3.30.5, Vite 8.2.2, and the AI SDK (`ai` 7.0.84).
  Prisma stays on the 7.x stable line (8.0 is still a release candidate).

### Patch Changes

- [#42](https://github.com/modern-admin/modern-admin/pull/42) [`d7ba345`](https://github.com/modern-admin/modern-admin/commit/d7ba3455830e56f86409c912609e22014e04f802) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Move the toolchain to TypeScript 7 and replace ESLint with oxlint + Prettier.
  Dropping `typescript-eslint` (whose peer pinned `typescript <6.1`) unblocked the
  TypeScript 7 native compiler, which now handles both typecheck and build emit.
  This is a build-time change only — no runtime or public API changes; packages
  are rebuilt with the TS 7 compiler.
- Updated dependencies [[`86b07c4`](https://github.com/modern-admin/modern-admin/commit/86b07c45dc99542f0377d86847c3b9636666e16a), [`d7ba345`](https://github.com/modern-admin/modern-admin/commit/d7ba3455830e56f86409c912609e22014e04f802), [`cd7e365`](https://github.com/modern-admin/modern-admin/commit/cd7e3659dd1a9c08438edbce726694e4244db32c)]:
  - @modern-admin/core@0.10.0
  - @modern-admin/feature-upload@0.10.0
  - @modern-admin/i18n@0.10.0
  - @modern-admin/queue@0.10.0

## 0.9.0

### Minor Changes

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Consolidate the AI assistant's per-resource `list_<r>` / `show_<r>` /
  `search_<r>` tools into a single parameterized `query_resource({ resourceId,
  action, … })` tool. This cuts a 12-resource setup from ~40 tools to ~8, keeping
  the request payload small enough that OpenAI-compatible providers (notably API
  Stock behind Cloudflare) no longer time out at their gateway (HTTP 524) when the
  large tool list is combined with the schema-hint system prompt. Valid
  resource/action pairs are still advertised in the "Available resources and
  actions" system-prompt line, and unknown resource/action combinations return a
  correctable error instead of failing the call.

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add API Stock as the built-in AI assistant provider and expose a provider-specific API key signup link in assistant settings.

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add webhook-driven API Stock image and video generation, dynamic model forms, private task updates, explicit paid-request confirmation, upload-backed record application, product-card actions, and AI assistant media drafts.

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in debug logging for the model/prompt sent to providers. Media
  generation logs the provider, model, and input via the `mediaGeneration.debug`
  option or `MEDIA_GENERATION_DEBUG`; the AI assistant now also logs the system
  prompt and chat messages sent to the LLM under the existing `aiAssistant.debug`
  / `AI_ASSISTANT_DEBUG` flag.
  
  Also clarify AI assistant failures when API Stock (behind Cloudflare) returns a
  non-JSON gateway error such as HTTP 524: instead of an empty `AI_APICallError`,
  the task now fails with an explicit "API Stock request failed with HTTP <status>"
  message so upstream timeouts are diagnosable.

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

### Patch Changes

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
- Updated dependencies [[`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`e6d85ae`](https://github.com/modern-admin/modern-admin/commit/e6d85ae69aa955b56f385fa20b451cb3766d3c29), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`eb83e7a`](https://github.com/modern-admin/modern-admin/commit/eb83e7a9544faef49416d4510a8d21ed6ea6b565)]:
  - @modern-admin/i18n@0.9.0
  - @modern-admin/core@0.9.0
  - @modern-admin/queue@0.9.0
  - @modern-admin/feature-upload@0.9.0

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
  - @modern-admin/telemetry@0.7.0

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
  - @modern-admin/queue@0.6.0
  - @modern-admin/telemetry@0.6.0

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

- Updated dependencies [[`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5), [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5), [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5), [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5)]:
  - @modern-admin/core@0.5.0
  - @modern-admin/i18n@0.5.0
  - @modern-admin/telemetry@0.5.0

## 0.4.2

### Patch Changes

- Updated dependencies [[`21f3457`](https://github.com/modern-admin/modern-admin/commit/21f3457c8260279be5055bc1f7a76be3ea5fee46), [`21f3457`](https://github.com/modern-admin/modern-admin/commit/21f3457c8260279be5055bc1f7a76be3ea5fee46)]:
  - @modern-admin/i18n@0.4.2

## 0.4.1

### Patch Changes

- Updated dependencies [[`d39e559`](https://github.com/modern-admin/modern-admin/commit/d39e559e5e1cdf9fdbba9cd53f3cdf386af6baee), [`d39e559`](https://github.com/modern-admin/modern-admin/commit/d39e559e5e1cdf9fdbba9cd53f3cdf386af6baee)]:
  - @modern-admin/core@0.4.1
  - @modern-admin/telemetry@0.4.1

## 0.3.5

### Patch Changes

- Updated dependencies [[`fecfa57`](https://github.com/modern-admin/modern-admin/commit/fecfa57a818df221ed21c4bc7ecc12f0a99dbd83), [`fecfa57`](https://github.com/modern-admin/modern-admin/commit/fecfa57a818df221ed21c4bc7ecc12f0a99dbd83)]:
  - @modern-admin/core@0.3.5
  - @modern-admin/telemetry@0.3.5

## 0.3.4

### Patch Changes

- [`596ad7d`](https://github.com/modern-admin/modern-admin/commit/596ad7dd27ec3da2538afcbeb342cac1e707c8e5) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fixed sidebar animations performance and resource actions config

- Updated dependencies [[`596ad7d`](https://github.com/modern-admin/modern-admin/commit/596ad7dd27ec3da2538afcbeb342cac1e707c8e5)]:
  - @modern-admin/core@0.3.4
  - @modern-admin/i18n@0.3.4
  - @modern-admin/telemetry@0.3.4

## 0.3.3

### Patch Changes

- Updated dependencies [[`e92a998`](https://github.com/modern-admin/modern-admin/commit/e92a9983cdd14125ebb4dd0cd9f8062216d18a5c)]:
  - @modern-admin/core@0.3.3
  - @modern-admin/telemetry@0.3.3

## 0.3.2

### Patch Changes

- Updated dependencies [[`cdc8639`](https://github.com/modern-admin/modern-admin/commit/cdc86393f211e8d10b856d9091baa910a11e739f)]:
  - @modern-admin/core@0.3.2
  - @modern-admin/i18n@0.3.2
  - @modern-admin/telemetry@0.3.2

## 0.3.0

### Minor Changes

- [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - harden search fallback scan, avoid payload mutation in json-by-key, paginate cache invalidateTags, and make history writes fire-and-forget

### Patch Changes

- Updated dependencies [[`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2), [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2), [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2)]:
  - @modern-admin/core@0.3.0
  - @modern-admin/queue@0.3.0
  - @modern-admin/i18n@0.3.0
  - @modern-admin/telemetry@0.3.0

## 0.2.1

### Patch Changes

- [`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Republish with correct internal dependency ranges. 0.2.0 was published with internal `@modern-admin/*` dependencies pinned to the stale exact version `0.1.1` (bun substitutes `workspace:` ranges from a bun.lock that `changeset version` had not refreshed), which broke consumers with nested-copy resolution errors (`Export named 'recordsTag' not found`). Internal ranges are now published as `^<version>` (`workspace:^`), the release pipeline syncs bun.lock workspace versions after versioning, and publishing aborts if a packed tarball carries a wrong internal range.

- [`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92) Thanks [@SergiyIva](https://github.com/SergiyIva)! - fixed changeset version upgrade of packages

- Updated dependencies [[`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92), [`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92)]:
  - @modern-admin/core@0.2.1
  - @modern-admin/i18n@0.2.1
  - @modern-admin/queue@0.2.1
  - @modern-admin/telemetry@0.2.1

## 0.2.0

### Minor Changes

- [`64f17a6`](https://github.com/modern-admin/modern-admin/commit/64f17a63626ab2990aee38fb035469aed8992e99) Thanks [@SergiyIva](https://github.com/SergiyIva)! - cache layer, realtime updates and bundle enhanced

### Patch Changes

- Updated dependencies [[`64f17a6`](https://github.com/modern-admin/modern-admin/commit/64f17a63626ab2990aee38fb035469aed8992e99)]:
  - @modern-admin/core@0.2.0
  - @modern-admin/telemetry@0.2.0

## 0.1.1

### Patch Changes

- [`c151019`](https://github.com/modern-admin/modern-admin/commit/c151019f159f41c1574ae6993f582bfd21987983) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add npm package metadata: a per-package README (install + links back to the Modern Admin repo) plus `homepage` and `keywords` fields for better discoverability on npm.

- Updated dependencies [[`c151019`](https://github.com/modern-admin/modern-admin/commit/c151019f159f41c1574ae6993f582bfd21987983)]:
  - @modern-admin/core@0.1.1
  - @modern-admin/i18n@0.1.1
  - @modern-admin/queue@0.1.1
  - @modern-admin/telemetry@0.1.1
