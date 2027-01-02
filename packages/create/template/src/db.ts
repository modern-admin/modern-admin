import { prisma8Client } from '@modern-admin/adapter-prisma/prisma8'
import postgres from '@prisma/orm-postgres/runtime'
import { contractFromJson } from '@prisma/orm-postgres/static'
import { defaults, Pool, types } from 'pg'
import contractJson from './generated/prisma/contract.json' with { type: 'json' }
import type { Contract } from './generated/prisma/contract.d.js'

// Match Prisma's UTC encoding for the timestamps Better Auth accesses directly.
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
export const db = postgres({ contract: contractFromJson<Contract>(contractJson), pg: pool })
export const { client: prisma, dmmf } = prisma8Client(db, { rawAnalytics: true })

export async function closeDatabase(): Promise<void> {
  try {
    await db.close()
  } finally {
    await pool.end()
  }
}
