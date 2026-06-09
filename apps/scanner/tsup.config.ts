import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['server/index.ts'],
  format: ['cjs', 'esm'],
  clean: true,
  splitting: false,
  sourcemap: true,
})
