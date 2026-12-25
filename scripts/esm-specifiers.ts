import { existsSync } from 'node:fs'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const RELATIVE_SPECIFIER = /(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}(?:\/[^'"\n]*)?)\2/g

/**
 * Complete relative specifiers in compiled output so Node can resolve them.
 *
 * Sources import directories by their short form (`'./errors'`), which bun and
 * bundlers resolve but `tsc` emits verbatim: Node ESM rejects such an import,
 * and under `moduleResolution: nodenext` the declarations behind it silently
 * become `any`. Specifiers that already name a file, or match nothing on disk
 * (code samples in comments and templates), are left alone.
 *
 * Returns the number of rewritten specifiers.
 */
export async function completeRelativeSpecifiers(distDir: string): Promise<number> {
  if (!existsSync(distDir)) return 0
  let rewritten = 0
  for (const entry of await readdir(distDir, { recursive: true })) {
    const extension = entry.endsWith('.d.ts') ? '.d.ts' : entry.endsWith('.js') ? '.js' : null
    if (!extension) continue
    const file = join(distDir, entry)
    const source = await readFile(file, 'utf8')
    const output = source.replace(
      RELATIVE_SPECIFIER,
      (match, keyword: string, quote: string, specifier: string) => {
        const target = join(dirname(file), specifier)
        const suffix = existsSync(target + extension)
          ? '.js'
          : existsSync(join(target, `index${extension}`))
            ? '/index.js'
            : null
        if (!suffix) return match
        rewritten += 1
        return `${keyword}${quote}${specifier.replace(/\/$/, '')}${suffix}${quote}`
      },
    )
    if (output !== source) await writeFile(file, output, 'utf8')
  }
  return rewritten
}
