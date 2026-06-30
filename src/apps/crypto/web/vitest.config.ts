import path from 'path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
  resolve: {
    alias: {
      '@hon/edgeloop/shared-ui': path.resolve(__dirname, '../../../shared/ui/src/index.ts'),
      '@hon/edgeloop/grid-engine': path.resolve(__dirname, '../../../shared/grid-engine/src/index.ts'),
    },
  },
})
