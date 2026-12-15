import { execFileSync } from 'node:child_process'

const repository = 'modern-admin/modern-admin'
const repoUrl = `https://github.com/${repository}`
const manifests = ':(glob)packages/*/package.json'
const stableVersion = /^\d+\.\d+\.\d+$/

interface PackageChange {
  name: string
  version: string
  previous?: string
  changelog: string
}

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

function changedPackages(sha: string): PackageChange[] {
  const base = sha + '^1'
  const diff = git(
    'diff',
    '--name-status',
    '--no-renames',
    '--diff-filter=AM',
    base,
    sha,
    '--',
    manifests,
  )
  if (!diff) return []

  const files = new Set(git('ls-tree', '-r', '--name-only', sha, '--', 'packages').split('\n'))
  const changes: PackageChange[] = []
  for (const line of diff.split('\n')) {
    const [status, path] = line.split('\t')
    if (!path) throw new Error('Invalid manifest diff: ' + line)
    const pkg = JSON.parse(git('show', `${sha}:${path}`))
    if (pkg.private || !pkg.name.startsWith('@modern-admin/')) continue
    const old = status === 'M' ? JSON.parse(git('show', `${base}:${path}`)) : undefined
    const previous = old?.name === pkg.name && !old.private ? old.version : undefined
    if (pkg.version === previous) continue
    const log = path.replace(/package\.json$/, 'CHANGELOG.md')
    changes.push({
      name: pkg.name,
      version: pkg.version,
      previous,
      changelog: files.has(log) ? git('show', `${sha}:${log}`) : '',
    })
  }
  return changes
}

// Several version PRs can land between promotions. Include every new section,
// but only show a shared changeset once across all affected packages.
function* changeSummaries({ version, previous, changelog }: PackageChange) {
  for (const section of changelog.split(/^## /m).slice(1)) {
    const current = section.split('\n', 1)[0]?.trim()
    if (!current || !stableVersion.test(current)) continue
    if (previous && Bun.semver.order(current, previous) <= 0) continue
    if (Bun.semver.order(current, version) > 0) continue
    for (const item of section.split(/^[-*] /m).slice(1)) {
      const text = item.split(/^### /m, 1)[0]?.trim()
      if (!text || text.startsWith('Updated dependencies ')) continue
      // Keep the PR link without repeating the commit and credits on every bullet.
      yield text.replace(/^(\[#\d+\]\([^)]+\)) \[`[a-f0-9]+`\]\([^)]+\) Thanks .*?! - /, '$1 ')
    }
  }
}

export function releaseNotes(changes: PackageChange[], sha: string, base: string) {
  const entries = new Set<string>()
  const packages: string[] = []
  let highest = ''
  for (const change of changes) {
    const { name, version, previous } = change
    if (!stableVersion.test(version) || (previous && Bun.semver.order(version, previous) <= 0)) {
      throw new Error(`Expected a stable version increase for ${name}@${version}`)
    }
    if (!highest || Bun.semver.order(version, highest) > 0) highest = version
    packages.push(`[${name}@${version}](https://www.npmjs.com/package/${name}/v/${version})`)
    for (const summary of changeSummaries(change)) entries.add(`- ${summary}`)
  }

  if (!highest) return null
  const tag = `v${highest}`
  const summary = entries.size ? `## Changes\n\n${[...entries].join('\n\n')}\n\n` : ''
  const links = `## Published packages\n\n- ${packages.join('\n- ')}`
  const compare = `[Full diff](${repoUrl}/compare/${base}...${sha})`
  const body = `${summary}${links}\n\n${compare}`
  return {
    tag_name: tag,
    target_commitish: sha,
    name: `Modern Admin ${tag}`,
    body: body.length > 120_000 ? `${links}\n\n${compare}` : body,
    make_latest: 'legacy',
  }
}

type Release = NonNullable<ReturnType<typeof releaseNotes>>

export function planRelease(ref: string, latest: boolean) {
  const head = git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}')
  // Manual runs can recover the latest release after a CI-only promotion.
  const commits = latest
    ? git('rev-list', '--first-parent', '--min-parents=1', head, '--', manifests).split('\n')
    : [head]
  for (const sha of commits) {
    if (!sha) continue
    const changes = changedPackages(sha)
    if (changes.length) return releaseNotes(changes, sha, git('rev-parse', sha + '^1'))
  }
  return null
}

export async function publishRelease(release: Release, token: string, tagCommit?: string) {
  const url = `https://api.github.com/repos/${repository}/releases`
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  if (tagCommit) {
    if (tagCommit !== release.target_commitish) {
      throw new Error(`${release.tag_name} already points to ${tagCommit}`)
    }
    const existing = await fetch(`${url}/tags/${release.tag_name}`, { headers })
    if (existing.ok) return `Release already exists for ${release.tag_name}`
    if (existing.status !== 404) throw new Error(`GitHub release lookup failed: ${existing.status}`)
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(tagCommit ? { ...release, target_commitish: undefined } : release),
  })
  if (!response.ok) {
    throw new Error(`GitHub release failed: ${response.status} ${await response.text()}`)
  }
  return `${repoUrl}/releases/tag/${release.tag_name}`
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const publish = args.length === 1 && args[0] === '--publish'
  const latest = publish
    ? process.env.GITHUB_EVENT_NAME === 'workflow_dispatch'
    : args.includes('--latest')
  const ref = args.find((arg) => !arg.startsWith('--')) ?? 'HEAD'
  const release = planRelease(publish ? 'HEAD' : ref, latest)
  if (!release) {
    console.log('No package version changes.')
  } else if (!publish) {
    console.log(`${release.name} (${release.target_commitish})\n\n${release.body}`)
  } else {
    const { GH_TOKEN, GITHUB_REF, GITHUB_REPOSITORY } = process.env
    if (!GH_TOKEN || GITHUB_REF !== 'refs/heads/main' || GITHUB_REPOSITORY !== repository) {
      throw new Error('Publishing requires the release workflow on main.')
    }
    const tag = git('tag', '--list', release.tag_name)
    const tagCommit = tag ? git('rev-parse', `refs/tags/${tag}^{commit}`) : undefined
    console.log(await publishRelease(release, GH_TOKEN, tagCommit))
  }
}
