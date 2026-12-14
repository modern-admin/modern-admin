import {
  uuidv7,
  grainMs,
  type IAnalyticsRollupStore,
  type RollupEntry,
  type RollupInterval,
  type RollupInvalidation,
  type RollupKey,
} from '@modern-admin/core'
import type { PrismaLike } from '../types.js'

export class PrismaAnalyticsRollupStore implements IAnalyticsRollupStore {
  constructor(
    private readonly db: PrismaLike,
    private readonly rows = 'maAnalyticsRollup',
    private readonly state = 'maAnalyticsState',
  ) {}

  async version(resource: string): Promise<string> {
    const table = this.db[this.state]
    const existing = await table.findUnique({ where: { resource } })
    if (existing) return existing.version
    const row = await table.upsert({
      where: { resource },
      create: { id: uuidv7(), resource, version: uuidv7() },
      update: { resource },
    })
    return row.version
  }
  async read(key: RollupKey, range: RollupInterval): Promise<RollupEntry[]> {
    return this.db[this.rows].findMany({
      where: { ...key, bucketStart: { gte: range.from, lt: range.until } },
    })
  }
  async coverage(key: RollupKey, range: RollupInterval): Promise<Date[]> {
    const rows = await this.db[this.rows].findMany({
      where: { ...key, bucketStart: { gte: range.from, lt: range.until } },
      select: { bucketStart: true },
    })
    return rows.map((row: { bucketStart: Date }) => row.bucketStart)
  }
  async publish(resource: string, version: string, entries: RollupEntry[]): Promise<boolean> {
    return this.db.$transaction(async (tx: PrismaLike) => {
      // Lock the resource fence until all the corresponding buckets are visible.
      const lock = await tx[this.state].updateMany({
        where: { resource, version },
        data: { version },
      })
      if (!lock.count) return false
      // Serialize concurrent writers above. Use one indexed lookup per batch
      // to avoid depending on provider-specific skipDuplicates support.
      if (!entries.length) return true
      const { definitionHash, scopeHash, grain } = entries[0]!
      const existing: { bucketStart: Date }[] = await tx[this.rows].findMany({
        where: {
          resource,
          definitionHash,
          scopeHash,
          grain,
          bucketStart: { in: entries.map((e) => e.bucketStart) },
        },
        select: { bucketStart: true },
      })
      const known = new Set(existing.map((e) => +e.bucketStart))
      const data = entries.filter((e) => !known.has(+e.bucketStart))
      if (data.length) await tx[this.rows].createMany({ data })
      return true
    })
  }
  async invalidate(resource: string, intervals?: RollupInvalidation[]) {
    await this.db.$transaction(async (tx: PrismaLike) => {
      const version = uuidv7()
      await tx[this.state].upsert({
        where: { resource },
        create: { id: uuidv7(), resource, version },
        update: { version },
      })
      const windows = intervals?.flatMap((i) =>
        (['day', 'hour'] as const).map((grain) => ({
          grain,
          ...(i.dateField ? { dateField: i.dateField } : {}),
          bucketStart: { gt: new Date(+i.from - grainMs(grain)), lt: i.until },
        })),
      )
      await tx[this.rows].deleteMany({ where: { resource, ...(windows ? { OR: windows } : {}) } })
    })
  }
  async prune(resource: string, before: Date, unusedBefore: Date) {
    await this.db.$transaction(async (tx: PrismaLike) => {
      const version = uuidv7()
      await tx[this.state].upsert({
        where: { resource },
        create: { id: uuidv7(), resource, version },
        update: { version },
      })
      await tx[this.rows].deleteMany({
        where: {
          resource,
          OR: [{ bucketStart: { lt: before } }, { computedAt: { lt: unusedBefore } }],
        },
      })
    })
  }
}
