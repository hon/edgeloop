## MODIFIED Requirements

### Requirement: 历史总结查看 UI
系统 SHALL 提供历史总结列表与详情查看，详情 MUST 按写作时的模板快照展示（防漂移）。

#### Scenario: 列表展示 RoundTrip symbol
- **WHEN** 列表渲染某行总结，且 `round_trip_id` 能关联到已结算 RoundTrip
- **THEN** 该列标题为「标的」，单元格以双行展示：上行「标的名」（`instrument_name`）、下行等宽小字「标的id」（`symbol`，如 `VIRTUAL-USDT`），格式对齐 `trading-journal/ledger` 页的 `target-asset` 列
- **AND** 若关联失败（如请求降级），标的名与标的id均显示「—」，不影响其余列渲染
