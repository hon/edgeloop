## Context

当前 `TradingLedgerPage` 使用硬编码的 `mockTradeData`，与 OKX 实盘交易完全脱节。用户在 OKX 手动交易后，台账页面无法反映真实成交数据。

已有基础设施：
- **Rust `OkxBroker`** 已完成 HMAC-SHA256 签名、7 个 REST API 方法（create_order / cancel_order / get_order / get_orders / get_positions / get_account / connect）
- **gRPC 通信层**（`proto/` → `TradingEngineService` → TS `TradingEngineClient`）已打通 5 个 RPC
- **前端 `TradingLedgerPage`** 使用 `TableView` 组件 + mock 数据占位

缺失环节：OKX 成交明细（filled trades）和历史订单的获取 → 台账页面的数据流。

## Goals / Non-Goals

**Goals:**
- 用户打开 `/trading-journal/ledger` 时，自动从 OKX 拉取真实成交记录，替代当前 mock 数据
- 支持按月份切换查看历史成交
- 成交记录包含：品种、方向、价格、数量、金额、手续费、盈亏、开平仓时间
- 不写死的 `instId`（如 `BTC-USDT-SWAP`）显示为可读中文名（如 `BTC/USDT 永续`）

**Non-Goals:**
- 不做实时成交推送（WebSocket）；数据在页面加载时按需拉取即可
- 不做多交易所聚合（只 OKX，PaperBroker 无历史成交）
- 不做自动刷新轮询；用户手动刷新或切换月份时重新拉取
- 不改动 `BrokerGateway` trait 定义——fills/orders-history 是 OKX 专有能力

## Decisions

### 1. OKX 专有方法 vs BrokerGateway trait 扩展

**结论：不作为 BrokerGateway trait 方法，而是 OkxBroker 的 inherent 方法。**

| 方案 | 分析 |
|------|------|
| 加到 trait，PaperBroker 返回空 | ❌ 污染接口，PaperBroker 从未涉及历史成交 |
| + `fn as_any(&self) -> &dyn Any` 到 trait | ✅ OK，已有 `Any` 模式。gRPC handler 尝试 downcast 到 `OkxBroker`，失败则返回 "not supported" |

**做法**：在 `BrokerGateway` trait 上加一个默认实现的 `fn as_any(&self) -> &dyn std::any::Any`，OkxBroker 覆写返回 `self`。gRPC handler 获取 broker 后尝试 downcast，失败则报错。

### 2. OKX API 选型

| 接口 | 路由 | 用途 | 选型理由 |
|------|------|------|----------|
| **成交明细** | `GET /api/v5/trade/fills?instType=SWAP&begin=&end=` | 返回已成交的每一笔 fill（含 fee、pnl、fillPx） | 手续费和盈亏直接来自 OKX，台账核心数据源 |
| **历史订单** | `GET /api/v5/trade/orders-history?instType=SWAP&state=filled` | 返回历史订单（含已平仓） | 用于补充 fills 不支持的数据（如 order 级别的状态流转） |

**优先实现 `get_fills()`**，因为台账的每一行对应一次 fill。`get_orders_history()` 作为辅助，用于获取开仓时间与订单级别的聚合信息。

### 3. 数据流架构

```
[OKX API]
    ↓ GET /api/v5/trade/fills (Rust → reqwest)
[TradingEngineService::get_fills]  ← 新增 RPC handler
    ↓
[gRPC proto: GetFills / FillsReply]
    ↓
[TS TradingEngineClient::getFills]  ← 新增 gRPC 调用
    ↓
[TS LiveTradingService.getFills]
    ↓
[REST: GET /api/trade/fills?exchange=OKX&begin=&end=]
    ↓
[前端 fetch → setRows]  ← 替换 mockTradeData
```

### 4. 时间范围筛选

OKX `GET /api/v5/trade/fills` 支持 `begin` 和 `end` 参数（Unix 毫秒时间戳）。前端按月切换时，传递该月的时间范围到后端。后端透传到 OKX。

### 5. instId → 中文名映射

OKX 返回 `instId`（如 `BTC-USDT-SWAP`），台账显示需要可读名称。做法：

- 前端维护一个轻量 `symbol-map.ts`，内置常见 OKX 品种的映射
- 方案 A（已选）：本地映射表，无网络开销
- 方案 B（否决）：通过 OKX `/api/v5/public/instruments` 实时查询，增加延迟和失败点

数据集（约 30-50 条现货/永续主流品种就够了，后续可扩展）：

```ts
export const SYMBOL_MAP: Record<string, string> = {
  'BTC-USDT-SWAP': 'BTC/USDT 永续',
  'ETH-USDT-SWAP': 'ETH/USDT 永续',
  // ...
}
```

### 6. 前端替换策略

当前 `TradingLedgerPage` 用 `useState(mockTradeData)` 存数据。将改为：

```ts
const [rows, setRows] = useState<TradeRecord[]>([])
const [loading, setLoading] = useState(false)

useEffect(() => {
  fetchFills(year, month).then(setRows)
}, [year, month])
```

`mockTradeData` 保留但仅在 API 不可用时作为 fallback（或删掉，产品阶段不再需要）。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|----------|
| OKX API 限频（fills 接口可能有频率限制） | Rust 侧已有 15s HTTP client timeout；可在 `get_fills()` 内加简单重试（最多 1 次） |
| 手动交易量大时 fills 返回分页 | OKX `GET /api/v5/trade/fills` 支持分页（`after` 参数），初期先取前 100 条，覆盖绝大部分需求 |
| 用户在 OKX 有多个子账户 | 当前只支持配置中的主账户 API Key 对应的成交记录 |
| 网络延迟导致页面加载慢 | 前端新增 `loading` 状态和骨架屏 |
