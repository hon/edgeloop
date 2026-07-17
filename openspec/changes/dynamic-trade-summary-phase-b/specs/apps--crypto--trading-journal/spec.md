## MODIFIED Requirements

### Requirement: 交易日志数据源真实化
系统 MUST 将交易日志三页（journal 看板 / ledger 台账 / history 历史）的数据从 `TradeRecord` mock 切换为真实已结算 RoundTrip。

#### Scenario: 加载真实 round-trips
- **WHEN** 三页任意一页挂载并请求交易数据
- **THEN** 调用 `GET /api/summary/round-trips` 获取真实 closed RoundTrip，不再使用 `data/trades.ts` mock

#### Scenario: 空数据友好态
- **WHEN** `GET /api/summary/round-trips` 返回空或失败
- **THEN** 页面显示空态提示（"暂无已结算交易"），不回退 mock、不报错崩溃

#### Scenario: 字段映射兼容
- **WHEN** round-trips 字段（symbol/exchange/side/net_pnl/entry_time/exit_time）映射到页面展示
- **THEN** 通过 adapter 层映射，保留 `TradeRecord` 类型定义但减少其使用面，页面 UI 结构不变
