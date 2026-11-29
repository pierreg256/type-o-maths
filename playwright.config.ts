import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  workers: 1,
  // On CI machines (slower, virtual display) retry once; a retried test is reported as flaky.
  retries: process.env.CI ? 1 : 0,
  reporter: 'list'
})
