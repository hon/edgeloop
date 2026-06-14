# @hon/trading-agents/proto

gRPC 服务接口契约包。定义 Trading Engine 和 Scanner 服务的 protobuf 消息与 RPC 接口，作为跨语言服务间通信的契约标准。

## 快速开始

```bash
# 查看当前 proto 定义
cat src/shared/proto/engine.proto
cat src/shared/proto/scan.proto
```

### 生成 TypeScript 类型（Phase 3+ 启用）

```bash
# 需要安装 buf 和 ts-proto 后执行
# buf generate
```

## API 概览

### `engine.proto`

| 包 | `trading_agents.engine` |
|------|------|
| 服务 | `TradingEngine` — 交易引擎 RPC |
| `ExecuteOrder(OrderRequest)` | 执行下单操作 |
| `GetPositions(PositionRequest)` | 查询持仓列表 |

| 消息 | 说明 |
|------|------|
| `OrderRequest` | 下单请求（symbol, side, type, quantity, price） |
| `OrderResponse` | 下单响应（order_id, status, filled_quantity） |
| `PositionRequest` | 持仓查询（symbols 列表，空则返回全部） |
| `Position` | 持仓信息（symbol, quantity, avg_price） |
| `PositionResponse` | 持仓列表响应 |

### `scan.proto`

| 包 | `trading_agents.scanner` |
|------|------|
| 服务 | `Scanner` — 扫描器 RPC |
| `Scan(ScanRequest)` | 执行扫描，返回匹配标的 |

| 消息 | 说明 |
|------|------|
| `ScanRequest` | 扫描请求（source, symbols, interval, from, to, rules） |
| `ScanRuleConfig` | 规则配置（type, params） |
| `ScanResponse` | 扫描响应（matched 列表） |
| `MatchedSymbol` | 匹配标的（symbol, name, interval, evidence, meta） |

## 关联文档

- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
- [扫描器设计与实现规范](../../../openspec/specs/strategy-signal--scanner/spec.md)
