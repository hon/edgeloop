import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  // ponytail: pnpm 在本仓库以嵌套软链暴露 workspace 包（无 .pnpm 虚拟层），
  // vite 默认不跟随指向源码目录的软链，preserveSymlinks 让其按 node 语义解析。
  resolve: {
    preserveSymlinks: true,
    alias: {
      // 新建包首次被 vite 解析时需显式指向源码，避免软链跟随偶发失败。
      '@hon/edgeloop-shared-auth': fileURLToPath(
        new URL('../../shared/auth/src/index.ts', import.meta.url),
      ),
      '@hon/edgeloop-errors': fileURLToPath(
        new URL('../../shared/errors/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
