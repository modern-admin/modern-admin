# @modern-admin/documents

## 0.18.1

### Patch Changes

- [#202](https://github.com/modern-admin/modern-admin/pull/202) [`1f075e1`](https://github.com/modern-admin/modern-admin/commit/1f075e12eb0e673377d2aad234cd182da49c3bc4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the service template to Prisma CLI 8.0.2 and NestJS 12.8.0. Add support for
  GraphQL 17.2, BullMQ 6.9.13, AI SDK 7.1.23 and AWS SDK for S3 3.1200.0 while
  keeping previously supported peer versions. Refresh the form, editor, icon,
  Markdown, HTML sanitization and JOSE dependencies.

## 0.18.0

### Patch Changes

- [#199](https://github.com/modern-admin/modern-admin/pull/199) [`6868a18`](https://github.com/modern-admin/modern-admin/commit/6868a18dcfd103f29977cdcc5ab526976c6e87a2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update NestJS, Better Auth, BullMQ, the AI SDK, A2UI, Radix UI, TanStack, and Vite
  to newer stable releases. Keep previously supported peer versions and add the
  new versions to the supported ranges. Refresh the corresponding scaffold dependencies.
  
  Keep the AI assistant panel open when reopened during its exit animation, and
  restore keyboard focus to the launcher when the panel closes.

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

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Create, preview, revise and download HTML reports and slide decks from AI assistant chat. Documents support themes, grid layouts, authorized data visualizations, offline playback and browser printing.
  
  Keep report navigation inside the preview and fit each slide to a single PDF page. Match comparison rows and percentage units consistently, and scope assistant history and document lookup to the active organization before applying limits.

### Patch Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Isolate cached role permissions per deployment and use organization context when computing action access and activity features. Check archive permissions against the target record, verify previewed CSV targets before updating, reject unsafe numeric import keys, and protect shared media files when editing or deleting JSON-backed records.
  
  Use the verified organization for property access in API responses and transfers. Separate background export and bulk edit queues by deployment namespace. Reject CSV numeric cells that would lose precision, use draft role permissions in nested access checks, validate media providers during late resource registration, and reuse loaded archive rows during permission checks.
  
  Resolve foreign keys that include the organization column within the verified organization. Isolate AI assistant queues and task claims by deployment namespace. Use the standard workspace range for the new documents dependencies.
  
  Translate the accessible names of close buttons in the new admin dialogs.
- Updated dependencies [[`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346), [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346)]:
  - @modern-admin/core@0.17.0
