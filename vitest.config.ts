import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@shared': resolve('src/shared'), '@render': resolve('src/render') } },
  test: { include: ['tests/**/*.test.ts'] }
})
