import {
  rowToConfigEntry,
  type ConfigEntry,
  type ConfigPageOptions,
  type ConfigScope,
  type IConfigStore,
  uuidv7,
} from '@modern-admin/core'
import type { PrismaDelegate } from '../types.js'

interface ConfigRow {
  id: string
  scope: string
  scopeId: string
  key: string
  value: unknown
  updatedAt: Date
}

const GLOBAL_SCOPE_ID = ''
const encodeScopeId = (scopeId: string | null): string => scopeId ?? GLOBAL_SCOPE_ID
const decodeScopeId = (scopeId: string): string | null =>
  scopeId === GLOBAL_SCOPE_ID ? null : scopeId

// Prisma stores the global scope as a non-null sentinel (`''`); decode it back
// to `null` before handing the row to the shared mapper.
const rowToEntry = (row: ConfigRow) =>
  rowToConfigEntry({ ...row, scopeId: decodeScopeId(row.scopeId) })

export class PrismaConfigStore implements IConfigStore {
  constructor(private readonly delegate: PrismaDelegate<ConfigRow>) {}

  async compareAndSet(
    scope: ConfigScope,
    scopeId: string | null,
    key: string,
    expected: unknown,
    value: unknown,
  ) {
    const where = { scope, scopeId: encodeScopeId(scopeId), key }
    if (expected === undefined) {
      try {
        await this.delegate.create({ data: { ...where, id: uuidv7(), value } })
        return true
      } catch (error) {
        if ((error as { code?: string })?.code === 'P2002') return false
        throw error
      }
    }
    const result = await this.delegate.updateMany({
      where: { ...where, value: { equals: expected } },
      data: { value },
    })
    return result.count === 1
  }

  async get(scope: ConfigScope, scopeId: string | null, key: string): Promise<unknown> {
    // findFirst instead of findUnique: tolerates accidental duplicates and
    // returns the most-recently-updated row rather than throwing.
    const row = await this.delegate.findFirst({
      where: { scope, scopeId: encodeScopeId(scopeId), key },
      orderBy: { updatedAt: 'desc' },
    })
    return row?.value
  }

  async set(
    scope: ConfigScope,
    scopeId: string | null,
    key: string,
    value: unknown,
  ): Promise<void> {
    const encodedScopeId = encodeScopeId(scopeId)
    // Use findFirst + update-by-id / create instead of upsert with a
    // compound unique key.  Prisma 7 + PrismaPg adapter can misidentify
    // compound-key upserts and issue a second INSERT rather than an UPDATE,
    // which violates the unique constraint.  Anchoring the update on the
    // surrogate id is always safe.
    const existing = await this.delegate.findFirst({
      where: { scope, scopeId: encodedScopeId, key },
    })
    if (existing) {
      await this.delegate.update({
        where: { id: existing.id },
        data: { value: value ?? null },
      })
    } else {
      await this.delegate.create({
        data: { id: uuidv7(), scope, scopeId: encodedScopeId, key, value: value ?? null },
      })
    }
  }

  async delete(scope: ConfigScope, scopeId: string | null, key: string): Promise<void> {
    // deleteMany avoids "record not found" and also cleans up any duplicates.
    await this.delegate
      .deleteMany({ where: { scope, scopeId: encodeScopeId(scopeId), key } })
      .catch(() => undefined)
  }

  async list(
    scope: ConfigScope,
    scopeId: string | null,
    page?: ConfigPageOptions,
  ): Promise<ConfigEntry[]> {
    const rows = await this.delegate.findMany({
      where: {
        scope,
        scopeId: encodeScopeId(scopeId),
        ...(page?.afterKey !== undefined && { key: { gt: page.afterKey } }),
      },
      orderBy: { key: 'asc' },
      ...(page && { take: page.limit }),
    })
    return rows.map(rowToEntry)
  }

  listPage(scope: ConfigScope, scopeId: string | null, page: ConfigPageOptions) {
    return this.list(scope, scopeId, page)
  }
}
