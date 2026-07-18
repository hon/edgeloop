## Purpose

将交易引擎的 OKX 成交明细（`/trade/fills`）同步归档到本地 PostgreSQL `trade_fills` 表，作为 RoundTrip 复盘明细来源（经 `round_trips.fill_detail_ids` 关联），不参与 RoundTrip 聚合。
## Requirements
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

### Requirement: fills 写入幂等
`trade_fills` 写入 SHALL 使用 `ON CONFLICT (instrument_id, trade_id) DO NOTHING`，同一 `(instrument_id, trade_id)` 重复同步不新增行、不报错。

#### Scenario: 重复同步同一条成交
- **WHEN** 同一 `trade_id` 对应的 `FillInfo` 被同步两次
- **THEN** `trade_fills` 仅保留 1 行，第二次写入被冲突忽略

#### Scenario: 不同标的的同名 trade_id 不冲突
- **WHEN** 两个不同 `instId` 的成交恰好 `trade_id` 相同
- **THEN** 两行均写入（UNIQUE 含 `instrument_id` 维度），互不冲突

### Requirement: fills 字段映射完整
映射 SHALL 覆盖 `trade_fills` 全部业务列：`order_id`、`side`、`pos_side`、`fill_px`、`fill_qty`、`fill_time`（TIMESTAMPTZ）、`fee`、`fee_ccy`、`pnl`，并将原始 `FillInfo` 存入 `raw_json`。`fill_time` 为 Unix 毫秒，**SHALL 经防御性解析**（与 `syncOrders` 的 `toSafeTimestamp` 一致）：`Number()` 转换失败时（含缺失/空串/非数字）该字段写入 `NULL`，不得使批量同步中断。

#### Scenario: fillTime 转 TIMESTAMPTZ
- **WHEN** `FillInfo.fillTime` 为合法 Unix 毫秒
- **THEN** 写入 `fill_time` 为该毫秒对应的 `TIMESTAMPTZ`

#### Scenario: fillTime 缺失或非法时不中断同步
- **WHEN** `FillInfo.fillTime` 为 `undefined`、空串或非数字字符串
- **THEN** 对应 `fill_time` 写入 `NULL`，其余字段正常入库，批量 INSERT 不抛错

#### Scenario: Decimal 字段以字符串透传
- **WHEN** `fillPx/fillQty/fee/pnl` 为 decimal 字符串
- **THEN** 直接写入对应 `DECIMAL` 列，精度不丢失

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

