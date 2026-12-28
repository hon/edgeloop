import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  dts: false,
  clean: true,
  splitting: false,
  sourcemap: true,
  // ponytail: chinese-workday@2.0.0 发布 bug（type:module 下 main 指向 .cjs.js），
  // Node ≥22 的 require(ESM) 会把 CJS 内容当 ESM 执行导致崩溃，故打包进产物。
  // 上游修复后（或降级 1.16.1）可移除 noExternal 恢复 external。
  noExternal: ['chinese-workday'],
})
