# apps--crypto--trading-journal-ledger Specification

## Purpose
TBD - created by archiving change okx-fills-history. Update Purpose after archive.
## Requirements
### Requirement: 页面挂载时拉取成交明细

`TradingLedgerPage` SHALL 在组件挂载和月份切换时，从 `GET /api/trade/fills` 拉取当前月份对应的成交明细。

拉取时机：
- 组件首次挂载 → 拉取当前月份数据
- 用户切换月份（点击"上月"/"下月"或日历选择）→ 拉取新月份数据
- 计算 begin/end 时间范围：当前选中月份的第一天 00:00:00 UTC 到最后一天 23:59:59 UTC

#### Scenario: 页面加载时自动拉取数据
- **WHEN** 用户打开 `/trading-journal/ledger` 页面
- **THEN** 页面 SHALL 显示 loading 状态并自动拉取当月成交数据

#### Scenario: 切换月份时重新拉取
- **WHEN** 用户点击"上月"按钮
- **THEN** 页面 SHALL 拉取上月的成交数据并更新表格

### Requirement: API 数据映射到 TradeRecord

前端 SHALL 将 API 返回的 `FillInfo` 映射为 `TradeRecord` 类型用于表格展示：

| FillInfo 字段 | TradeRecord 字段 | 转换逻辑 |
|---------------|-----------------|----------|
| `instId` | `symbol` | 直接映射 |
| `instId` → `name` | `name` | 通过 `SYMBOL_MAP` 本地映射表转换为中文名 |
| `side` | `side` | "buy" → "long", "sell" → "short" |
| `fillPx` | `price` | 字符串转 number |
| `fillQty` | `qty` | 字符串转 number |
| `fillPx * fillQty` | `amount` | 计算值 |
| `fee` | `fee` | 字符串转 number |
| `pnl` | `pnl` | 字符串转 number；开仓时为 0 |
| `fillTime` | `date` + `time` | 解析 Unix ms → YYYY-MM-DD + HH:mm:ss |
| — | `status` | 所有来自 fills 的数据设为 "closed" |

#### Scenario: FillInfo 正确转换为 TradeRecord
- **WHEN** API 返回 `{instId:"BTC-USDT-SWAP", side:"buy", fillPx:"50000", fillQty:"0.1", fee:"-5", pnl:"0", fillTime:1710000000000}`
- **THEN** 前端转换为 `{symbol:"BTC-USDT-SWAP", name:"BTC/USDT 永续", side:"long", price:50000, qty:0.1, fee:5, pnl:0, status:"closed", date:"2026-03-09", time:"08:00:00"}`

### Requirement: 本地品种名称映射表

前端 SHALL 在 `src/apps/crypto/web/src/data/symbol-map.ts` 中维护一个 `SYMBOL_MAP: Record<string, string>`，用于将 OKX `instId` 映射为可读中文名。

映射表 SHALL 至少包含主流永续和现货品种。映射表 SHALL 是静态常量，无网络依赖。

#### Scenario: 已知品种显示中文名
- **WHEN** `SYMBOL_MAP["BTC-USDT-SWAP"]` 被访问
- **THEN** 返回 `"BTC/USDT 永续"`

#### Scenario: 未知品种回退显示 instId
- **WHEN** 映射表中不存在该 instId
- **THEN** `name` 字段直接使用 `symbol`（即 instId 本身）

### Requirement: API 不可用时的降级行为

当 API 调用失败时（网络错误、服务端错误），页面 SHALL 显示错误提示而非空白。
用户可点击"重试"按钮重新拉取数据。

#### Scenario: API 调用失败
- **WHEN** `GET /api/trade/fills` 返回 500 或网络超时
- **THEN** 页面 SHALL 显示错误消息和重试按钮

### Requirement: 移除 mock 数据依赖

页面初始化数据源 SHALL 逐步替换：首先保留 `mockTradeData` 作为 API 不可用时的 fallback，后续产品稳定后移除。

当前状态 `useState<TradeRecord[]>([])` SHALL 初始为空数组，API 成功后填充。

#### Scenario: 迁移后不再显示 mock 数据
- **WHEN** 用户在有 OKX 成交记录的情况下打开台账页面
- **THEN** 页面显示的是 OKX 真实数据，而非 mockTradeData

