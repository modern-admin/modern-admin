import { defineConfig } from '@playwright/test'

const api = 'http://localhost:38467'

export default defineConfig({
  testDir: './tenancy',
  workers: 1,
  timeout: 30_000,
  webServer: process.env.TENANCY_TEST_API_URL
    ? undefined
    : {
        command: 'bun run --cwd ../api-prisma start',
        url: api + '/health',
        reuseExistingServer: !process.env.CI,
        env: {
          API_PORT: '38467',
          AUTH_BASE_URL: api,
          WEB_ORIGIN: api,
          SEED_DEMO_TENANCY: '1',
          SEED_DEMO: '0',
        },
      },
})
