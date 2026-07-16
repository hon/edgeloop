## ADDED Requirements

### Requirement: ArchiveService 同步 fills 到 trade_fills
`ArchiveService.syncFills(client)` SHALL 经传入的 `TradingEngineArchiveClient` 拉取最近 2 天成交（`begin = now - 2天`），将每条 `FillInfo` 解析 `instId → instruments.id` 后映射为 `trade_fills` 行并写入 PG。

#### Scenario: 正常同步写入
- **WHEN** `client.getFills()` 返回 N 条成交且对应 `instruments` 已存在
- **THEN** `trade_fills` 新增 N 行，`instrument_id` 指向正确 `instruments.id`，`trade_id` 与 OKX 一致

#### Scenario: instruments 不存在时自动 upsert
- **WHEN** 某 `instId` 在 `instruments` 中无记录
- **THEN** `resolveInstrumentId` 先 upsert 一条最小 `instruments` 行，再取 `id` 写入 `trade_fills`，FK 不悬空

#### Scenario: 时间窗口由方法内封装
- **WHEN** 调用方未传入 `begin`
- **THEN** `syncFills` 默认以 `now - 2天` 作为 `getFills` 的 `begin` 参数

### Requirement: fills 写入幂等
`trade_fills` 写入 SHALL 使用 `ON CONFLICT (instrument_id, trade_id) DO NOTHING`，同一 `(instrument_id, trade_id)` 重复同步不新增行、不报错。

#### Scenario: 重复同步同一条成交
- **WHEN** 同一 `trade_id` 对应的 `FillInfo` 被同步两次
- **THEN** `trade_fills` 仅保留 1 行，第二次写入被冲突忽略

#### Scenario: 不同标的的同名 trade_id 不冲突
- **WHEN** 两个不同 `instId` 的成交恰好 `trade_id` 相同
- **THEN** 两行均写入（UNIQUE 含 `instrument_id` 维度），互不冲突

### Requirement: fills 字段映射完整
映射 SHALL 覆盖 `trade_fills` 全部业务列：`order_id`、`side`、`pos_side`、`fill_px`、`fill_qty`、`fill_time`（TIMESTAMPTZ）、`fee`、`fee_ccy`、`pnl`，并将原始 `FillInfo` 存入 `raw_json`。

#### Scenario: fillTime 转 TIMESTAMPTZ
- **WHEN** `FillInfo.fillTime` 为 Unix 毫秒
- **THEN** 写入 `fill_time` 为该毫秒对应的 `TIMESTAMPTZ`

#### Scenario: Decimal 字段以字符串透传
- **WHEN** `fillPx/fillQty/fee/pnl` 为 decimal 字符串
- **THEN** 直接写入对应 `DECIMAL` 列，精度不丢失
