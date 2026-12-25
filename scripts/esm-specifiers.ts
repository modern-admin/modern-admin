import { existsSync } from 'node:fs'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { decode, encode } from '@jridgewell/sourcemap-codec'
import ts from '@typescript/typescript6'

function moduleSpecifier(node: ts.Node): ts.Node | undefined {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return node.moduleSpecifier
  if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
    return node.arguments[0]
  }
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) return node.argument.literal
  return undefined
}

function suffixFor(file: string, specifier: string, extension: string): string {
  if (!/^\.{1,2}(?:\/|$)/.test(specifier) || specifier.endsWith('.js')) return ''
  const target = join(dirname(file), specifier)
  if (existsSync(target + extension)) return '.js'
  if (!existsSync(join(target, 'index' + extension))) return ''
  return specifier.endsWith('/') ? 'index.js' : '/index.js'
}

async function completeFile(file: string, extension: string): Promise<number> {
  const source = await readFile(file, 'utf8')
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest)
  const edits: Array<{ offset: number; suffix: string }> = []
  function visit(node: ts.Node): void {
    const specifier = moduleSpecifier(node)
    if (specifier && ts.isStringLiteralLike(specifier)) {
      const suffix = suffixFor(file, specifier.text, extension)
      if (suffix) edits.push({ offset: specifier.end - 1, suffix })
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
  if (!edits.length) return 0

  // tsc writes adjacent maps for both JavaScript and declarations. Insert
  // right to left so all offsets and generated columns stay in original coordinates.
  const mapPath = file + '.map'
  const map: { mappings: string } | null = existsSync(mapPath)
    ? JSON.parse(await readFile(mapPath, 'utf8'))
    : null
  const lines = map && decode(map.mappings)
  let output = source
  for (const { offset, suffix } of edits.reverse()) {
    output = output.slice(0, offset) + suffix + output.slice(offset)
    if (lines) {
      const { line, character } = tree.getLineAndCharacterOfPosition(offset)
      for (const segment of lines[line] ?? []) {
        if (segment[0] >= character) segment[0] += suffix.length
      }
    }
  }
  if (lines) await writeFile(mapPath, JSON.stringify({ ...map, mappings: encode(lines) }))
  await writeFile(file, output)
  return edits.length
}

/**
 * Complete relative specifiers in compiled output so Node can resolve them.
 *
 * Sources import directories by their short form (`'./errors'`), which bun and
 * bundlers resolve but `tsc` emits verbatim: Node ESM rejects such an import,
 * and under `moduleResolution: nodenext` the declarations behind it silently
 * become `any`. Only edit actual module specifiers that resolve on disk.
 *
 * Returns the number of rewritten specifiers.
 */
export async function completeRelativeSpecifiers(distDir: string): Promise<number> {
  if (!existsSync(distDir)) return 0
  let rewritten = 0
  for (const entry of await readdir(distDir, { recursive: true })) {
    const extension = entry.endsWith('.d.ts') ? '.d.ts' : entry.endsWith('.js') ? '.js' : null
    if (!extension) continue
    rewritten += await completeFile(join(distDir, entry), extension)
  }
  return rewritten
}
