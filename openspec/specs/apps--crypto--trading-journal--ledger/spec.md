

## Purpose

交易台账的数据源与成交明细字段规范。

## Requirements

### Requirement: 交易台账数据源
交易台账页 SHALL 从本地 PG 归档（`GET /api/archive/fills`）读取当月成交明细，而非实时调用 `EngineClient` 的 OKX API。

#### Scenario: 正常加载
- **WHEN** 用户打开交易台账页
- **THEN** 页面请求 `/api/archive/fills` 并渲染返回的最近成交记录

#### Scenario: 冷启动降级
- **WHEN** 归档接口返回空数据且同步尚未完成
- **THEN** 页面回退到 `EngineClient` 实时 API 获取成交，并在界面展示「同步中」状态提示

### Requirement: 成交明细字段
页面 SHALL 展示成交时间、品种、方向、成交价、数量、成交额、手续费、盈亏。

#### Scenario: 字段渲染
- **WHEN** 渲染一条成交记录
- **THEN** 显示 time/date/symbol/name/side/price/qty/amount/fee/pnl/status 字段
