import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const API_PORT = 3001
const WEB_PORT = 5173

/**
 * A couple of specs (e.g. `feature-password-ui`) read a column straight from
 * Postgres to assert a hash that the API intentionally never serialises
 * (`isAccessible: false`). CI sets `DATABASE_URL` at the job level; for local
 * runs resolve it from `apps/api-prisma/.env` (which interpolates the
 * `POSTGRES_*` vars) so `bun run e2e` works without extra shell setup.
 */
function ensureDatabaseUrl(): void {
  if (process.env.DATABASE_URL) return
  const env: Record<string, string> = {}
  for (const file of ['../api-prisma/.env', '../../.env']) {
    try {
      for (const line of readFileSync(resolve(import.meta.dirname, file), 'utf8').split('\n')) {
        const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
        if (m && m[1] && !(m[1] in env)) env[m[1]] = (m[2] ?? '').replace(/^["']|["']$/g, '')
      }
    } catch {
      // File missing — fall through; the spec throws a clear error if still unset.
    }
  }
  const raw = env.DATABASE_URL
  if (!raw) return
  process.env.DATABASE_URL = raw.replace(/\$\{([A-Z0-9_]+)\}/g, (_, k) => env[k] ?? '')
}
ensureDatabaseUrl()

/**
 * Playwright config for the Modern Admin reference apps. Two web servers
 * boot in parallel: the NestJS API in `apps/api-prisma` (port 3001,
 * Prisma 7 + Postgres) and the Vite-served React SPA in `apps/web`
 * (port 5173). Tests target the SPA URL.
 *
 * The Postgres database is provisioned via `bun run docker:up` (see
 * `docker-compose.yml`) and migrated with `bun run --cwd apps/api-prisma
 * prisma:deploy`. `SEED_DEMO=1` populates fixture rows used by the
 * specs (idempotent — re-runs upsert in place).
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  expect: { timeout: 5_000 },

  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  webServer: [
    {
      command: 'bun run --cwd ../api-prisma dev',
      url: `http://localhost:${API_PORT}/admin/api/config`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        API_PORT: String(API_PORT),
        WEB_ORIGIN: `http://localhost:${WEB_PORT}`,
        // Force the in-process MemoryCacheProvider so the caching e2e spec
        // can observe HIT/MISS/BYPASS without a Redis dependency.
        CACHE_BACKEND: 'memory',
        // Idempotent fixture seed used by every spec (mirrors the volumes
        // the legacy `apps/api` in-memory adapter used to ship).
        SEED_DEMO: '1',
        SEED_DEMO_DATE: '2024-01-01',
        SEED_DEMO_DASHBOARD: '0',
      },
    },
    {
      command: 'bun run --cwd ../web dev',
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        // `apps/web/vite.config.ts` reads `WEB_PORT` (defaults to 3000) and
        // `VITE_API_URL` is consumed by the SPA. Without `WEB_PORT` set,
        // vite picks port 3000 which collides with the docs dev server.
        WEB_PORT: String(WEB_PORT),
        VITE_API_URL: `http://localhost:${API_PORT}`,
      },
    },
  ],

  projects: [
    // API/GraphQL tests use APIRequestContext only (no browser) but the
    // backend now sits behind the Better Auth guard, so the project loads the
    // same authenticated `storageState` produced by the `setup` project.
    // Playwright's request fixture replays the stored cookies on every call,
    // which is enough to satisfy the cookie-session guard on /admin/api/*.
    {
      name: 'api',
      testMatch:
        /(api|graphql|graphql-mutations|openapi|global-search-api|history-api|custom-actions-api|date-filter-api|forms-api|timeseries-api|caching-api|login-audit-api)\.spec\.ts$/,
      dependencies: ['setup'],
      use: {
        storageState: 'playwright/.auth/admin.json',
      },
    },
    // One-shot login that captures storage state. Browser projects depend on
    // it so they start already authenticated.
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts$/,
      use: {
        ...devices['Desktop Chrome'],
        ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
      },
    },
    {
      name: 'chromium',
      testIgnore:
        /(api|graphql|graphql-mutations|openapi|global-search-api|history-api|custom-actions-api|date-filter-api|forms-api|timeseries-api|caching-api|login-audit-api)\.spec\.ts$/,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'playwright/.auth/admin.json',
        // Allow switching to a system-installed Chrome/Chromium via env var
        // (`PLAYWRIGHT_CHANNEL=chrome` etc.). Useful on platforms where
        // Playwright's bundled chromium binaries aren't published (e.g.
        // pre-release Ubuntu) and a locally-installed browser is available.
        ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
      },
    },
  ],
})
