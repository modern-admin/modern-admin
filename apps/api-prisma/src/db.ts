import { prisma8Client } from '@modern-admin/adapter-prisma/prisma8'
import postgres from '@prisma/orm-postgres/runtime'
import { contractFromJson } from '@prisma/orm-postgres/static'
import { defaults, Pool, types } from 'pg'
import contractJson from './generated/prisma8/contract.json' with { type: 'json' }
import type { Contract } from './generated/prisma8/contract.d'

// Better Auth reads these columns directly. Prisma stores timezone-less timestamps in UTC.
defaults.parseInputDatesAsUTC = true
const parseTimestamp = types.getTypeParser(types.builtins.TIMESTAMPTZ)
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  types: {
    getTypeParser(oid, format) {
      if (oid === types.builtins.TIMESTAMP && format !== 'binary') {
        return (value: string) => parseTimestamp(value.endsWith('infinity') ? value : `${value}+00`)
      }
      return types.getTypeParser(oid, format)
    },
  },
})

export const db = postgres({
  contract: contractFromJson<Contract>(contractJson),
  pg: pool,
  ...(process.env.PRISMA_LOG === '1'
    ? {
        middleware: [
          {
            name: 'query-log',
            familyId: 'sql',
            beforeEncode(plan) {
              console.info('[modern-admin/prisma]', plan.sql)
            },
          },
        ],
      }
    : {}),
})

export const {
  client: prisma,
  dmmf,
  readOnlyQuery,
} = prisma8Client(db, {
  rawAnalytics: true,
})

export async function closeDatabase(): Promise<void> {
  try {
    await db.close()
  } finally {
    await pool.end()
  }
}

export type AppPrismaClient = typeof prisma
