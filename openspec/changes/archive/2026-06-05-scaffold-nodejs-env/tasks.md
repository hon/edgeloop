## 1. 根工程初始化

- [x] 1.1 创建 `pnpm-workspace.yaml`，声明 `apps/*` 和 `packages/*` 工作空间
- [x] 1.2 创建根 `package.json`（`private: true`），指定包管理器为 pnpm
- [x] 1.3 创建根 `tsconfig.json`，配置基础 compilerOptions（`target: ES2022`, `module: ESNext`, `strict: true` 等）
- [x] 1.4 安装根级别开发依赖：`typescript`, `tsup`, `vitest`, `eslint`, `typescript-eslint`
- [x] 1.5 配置 Biome（安装依赖 + 创建 `biome.json`）
- [x] 1.6 更新 `.gitignore` 增加 `dist/`、`*.tsbuildinfo` 等构建产物规则

## 2. core-types 包实现

- [x] 2.1 创建 `packages/core-types/` 目录结构（`src/`, `package.json`, `tsconfig.json`, `tsup.config.ts`）
- [x] 2.2 实现 `Interval` branded type 及 `interval()` 工厂函数
- [x] 2.3 实现 `SymbolDescriptor` 接口及 `parseSymbol()` 工具函数
- [x] 2.4 实现事件元数据 `EventMeta` 接口
- [x] 2.5 实现载荷类型：`Candle`、`Trade`、`Quote`、`OrderBook`、`OrderBookEntry`
- [x] 2.6 实现 `MarketDataEvent` discriminated union
- [x] 2.7 实现 `HistoricalQuery` discriminated union
- [x] 2.8 创建 `src/index.ts` 统一导出所有公开类型
- [x] 2.9 配置 `tsup` 构建（`dts: true`, 输出 cjs+esm）
- [x] 2.10 编写 Interval 工厂函数的单元测试
- [x] 2.11 验证 `pnpm build --filter @hon/trading-agents-types` 可构建通过

## 3. market-data 包实现

- [x] 3.1 创建 `packages/market-data/` 目录结构（`src/`, `package.json`, `tsconfig.json`, `tsup.config.ts`）
- [x] 3.2 添加 `rxjs` 为 dependencies，`@hon/trading-agents-types` 为 workspace 依赖
- [x] 3.3 实现 `DataSourcePlugin` 接口
- [x] 3.4 实现 `Registry` 类（`register()`, `create()`, `availablePlugins()`）
- [x] 3.5 实现 `registry` 单例及 `createSource()` 便捷函数
- [x] 3.6 创建 `src/index.ts` 统一导出
- [x] 3.7 配置 `tsup` 构建
- [x] 3.8 编写 Registry 注册/创建的单元测试
- [x] 3.9 验证 `pnpm build --filter @hon/trading-agents/market-data` 可构建通过

## 4. 集成验证

- [x] 4.1 运行 `pnpm build` 全量构建，确认所有包编译通过
- [x] 4.2 运行 `pnpm test` 全量测试，确认所有测试通过
- [x] 4.3 确认 core-types 包含 `interval()` 和 `parseSymbol()` 运行时函数（非纯类型包 — 设计文档需更新）
