## Context

Strategy Runner 的原始设计（`2026-06-21-strategy-runner-design.md` §2.1-§2.5）明确规划了应用层通过代码 import 实现自定义规则/策略的架构：

```
apps/strategies/ → import type { Strategy } from '@hon/edgeloop/strategy-runner'
apps/rules/      → import type { Rule } from '@hon/edgeloop/strategy-runner'
```

当前 `@hon/edgeloop/strategy-runner` 的 `package.json` exports 指向 `src/server/index.ts`（Fastify 服务二进制），`tsup.config.ts` 入口也是 `src/server/index.ts`。这意味着其他包 `import '@hon/edgeloop/strategy-runner'` 会加载服务端启动逻辑（含 `dotenv` 配置、`PgDataStore` 实例化、`app.listen()` 等），不适合作为 library 使用。

与此同时，原设计中 `apps/rules/` 和 `apps/strategies/` 作为全局目录的设计被证明不够灵活——加密市场和 A 股市场的规则逻辑差异很大，应按 app 作用域存放。当前决策将自定义规则/策略归属各 app 的 `server/` 子目录（如 `src/apps/crypto/server/rules/`）。

关键约束：
- Strategy Runner 的核心类型（`Strategy`、`Rule`、`Indicator`、`RuleJudgement` 等）和注册函数（`registerRule`、`registerIndicator`、`getRule` 等）已存在于源码中，只是缺少一个 library 入口点来 re-export
- 新增的 library 入口 (`src/lib.ts`) 只导出纯类型和注册函数，**不导出** `main()` 或其他服务端启动逻辑
- crypto server 是独立包，需要有自己的 `package.json`、构建配置和 workspace 注册

## Goals / Non-Goals

**Goals:**
- 为 `@hon/edgeloop/strategy-runner` 添加 library 入口，使应用层可 import 类型和注册函数
- 创建 `src/apps/crypto/server/` 包，含 `rules/` 和 `strategies/` 空目录作为自定义规则/策略的实现位置
- server 入口 (`index.ts`) 展示最小可行的启动流程：import Runner 类型 → 注册自定义规则 → 启动
- 更新原始设计文档以反映当前代码实现

**Non-Goals:**
- 不修改 Strategy Runner 的 server 入口（`src/server/index.ts`）的行为
- 不修改现有 Strategy Runner 的接口或注册机制
- 不实现具体的自定义规则或策略（仅提供目录结构和示例导入）
- 不涉及 crypto server 的 Fastify 路由或 HTTP API（未来独立变更）
- 不修改 Scanner 或其他消费者对 Runner 的 HTTP 调用方式

## Decisions

### 决策 1：Library 入口文件位置与命名

| 方案 | 评估 |
|------|------|
| **方案 A（选）**：`src/lib.ts` — 独立 library 入口，与 `src/server/index.ts` 平行 | ✅ 清晰的职责分离，lib 不含任何副作用 |
| 方案 B：`src/index.ts` — 在根目录创建一个合并入口 | ❌ `tsup` 默认覆盖根 `index`，可能与 server 入口混淆 |
| 方案 C：`src/core/index.ts` — 从 core 目录 re-export | ❌ core 不含 rules/indicators 层的注册函数 |

**选择方案 A**：`src/lib.ts` 与 `src/server/index.ts` 同级，通过 sub-path export `./lib` 暴露。

### 决策 2：tsup 构建策略

| 方案 | 评估 |
|------|------|
| **方案 A（选）**：多入口构建 — `entry: ['src/server/index.ts', 'src/lib.ts']` | ✅ tsup 原生支持多入口，分别输出到 `dist/index.*` 和 `dist/lib.*` |
| 方案 B：拆分为两个独立包 | ❌ 过度设计，核心类型需在两个包间同步 |

**选择方案 A**：tsup 多入口。`package.json` exports 映射：

```json
{
  "exports": {
    ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js", "require": "./dist/index.cjs" },
    "./lib": { "types": "./dist/lib.d.ts", "import": "./dist/lib.js", "require": "./dist/lib.cjs" }
  }
}
```

### 决策 3：Crypto Server 包命名与位置

| 方案 | 评估 |
|------|------|
| **方案 A（选）**：`@hon/edgeloop/crypto-server`，目录 `src/apps/crypto/server/` | ✅ 遵循现有 apps 命名约定（`@hon/edgeloop/crypto-ui`），`server/` 与 `web/` 平行 |
| 方案 B：`@hon/edgeloop/crypto` 统一包 | ❌ web 和 server 需要不同构建工具链 |

**选择方案 A**：`@hon/edgeloop/crypto-server`，与 `@hon/edgeloop/crypto-ui`（`src/apps/crypto/web/`）平行。

### 决策 4：Crypto Server 的启动流程设计

crypto server 的 `src/index.ts` 只做两件事：
1. `import` Strategy Runner 的类型和注册函数
2. 注册 crypto 专属规则和策略（目前为空注册，目录就位后填充）

不包含 Fastify 服务——crypto 的自定义规则/策略在运行时注册到 **已有的** Strategy Runner 进程中（Runner 作为独立服务运行在 3001 端口）。crypto server 进程本身如果未来需要暴露 HTTP 端点，作为独立变更添加。

### 决策 5：Library 入口的导出范围

`src/lib.ts` 导出以下内容：

**类型**（纯类型，`import type`）：
- `Strategy`, `StrategyEvent`, `StrategyContext`, `StrategyOutput`, `StrategyStatus`
- `Rule`, `RuleContext`
- `Indicator`
- `IndicatorResult`, `RuleJudgement`
- `SignalAssessment`, `Instruction`, `DiagnosticEntry`, `OutputMetadata`
- `EventSubscription`, `StrategyEventType`, `CandleEvent`, `TimerEvent`
- `OneShotRequest`, `OneShotResult`, `OneShotMatchedSymbol`

**函数/值**（运行时 import）：
- `registerRule`, `getRule`, `ruleRegistry`
- `registerIndicator`, `getIndicator`, `indicatorRegistry`
- `createRuleContext`

**不导出**（server 专属）：
- `main()`, `RunnerService`, `runOneShot()`, `createLifecycle()`, `createSymbolManager()`, `createEventBus()`, `createOutputEmitter()`, `registerRunnerRoutes()`, `registerOneShotRoutes()`

理由：`RunnerService` 和 `runOneShot()` 依赖 `PgDataStore` 实例，是服务端运行时，不应出现在 library 入口中。应用层自定义规则/策略只需要类型和注册函数。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| `./lib` 入口与 `./` 入口有类型定义重复（两次构建生成两份 `.d.ts`） | tsup 自动处理类型生成，两份 `.d.ts` 共享同一源码，不存在不一致风险 |
| crypto server 暂无实际功能（仅有空目录），可能被视为无用代码 | 目录结构是设计契约的体现——就位后即可填充实现。README 中说明意图 |
| 原始设计文档更新后可能与设计讨论记录不一致 | 更新时保留「修订记录」章节，标注本次更新内容 |
| 如果未来需要从 library 入口导出 `runOneShot`，需要重构其依赖（去掉对 `PgDataStore` 的直接依赖） | 当前明确排除，未来按需重构 |
