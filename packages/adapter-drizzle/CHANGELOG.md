# @modern-admin/adapter-drizzle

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

- [#44](https://github.com/modern-admin/modern-admin/pull/44) [`86b07c4`](https://github.com/modern-admin/modern-admin/commit/86b07c45dc99542f0377d86847c3b9636666e16a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add full operator controls to dashboard chart filters, including negated and empty reference filters and empty/non-empty date filters. Keep Drizzle null checks type-safe for non-string columns.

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
