# 交易归档管线（archive）

将交易引擎的成交 / 订单明细同步到本地 PostgreSQL（`trade_fills` / `trade_orders`），作为 `data-storage` 层的本地交易数据归档模块（ADR-005）。

PG 连接复用 `sync-engine` 的 `Writer`（`getSql()` 暴露的 postgres.js 实例），不新建连接池。

## 快速开始

```ts
import { Writer } from '../sink/writer'
import { ArchiveService } from './archive-service'

const writer = new Writer(process.env.DATABASE_URL!)
await writer.initialize()
const svc = new ArchiveService(writer)

// 经 gRPC 客户端拉取最近 2 天成交并幂等写入 trade_fills
const client = new TradingEngineArchiveClient(/* ... */)
const written = await svc.syncFills(client)
```

## API 概览

| 导出 | 说明 |
|------|------|
| `parseInstrument(instId)` | 将 OKX `instId`（如 `PUMP-USDT-SWAP`）解析为 `{ exchange, symbol, marketType, instrumentType }`，结果带进程内缓存 |
| `ArchiveService` | 归档服务，持有 `Writer` 实例 |
| `ArchiveService.resolveInstrumentId(instId)` | 按 `(exchange, symbol)` 查 / 最小 upsert `instruments`，返回其 UUID，保证 FK 不悬空（含并发竞态回查） |
| `ArchiveService.syncFills(client, now?)` | 拉取最近 2 天成交 → 解析标的 → 映射 12 列 → 分批 `ON CONFLICT DO NOTHING` 幂等写入，返回实际写入行数 |
| `ArchiveService.syncOrders(client, now?)` | 拉取历史订单（`begin = now - 30天`）→ 解析标的 → 映射 18 列 → 分批 `ON CONFLICT (instrument_id, order_id) DO UPDATE` 幂等更新状态，返回实际写入行数 |
| `TradingEngineArchiveClient` | gRPC 客户端封装（`getFills` / `getOrdersHistory` / `close`），连接交易引擎归档接口 |
| `startTriggerServer(service, client, port)` | 极简 `node:http` 触发服务，监听 `POST /trigger`（`{type:"fills"|"orders"}`），承接前端 best-effort 触发（见 ADR-005 2D） |
| `RateLimitError` | 频率限制错误（`ArchiveService` 进程内每分钟调用超阈值时抛出） |
| `FillInfo` | 成交明细镜像类型（全 string/number 字段） |
| `OrderHistoryInfo` | 历史订单镜像类型（含 `px` / `category` / `lever` / `exchange` 等） |

## 关联文档

- [交易数据归档设计规范](../../../openspec/specs/data-storage--sync-engine--trade-archive-fills/spec.md)
- [交易数据归档实施计划](../../../openspec/specs/global/trade-data-archive-implementation-plan.md)
- [Schema 迁移（trade_fills / trade_orders 建表）](../../migrations/003-add-trade-archive.sql)
