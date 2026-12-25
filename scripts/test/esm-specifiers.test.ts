import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { completeRelativeSpecifiers } from '../esm-specifiers.js'

let dist: string

beforeEach(async () => {
  dist = await mkdtemp(join(tmpdir(), 'esm-specifiers-'))
})
afterEach(() => rm(dist, { recursive: true, force: true }))

const write = async (path: string, content = 'export {}\n'): Promise<void> => {
  await mkdir(dirname(join(dist, path)), { recursive: true })
  await writeFile(join(dist, path), content)
}
const read = (path: string): Promise<string> => readFile(join(dist, path), 'utf8')

describe('completeRelativeSpecifiers', () => {
  test('completes directory and extensionless imports in modules', async () => {
    await write('errors/index.js')
    await write('cron.js')
    await write(
      'index.js',
      "export * from './errors'\nimport { a } from './cron'\nimport './cron'\nawait import('./errors')\n",
    )
    expect(await completeRelativeSpecifiers(dist)).toBe(4)
    expect(await read('index.js')).toBe(
      "export * from './errors/index.js'\nimport { a } from './cron.js'\nimport './cron.js'\nawait import('./errors/index.js')\n",
    )
  })

  test('completes declarations, including inline import types', async () => {
    await write('errors/index.d.ts')
    await write(
      'actions/run.d.ts',
      'import type { A } from \'../errors\'\nexport declare const b: import("../errors").B\n',
    )
    expect(await completeRelativeSpecifiers(dist)).toBe(2)
    expect(await read('actions/run.d.ts')).toBe(
      'import type { A } from \'../errors/index.js\'\nexport declare const b: import("../errors/index.js").B\n',
    )
  })

  test('resolves parent barrels', async () => {
    await write('index.js')
    await write('nested/a.js', "import { x } from '..'\n")
    await completeRelativeSpecifiers(dist)
    expect(await read('nested/a.js')).toBe("import { x } from '../index.js'\n")
  })

  test('leaves complete, package and unresolvable specifiers alone', async () => {
    const source =
      "import './a.js'\nimport 'zod'\n// import { schema } from './your-schema'\nimport './styles.css'\n"
    await write('a.js')
    await write('styles.css', '')
    await write('index.js', source)
    expect(await completeRelativeSpecifiers(dist)).toBe(0)
    expect(await read('index.js')).toBe(source)
  })

  test('ignores packages without a dist directory', async () => {
    expect(await completeRelativeSpecifiers(join(dist, 'missing'))).toBe(0)
  })
})
