import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/server/index.ts'],
  format: ['cjs', 'esm'],
  clean: true,
  splitting: false,
  sourcemap: true,
})
