## MODIFIED Requirements

### Requirement: ArchiveService 同步 fills 到 trade_fills
`ArchiveService.syncFills(client)` SHALL 经传入的 `TradingEngineArchiveClient` 拉取最近成交（`begin = now - FILLS_LOOKBACK_MS`），将每条 `FillInfo` 解析 `instId → instruments.id` 后映射为 `trade_fills` 行并写入 PG。`FILLS_LOOKBACK_MS` 默认 **2 天**，并 SHALL 以代码注释明确标注：OKX `/trade/fills` 接口硬限 2~3 天留存、忽略 `begin` 参数，故该常量对拉取行为无效，仅作语义标注（对齐 README "拉最近 2 天"），不得误以为可调大窗口。

#### Scenario: 正常同步写入
- **WHEN** `client.getFills()` 返回 N 条成交且对应 `instruments` 已存在
- **THEN** `trade_fills` 新增 N 行，`instrument_id` 指向正确 `instruments.id`，`trade_id` 与 OKX 一致

#### Scenario: instruments 不存在时自动 upsert
- **WHEN** 某 `instId` 在 `instruments` 中无记录
- **THEN** `resolveInstrumentId` 先 upsert 一条最小 `instruments` 行，再取 `id` 写入 `trade_fills`，FK 不悬空

#### Scenario: 时间窗口由方法内封装且标注无效
- **WHEN** 调用方未传入 `begin`
- **THEN** `syncFills` 默认以 `now - 2天` 作为 `getFills` 的 `begin` 参数，且常量定义处注释说明该窗口对 OKX `/fills` 无效

## ADDED Requirements

### Requirement: fills 仅作复盘细节、不参与 RoundTrip 聚合
`trade_fills` 数据 SHALL 仅作为 RoundTrip 的复盘明细来源（经 `round_trips.fill_detail_ids` 关联），**不得**作为 `RoundTripSettler` 的聚合主数据源。聚合主数据源为 `trade_orders`（见 `services--trading` 规范）。

#### Scenario: trade_fills 不被 settler 读取聚合
- **WHEN** `RoundTripSettler` 运行聚合
- **THEN** 其主查询读取 `trade_orders`，不读取 `trade_fills` 计算净持仓

#### Scenario: trade_fills 经 fill_detail_ids 关联
- **WHEN** 某 RoundTrip 聚合完成且时间区间内有对应 `trade_fills` 记录
- **THEN** 该 RoundTrip 的 `fill_detail_ids` 填入匹配的 `trade_fills.trade_id` 列表（历史超窗口的 RoundTrip 为 `{}`）

### Requirement: syncFills 遍历全 instType
`syncFills` SHALL 对 OKX 全部交易品类 `['SWAP','SPOT','FUTURES','MARGIN','OPTION']` 分别调用 `getFills` 并合并写入，不得仅查默认 `SWAP`，避免非 Swap 成交静默丢失。

#### Scenario: 多品类成交均入库
- **WHEN** 账户存在 SWAP 与 SPOT 成交
- **THEN** 两者均写入 `trade_fills`，无品类被遗漏
