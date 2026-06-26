import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  resolve: {
    alias: {
      '@hon/edgeloop/strategy-runner/dist/lib': path.resolve(__dirname, '../../../strategy-signal/strategy-runner/dist/lib.js'),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
