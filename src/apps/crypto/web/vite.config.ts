import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [tailwindcss(), react()],
  resolve: {
    alias: {
      '@hon/edgeloop-shared-ui': path.resolve(__dirname, '../../../shared/ui/src/index.ts'),
      '@hon/edgeloop-grid-engine': path.resolve(__dirname, '../../../shared/grid-engine/src/index.ts'),
    },
  },
  optimizeDeps: {
    include: ['lucide-react', 'radix-ui', 'class-variance-authority', 'tailwind-merge'],
  },
  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      '/api/strategies': {
        target: 'http://localhost:3003',
        changeOrigin: true,
      },
      '/api/pretrade': {
        target: 'http://localhost:3003',
        changeOrigin: true,
      },
      '/api/instruments': {
        target: 'http://localhost:3003',
        changeOrigin: true,
      },
      '/api/summary': {
        target: 'http://localhost:3003',
        changeOrigin: true,
      },
      '/api/trade': {
        target: 'http://localhost:3010',
        changeOrigin: true,
      },
      '/api/archive-sync': {
        target: 'http://localhost:3100',
        changeOrigin: true,
      },
      '/api/archive': {
        target: 'http://localhost:3010',
        changeOrigin: true,
      },
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
    watch: {
      ignored: ['!**/shared/ui/src/**', '!**/shared/grid-engine/src/**'],
    },
  },
  build: {
    outDir: '../dist-public',
    emptyOutDir: true,
  },
})
