## MODIFIED Requirements

### Requirement: RoundTripSettler 以 trade_orders 为主数据源
`RoundTripSettler` SHALL 以 `trade_orders` 表为主数据源聚合 RoundTrip（替代原 `trade_fills`）。聚合规则：按 `(instrument_id, pos_side)` 分组，净持仓（`fill_sz`：buy 加、sell 减）归零且出现过开仓（buy）时，结算一条 `closed` RoundTrip。仅 `fill_sz > 0` 的订单参与配对。

#### Scenario: 全月 RoundTrip 可见
- **WHEN** `trade_orders` 含某标的全月开平订单且净持仓归零
- **THEN** 该标的结算出对应 RoundTrip，不受 OKX `/trade/fills` 2~3 天窗口限制

#### Scenario: 未成交订单不配对
- **WHEN** 某订单 `fill_sz = 0`
- **THEN** 该订单不参与净持仓计算与配对

#### Scenario: exit_time 稳定
- **WHEN** 某组合净归零
- **THEN** `exit_time` 取该组内最后一笔平仓（side=sell）订单的 `u_time`，不随部分成交抖动；幂等去重键 `(instrument_id, side, exit_time)` 稳定

### Requirement: round_trips 含 fill_detail_ids 复盘细节
`round_trips` 表 SHALL 含 `fill_detail_ids TEXT[] NOT NULL DEFAULT '{}'`，存放该 RoundTrip 关联的 `trade_fills.trade_id` 列表。settler 聚合时按 `(instrument_id, pos_side)` 过滤 `trade_fills` 落在 `[entry_time, exit_time]` 闭区间内的 `trade_id` 收集填入。历史超 OKX fills 窗口的 RoundTrip 该列为 `{}`。

#### Scenario: 近期 RoundTrip 关联 fill 细节
- **WHEN** 某 RoundTrip 时间区间内有对应 `trade_fills` 记录
- **THEN** `fill_detail_ids` 填入匹配的 `trade_id` 数组

#### Scenario: 历史 RoundTrip 无细节
- **WHEN** 某 RoundTrip 超出 OKX `/trade/fills` 窗口（无对应 `trade_fills`）
- **THEN** `fill_detail_ids` 为 `{}`，不影响聚合结果

### Requirement: round_trips 建表含 fill_detail_ids
`round_trips` 由 trading 服务 bootstrap 运行时建表，SHALL 在建表逻辑中通过 `ALTER TABLE round_trips ADD COLUMN IF NOT EXISTS fill_detail_ids TEXT[] NOT NULL DEFAULT '{}'` 确保该列存在（与现有 `pretrade_checks` 的 ALTER 模式一致；该表不在 `migrations/` 目录，不新建迁移文件）。

#### Scenario: 服务启动后列存在
- **WHEN** trading 服务启动并执行 bootstrap 建表
- **THEN** `round_trips.fill_detail_ids` 列存在，默认 `{}`
