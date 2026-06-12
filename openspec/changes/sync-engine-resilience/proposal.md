## Why

当前 `sync-engine` 的两个活跃数据源（OKX / TickFlow）在 HTTP 传输层缺少重试机制和客户端限速，任意网络抖动、API 限流（429）、服务器错误（5xx）都直接导致同步失败，且中断后无法断点续传。TickFlow A 股同步还存在符号后缀硬编码、成交额字段丢失等问题。随未来更多数据源接入，弹性短板会持续放大——需要在基础设施层一次性解决，让新数据源零成本获得容错能力。

## What Changes

- **共享基础设施**：新增 `http/` 模块，包含 `withRetry`（指数退避+抖动）、`TokenBucket`（可配置限速器）、`HttpError`（携带 status/headers 的错误类型）
- **TickFlow 接入弹性层**：`TickFlowClient.request()` 集成 `withRetry` + `TokenBucket`，错误抛 `HttpError`
- **TickFlow A 股专项修复**：新增 `getAStockSuffix()` 自动识别 SH/SZ/BJ 交易所后缀；`compactKlineToRows` 的 `amount` 从 API 实际返回值读取
- **TickFlow 批量查询**：新增 `getKlinesBatch()` 方法，利用 TickFlow `/v1/klines/batch` 接口大幅减少请求数（5000 标的全量从 ~83 分钟降至 ~2 分钟）
- **检查点增强**：`syncSymbol()` 每页数据写入后立即 `state.save()`，`SyncManager.run()` 支持批量回填模式（`syncExchangeBatch`）
- **OKX 接入弹性层**：`OkxClient` 集成 `withRetry` + `TokenBucket`
- **配置扩展**：`ExchangeConfig` 新增 `request` 配置段（`maxRetries`、`rateLimitPerMin` 等），`backfill` 扩展 `countPerBatch`、`adjust`

## Capabilities

### New Capabilities
- `http-resilience-layer`: HTTP 弹性层基础设施（retry + rate-limit + HttpError），位于 `src/data-storage/sync-engine/src/http/`，与具体数据源解耦，新接入数据源零成本获得容错能力
- `tickflow-stock-code-utils`: A 股证券代码交易所后缀自动识别函数 `getAStockSuffix()`，按前缀正则匹配 SH/SZ/BJ
- `tickflow-batch-sync`: TickFlow 批量 K 线查询（客户端 `getKlinesBatch()` + 适配器 `fetchKlinesBatch()` + SyncManager 批量回填模式 `syncExchangeBatch()`）

### Modified Capabilities
- `data-storage--sync-engine--adapters`: TickFlowClient 的 `request()` 方法新增重试与限速集成，错误类型从 `Error` 变更为 `HttpError`；TickFlowAdapter 使用 `getAStockSuffix()` 替换硬编码 `.SH`；`compactKlineToRows` 的 `amount` 字段不再硬编码为 0。OkxClient 和 OkxAdapter 接入 withRetry + TokenBucket 弹性层
- `data-storage--sync-engine--pagination`: `syncSymbol()` 每页写入后立即调用 `state.save()` 实现断点续传；`SyncSource` 接口新增可选方法 `fetchKlinesBatch()`；`SyncManager.run()` 新增批量回填模式自动选择

## Impact

- **文件变更**：
  - 新增 4: `http/http-error.ts`、`http/retry.ts`、`http/rate-limit.ts`、`tickflow/stock-code-utils.ts`
  - 修改 8: `tickflow/client.ts`、`tickflow/types.ts`、`tickflow/mappers.ts`、`tickflow/tickflow-adapter.ts`、`source/base.ts`、`sync-manager.ts`、`config.ts`、`okx/client.ts`、`okx/types.ts`
  - 配置变更 1: `sync.config.json`
- **API**: `SyncSource` 接口新增可选方法 `fetchKlinesBatch()` — 向后兼容，不影响现有实现
- **依赖**: 无新增外部依赖，使用 Node.js 原生 `setTimeout`/`Date.now()`/`Math.random()` 实现
- **Breaking**: `TickFlowClientConfig` 和 `OkxClientConfig` 新增可选字段（向后兼容）；`ExchangeConfig` 新增可选 `request` 字段
