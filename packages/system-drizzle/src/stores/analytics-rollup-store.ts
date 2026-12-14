import {
  uuidv7,
  grainMs,
  type IAnalyticsRollupStore,
  type RollupEntry,
  type RollupInterval,
  type RollupInvalidation,
  type RollupKey,
} from '@modern-admin/core'
import { and, or, eq, lt, gt, gte } from 'drizzle-orm'
import type { DrizzleLike, SystemTables } from '../types.js'

export class DrizzleAnalyticsRollupStore implements IAnalyticsRollupStore {
  constructor(
    private readonly db: DrizzleLike,
    private readonly rows: NonNullable<SystemTables['maAnalyticsRollup']>,
    private readonly state: NonNullable<SystemTables['maAnalyticsState']>,
  ) {}
  async version(resource: string): Promise<string> {
    const t = this.state
    const [existing] = await this.db.select().from(t).where(eq(t.resource, resource))
    if (existing) return existing.version
    const [row] = await this.db
      .insert(t)
      .values({ id: uuidv7(), resource, version: uuidv7() })
      .onConflictDoUpdate({ target: t.resource, set: { resource } })
      .returning()
    return row.version
  }
  private window(key: RollupKey, range: RollupInterval) {
    const t = this.rows
    return and(
      eq(t.resource, key.resource),
      eq(t.scopeHash, key.scopeHash),
      eq(t.definitionHash, key.definitionHash),
      eq(t.grain, key.grain),
      gte(t.bucketStart, range.from),
      lt(t.bucketStart, range.until),
    )
  }
  async read(key: RollupKey, range: RollupInterval): Promise<RollupEntry[]> {
    return this.db.select().from(this.rows).where(this.window(key, range))
  }
  async coverage(key: RollupKey, range: RollupInterval): Promise<Date[]> {
    const rows = await this.db
      .select({ bucketStart: this.rows.bucketStart })
      .from(this.rows)
      .where(this.window(key, range))
    return rows.map((row: { bucketStart: Date }) => row.bucketStart)
  }
  async publish(resource: string, version: string, entries: RollupEntry[]): Promise<boolean> {
    const t = this.state
    return this.db.transaction!(async (tx) => {
      const lock = await tx
        .update(t)
        .set({ version })
        .where(and(eq(t.resource, resource), eq(t.version, version)))
        .returning()
      if (!lock.length) return false
      await tx.insert(this.rows).values(entries).onConflictDoNothing()
      return true
    })
  }
  async invalidate(resource: string, intervals?: RollupInvalidation[]) {
    const t = this.rows
    await this.db.transaction!(async (tx) => {
      const version = uuidv7()
      await tx
        .insert(this.state)
        .values({ id: uuidv7(), resource, version })
        .onConflictDoUpdate({ target: this.state.resource, set: { version } })
      const windows = intervals?.flatMap((i) =>
        (['day', 'hour'] as const).map((grain) =>
          and(
            eq(t.grain, grain),
            i.dateField ? eq(t.dateField, i.dateField) : undefined,
            gt(t.bucketStart, new Date(+i.from - grainMs(grain))),
            lt(t.bucketStart, i.until),
          ),
        ),
      )
      await tx.delete(t).where(and(eq(t.resource, resource), windows ? or(...windows) : undefined))
    })
  }
  async prune(resource: string, before: Date, unusedBefore: Date) {
    const t = this.rows
    await this.db.transaction!(async (tx) => {
      const version = uuidv7()
      await tx
        .insert(this.state)
        .values({ id: uuidv7(), resource, version })
        .onConflictDoUpdate({ target: this.state.resource, set: { version } })
      await tx
        .delete(t)
        .where(
          and(
            eq(t.resource, resource),
            or(lt(t.bucketStart, before), lt(t.computedAt, unusedBefore)),
          ),
        )
    })
  }
}
