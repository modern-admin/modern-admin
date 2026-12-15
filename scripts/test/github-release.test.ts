import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { publishRelease, releaseNotes } from '../github-release.js'

const pkg = {
  name: '@modern-admin/core',
  previous: '0.9.8',
  version: '0.10.0',
  changelog: [
    '# @modern-admin/core',
    '## 0.10.0',
    '### Minor Changes',
    '- [#42](pr) [`abc123`](commit) Thanks [@dev](author)! - New feature.',
    '  More details.',
    '### Patch Changes',
    '- Updated dependencies []:',
    '  - @modern-admin/ui@0.9.9',
    '## 0.9.9',
    '- A patch.',
    '## 0.9.8',
    '- Already released.',
  ].join('\n'),
}

describe('GitHub release notes', () => {
  test('combines multiple version PRs, deduplicates entries and keeps exact npm versions', () => {
    const plan = releaseNotes(
      [pkg, { ...pkg, name: '@modern-admin/ui', version: '0.9.9' }],
      'merge',
      'parent',
    )
    expect(plan?.tag_name).toBe('v0.10.0')
    expect(plan?.target_commitish).toBe('merge')
    expect(plan?.body).toContain('[#42](pr) New feature.\n  More details.')
    expect(plan?.body.match(/A patch\./g)).toHaveLength(1)
    expect(plan?.body).not.toContain('Already released')
    expect(plan?.body).not.toContain('Updated dependencies')
    expect(plan?.body).not.toContain('### Patch Changes')
    expect(plan?.body).toContain('npmjs.com/package/@modern-admin/core/v/0.10.0')
    expect(plan?.body).toContain('npmjs.com/package/@modern-admin/ui/v/0.9.9')
    expect(plan?.body).toContain('/compare/parent...merge')
  })

  test('includes a new package even without a changelog', () => {
    const plan = releaseNotes([{ ...pkg, previous: undefined, changelog: '' }], 'merge', 'base')
    expect(plan?.body).toContain('@modern-admin/core@0.10.0')
    expect(plan?.body).not.toContain('## Changes')
  })

  test('skips repository-only promotions', () => {
    expect(releaseNotes([], 'merge', 'base')).toBeNull()
  })

  test.each(['0.9.7', '0.10.0-rc.1'])('does not publish %s as a stable release', (version) => {
    expect(() => releaseNotes([{ ...pkg, version }], 'merge', 'base')).toThrow('stable version')
  })
})

test('previews the versioned promotion from Git and recovers it after a CI-only merge', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'modern-admin-release-'))
  const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
  const script = fileURLToPath(new URL('../github-release.ts', import.meta.url))
  const preview = (...args: string[]) =>
    execFileSync(process.execPath, [script, 'main', ...args], { cwd, encoding: 'utf8' }).trim()
  function commitVersion(version: string) {
    writeFileSync(
      join(cwd, 'packages/core/package.json'),
      JSON.stringify({ name: pkg.name, version }),
    )
    git('add', 'packages/core')
    git('commit', '-qm', 'Version ' + version)
  }

  try {
    git('init', '-q', '-b', 'main')
    git('config', 'user.name', 'Release Test')
    git('config', 'user.email', 'release-test@example.com')
    git('config', 'commit.gpgsign', 'false')
    git('config', 'core.hooksPath', join(cwd, 'hooks'))
    mkdirSync(join(cwd, 'packages/core'), { recursive: true })
    commitVersion('0.9.8')
    const base = git('rev-parse', 'HEAD')
    git('switch', '-qc', 'develop')
    commitVersion('0.9.9')
    writeFileSync(join(cwd, 'packages/core/CHANGELOG.md'), pkg.changelog)
    commitVersion('0.10.0')
    git('switch', '-q', 'main')
    git('merge', '--no-ff', '-qm', 'Promote release', 'develop')
    const promotion = git('rev-parse', 'HEAD')
    const notes = preview()
    expect(notes).toContain('Modern Admin v0.10.0 (' + promotion + ')')
    expect(notes).toContain('/compare/' + base + '...' + promotion)
    expect(notes).toContain('New feature.')
    expect(notes).toContain('A patch.')
    expect(notes).not.toContain('Already released.')

    git('switch', '-q', 'develop')
    git('commit', '--allow-empty', '-qm', 'CI maintenance')
    git('switch', '-q', 'main')
    git('merge', '--no-ff', '-qm', 'Promote maintenance', 'develop')
    expect(preview()).toBe('No package version changes.')
    expect(preview('--latest')).toBe(notes)
  } finally {
    rmSync(cwd, { recursive: true })
  }
})

describe('GitHub release publication', () => {
  const release = releaseNotes([pkg], 'merge', 'base')!
  const api = 'https://api.github.com/repos/modern-admin/modern-admin/releases'
  afterEach(() => mock.restore())

  test('creates the release and tag at the promoted commit', async () => {
    const request = spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 201 }),
    )
    await publishRelease(release, 'token')
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith(
      api,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(release),
      }),
    )
  })

  test('a retry keeps an existing release intact', async () => {
    const request = spyOn(globalThis, 'fetch').mockResolvedValue(new Response())
    await publishRelease(release, 'token', 'merge')
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0]?.[0]).toBe(api + '/tags/v0.10.0')
  })

  test('a tag without a release can be completed', async () => {
    const request = spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
    await publishRelease(release, 'token', 'merge')
    expect(request.mock.calls[1]?.[1]?.method).toBe('POST')
  })

  test('a conflicting tag stops publication', async () => {
    const request = spyOn(globalThis, 'fetch').mockResolvedValue(new Response())
    await expect(publishRelease(release, 'token', 'other')).rejects.toThrow('already points to')
    expect(request).not.toHaveBeenCalled()
  })

  test('a failed lookup does not trigger a write', async () => {
    const request = spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 403 }),
    )
    await expect(publishRelease(release, 'token', 'merge')).rejects.toThrow('403')
    expect(request).toHaveBeenCalledTimes(1)
  })

  test('a failed creation fails the workflow', async () => {
    spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Invalid tag', { status: 422 }))
    await expect(publishRelease(release, 'token')).rejects.toThrow('422 Invalid tag')
  })
})
