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
    // 复制 Python fetcher 脚本到 dist/（运行时通过 __dirname 定位）
    const pytdxSrc = resolve(__dirname, 'src/sources/pytdx/fetcher.py')
    const pytdxDest = resolve(__dirname, 'dist/fetcher.py')
    cpSync(pytdxSrc, pytdxDest)
    console.log('[tsup] copied fetcher.py → dist/')

    const mootdxSrc = resolve(__dirname, 'src/sources/mootdx/mootdx-fetcher.py')
    const mootdxDest = resolve(__dirname, 'dist/mootdx-fetcher.py')
    cpSync(mootdxSrc, mootdxDest)
    console.log('[tsup] copied mootdx-fetcher.py → dist/')
  },
})
