## Why

当前 `apps/scanner` 越过 `ai-orchestrator` 层直接依赖 `market-interface`（`@hon/edgeloop/market-data`），违反了架构分层规则：

```
apps → ai-orchestrator → strategy-signal → trading-engine → market-interface
```

根据项目架构原则（`knowledge/INDEX.md` 依赖规则）：**上层可 import 下层，下层不能 import 上层**。`apps` 层只能通过 `ai-orchestrator` 访问下层能力。当前违规导致分层名存实亡，随着后续更多 app 加入，直接依赖下层的问题将加速架构熵增。

## What Changes

- **移除 `apps/scanner` 对 `@hon/edgeloop/market-data` 的直接依赖**
- **在 `ai-orchestrator` 新增 `GET /api/v1/market/symbols` API** 暴露"查询数据源下可用标的列表"能力
- **在 `apps/scanner` 新增 `orchestrator-client.ts`** 通过 HTTP 调用 orchestrator 获取标的列表
- **修改 scanner 路由**将 `PgDataStore.getAvailableSymbols()` 调用替换为 orchestrator client 调用
- **删除已废弃的 DuckDB `LocalDataStore` 集成测试**（无实际用途）

## Capabilities

### New Capabilities
- `ai-orchestrator--server--market-symbols`: ai-orchestrator 新增"查询可用标的列表"API 端点，供下游 app 通过 HTTP 获取

### Modified Capabilities
- `apps--scanner--server`: Scanner 后端移除对 market-interface 的直接依赖，改为通过 orchestrator HTTP API 获取可用标的列表

## Impact

| 维度 | 影响 |
|------|------|
| 代码修改 | `src/ai-orchestrator/server/` 新增 1 个路由文件 + 路由注册；`src/apps/scanner/server/` 修改 3 个源文件 + 1 个测试文件 + 删除 1 个集成测试文件 |
| 依赖变更 | `src/apps/scanner/package.json` 移除 `@hon/edgeloop/market-data` 依赖 |
| API 新增 | `GET /api/v1/market/symbols?source=<string>` |
| 无影响 | Scanner 的业务逻辑（scan/scan-all/stream 等路由行为不变）；无 Schema/数据迁移变更 |
