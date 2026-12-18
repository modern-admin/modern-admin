import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { doctor, generateCode, upgrade } from '../src/project-tools.js'

describe('developer commands', () => {
  let cwd: string
  beforeEach(async () => {
    cwd = await mkdtemp(join(tmpdir(), 'modern-admin-project-tools-'))
  })
  afterEach(async () => {
    await rm(cwd, { force: true, recursive: true })
  })

  test('generates all three scaffolds and preserves existing files', async () => {
    for (const kind of ['resource', 'feature', 'action'] as const) {
      const file = await generateCode(kind, 'review-task', { cwd })
      expect(file).toBe(`src/${kind}s/review-task.${kind}.ts`)
      expect(await readFile(join(cwd, file), 'utf8')).toContain('export const reviewTask')
      await expect(generateCode(kind, 'review-task', { cwd })).rejects.toThrow()
    }
    await expect(generateCode('resource', '../outside', { cwd })).rejects.toThrow()
  })

  test('diagnoses a missing roles resource and incompatible dashboard storage', async () => {
    await writeFile(join(cwd, 'package.json'), '{}')
    await mkdir(join(cwd, 'prisma'))
    await writeFile(join(cwd, 'prisma', 'schema.prisma'), 'model MaAccount {\n  id String @id\n}\n')
    await writeFile(
      join(cwd, 'doctor.ts'),
      `
      export const admin = { options: { rolesResourceId: 'roles' }, resources: [] }
      export const options = { configStore: {} }
    `,
    )
    const result = await doctor({ cwd, config: 'doctor.ts' })
    expect(result).toContainEqual(expect.objectContaining({ check: 'roles', level: 'error' }))
    expect(result).toContainEqual(expect.objectContaining({ check: 'schema', level: 'error' }))
    expect(result).toContainEqual(expect.objectContaining({ check: 'dashboard', level: 'warning' }))
  })

  test('plans targeted upgrades without changing the manifest or workspace dependencies', async () => {
    const source = JSON.stringify({
      dependencies: {
        '@modern-admin/core': '^0.0.1',
        '@modern-admin/ui': 'workspace:*',
        zod: '1.0.0',
      },
    })
    await writeFile(join(cwd, 'package.json'), source)
    const result = await upgrade({ cwd, dryRun: true })
    expect(result.map((update) => update.name)).toEqual(['@modern-admin/core'])
    expect(await readFile(join(cwd, 'package.json'), 'utf8')).toBe(source)
  })
})
