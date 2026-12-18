import { describe, expect, test } from 'bun:test'
import { ConflictException, ServiceUnavailableException } from '@nestjs/common'
import { EMPTY_DASHBOARD, MemoryConfigStore, uuidv7 } from '@modern-admin/core'
import { DashboardController } from '../src/dashboard.controller.js'

const request = { currentAdmin: { id: uuidv7(), role: 'admin' } }

function dashboard(name: string) {
  const now = new Date().toISOString()
  return {
    ...EMPTY_DASHBOARD,
    groups: [{ id: uuidv7(), name, order: 0, createdAt: now, updatedAt: now }],
  }
}

describe('shared dashboard saves', () => {
  test('only one writer can save the same revision, including the first save', async () => {
    const configStore = new MemoryConfigStore()
    const first = new DashboardController({ configStore })
    const second = new DashboardController({ configStore })
    const { revision } = await first.load()
    const results = await Promise.allSettled([
      first.save(dashboard('Ops'), request, `"${revision}"`),
      second.save(dashboard('Sales'), request, `"${revision}"`),
    ])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((result) => result.status === 'rejected')
    expect(rejected?.reason).toBeInstanceOf(ConflictException)
    const latest = await second.load()
    expect(latest.revision).not.toBe(revision)
    await expect(
      second.save(dashboard('Updated'), request, `"${latest.revision}"`),
    ).resolves.toMatchObject({ ok: true })
    expect((await first.load()).dashboard.groups[0]?.name).toBe('Updated')
  })

  test('requires a revision and atomic storage support', async () => {
    await expect(new DashboardController().save(EMPTY_DASHBOARD, request)).rejects.toThrow(
      ServiceUnavailableException,
    )
    const configured = new DashboardController({ configStore: new MemoryConfigStore() })
    await expect(configured.save(EMPTY_DASHBOARD, request)).rejects.toThrow(ConflictException)
  })
})
