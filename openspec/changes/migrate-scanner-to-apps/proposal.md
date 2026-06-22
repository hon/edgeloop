## Why

Scanner 当前位于 `strategy-signal/scanner/`，自己持有规则代码并直接执行。Strategy Runner（Phase 2.1）已实现统一的规则评估引擎和 one-shot 模式。Scanner 应在应用层（`apps/`）作为 Runner 的消费者，而非在平台层重复维护规则执行逻辑。

## What Changes

- **BREAKING**：Scanner 包从 `src/strategy-signal/scanner/` 迁移到 `apps/scanner/`
- Scanner 不再自己持有和执行规则——规则注册、评估统一由 Strategy Runner 提供
- `scanner-service.ts` 重写：调用 Runner 的 `runOneShot()` 替代原有的 `performScan()` 直接执行规则
- `/api/rules` 端点改为代理 Runner 的规则注册表，而非读取本地 ruleRegistry
- 删除 scanner 内的 `server/rules/` 目录（规则代码已在 strategy-runner 中）
- 更新所有引用 scanner 的包路径、import、文档

## Capabilities

### New Capabilities
- `apps--scanner--runner-integration`：Scanner 集成 Strategy Runner 的 one-shot 模式，作为数据流（构造 OneShotRequest → 调 runOneShot → 返回 OneShotResult）

### Modified Capabilities
- `strategy-signal--scanner`：**包位置**从 `src/strategy-signal/scanner/` 变为 `apps/scanner/`；**内部实现**从直接执行规则变为调用 Runner oneShot；**规则相关端点**（`/api/rules`）改为代理 Runner
- `strategy-signal--scanner--bollinger`、`strategy-signal--scanner--rsi`、`strategy-signal--scanner--macd`、`strategy-signal--scanner--stochastic`：规则实现已迁移至 `strategy-runner/src/indicators/ta/` 和 `strategy-runner/src/rules/builtin/`。Scanner 不再持有这些 spec 对应的代码，改为通过 Runner API 消费

## Impact

- `src/strategy-signal/scanner/` → `apps/scanner/`（目录迁移 + 包名不变）
- `src/ai-orchestrator/server/src/clients/scanner-client.ts`：更新 scanner URL 引用（如端口变化）
- `apps/dashboard/web/`：scanner API 调用路径可能需要调整
- `AGENTS.md`：目录结构更新
- `architecture-overview.md`：层级归属更新
- `inventory.json`：路径和层级字段更新
- `knowledge-layer.md`：路径引用更新
- `ecosystem.config.js`：PM2 启动路径更新
