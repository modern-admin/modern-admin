import {
  rowToConfigEntry as rowToEntry,
  uuidv7,
  type ConfigEntry,
  type ConfigPageOptions,
  type ConfigRow,
  type ConfigScope,
  type IConfigStore,
} from '@modern-admin/core'
import { and, asc, eq, gt, isNull, type SQL } from 'drizzle-orm'
import type { DrizzleLike, SystemTables } from '../types.js'

export class DrizzleConfigStore implements IConfigStore {
  constructor(
    private readonly db: DrizzleLike,
    private readonly table: SystemTables['maConfig'],
  ) {}

  private pkCondition(scope: ConfigScope, scopeId: string | null, key: string): SQL {
    const scopeIdCond =
      scopeId === null ? isNull(this.table.scopeId) : eq(this.table.scopeId, scopeId)
    return and(eq(this.table.scope, scope), scopeIdCond, eq(this.table.key, key))!
  }

  async compareAndSet(
    scope: ConfigScope,
    scopeId: string | null,
    key: string,
    expected: unknown,
    value: unknown,
  ) {
    const data = { value, updatedAt: new Date() }
    const query =
      expected === undefined
        ? this.db
            .insert(this.table)
            .values({ ...data, scope, scopeId, key, id: uuidv7() })
            .onConflictDoNothing()
        : this.db
            .update(this.table)
            .set(data)
            .where(and(this.pkCondition(scope, scopeId, key), eq(this.table.value, expected)))
    const rows = await query.returning({ id: this.table.id })
    return rows.length === 1
  }

  async get(scope: ConfigScope, scopeId: string | null, key: string): Promise<unknown> {
    const rows = (await this.db
      .select()
      .from(this.table)
      .where(this.pkCondition(scope, scopeId, key))
      .limit(1)) as ConfigRow[]
    return rows[0]?.value
  }

  async set(
    scope: ConfigScope,
    scopeId: string | null,
    key: string,
    value: unknown,
  ): Promise<void> {
    await this.db
      .insert(this.table)
      .values({
        id: uuidv7(),
        scope,
        scopeId,
        key,
        value: value ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [this.table.scope, this.table.scopeId, this.table.key],
        set: { value: value ?? null, updatedAt: new Date() },
      })
  }

  async delete(scope: ConfigScope, scopeId: string | null, key: string): Promise<void> {
    await this.db.delete(this.table).where(this.pkCondition(scope, scopeId, key))
  }

  async list(
    scope: ConfigScope,
    scopeId: string | null,
    page?: ConfigPageOptions,
  ): Promise<ConfigEntry[]> {
    const scopeIdCond =
      scopeId === null ? isNull(this.table.scopeId) : eq(this.table.scopeId, scopeId)
    const keyCond = page?.afterKey !== undefined ? gt(this.table.key, page.afterKey) : undefined
    const query = this.db
      .select()
      .from(this.table)
      .where(and(eq(this.table.scope, scope), scopeIdCond, keyCond))
      .orderBy(asc(this.table.key))
    const rows = (await (page ? query.limit(page.limit) : query)) as ConfigRow[]
    return rows.map(rowToEntry)
  }

  listPage(scope: ConfigScope, scopeId: string | null, page: ConfigPageOptions) {
    return this.list(scope, scopeId, page)
  }
}
