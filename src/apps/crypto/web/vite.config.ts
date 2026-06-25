import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@hon/edgeloop/shared-ui': path.resolve(__dirname, '../../../shared/ui/src/index.ts'),
    },
  },
  server: {
    port: 5175,
    proxy: {
      // 规则列表 → crypto-server（同层 apps → apps，合法）
      '/api/rules': {
        target: 'http://localhost:3002',
        changeOrigin: true,
      },
      // 其他 API → scanner（apps → services，向下调用）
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
