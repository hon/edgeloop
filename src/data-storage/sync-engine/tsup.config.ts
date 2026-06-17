import { defineConfig } from 'tsup'
import { cpSync } from 'node:fs'
import { resolve } from 'node:path'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  /** tsup clean 会删除 dist/ 下所有文件（包括 fetcher.py），构建完成后自动补回 */
  async onSuccess() {
    const src = resolve(__dirname, 'src/sources/pytdx/fetcher.py')
    const dest = resolve(__dirname, 'dist/fetcher.py')
    cpSync(src, dest)
    console.log('[tsup] copied fetcher.py → dist/')
  },
})
