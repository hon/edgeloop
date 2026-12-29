# @hon/edgeloop-service-live-trading

交易编排后端服务（`services/` 共享服务层）。基于 Fastify，通过 gRPC 与 Rust trading-engine 通信。负责策略信号接收、市场校验、风控叠加、交易执行。

## 快速开始

```bash
# 需要 Rust trading-engine 服务已在运行 (port 50051)
pnpm --filter @hon/edgeloop-service-live-trading start

# 通过 PaperBroker 测试下单
curl -X POST http://localhost:3010/api/trade/execute \
  -H 'Content-Type: application/json' \
  -d '{"exchange":"paper","symbol":"BTC-USDT-SWAP","side":1,"orderType":1,"quantity":"100","clientOrderId":"test-001"}'
```

### 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `LIVE_TRADING_PORT` | `3010` | 服务端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `TRADING_ENGINE_GRPC` | `localhost:50051` | Rust trading-engine gRPC 地址 |
| `DATABASE_URL` | — | 本地 PG 连接串；配置后启用 `/api/archive/*` 归档读取路由，缺失则归档路由返回 503 并降级实时 API |
| `TELEMETRY_SYSTEM_METRICS` | — | 启用系统指标采集 |

## API 概览

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/trade/health` | 健康检查 |
| `POST` | `/api/trade/execute` | 执行下单（含市场校验 + 大额确认） |
| `POST` | `/api/trade/cancel` | 撤单 |
| `GET` | `/api/trade/order?orderId=` | 查询订单状态 |
| `POST` | `/api/trade/positions` | 查询持仓 |
| `POST` | `/api/trade/account` | 查询账户信息 |
| `GET` | `/api/trade/fills?exchange=&begin=&end=` | 查询成交明细（OKX 专有，实时 API） |
| `GET` | `/api/trade/orders-history?exchange=&state=` | 查询历史订单（OKX 专有，实时 API） |
| `GET` | `/api/archive/fills?exchange=&begin=&end=&limit=` | 读取本地 PG 归档成交明细（ADR-005 Phase 3，前端主路径） |
| `GET` | `/api/archive/orders?exchange=&begin=&end=&limit=` | 读取本地 PG 归档历史订单（ADR-005 Phase 3，前端主路径） |

> **归档读取路由**：`/archive/*` 直接读 `trade_fills` / `trade_orders` 归档表（JOIN `instruments` 取 `raw_json->>'instId'`），响应结构与 `/api/trade/*` 对齐（`{ fills:[] }` / `{ orders:[] }`）。`DATABASE_URL` 未配置或归档不可用时返回 `503`，前端自动降级到实时 `/api/trade/*` 并展示「同步中…」。`ponytail:` 异常 `DATABASE_URL` 仅使归档路由降级，不阻断实时交易 API。

### gRPC 客户端

```ts
import { TradingEngineClient } from './server/engine-client'

const client = new TradingEngineClient('localhost:50051')
const reply = await client.executeOrder({
  exchange: 'paper',
  symbol: 'BTC-USDT-SWAP',
  side: 1, // Buy
  orderType: 1, // Market
  quantity: '100',
  clientOrderId: crypto.randomUUID(),
})
```

## 路由模块架构

```
server/index.ts                 ← Fastify 入口 + telemetry
server/live-trading-routes.ts   ← REST → gRPC 代理路由
server/live-trading-service.ts  ← 业务编排（市场校验 + 风控叠加）
server/engine-client.ts         ← gRPC 客户端包装器（5 RPC）
server/types.ts                 ← proto 镜像类型定义
```

## 关联文档

- [Broker Gateway 三层架构](../../../openspec/specs/global/broker-gateway-architecture.md) — §5 第三层：交易编排层
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
