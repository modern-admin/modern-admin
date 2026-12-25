# @modern-admin/api-stock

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

### Patch Changes

- Updated dependencies [[`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346)]:
  - @modern-admin/core@0.17.0

## 0.16.1

### Patch Changes

- Updated dependencies [[`705f340`](https://github.com/modern-admin/modern-admin/commit/705f340450ecc23d0489a6166c381a84b80e4635)]:
  - @modern-admin/core@0.16.1

## 0.16.0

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

### Patch Changes

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Allow importing finalized media from the API Stock `aitohumanize.com` CDN.
  Generated files are served from `fileN.aitohumanize.com`, which the download
  host allowlist previously rejected — so applying a generated image failed with
  `502 Generated file host is not allowed` before it could be stored through the
  upload adapter. Hosts can still widen the allowlist via `allowedDownloadHosts`.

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
- Updated dependencies [[`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`e6d85ae`](https://github.com/modern-admin/modern-admin/commit/e6d85ae69aa955b56f385fa20b451cb3766d3c29), [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db), [`eb83e7a`](https://github.com/modern-admin/modern-admin/commit/eb83e7a9544faef49416d4510a8d21ed6ea6b565)]:
  - @modern-admin/core@0.9.0
