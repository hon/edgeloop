# data-storage--sync-engine--trade-archive-sync Specification

## Purpose
TBD - created by archiving change trade-archive-sync-adapter. Update Purpose after archive.
## Requirements
### Requirement: archive 模块自有 gRPC 客户端
sync-engine 的 `archive` 模块 SHALL 提供 `TradingEngineArchiveClient`，通过复用 `trading-engine/core/proto/trading-engine.proto` 契约，封装 `getFills()` 与 `getOrdersHistory()` 两个 RPC 方法，运行时调用 Rust `trading-engine` 进程。该客户端 MUST NOT import `services/live-trading` 的任何模块（依赖层级合规）。

#### Scenario: 查询成交明细
- **WHEN** 调用 `client.getFills({ exchange: 'OKX', instType: 'SWAP', begin, end, limit })`
- **THEN** 返回经 snake_case→camelCase 转换的 `FillInfo[]`，字段与 proto `FillInfo` 一致（含 instId、tradeId、orderId、side、fillPx、fillQty、fillTime、fee、feeCcy、pnl、posSide）

#### Scenario: 查询历史订单
- **WHEN** 调用 `client.getOrdersHistory({ exchange: 'OKX', instType: 'SWAP', state, begin, end, limit })`
- **THEN** 返回 `OrderHistoryInfo[]`，字段与 proto `OrderHistoryInfo` 一致（含 px、category、lever、exchange 等）

#### Scenario: gRPC 超时与错误转换
- **WHEN** Rust 进程无响应或返回 gRPC 错误
- **THEN** 客户端在查询超时阈值（默认 30s）内 reject，错误信息包含 gRPC code/details，不静默返回空

#### Scenario: 不依赖上层模块
- **WHEN** 静态检查 sync-engine 的 import 图
- **THEN** `archive/engine-client.ts` 不出现对 `@hon/edgeloop-live-trading` 或 `services/live-trading` 的引用

### Requirement: ArchiveService 解析 instId 为标的维度
`ArchiveService` SHALL 提供 `parseInstrument(instId)` 将 OKX `instId` 解析为 `{ symbol, instrumentType, exchange, marketType }`。`exchange` 固定 `OKX`，`marketType` 固定 `crypto`，`instrumentType` 由 `instId` 后缀推断（`SWAP`→`perpetual`、`FUTURES`→`future`、`OPT`→`option`，无后缀现货默认 `spot`），`symbol` 为去掉后缀标识后的主体。

#### Scenario: 永续合约 instId 解析
- **WHEN** 输入 `PUMP-USDT-SWAP`
- **THEN** 返回 `{ symbol: 'PUMP-USDT', instrumentType: 'perpetual', exchange: 'OKX', marketType: 'crypto' }`

#### Scenario: 现货 instId 解析（无后缀默认 spot）
- **WHEN** 输入 `BTC-USDT`
- **THEN** 返回 `{ symbol: 'BTC-USDT', instrumentType: 'spot', exchange: 'OKX', marketType: 'crypto' }`

### Requirement: ArchiveService 解析 instruments UUID（FK 不悬空）
`ArchiveService` SHALL 提供 `resolveInstrumentId(instId)`：先按 `(exchange, symbol)` 查 `instruments` 表取 `id`；查不到则按 `(exchange, symbol, market_type, instrument_type)` 幂等 upsert 一条最小 `instruments` 行（`status='active'`、`metadata` 含原始 `instId`），再取 `id` 返回。整个过程 MUST 保证返回的 `id` 非空，使 `trade_fills` / `trade_orders` 的外键永不悬空。

#### Scenario: instruments 已存在
- **WHEN** `instId='PUMP-USDT-SWAP'` 且 `instruments` 已有 `(OKX, PUMP-USDT)`
- **THEN** 直接返回该行的 UUID，不新增记录

#### Scenario: instruments 不存在则最小 upsert
- **WHEN** `instId='NEWCOIN-USDT-SWAP'` 且 `instruments` 无对应行
- **THEN** 插入 `(OKX, NEWCOIN-USDT, crypto, perpetual, active)` 并返回新生成 UUID，`UNIQUE(exchange, symbol)` 冲突时幂等

#### Scenario: FK 不悬空
- **WHEN** 任何 `instId` 经 `resolveInstrumentId` 处理
- **THEN** 返回的 `id` 在 `instruments` 表中必定存在一条对应记录

### Requirement: ArchiveService 复用现有 Writer 连接
`ArchiveService` SHALL 通过构造时注入的 `Writer` 实例访问 PG，经 `writer.getSql()` 执行 instruments 查询与 upsert，不新建独立连接池。

#### Scenario: 复用连接
- **WHEN** `ArchiveService` 执行 `resolveInstrumentId`
- **THEN** 使用注入的 `Writer` 的 postgres.js 连接，不产生第二个 PG 连接

### Requirement: 模块导出
`src/data-storage/sync-engine/src/index.ts` SHALL 导出 `ArchiveService` 与 `TradingEngineArchiveClient`，供后续 Phase 2B/2C 及 CLI 复用。

#### Scenario: 导出可见
- **WHEN** 其他模块 `import { ArchiveService, TradingEngineArchiveClient } from '@hon/edgeloop-market-data-sync'`
- **THEN** 两个符号均可解析，类型完整

