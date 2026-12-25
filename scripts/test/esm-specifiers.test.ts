import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { decode, encode } from '@jridgewell/sourcemap-codec'
import { execFileSync } from 'node:child_process'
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
    await write('cron.js', 'export const a = 1')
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
    await write('errors/index.d.ts', 'export type A = string; export type B = number')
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
    await write('index.js', 'export const x = 1')
    await write('nested/a.js', "import { x } from '..'\n")
    await completeRelativeSpecifiers(dist)
    expect(await read('nested/a.js')).toBe("import { x } from '../index.js'\n")
  })

  test('loads the completed modules in Node and keeps their NodeNext types', async () => {
    await write('package.json', '{"type":"module"}')
    await write('errors/index.js', 'export const code = 404')
    await write('errors/index.d.ts', 'export declare const code: number')
    await write('index.js', "export * from './errors'\nawait import(/* lazy */ './errors')")
    await write('index.d.ts', "export * from './errors'")
    await write(
      'consumer.mts',
      [
        "import { code } from './index.js'",
        'const valid: number = code',
        '// @ts-expect-error a broken re-export would silently allow this assignment',
        'const invalid: string = code',
      ].join('\n'),
    )

    expect(await completeRelativeSpecifiers(dist)).toBe(3)
    expect(await completeRelativeSpecifiers(dist)).toBe(0)
    const output = execFileSync(
      'node',
      ['--input-type=module', '-e', "import { code } from './index.js'; console.log(code)"],
      { cwd: dist, encoding: 'utf8' },
    )
    expect(output.trim()).toBe('404')
    execFileSync(
      join(import.meta.dir, '../../node_modules/.bin/tsc'),
      ['--module', 'nodenext', '--noEmit', '--strict', '--skipLibCheck', 'consumer.mts'],
      { cwd: dist, stdio: 'pipe' },
    )
  })

  test('preserves import-like text even when it names a real module', async () => {
    await write('errors/index.js')
    const source = [
      `export const sample = "import './errors'"`,
      "export const example = `export * from './errors'`",
      "// import './errors'",
      "/* export * from './errors' */",
    ].join('\n')
    await write('index.js', source)
    expect(await completeRelativeSpecifiers(dist)).toBe(0)
    expect(await read('index.js')).toBe(source)
  })

  test.each(['.js', '.d.ts'])(
    'shifts generated columns in %s maps on the edited line only',
    async (ext) => {
      const file = 'index' + ext
      const source = "import './a'; import './b';\nexport {}"
      await write('a' + ext)
      await write('b/index' + ext)
      await write(file, source)
      const second = source.indexOf('import', 1)
      const end = source.indexOf('\n')
      const mappings = encode([
        [
          [0, 0, 0, 0],
          [second, 0, 0, second],
          [end, 0, 0, end],
        ],
        [[0, 0, 1, 0]],
      ])
      await write(file + '.map', JSON.stringify({ version: 3, sources: ['index.ts'], mappings }))
      expect(await completeRelativeSpecifiers(dist)).toBe(2)
      const map = JSON.parse(await read(file + '.map'))
      expect(decode(map.mappings)).toEqual([
        [
          [0, 0, 0, 0],
          [second + '.js'.length, 0, 0, second],
          [end + '.js/index.js'.length, 0, 0, end],
        ],
        [[0, 0, 1, 0]],
      ])
    },
  )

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
