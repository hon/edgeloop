## Why

项目当前停留在设计阶段（`openspec/specs/`），没有任何可运行的代码。需要搭建 Node.js 开发环境，把已设计好的包结构（core-types、market-data）落地为可构建、可测试的 TypeScript 包，为后续开发提供基础。

## What Changes

- 创建 `pnpm-workspace.yaml`，启用 monorepo workspace 模式
- 创建根 `package.json`（pnpm workspace 配置）
- 创建 `tsconfig.json` 基础配置 + 各包的 `tsconfig.json`
- 创建目录结构：`apps/`、`packages/`
- 初始化 `packages/core-types`（`@hon/trading-agents-types`），实现数据类型规范
- 初始化 `packages/market-data`（`@hon/trading-agents/market-data`），实现市场数据包规范
- 配置开发工具链：ESLint、测试框架
- 确保 `pnpm build` / `pnpm test` 能运行通过

## Capabilities

### New Capabilities
- `infrastructure`: 项目工程基础设施 — monorepo 配置、TypeScript 编译、构建脚本、代码规范工具

### Modified Capabilities
- `data-types`: 从 spec 设计文档落地为可发布的 npm 包（`@hon/trading-agents-types`），包含完整的 TypeScript 类型定义和导出
- `market-data`: 从 spec 设计文档落地为 npm 包（`@hon/trading-agents/market-data`），包含插件接口定义、注册机制、RxJS 流式骨架

## Impact

- 新增 `pnpm-workspace.yaml`、`tsconfig.json`、各包 `package.json`、构建配置
- 新增 `packages/core-types/` — 第一个可发布的 npm 包
- 新增 `packages/market-data/` — 第二个可发布的 npm 包，依赖 `core-types` 和 `rxjs`
- 引入开发依赖：`typescript`、`eslint`、`vitest`、`tsup`
