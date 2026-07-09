import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [tailwindcss(), react()],
  resolve: {
    alias: {
      '@hon/edgeloop/shared-ui': path.resolve(__dirname, '../../../shared/ui/src/index.ts'),
    },
  },
  optimizeDeps: {
    include: ['lucide-react', 'radix-ui', 'class-variance-authority', 'tailwind-merge'],
  },
  server: {
    port: 5175,
    strictPort: true,
    proxy: {
      '/api/rules': {
        target: 'http://localhost:3004',
        changeOrigin: true,
      },
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: '../dist-public',
    emptyOutDir: true,
  },
})
