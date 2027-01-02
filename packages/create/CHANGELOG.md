# @modern-admin/create

## 0.18.1

### Patch Changes

- [#202](https://github.com/modern-admin/modern-admin/pull/202) [`1f075e1`](https://github.com/modern-admin/modern-admin/commit/1f075e12eb0e673377d2aad234cd182da49c3bc4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the service template to Prisma CLI 8.0.2 and NestJS 12.8.0. Add support for
  GraphQL 17.2, BullMQ 6.9.13, AI SDK 7.1.23 and AWS SDK for S3 3.1200.0 while
  keeping previously supported peer versions. Refresh the form, editor, icon,
  Markdown, HTML sanitization and JOSE dependencies.

## 0.18.0

### Minor Changes

- [#201](https://github.com/modern-admin/modern-admin/pull/201) [`5f9e311`](https://github.com/modern-admin/modern-admin/commit/5f9e311fed7987baa7f68a461ba28fbaa3e3ac22) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add support for Prisma 8 PostgreSQL contracts in the resource adapter and system stores. Scaffold new services with Prisma 8 migrations and connect Better Auth directly to the shared PostgreSQL pool.

### Patch Changes

- [#199](https://github.com/modern-admin/modern-admin/pull/199) [`6868a18`](https://github.com/modern-admin/modern-admin/commit/6868a18dcfd103f29977cdcc5ab526976c6e87a2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update NestJS, Better Auth, BullMQ, the AI SDK, A2UI, Radix UI, TanStack, and Vite
  to newer stable releases. Keep previously supported peer versions and add the
  new versions to the supported ranges. Refresh the corresponding scaffold dependencies.
  
  Keep the AI assistant panel open when reopened during its exit animation, and
  restore keyboard focus to the launcher when the panel closes.
- Updated dependencies [[`5f9e311`](https://github.com/modern-admin/modern-admin/commit/5f9e311fed7987baa7f68a461ba28fbaa3e3ac22)]:
  - @modern-admin/system-prisma@0.18.0

## 0.17.2

### Patch Changes

- [#191](https://github.com/modern-admin/modern-admin/pull/191) [`76d0443`](https://github.com/modern-admin/modern-admin/commit/76d044362eaf8dd0c3eaef87774b23f71cb6db29) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the NestJS, Better Auth, BullMQ, Redis, AI SDK, S3, and WebSocket dependencies.
  Refresh Radix UI, Tiptap, form tooling, and Vite, including the versions used by new
  scaffolds. Update TypeScript and Bun types across the workspaces.
- Updated dependencies [[`76d0443`](https://github.com/modern-admin/modern-admin/commit/76d044362eaf8dd0c3eaef87774b23f71cb6db29), [`a240989`](https://github.com/modern-admin/modern-admin/commit/a2409898812634313b60e783764b23579d675c7a)]:
  - @modern-admin/i18n@0.17.2
  - @modern-admin/system-drizzle@0.17.2
  - @modern-admin/system-prisma@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies []:
  - @modern-admin/system-drizzle@0.17.1
  - @modern-admin/system-prisma@0.17.1

## 0.17.0

### Minor Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add developer diagnostics, safe CLI generators, and dependency upgrade plans. Export runner-neutral adapter contract tests. Add opt-in optimistic record versions and a resource recycle bin with restore and attachment preservation.

### Patch Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Resolve roles in generated Prisma apps and deny access when a configured role matrix is missing. Invalidate resource caches after custom submissions by default. Use atomic storage for shared dashboard saves and reject conflicting revisions. Track pending uploads in a shared store, scope drafts to the signed-in operator, and export standard JSON and CSV.
  
  Existing users with role enforcement need a registered roles resource and a permission matrix for each assigned role. Dashboard API callers should send the quoted revision from GET in the If-Match header on PUT. Hosts can use pendingStore to enable multi-replica upload cleanup.
- Updated dependencies [[`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346)]:
  - @modern-admin/i18n@0.17.0
  - @modern-admin/system-drizzle@0.17.0
  - @modern-admin/system-prisma@0.17.0

## 0.16.2

### Patch Changes

- [#183](https://github.com/modern-admin/modern-admin/pull/183) [`05dcfa2`](https://github.com/modern-admin/modern-admin/commit/05dcfa2f89e18d9f7fdd096f1c1d5dd88757cbe8) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Use the version of each UI package when configuring a host on the current release line. This supports releases where framework packages have different patch versions.

## 0.16.1

### Patch Changes

- Updated dependencies []:
  - @modern-admin/system-drizzle@0.16.1
  - @modern-admin/system-prisma@0.16.1

## 0.16.0

### Patch Changes

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add opt-in daily and hourly dashboard rollups, scheduled backfill, scoped reads and targeted invalidation. To persist rollups, apply the new MaAnalyticsState and MaAnalyticsRollup models or the corresponding Drizzle tables and pass the system analyticsRollupStore to Modern Admin.
- Updated dependencies [[`605916e`](https://github.com/modern-admin/modern-admin/commit/605916e1a385e6d7a3ae1b203a2d9a88060a78a1), [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4)]:
  - @modern-admin/system-drizzle@0.16.0
  - @modern-admin/system-prisma@0.16.0

## 0.15.2

### Patch Changes

- [#173](https://github.com/modern-admin/modern-admin/pull/173) [`7ac941c`](https://github.com/modern-admin/modern-admin/commit/7ac941c1a9ba53118dda148ac2d5beceabfe0005) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Refresh stable dependencies across the framework. This includes Better Auth,
  the AI SDK, BullMQ, ioredis, GraphQL WebSocket support, Radix UI, Tiptap, and Vite.
  Align generated projects and custom UI workspaces with the updated dependencies,
  and use Redis 8.12.1 in the generated Compose configuration.

- [#175](https://github.com/modern-admin/modern-admin/pull/175) [`950075c`](https://github.com/modern-admin/modern-admin/commit/950075c4d225fd43ced2693ba4d5f0b25791b260) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the AI SDK integrations, BullMQ, S3 support, GraphQL WebSocket transport,
  form resolvers, icons, and date picker. The scaffold now uses Redis 8.12.2.

## 0.15.1

### Patch Changes

- [#162](https://github.com/modern-admin/modern-admin/pull/162) [`cf49fc0`](https://github.com/modern-admin/modern-admin/commit/cf49fc059b9b72cfa25a0683e160ee2e1723ebcc) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update runtime and peer dependencies, including Better Auth, NestJS, the AI SDK,
  BullMQ, ioredis, Tiptap, and Vite. Align generated app and custom UI dependencies
  with the framework. New scaffolded projects use PostgreSQL 19 and Redis 8.12 for
  local development.

## 0.15.0

### Minor Changes

- [#132](https://github.com/modern-admin/modern-admin/pull/132) [`4d87465`](https://github.com/modern-admin/modern-admin/commit/4d87465b3f02258f11496e0cabc625a25c84a5d4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add configurable OIDC SSO login with authentik setup instructions, verified ID tokens,
  explicit provisioning, provider display names, translated login errors and SSO-only
  password endpoint configuration in generated hosts.

### Patch Changes

- [#144](https://github.com/modern-admin/modern-admin/pull/144) [`e5e7034`](https://github.com/modern-admin/modern-admin/commit/e5e7034b7cdd81682bbcbdbdf86ceca92f27af52) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update Better Auth, NestJS, GraphQL WebSocket, React Hook Form, Tiptap, Vite, and the AI SDK.
  Keep the generated app's dependency pins aligned with the published packages.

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

## 0.14.0

### Patch Changes

- [#114](https://github.com/modern-admin/modern-admin/pull/114) [`0b1c23c`](https://github.com/modern-admin/modern-admin/commit/0b1c23c1f3365cd3925fe7b4dfd9f68c1f46f64e) Thanks [@dependabot](https://github.com/apps/dependabot)! - Use Redis 8.10.3 in generated hosts, matching the reference development stack and CI services.

- [#119](https://github.com/modern-admin/modern-admin/pull/119) [`4e38081`](https://github.com/modern-admin/modern-admin/commit/4e38081103a9ec826385f13dcbefd6df8e38b065) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update runtime dependencies and Bun/Node development types, keeping queue peers and generated host dependencies aligned.

- [#120](https://github.com/modern-admin/modern-admin/pull/120) [`f229b9f`](https://github.com/modern-admin/modern-admin/commit/f229b9f556974b47f466cf980af78a534c5159f6) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update NestJS to 12.3.3 and Swagger to 12.1.0 across transports, optional peers, and generated hosts.

- [#122](https://github.com/modern-admin/modern-admin/pull/122) [`a97175b`](https://github.com/modern-admin/modern-admin/commit/a97175bfbcd54f51be5b2bc95812309ce0f67fc4) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update Better Auth and its API key plugin to 1.7.17, keeping provider peers, generated hosts, and installation instructions aligned.
- Updated dependencies [[`4e38081`](https://github.com/modern-admin/modern-admin/commit/4e38081103a9ec826385f13dcbefd6df8e38b065)]:
  - @modern-admin/system-drizzle@0.14.0
  - @modern-admin/system-prisma@0.14.0

## 0.13.0

### Patch Changes

- Updated dependencies []:
  - @modern-admin/system-drizzle@0.13.0
  - @modern-admin/system-prisma@0.13.0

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

- [#78](https://github.com/modern-admin/modern-admin/pull/78) [`b0fc742`](https://github.com/modern-admin/modern-admin/commit/b0fc742d9d41fbee10ad18ee3d827cecd342496a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Recognize API-key requests through Better Auth's own plugin matchers, preventing
  custom header configuration mismatches from bypassing action scopes or reaching
  account-management endpoints. `createBetterAuthMiddleware` now requires the same
  Better Auth instance via `{ auth }`; update existing middleware mounts accordingly.
  
  Limit built-in API-key opt-ins to individual resource/search handlers, keeping
  future controller methods closed by default. Translate API-key and time-series
  permission errors using Accept-Language and all nine bundled locales.

- [#94](https://github.com/modern-admin/modern-admin/pull/94) [`4b4553e`](https://github.com/modern-admin/modern-admin/commit/4b4553eb0c0fc974aef60e05935c41f7164bd528) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Recover exact repeats of completed web OAuth callbacks instead of failing with
  `state_mismatch`. Export `oauthCallbackReplayPlugin()` and enable it in the
  reference auth factory and generated hosts. Recovery requires a short-lived
  signed receipt and the same active server-side session; normal state validation,
  revocation, and account restrictions remain in force.
- Updated dependencies [[`29c3a22`](https://github.com/modern-admin/modern-admin/commit/29c3a220a81cfa7018eada015fa6644edadab720)]:
  - @modern-admin/system-drizzle@0.12.0
  - @modern-admin/system-prisma@0.12.0

## 0.11.0

### Patch Changes

- [#63](https://github.com/modern-admin/modern-admin/pull/63) [`f0aa056`](https://github.com/modern-admin/modern-admin/commit/f0aa0564aae700ca7b83746087bf6fb7911e3dc6) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update @types/bun to 1.4.2, bullmq to 6.3.8, @types/node to 26.6.2, @changesets/changelog-github to 1.0.1, @changesets/cli to 3.0.3, zod to 4.6.5, jose to 6.2.12, @scalar/nestjs-api-reference to 1.2.19, lucide-react to 1.47.0, dompurify to 3.4.15, marked to 18.0.13 and validate compatibility with the current stable releases.

- [#64](https://github.com/modern-admin/modern-admin/pull/64) [`725ca81`](https://github.com/modern-admin/modern-admin/commit/725ca8179ba34ecdf112a32c437ae03f83c68009) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update Better Auth to 1.7.5 and preserve existing issuer-based account schemas with the accountIdentityPlugin. Use Prisma delegate names for schema validation and UUID v7 for generated auth identifiers in reference and scaffolded apps.
- Updated dependencies [[`f0aa056`](https://github.com/modern-admin/modern-admin/commit/f0aa0564aae700ca7b83746087bf6fb7911e3dc6)]:
  - @modern-admin/system-drizzle@0.11.0
  - @modern-admin/system-prisma@0.11.0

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
- Updated dependencies [[`d7ba345`](https://github.com/modern-admin/modern-admin/commit/d7ba3455830e56f86409c912609e22014e04f802), [`cd7e365`](https://github.com/modern-admin/modern-admin/commit/cd7e3659dd1a9c08438edbce726694e4244db32c)]:
  - @modern-admin/system-drizzle@0.10.0
  - @modern-admin/system-prisma@0.10.0

## 0.9.0

### Minor Changes

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add webhook-driven API Stock image and video generation, dynamic model forms, private task updates, explicit paid-request confirmation, upload-backed record application, product-card actions, and AI assistant media drafts.

### Patch Changes

- Updated dependencies [[`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`e6d85ae`](https://github.com/modern-admin/modern-admin/commit/e6d85ae69aa955b56f385fa20b451cb3766d3c29), [`eb83e7a`](https://github.com/modern-admin/modern-admin/commit/eb83e7a9544faef49416d4510a8d21ed6ea6b565)]:
  - @modern-admin/system-drizzle@0.9.0
  - @modern-admin/system-prisma@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [[`2c1d847`](https://github.com/modern-admin/modern-admin/commit/2c1d847b92ea808c629a77537adef51fa798a78d)]:
  - @modern-admin/system-drizzle@0.8.0
  - @modern-admin/system-prisma@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [[`18a001e`](https://github.com/modern-admin/modern-admin/commit/18a001e875d4c5fa4b56592fbe9b1b54f9191558)]:
  - @modern-admin/system-prisma@0.7.0
  - @modern-admin/system-drizzle@0.7.0

## 0.6.0

### Minor Changes

- [`3d2a207`](https://github.com/modern-admin/modern-admin/commit/3d2a2077a466e87da55bf162dcafdb9a8b9bd652) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Require Better Auth 1.7 and adopt its account identity contract across the
  Prisma fragment, Drizzle schema, reference app, and generated scaffold.
  Credential accounts now use `issuer: 'local:credential'`, account identity is
  unique by `(issuer, accountId)`, and adapter-specific PostgreSQL migrations
  backfill populated 1.6 installations while failing closed on unknown providers
  or collisions. Stop authentication writes before running the migration.

- [`a0b80a6`](https://github.com/modern-admin/modern-admin/commit/a0b80a668e02fded1f509e3867a2db46302a5fdc) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add `modern-admin setup-ui`, which scaffolds a host-owned Vite/React admin
  bundle, adds the required dependency metadata and scripts, and connects it to
  an existing `ModernAdminStaticUiModule` without overwriting custom UI files.

### Patch Changes

- Updated dependencies [[`3d2a207`](https://github.com/modern-admin/modern-admin/commit/3d2a2077a466e87da55bf162dcafdb9a8b9bd652), [`a0b80a6`](https://github.com/modern-admin/modern-admin/commit/a0b80a668e02fded1f509e3867a2db46302a5fdc)]:
  - @modern-admin/system-prisma@0.6.0
  - @modern-admin/system-drizzle@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies []:
  - @modern-admin/system-drizzle@0.5.0
  - @modern-admin/system-prisma@0.5.0

## 0.4.1

### Patch Changes

- Updated dependencies []:
  - @modern-admin/system-drizzle@0.4.1
  - @modern-admin/system-prisma@0.4.1

## 0.3.5

### Patch Changes

- Updated dependencies []:
  - @modern-admin/system-drizzle@0.3.5
  - @modern-admin/system-prisma@0.3.5

## 0.3.4

### Patch Changes

- Updated dependencies []:
  - @modern-admin/system-drizzle@0.3.4
  - @modern-admin/system-prisma@0.3.4

## 0.3.3

### Patch Changes

- Updated dependencies []:
  - @modern-admin/system-drizzle@0.3.3
  - @modern-admin/system-prisma@0.3.3

## 0.3.2

### Patch Changes

- Updated dependencies []:
  - @modern-admin/system-drizzle@0.3.2
  - @modern-admin/system-prisma@0.3.2

## 0.3.0

### Minor Changes

- [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - harden search fallback scan, avoid payload mutation in json-by-key, paginate cache invalidateTags, and make history writes fire-and-forget

### Patch Changes

- [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Scaffold template no longer hardcodes `@modern-admin/*` dependency versions
  (previously stuck at `^0.1.0`, a line with the known recordsTag crash). The
  template now carries a `^{{modernAdminVersion}}` token and the CLI substitutes
  its own package version at scaffold time, so `bun create @modern-admin` always
  pins the current release line. Guarded by tests in `test/template.test.ts`.
- Updated dependencies [[`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2), [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2)]:
  - @modern-admin/system-drizzle@0.3.0
  - @modern-admin/system-prisma@0.3.0

## 0.2.1

### Patch Changes

- [`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Republish with correct internal dependency ranges. 0.2.0 was published with internal `@modern-admin/*` dependencies pinned to the stale exact version `0.1.1` (bun substitutes `workspace:` ranges from a bun.lock that `changeset version` had not refreshed), which broke consumers with nested-copy resolution errors (`Export named 'recordsTag' not found`). Internal ranges are now published as `^<version>` (`workspace:^`), the release pipeline syncs bun.lock workspace versions after versioning, and publishing aborts if a packed tarball carries a wrong internal range.

- [`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92) Thanks [@SergiyIva](https://github.com/SergiyIva)! - fixed changeset version upgrade of packages

- Updated dependencies [[`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92), [`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92)]:
  - @modern-admin/system-drizzle@0.2.1
  - @modern-admin/system-prisma@0.2.1

## 0.2.0

### Patch Changes

- Updated dependencies []:
  - @modern-admin/system-drizzle@0.2.0
  - @modern-admin/system-prisma@0.2.0

## 0.1.1

### Patch Changes

- [`c151019`](https://github.com/modern-admin/modern-admin/commit/c151019f159f41c1574ae6993f582bfd21987983) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add npm package metadata: a per-package README (install + links back to the Modern Admin repo) plus `homepage` and `keywords` fields for better discoverability on npm.

- Updated dependencies [[`c151019`](https://github.com/modern-admin/modern-admin/commit/c151019f159f41c1574ae6993f582bfd21987983)]:
  - @modern-admin/system-drizzle@0.1.1
  - @modern-admin/system-prisma@0.1.1
