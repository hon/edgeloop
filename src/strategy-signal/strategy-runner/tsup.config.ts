import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/server/index.ts', 'src/lib.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  splitting: false,
  sourcemap: true,
})
