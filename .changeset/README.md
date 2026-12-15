# Changesets

This directory tracks unreleased changes for the publishable
`@modern-admin/*` packages. Every user-visible change should ship with a
changeset file describing what changed and at what semver level (patch /
minor / major).

## Adding a change

Run from the repository root:

```bash
bun changeset
```

The interactive prompt lets you pick the affected packages and bump
level, then writes a markdown file under `.changeset/` (commit it
alongside your code change).

The `@modern-admin/*` packages are **linked**. Changesets coordinates version
bumps for the packages in a release. Unchanged packages can retain earlier
versions.

## Releasing

Versioning and publishing are deliberately separated:

1. Normal pull requests merge into `develop` with their changesets.
2. `.github/workflows/prepare-release.yml` maintains a draft
   `changeset-release/develop` pull request. Merging it into `develop`
   consumes `.changeset/*.md`, bumps package versions, updates changelogs,
   and synchronizes `bun.lock`; it never publishes.
3. A reviewed `develop` -> `main` promotion pull request carries the prepared
   release. It must be merged with a merge commit so the long-lived branches
   retain a shared history.
4. `.github/workflows/release.yml` runs only on `main`, rejects pending
   changesets, and repeats the quality gates. When Changesets detects an
   unpublished version, the protected publish job runs
   `bun scripts/release.ts`. That script skips versions already present on npm,
   so a failed workflow can be retried safely.
5. Once the packages are on npm, the workflow creates a single GitHub release
   for the promotion. See [RELEASING.md](../RELEASING.md#github-releases) for
   tag naming, previews and retries.

`scripts/publish-package.ts` is the final wrapper around `bun publish`. It
applies `publishConfig.{main,types,exports}` overrides before handing the
package manifest to Bun, which does not honour those overrides on its own as
of v1.3.

## Ignored packages

The reference applications and shared demo utilities under `apps/*` are
excluded by the `ignore` list in `config.json`. The project generator
`@modern-admin/create` is published alongside the framework packages.
