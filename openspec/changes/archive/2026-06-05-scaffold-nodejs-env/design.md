## Context

项目处在设计完成、准备进入实现的阶段。当前仓库只有设计文档（`openspec/specs/`）和 OpenSpec 工作流配置，没有任何 `package.json`、`tsconfig.json` 或实际代码。

目标是在现有设计规范之上，搭建 monorepo 工程环境并落地前两个核心包。

## Goals / Non-Goals

**Goals:**
- 可构建、可测试的 pnpm workspace monorepo
- `packages/core-types` 发布为 `@hon/trading-agents-types`，导出声明的所有类型
- `packages/market-data` 发布为 `@hon/trading-agents/market-data`，具备插件接口骨架和 RxJS 流式管道
- 构建工具链能一次编译所有包
- 单元测试框架就绪，可运行示例测试

**Non-Goals:**
- 不实现具体数据源适配器（如 AlpacaPlugin）
- 不搭建 server/dashboard
- 不配置 CI/CD
- 不发布到 npm registry

## Decisions

| 决策 | 选择 | 理由 |
|------|------|------|
| 构建工具 | **tsup** | zero-config TypeScript 打包，输出 cjs + esm，原生支持 monorepo |
| 测试框架 | **vitest** | 与 tsup 共用 TypeScript 配置，速度比 jest 快，原生 ESM 支持 |
| 代码检查 | **Biome** | 开箱即用，无需配置，比 ESLint + Prettier 快 10x+，原生支持 lint + formatter |
| 包引用方式 | workspace 协议 (`"@hon/trading-agents-types": "workspace:*"`) | pnpm workspace 标准做法，无需 link |
| 类型入口 | 每个包通过单一 `index.ts` 导出所有公开类型 | 简单清晰，consumer 按需 tree-shake |
| core-types 产出 | 仅类型声明文件 (`.d.ts`)，无运行时 JS | 纯类型包，减少构建体积 |

## Risks / Trade-offs

- [tsup 可能遗漏类型声明] → 配置 `dts: true` 确保 `.d.ts` 生成
- [core-types 为纯类型包，rxjs 等运行时依赖需要区分为 `peerDependencies`] → 在 build 和 test 时按需引用
- [各包独立编译可能导致类型不一致] → 根 `tsconfig.json` 统一 compilerOptions，各包 `tsconfig.json` 只覆盖 paths/references
