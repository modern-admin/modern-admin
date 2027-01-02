# @modern-admin/system-prisma

## 0.18.0

### Patch Changes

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

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in organization context, row ownership checks for Prisma and Drizzle, and a per-tab organization picker. Scope resource actions, configuration, audit and history reads, analytics, cached responses, data transfers, and realtime delivery to the verified organization. Existing single-organization hosts keep their schema. For tenant audit logs and webhooks, add the corresponding nullable `tenantId` columns in Prisma or use `tenantSystemTables()` in Drizzle before enabling those stores.

### Patch Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Create, preview, revise and download HTML reports and slide decks from AI assistant chat. Documents support themes, grid layouts, authorized data visualizations, offline playback and browser printing.
  
  Keep report navigation inside the preview and fit each slide to a single PDF page. Match comparison rows and percentage units consistently, and scope assistant history and document lookup to the active organization before applying limits.
- Updated dependencies [[`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346)]:
  - @modern-admin/core@0.17.0

## 0.16.1

### Patch Changes

- Updated dependencies [[`705f340`](https://github.com/modern-admin/modern-admin/commit/705f340450ecc23d0489a6166c381a84b80e4635)]:
  - @modern-admin/core@0.16.1

## 0.16.0

### Minor Changes

- [#179](https://github.com/modern-admin/modern-admin/pull/179) [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Stage assistant dashboard edits in a private draft for each turn. The A2UI review card shows individual changes and the full dashboard before and after the edit. Only the requesting dashboard editor can apply, discard or undo the proposal. A later dashboard save invalidates outstanding actions.
  
  Built-in configuration stores support conditional writes across workers. Custom stores can implement `compareAndSet` for the same protection across processes. Custom clients can use `reviewAssistantDashboard` to open a task's preview and send decisions.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in daily and hourly dashboard rollups, scheduled backfill, scoped reads and targeted invalidation. To persist rollups, apply the new MaAnalyticsState and MaAnalyticsRollup models or the corresponding Drizzle tables and pass the system analyticsRollupStore to Modern Admin.

### Patch Changes

- Updated dependencies [[`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4), [`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4)]:
  - @modern-admin/core@0.16.0

## 0.14.0

### Patch Changes

- [#119](https://github.com/modern-admin/modern-admin/pull/119) [`4e38081`](https://github.com/modern-admin/modern-admin/commit/4e38081103a9ec826385f13dcbefd6df8e38b065) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update runtime dependencies and Bun/Node development types, keeping queue peers and generated host dependencies aligned.
- Updated dependencies [[`4e38081`](https://github.com/modern-admin/modern-admin/commit/4e38081103a9ec826385f13dcbefd6df8e38b065)]:
  - @modern-admin/core@0.14.0

## 0.13.0

### Patch Changes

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
- Updated dependencies [[`29c3a22`](https://github.com/modern-admin/modern-admin/commit/29c3a220a81cfa7018eada015fa6644edadab720), [`6a24e6d`](https://github.com/modern-admin/modern-admin/commit/6a24e6d6e0fcfac2f17b38191ac7543912773ed1)]:
  - @modern-admin/core@0.12.0

## 0.11.0

### Patch Changes

- [#63](https://github.com/modern-admin/modern-admin/pull/63) [`f0aa056`](https://github.com/modern-admin/modern-admin/commit/f0aa0564aae700ca7b83746087bf6fb7911e3dc6) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update @types/bun to 1.4.2, bullmq to 6.3.8, @types/node to 26.6.2, @changesets/changelog-github to 1.0.1, @changesets/cli to 3.0.3, zod to 4.6.5, jose to 6.2.12, @scalar/nestjs-api-reference to 1.2.19, lucide-react to 1.47.0, dompurify to 3.4.15, marked to 18.0.13 and validate compatibility with the current stable releases.
- Updated dependencies [[`f0aa056`](https://github.com/modern-admin/modern-admin/commit/f0aa0564aae700ca7b83746087bf6fb7911e3dc6), [`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811), [`9ec58d8`](https://github.com/modern-admin/modern-admin/commit/9ec58d8945d3b2aa1f720d371cef371900db1def)]:
  - @modern-admin/core@0.11.0

## 0.10.0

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
- Updated dependencies [[`86b07c4`](https://github.com/modern-admin/modern-admin/commit/86b07c45dc99542f0377d86847c3b9636666e16a), [`d7ba345`](https://github.com/modern-admin/modern-admin/commit/d7ba3455830e56f86409c912609e22014e04f802), [`cd7e365`](https://github.com/modern-admin/modern-admin/commit/cd7e3659dd1a9c08438edbce726694e4244db32c)]:
  - @modern-admin/core@0.10.0

## 0.9.0

### Minor Changes

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add webhook-driven API Stock image and video generation, dynamic model forms, private task updates, explicit paid-request confirmation, upload-backed record application, product-card actions, and AI assistant media drafts.

- [#38](https://github.com/modern-admin/modern-admin/pull/38) [`eb83e7a`](https://github.com/modern-admin/modern-admin/commit/eb83e7a9544faef49416d4510a8d21ed6ea6b565) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Move persistent history pruning out of action hooks and into a BullMQ-backed
  retention cron task. Add equivalent `keepDays`/global `keepLast` retention for
  action logs, including memory, Prisma, and Drizzle store implementations.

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

### Minor Changes

- [`3d2a207`](https://github.com/modern-admin/modern-admin/commit/3d2a2077a466e87da55bf162dcafdb9a8b9bd652) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Require Better Auth 1.7 and adopt its account identity contract across the
  Prisma fragment, Drizzle schema, reference app, and generated scaffold.
  Credential accounts now use `issuer: 'local:credential'`, account identity is
  unique by `(issuer, accountId)`, and adapter-specific PostgreSQL migrations
  backfill populated 1.6 installations while failing closed on unknown providers
  or collisions. Stop authentication writes before running the migration.

### Patch Changes

- [`a0b80a6`](https://github.com/modern-admin/modern-admin/commit/a0b80a668e02fded1f509e3867a2db46302a5fdc) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Correct schema guidance to use the published `@modern-admin/create` CLI
  package when generating system tables.
- Updated dependencies [[`3d2a207`](https://github.com/modern-admin/modern-admin/commit/3d2a2077a466e87da55bf162dcafdb9a8b9bd652)]:
  - @modern-admin/core@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [[`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5), [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5), [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5)]:
  - @modern-admin/core@0.5.0

## 0.4.1

### Patch Changes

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
