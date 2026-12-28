# @modern-admin/system-prisma

[![npm version](https://img.shields.io/npm/v/@modern-admin/system-prisma)](https://www.npmjs.com/package/@modern-admin/system-prisma)
[![license](https://img.shields.io/npm/l/@modern-admin/system-prisma)](https://github.com/modern-admin/modern-admin/blob/main/LICENSE)

> Prisma-backed implementation of Modern Admin system stores (logs, history, webhooks, AI tasks).

Part of [**Modern Admin**](https://github.com/modern-admin/modern-admin) — a universal, modern admin panel framework
built on NestJS + React 19, with Prisma/Drizzle adapters, Tailwind 4 UI, and
end-to-end Zod validation.

## Installation

```sh
bun add @modern-admin/system-prisma
```

## Documentation

For Prisma 8, pass the client returned by `prisma8Client(db)` from the
`@modern-admin/adapter-prisma/prisma8` entry point to `setupPrismaSystem`.

Setup guides, architecture, and usage examples live in the
[Modern Admin README](https://github.com/modern-admin/modern-admin#readme).

## Better Auth 1.7 migration

The canonical `prisma/modern-admin.prisma` fragment targets Better Auth 1.7:
`MaAccount.issuer` is required and `(issuer, accountId)` is unique. A populated
Better Auth 1.6 database must be upgraded during an authentication maintenance
window with
`prisma/migrations/better-auth-1.7-account-identities.sql`. Review its explicit
provider mapping first. Unknown providers and identity collisions abort and
roll back the complete transaction; users are never merged or deleted.

The Better Auth 1.7.5 → 1.7.12 update does not add columns. The canonical
fragment also includes the upstream lookup indexes on `MaSession.userId`,
`MaVerification.identifier`, and `MaApiKey.configId`, `referenceId`, and `key`.
For existing installations, copy any missing index declarations into your
schema and apply them through your Prisma migration workflow. The Modern Admin
generator preserves existing models, so rerunning it does not add indexes to
models already present.

## License

[MIT](https://github.com/modern-admin/modern-admin/blob/main/LICENSE) © Modern Admin
