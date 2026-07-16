## ADDED Requirements

### Requirement: ArchiveService 同步 orders 到 trade_orders
`ArchiveService.syncOrders(client)` SHALL 经传入的 `TradingEngineArchiveClient` 拉取历史订单（`getOrdersHistory` 默认全量，由方法内封装时间窗口），将每条 `OrderHistoryInfo` 解析 `instId → instruments.id` 后映射为 `trade_orders` 行并写入 PG。

#### Scenario: 正常同步写入
- **WHEN** `client.getOrdersHistory()` 返回 N 条订单且对应 `instruments` 已存在
- **THEN** `trade_orders` 新增 N 行，`instrument_id` 指向正确 `instruments.id`，`order_id` 与 OKX 一致

#### Scenario: instruments 不存在时自动 upsert
- **WHEN** 某 `instId` 在 `instruments` 中无记录
- **THEN** `resolveInstrumentId` 先 upsert 一条最小 `instruments` 行，再取 `id` 写入 `trade_orders`，FK 不悬空

#### Scenario: 时间窗口由方法内封装
- **WHEN** 调用方未传入 `begin`
- **THEN** `syncOrders` 默认以 `now - ORDERS_LOOKBACK_MS` 作为 `getOrdersHistory` 的 `begin` 参数（orders 为低频全量同步，默认窗口宽于 fills）

### Requirement: orders 写入幂等更新
`trade_orders` 写入 SHALL 使用 `ON CONFLICT (instrument_id, order_id) DO UPDATE`，同一 `(instrument_id, order_id)` 重复同步时 **更新** 可变字段（状态、成交数量、成交均价、费用、更新时间等），而非忽略。

#### Scenario: 重复同步同一条订单更新状态
- **WHEN** 同一 `order_id` 的 `OrderHistoryInfo` 被同步两次且状态已从 `live` 变为 `filled`
- **THEN** `trade_orders` 仅保留 1 行，`state` 被更新为最新值，不新增重复行

#### Scenario: 不同标的的同名 order_id 不冲突
- **WHEN** 两个不同 `instId` 的订单恰好 `order_id` 相同
- **THEN** 两行均写入（UNIQUE 含 `instrument_id` 维度），互不冲突

### Requirement: orders 字段映射完整
映射 SHALL 覆盖 `trade_orders` 全部业务列：`order_id`、`side`、`pos_side`、`order_type`、`sz`、`px`、`fill_sz`、`avg_px`、`state`、`category`、`c_time`、`u_time`、`pnl`、`fill_fee`、`fill_fee_ccy`、`lever`，并将原始 `OrderHistoryInfo` 存入 `raw_json`。`lever` 为字符串，写入 `INTEGER` 列前须 `parseInt` 并兜底（非数字 → `NULL`）。

#### Scenario: c_time / u_time 转 TIMESTAMPTZ
- **WHEN** `OrderHistoryInfo.cTime` / `uTime` 为 Unix 毫秒
- **THEN** 写入 `c_time` / `u_time` 为对应 `TIMESTAMPTZ`

#### Scenario: lever 字符串转 INTEGER
- **WHEN** `OrderHistoryInfo.lever` 为 `'10'`
- **THEN** 写入 `lever` 为 `10`；当 `lever` 为空或非数字时写入 `NULL`

#### Scenario: Decimal 字段以字符串透传
- **WHEN** `sz/fillSz/avgPx/px/pnl/fillFee` 为 decimal 字符串
- **THEN** 直接写入对应 `DECIMAL` 列，精度不丢失
