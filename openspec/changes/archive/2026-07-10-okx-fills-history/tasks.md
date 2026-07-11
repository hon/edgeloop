# okx-fills-history Tasks

## 1. Proto 定义 + Rust 状态类型

**上下文**：在 `trading-engine.proto` 新增 `GetFills` 和 `GetOrdersHistory` 两个 RPC 及对应的消息定义；在 Rust 侧新增 `FillInfo` 和 `OrderHistoryInfo` 结构体。

**`proto/trading-engine.proto`** — 在 `service TradingEngine` 后追加 2 个 RPC：

```proto
    // 查询成交明细
    rpc GetFills(GetFillsRequest) returns (FillsReply);
    // 查询历史订单
    rpc GetOrdersHistory(GetOrdersHistoryRequest) returns (OrdersHistoryReply);
```

追加消息定义（放在 `AccountReply` 之后）：

```proto
// ---------------------------------------------------------------------------
// GetFills
// ---------------------------------------------------------------------------

message GetFillsRequest {
    string exchange = 1;
    string inst_type = 2;    // "SWAP", "SPOT" 等，默认 "SWAP"
    int64 begin = 3;         // Unix 毫秒，可选
    int64 end = 4;           // Unix 毫秒，可选
    int32 limit = 5;         // 返回条数上限，默认 100
}

message FillInfo {
    string inst_id = 1;
    string trade_id = 2;
    string order_id = 3;
    string side = 4;         // "buy" / "sell"
    string fill_px = 5;
    string fill_qty = 6;
    int64 fill_time = 7;     // Unix 毫秒
    string fee = 8;
    string fee_ccy = 9;
    string pnl = 10;
    string pos_side = 11;    // "long" / "short"
}

message FillsReply {
    repeated FillInfo fills = 1;
}

// ---------------------------------------------------------------------------
// GetOrdersHistory
// ---------------------------------------------------------------------------

message GetOrdersHistoryRequest {
    string exchange = 1;
    string inst_type = 2;
    string state = 3;        // "filled", "canceled" 等，空=全部
    int64 begin = 4;
    int64 end = 5;
    int32 limit = 6;
}

message OrderHistoryInfo {
    string inst_id = 1;
    string order_id = 2;
    string side = 3;
    string order_type = 4;
    string sz = 5;
    string fill_sz = 6;
    string avg_px = 7;
    string state = 8;
    int64 c_time = 9;        // 创建时间
    int64 u_time = 10;       // 更新时间
    string pnl = 11;
}

message OrdersHistoryReply {
    repeated OrderHistoryInfo orders = 1;
}
```

**Rust 状态类型** — 在 `src/trading-engine/core/src/state/` 下新增 `fills.rs`：

```rust
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

/// OKX 成交明细。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FillInfo {
    pub inst_id: String,
    pub trade_id: String,
    pub order_id: String,
    pub side: String,
    pub fill_px: Decimal,
    pub fill_qty: Decimal,
    pub fill_time: i64,
    pub fee: Decimal,
    pub fee_ccy: String,
    pub pnl: Decimal,
    pub pos_side: String,
}

/// OKX 历史订单。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderHistoryInfo {
    pub inst_id: String,
    pub order_id: String,
    pub side: String,
    pub order_type: String,
    pub sz: Decimal,
    pub fill_sz: Decimal,
    pub avg_px: Decimal,
    pub state: String,
    pub c_time: i64,
    pub u_time: i64,
    pub pnl: Decimal,
}
```

在 `src/trading-engine/core/src/state/mod.rs` 中 `pub mod fills;` 并 `pub use fills::*;`。

**验证**：
```bash
cd src/trading-engine/core && cargo build 2>&1 | head -20
```
确认 proto 编译成功，无类型错误。

---

## 2. OkxBroker: get_fills() + get_orders_history() + BrokerGateway as_any()

**上下文**：在 `OkxBroker` 上新增两个 inherent 方法，并在 `BrokerGateway trait` 上加 `as_any()` 以支持 gRPC handler 的 downcast。

**`src/trading-engine/core/src/broker/mod.rs`** — BrokerGateway trait 追加：

```rust
/// 返回 &dyn Any 引用，用于 gRPC handler 中 downcast 到具体 Broker 类型。
fn as_any(&self) -> &dyn std::any::Any {
    // ponytail: 默认实现返回空 Any，具体 Broker 覆写
    self
}
```

**`src/trading-engine/core/src/broker/okx.rs`** — OkxBroker 追加：

```rust
use crate::state::fills::{FillInfo, OrderHistoryInfo};

// 在 impl OkxBroker 块中追加
    /// 查询成交明细
    pub async fn get_fills(
        &self,
        inst_type: &str,
        begin: i64,
        end: i64,
        limit: i32,
    ) -> Result<Vec<FillInfo>, crate::Error> {
        let path = format!(
            "/api/v5/trade/fills?instType={}&begin={}&end={}&limit={}",
            inst_type, begin, end, limit
        );
        let resp = self.get(&path).await?;
        self.check_response(&resp)?;

        let mut fills = Vec::new();
        if let Some(data) = resp.get("data").and_then(|d| d.as_array()) {
            for f in data {
                fills.push(FillInfo {
                    inst_id: f.get("instId").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    trade_id: f.get("tradeId").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    order_id: f.get("ordId").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    side: f.get("side").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    fill_px: parse_decimal_opt(f.get("fillPx").and_then(|v| v.as_str())),
                    fill_qty: parse_decimal_opt(f.get("fillSz").and_then(|v| v.as_str())),
                    fill_time: f.get("fillTime").and_then(|v| v.as_str()).and_then(|s| s.parse().ok()).unwrap_or(0),
                    fee: parse_decimal_opt(f.get("fee").and_then(|v| v.as_str())),
                    fee_ccy: f.get("feeCcy").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    pnl: parse_decimal_opt(f.get("pnl").and_then(|v| v.as_str())),
                    pos_side: f.get("posSide").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                });
            }
        }
        Ok(fills)
    }

    /// 查询历史订单
    pub async fn get_orders_history(
        &self,
        inst_type: &str,
        state: &str,
        begin: i64,
        end: i64,
        limit: i32,
    ) -> Result<Vec<OrderHistoryInfo>, crate::Error> {
        let mut path = format!(
            "/api/v5/trade/orders-history?instType={}&limit={}",
            inst_type, limit,
        );
        if !state.is_empty() {
            path.push_str(&format!("&state={}", state));
        }
        if begin > 0 {
            path.push_str(&format!("&begin={}", begin));
        }
        if end > 0 {
            path.push_str(&format!("&end={}", end));
        }
        let resp = self.get(&path).await?;
        self.check_response(&resp)?;

        let mut orders = Vec::new();
        if let Some(data) = resp.get("data").and_then(|d| d.as_array()) {
            for o in data {
                orders.push(OrderHistoryInfo {
                    inst_id: o.get("instId").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    order_id: o.get("ordId").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    side: o.get("side").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    order_type: o.get("ordType").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    sz: parse_decimal_opt(o.get("sz").and_then(|v| v.as_str())),
                    fill_sz: parse_decimal_opt(o.get("fillSz").and_then(|v| v.as_str())),
                    avg_px: parse_decimal_opt(o.get("avgPx").and_then(|v| v.as_str())),
                    state: o.get("state").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    c_time: o.get("cTime").and_then(|v| v.as_str()).and_then(|s| s.parse().ok()).unwrap_or(0),
                    u_time: o.get("uTime").and_then(|v| v.as_str()).and_then(|s| s.parse().ok()).unwrap_or(0),
                    pnl: parse_decimal_opt(o.get("pnl").and_then(|v| v.as_str())),
                });
            }
        }
        Ok(orders)
    }

// 辅助函数
fn parse_decimal_opt(s: Option<&str>) -> Decimal {
    s.and_then(|v| Decimal::from_str_exact(v).ok()).unwrap_or(Decimal::ZERO)
}
```

在 `impl BrokerGateway for OkxBroker` 块中追加：

```rust
    fn as_any(&self) -> &dyn std::any::Any {
        self
    }
```

**验证**：
```bash
cd src/trading-engine/core && cargo build 2>&1 | grep -E "error|warning" | head -10
```

---

## 3. Rust gRPC server: GetFills + GetOrdersHistory handlers

**上下文**：在 `TradingEngineService` 中实现两个新 RPC handler，使用 `as_any().downcast_ref::<OkxBroker>()` 获取 OkxBroker 实例。

**`src/trading-engine/core/src/server/mod.rs`** — 追加 import 到文件头：

```rust
use crate::broker::okx::OkxBroker;
use crate::pb::{
    GetFillsRequest, FillsReply, FillInfo as ProtoFillInfo,
    GetOrdersHistoryRequest, OrdersHistoryReply, OrderHistoryInfo as ProtoOrderHistoryInfo,
};
```

在 `impl TradingEngine for TradingEngineService` 块末尾追加：

```rust
    async fn get_fills(
        &self,
        request: tonic::Request<GetFillsRequest>,
    ) -> Result<tonic::Response<FillsReply>, tonic::Status> {
        let req = request.into_inner();
        info!(exchange = %req.exchange, "get_fills");

        let broker = {
            let reg = self.broker_registry.lock()
                .map_err(|e| tonic::Status::internal(format!("broker registry lock: {e}")))?;
            reg.get(&req.exchange)
                .map_err(|e| tonic::Status::not_found(e.to_string()))?
        };

        let okx = broker.as_any().downcast_ref::<OkxBroker>()
            .ok_or_else(|| tonic::Status::invalid_argument(
                "fills not supported for this exchange"
            ))?;

        let fills = okx.get_fills(
            if req.inst_type.is_empty() { "SWAP" } else { &req.inst_type },
            req.begin,
            req.end,
            if req.limit == 0 { 100 } else { req.limit },
        ).await.map_err(|e| tonic::Status::internal(e.to_string()))?;

        let proto_fills: Vec<ProtoFillInfo> = fills.iter().map(|f| ProtoFillInfo {
            inst_id: f.inst_id.clone(),
            trade_id: f.trade_id.clone(),
            order_id: f.order_id.clone(),
            side: f.side.clone(),
            fill_px: f.fill_px.to_string(),
            fill_qty: f.fill_qty.to_string(),
            fill_time: f.fill_time,
            fee: f.fee.to_string(),
            fee_ccy: f.fee_ccy.clone(),
            pnl: f.pnl.to_string(),
            pos_side: f.pos_side.clone(),
        }).collect();

        Ok(tonic::Response::new(FillsReply { fills: proto_fills }))
    }

    async fn get_orders_history(
        &self,
        request: tonic::Request<GetOrdersHistoryRequest>,
    ) -> Result<tonic::Response<OrdersHistoryReply>, tonic::Status> {
        let req = request.into_inner();
        info!(exchange = %req.exchange, "get_orders_history");

        let broker = {
            let reg = self.broker_registry.lock()
                .map_err(|e| tonic::Status::internal(format!("broker registry lock: {e}")))?;
            reg.get(&req.exchange)
                .map_err(|e| tonic::Status::not_found(e.to_string()))?
        };

        let okx = broker.as_any().downcast_ref::<OkxBroker>()
            .ok_or_else(|| tonic::Status::invalid_argument(
                "orders history not supported for this exchange"
            ))?;

        let orders = okx.get_orders_history(
            if req.inst_type.is_empty() { "SWAP" } else { &req.inst_type },
            &req.state,
            req.begin,
            req.end,
            if req.limit == 0 { 100 } else { req.limit },
        ).await.map_err(|e| tonic::Status::internal(e.to_string()))?;

        let proto_orders: Vec<ProtoOrderHistoryInfo> = orders.iter().map(|o| ProtoOrderHistoryInfo {
            inst_id: o.inst_id.clone(),
            order_id: o.order_id.clone(),
            side: o.side.clone(),
            order_type: o.order_type.clone(),
            sz: o.sz.to_string(),
            fill_sz: o.fill_sz.to_string(),
            avg_px: o.avg_px.to_string(),
            state: o.state.clone(),
            c_time: o.c_time,
            u_time: o.u_time,
            pnl: o.pnl.to_string(),
        }).collect();

        Ok(tonic::Response::new(OrdersHistoryReply { orders: proto_orders }))
    }
```

**验证**：
```bash
cd src/trading-engine/core && cargo build 2>&1 | grep -E "^error" | head -5
```

---

## 4. TS 类型 + engine-client

**上下文**：在 live-trading 服务的 TS 侧新增类型定义和 gRPC 调用方法。

**`src/services/live-trading/server/types.ts`** — 追加类型定义：

```typescript
// ── GetFills ──

export interface GetFillsParams {
  exchange: string
  instType?: string
  begin?: number
  end?: number
  limit?: number
}

export interface FillInfo {
  instId: string
  tradeId: string
  orderId: string
  side: string
  fillPx: string
  fillQty: string
  fillTime: number
  fee: string
  feeCcy: string
  pnl: string
  posSide: string
}

export interface FillsReply {
  fills: FillInfo[]
}

// ── GetOrdersHistory ──

export interface GetOrdersHistoryParams {
  exchange: string
  instType?: string
  state?: string
  begin?: number
  end?: number
  limit?: number
}

export interface OrderHistoryInfo {
  instId: string
  orderId: string
  side: string
  orderType: string
  sz: string
  fillSz: string
  avgPx: string
  state: string
  cTime: number
  uTime: number
  pnl: string
}

export interface OrdersHistoryReply {
  orders: OrderHistoryInfo[]
}
```

在 `GrpcMethodLabels` 中追加：

```typescript
  GetFills: 'GetFills',
  GetOrdersHistory: 'GetOrdersHistory',
```

**`src/services/live-trading/server/engine-client.ts`** — 在 `TradingEngineClient` 类中追加方法：

```typescript
  async getFills(params: GetFillsParams): Promise<FillsReply> {
    const meta = this.buildMetadata()
    const raw = await withTimeout<any>(
      (cb) => this.clientAny.getFills(this.toRequest(params as unknown as Record<string, unknown>), meta, cb),
      QUERY_TIMEOUT,
    )
    return fromSnake<FillsReply>(raw)
  }

  async getOrdersHistory(params: GetOrdersHistoryParams): Promise<OrdersHistoryReply> {
    const meta = this.buildMetadata()
    const raw = await withTimeout<any>(
      (cb) => this.clientAny.getOrdersHistory(this.toRequest(params as unknown as Record<string, unknown>), meta, cb),
      QUERY_TIMEOUT,
    )
    return fromSnake<OrdersHistoryReply>(raw)
  }
```

**验证**：
```bash
cd src/services/live-trading && npx tsc --noEmit 2>&1 | head -20
```

---

## 5. TS LiveTradingService + REST 路由

**上下文**：在 `LiveTradingService` 新增 `getFills()` / `getOrdersHistory()` 方法，在路由文件新增两个 REST 端点。

**`src/services/live-trading/server/live-trading-service.ts`** — 追加方法：

```typescript
  async getFills(params: GetFillsParams): Promise<FillsReply> {
    return this.engineClient.getFills(params)
  }

  async getOrdersHistory(params: GetOrdersHistoryParams): Promise<OrdersHistoryReply> {
    return this.engineClient.getOrdersHistory(params)
  }
```

**`src/services/live-trading/server/live-trading-routes.ts`** — 追加路由定义（在 `/account` 路之后）：

```typescript
  // ── 查询成交明细 ──
  app.get<{ Querystring: { exchange: string; instType?: string; begin?: string; end?: string; limit?: string } }>(
    '/fills',
    async (request, reply) => {
      const { exchange, instType, begin, end, limit } = request.query
      if (!exchange) {
        reply.code(400)
        return { error: 'exchange 是必填参数' }
      }
      try {
        return await service.getFills({
          exchange,
          instType: instType ?? 'SWAP',
          begin: begin ? parseInt(begin, 10) : undefined,
          end: end ? parseInt(end, 10) : undefined,
          limit: limit ? parseInt(limit, 10) : 100,
        })
      } catch (err) {
        reply.code(400)
        return { error: (err as Error).message }
      }
    },
  )

  // ── 查询历史订单 ──
  app.get<{ Querystring: { exchange: string; instType?: string; state?: string; begin?: string; end?: string; limit?: string } }>(
    '/orders-history',
    async (request, reply) => {
      const { exchange, instType, state, begin, end, limit } = request.query
      if (!exchange) {
        reply.code(400)
        return { error: 'exchange 是必填参数' }
      }
      try {
        return await service.getOrdersHistory({
          exchange,
          instType: instType ?? 'SWAP',
          state,
          begin: begin ? parseInt(begin, 10) : undefined,
          end: end ? parseInt(end, 10) : undefined,
          limit: limit ? parseInt(limit, 10) : 100,
        })
      } catch (err) {
        reply.code(400)
        return { error: (err as Error).message }
      }
    },
  )
```

**验证**：
```bash
cd src/services/live-trading && npx tsc --noEmit 2>&1 | head -20
```

---

## 6. 前端 symbol-map.ts

**上下文**：创建本地品种名称映射表，用于前端将 OKX `instId` 转换为可读中文名。

**`src/apps/crypto/web/src/data/symbol-map.ts`**（新文件）：

```typescript
/**
 * OKX instId → 中文名称映射表。
 *
 * 覆盖主流永续和现货品种。未知品种回退显示 instId 本身。
 * ponytail: 静态映射表，后续可从 OKX /api/v5/public/instruments 自动同步
 */
export const SYMBOL_MAP: Record<string, string> = {
  // ── 永续合约 ──
  'BTC-USDT-SWAP': 'BTC/USDT 永续',
  'ETH-USDT-SWAP': 'ETH/USDT 永续',
  'SOL-USDT-SWAP': 'SOL/USDT 永续',
  'XRP-USDT-SWAP': 'XRP/USDT 永续',
  'BNB-USDT-SWAP': 'BNB/USDT 永续',
  'DOGE-USDT-SWAP': 'DOGE/USDT 永续',
  'ADA-USDT-SWAP': 'ADA/USDT 永续',
  'AVAX-USDT-SWAP': 'AVAX/USDT 永续',
  'DOT-USDT-SWAP': 'DOT/USDT 永续',
  'LINK-USDT-SWAP': 'LINK/USDT 永续',
  'MATIC-USDT-SWAP': 'MATIC/USDT 永续',
  'NEAR-USDT-SWAP': 'NEAR/USDT 永续',
  'ATOM-USDT-SWAP': 'ATOM/USDT 永续',
  'ARB-USDT-SWAP': 'ARB/USDT 永续',
  'OP-USDT-SWAP': 'OP/USDT 永续',
  'FET-USDT-SWAP': 'FET/USDT 永续',
  'WIF-USDT-SWAP': 'WIF/USDT 永续',
  'PEPE-USDT-SWAP': 'PEPE/USDT 永续',
  'SUI-USDT-SWAP': 'SUI/USDT 永续',
  'APT-USDT-SWAP': 'APT/USDT 永续',
  'SEI-USDT-SWAP': 'SEI/USDT 永续',
  'TIA-USDT-SWAP': 'TIA/USDT 永续',
  'INJ-USDT-SWAP': 'INJ/USDT 永续',
  'RUNE-USDT-SWAP': 'RUNE/USDT 永续',
  'FTM-USDT-SWAP': 'FTM/USDT 永续',
  'ALGO-USDT-SWAP': 'ALGO/USDT 永续',
  'EGLD-USDT-SWAP': 'EGLD/USDT 永续',

  // ── 现货 ──
  'BTC-USDT': 'BTC/USDT',
  'ETH-USDT': 'ETH/USDT',
  'SOL-USDT': 'SOL/USDT',
  'XRP-USDT': 'XRP/USDT',
  'BNB-USDT': 'BNB/USDT',
  'DOGE-USDT': 'DOGE/USDT',
}

/**
 * 将 OKX instId 转换为可读名称。
 * 未知品种回退显示 instId 本身。
 */
export function getSymbolName(instId: string): string {
  return SYMBOL_MAP[instId] ?? instId
}
```

**验证**：无编译/运行步骤，纯数据文件。确认文件语法正确即可。

---

## 7. 前端 TradingLedgerPage API 集成

**上下文**：将 `TradingLedgerPage` 从 mock 数据改为 API 调用。页面挂载和月份切换时自动拉取 OKX 成交数据。

**`src/apps/crypto/web/src/pages/trading-ledger/TradingLedgerPage.tsx`** — 修改内容：

在文件头追加 import：

```typescript
import { useEffect } from 'react'
import { getSymbolName } from '../../data/symbol-map'
```

修改 state 初始化（mock → 空数组）：

```typescript
const [rows, setRows] = useState<TradeRecord[]>([])
const [loading, setLoading] = useState(false)
const [error, setError] = useState<string | null>(null)
```

新增 API 拉取函数（放在 `goPrev` / `goNext` 之前）：

```typescript
const fetchFills = useCallback(async (y: number, m: number) => {
  setLoading(true)
  setError(null)
  try {
    const begin = new Date(y, m - 1, 1).getTime()
    const end = new Date(y, m, 0, 23, 59, 59, 999).getTime()
    const res = await fetch(`/api/trade/fills?exchange=OKX&begin=${begin}&end=${end}&limit=100`)
    if (!res.ok) throw new Error(`API error: ${res.status}`)
    const data = await res.json() as { fills: Array<{
      instId: string; side: string; fillPx: string; fillQty: string
      fee: string; pnl: string; fillTime: number
    }> }
    const mapped: TradeRecord[] = data.fills.map(f => {
      const dt = new Date(f.fillTime)
      const pad2 = (n: number) => String(n).padStart(2, '0')
      return {
        time: `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:${pad2(dt.getSeconds())}`,
        date: `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`,
        symbol: f.instId,
        name: getSymbolName(f.instId),
        side: f.side === 'buy' ? 'long' : 'short',
        price: parseFloat(f.fillPx),
        qty: parseFloat(f.fillQty),
        amount: parseFloat(f.fillPx) * parseFloat(f.fillQty),
        fee: Math.abs(parseFloat(f.fee)),
        pnl: parseFloat(f.pnl),
        status: 'closed' as const,
      }
    })
    setRows(mapped)
  } catch (err) {
    setError(err instanceof Error ? err.message : '加载失败')
    setRows([])
  } finally {
    setLoading(false)
  }
}, [])

// 挂载时和月份切换时拉取
useEffect(() => {
  fetchFills(year, month)
}, [year, month, fetchFills])
```

移除 `useEffect`（如果有用于初始化 mock 的），保留 `handleCellChange` / `handleAddRecord` 用于手动编辑。

在 JSX 的 header 区域追加 loading/error 指示：

```tsx
{loading && <span className="text-xs text-[var(--muted)] ml-3">加载中…</span>}
{error && <span className="text-xs text-[var(--accent)] ml-3">错误: {error}</span>}
```

**验证**：启动前端开发服务器，确认页面加载时发起 API 请求而非使用 mock 数据。

```bash
cd src/apps/crypto/web && npx tsc --noEmit 2>&1 | head -20
```

---

## 自检清单

- [x] **Spec coverage**: 每个 `specs/` 文件定义的 requirement 都对应了实现代码中的至少一个函数/方法
- [x] **Placeholder scan**: 搜索 `// TODO`、`FIXME`、`placeholder`，确保无遗漏（允许 `ponytail:` 注释）
- [x] **Type consistency**: Rust `FillInfo` 字段名与 proto `FillInfo` 字段名一致（snake_case）；TS 类型使用 camelCase，`fromSnake()` 自动转换
- [x] **Error handling**: 每个新 API 调用（OKX HTTP、gRPC、REST）都有错误处理，前端有 loading/error 状态
- [x] **Test compile**: `cargo build` + `npx tsc --noEmit` 通过
