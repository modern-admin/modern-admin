# @modern-admin/feature-upload

[![npm version](https://img.shields.io/npm/v/@modern-admin/feature-upload)](https://www.npmjs.com/package/@modern-admin/feature-upload)
[![license](https://img.shields.io/npm/l/@modern-admin/feature-upload)](https://github.com/modern-admin/modern-admin/blob/main/LICENSE)

> File upload feature plugin for Modern Admin (local + S3 providers).

Part of [**Modern Admin**](https://github.com/modern-admin/modern-admin) — a universal, modern admin panel framework
built on NestJS + React 19, with Prisma/Drizzle adapters, Tailwind 4 UI, and
end-to-end Zod validation.

## Installation

```sh
bun add @modern-admin/feature-upload
```

The root feature is core-only. Install the optional Nest/Busboy peers when
using `@modern-admin/feature-upload/nest`, or the matching GraphQL/AWS peers
when using those integration entry points.

## Documentation

Setup guides, architecture, and usage examples live in the
[Modern Admin README](https://github.com/modern-admin/modern-admin#readme).

## License

[MIT](https://github.com/modern-admin/modern-admin/blob/main/LICENSE) © Modern Admin

## Pending uploads across replicas

Configure every replica with the same persistent config store and the same
upload providers.

```ts
ModernAdminUploadModule.forRoot({ pendingStore: system.configStore })
```

The store must implement atomic `compareAndSet`. Both built-in database config
stores implement it. A GraphQL-only host can register the same storage with
`configurePendingUploads(admin, system.configStore)` and schedule
`new SharedPendingUploads(system.configStore).sweep()` on a timer.

Use unique storage keys and an idempotent provider delete. The registry protects
keys before a normal create or edit writes them. If a form submission fails
after claiming a key, the cleanup job retains the file because the database
write may already have committed. For deployments with a single instance,
`acknowledgeSingleInstance: true` enables an in-memory registry. With neither
option, automatic orphan deletion and pending-file cancellation are disabled.

During an upgrade, stop the old process-local sweepers before serving uploads
through the new shared registry. The previous registry exists only in each
process and cannot be migrated into the shared store.

## Shared media library

Give compatible upload properties the same library name and provider instance.
Use a persistent config store for the catalog and share it across replicas
along with the file storage.

```ts
ModernAdminUploadModule.forRoot({
  pendingStore: system.configStore,
  mediaLibraryStore: system.configStore,
})

uploadFeature({
  properties: {
    thumbnail: { provider, mediaLibrary: 'catalog', mimeTypes: ['image/*'] },
    gallery: { provider, mediaLibrary: 'catalog', mimeTypes: ['image/*'], isArray: true },
  },
})
```

In the React form, open **Media library** to upload once and select that file
in any compatible field. Editors share a catalog across resources when the
library name matches. Browsing and uploading require permission to create the
target record or edit the existing record and access to the target field.
Use distinct library names for applications that share a config store.

The field stores the shared storage key. **Check usage** counts current
record field references visible to the requesting editor, with one reference
per field on each record. It reads the configured resources on demand.
Library files are retained independently of records, including after the last
reference is removed. Use **Upload to library** to add files to the catalog.
Existing files and ordinary field uploads follow their existing lifecycle.

The library uses the reserved `modern-admin-media/` key prefix. Providers must
honor the supplied storage key. The catalog and picker are available with the
Nest REST transport for single-organization deployments.
