# @modern-admin/adapter-prisma

[![npm version](https://img.shields.io/npm/v/@modern-admin/adapter-prisma)](https://www.npmjs.com/package/@modern-admin/adapter-prisma)
[![license](https://img.shields.io/npm/l/@modern-admin/adapter-prisma)](https://github.com/modern-admin/modern-admin/blob/main/LICENSE)

> Discover and manage Prisma models through the Modern Admin resource adapter.

Part of [**Modern Admin**](https://github.com/modern-admin/modern-admin) — a universal, modern admin panel framework
built on NestJS + React 19, with Prisma/Drizzle adapters, Tailwind 4 UI, and
end-to-end Zod validation.

## Installation

```sh
bun add @modern-admin/adapter-prisma
```

## Documentation

Pass your Prisma 8 PostgreSQL client to `prisma8Client` to discover models
from its contract. The resulting client also works with `setupPrismaSystem`.

```ts
import { PrismaDatabase, PrismaResource } from '@modern-admin/adapter-prisma'
import { prisma8Client } from '@modern-admin/adapter-prisma/prisma8'
import { ModernAdmin } from '@modern-admin/core'
import { db } from './db.js'

const admin = new ModernAdmin({
  databases: [prisma8Client(db)],
  adapters: [{ Database: PrismaDatabase, Resource: PrismaResource }],
})
```

The `rawAnalytics` option enables PostgreSQL aggregate queries. It is suitable
for clients whose Prisma middleware does not enforce model access rules.

Setup guides, architecture, and usage examples live in the
[Modern Admin README](https://github.com/modern-admin/modern-admin#readme).

## License

[MIT](https://github.com/modern-admin/modern-admin/blob/main/LICENSE) © Modern Admin
