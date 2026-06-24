---
topic: vite-workspace-resolution
related_skills: []
gotcha: "Vite 不能通过 package.json exports 字段直接解析 workspace 包中的 .ts 源文件 — 需要在每个消费项目的 vite/vitest config 中添加 resolve.alias 显式指向源码入口。"
---

# Vite 无法直接解析 workspace 包的 TypeScript 源码入口

## 上下文

在 pnpm workspace 中创建了 `src/shared/ui/` 包（`@hon/edgeloop/shared-ui`），package.json 的 `exports` 字段指向 `./src/index.ts`。消费端应用（admin、dashboard、crypto）添加了 workspace 依赖并通过 `import { useApiCall } from '@hon/edgeloop/shared-ui'` 导入。

## 问题

Vite 在 import analysis 阶段报错：

```
Failed to resolve import "@hon/edgeloop/shared-ui" from "src/components/sync/SyncOverview.tsx". Does the file exist?
```

workspace 包的 `exports` 字段指向 `.ts` 源码文件，但 Vite 的依赖优化器在预构建阶段不处理这种格式，导致 resolver 找不到入口。

## 根因

Vite 的依赖预打包（dependency optimization）机制默认只处理编译后的 JavaScript 包。虽然 symlink 正确指向了源码目录，但 Vite 的模块解析器不会自动将 `exports["."]` 的 `.ts` 目标作为可解析入口，因为这不是 Vite 官方推荐的 workspace 源码包分发方式。

## 解决方案

在每个消费应用的 `vitest.config.ts`（以及 `vite.config.ts`）中添加 `resolve.alias`，直接指定包名到源码入口文件：

```ts
import path from 'path'

export default defineConfig({
  // ... 其他配置
  resolve: {
    alias: {
      '@hon/edgeloop/shared-ui': path.resolve(__dirname, '../../../shared/ui/src/index.ts'),
    },
  },
})
```

## 备选方案

1. **tsup 构建步骤**：在 shared-ui 包中添加 tsup 构建，从 `dist/` 导出 JS 文件（与 `@hon/edgeloop-types` 一致）。但需要对 React/JSX 构建做额外配置。
2. **保留纯源码 + 别名**（采用方案）：各 app 的 vitest/vite config 添加 alias，共享包无需构建步骤。
