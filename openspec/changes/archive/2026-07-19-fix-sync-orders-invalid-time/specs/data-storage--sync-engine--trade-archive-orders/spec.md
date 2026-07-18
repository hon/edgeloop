## MODIFIED Requirements

### Requirement: orders 字段映射完整
映射 SHALL 覆盖 `trade_orders` 全部业务列：`order_id`、`side`、`pos_side`、`order_type`、`sz`、`px`、`fill_sz`、`avg_px`、`state`、`category`、`c_time`、`u_time`、`pnl`、`fill_fee`、`fill_fee_ccy`、`lever`，并将原始 `OrderHistoryInfo` 存入 `raw_json`。`lever` 为字符串，写入 `INTEGER` 列前须 `parseInt` 并兜底（非数字 → `NULL`）。`c_time`/`u_time` 为 Unix 毫秒，**SHALL 经防御性解析**：`Number()` 转换失败时（含缺失/空串/非数字）该字段写入 `NULL`，不得使批量同步中断。

#### Scenario: c_time / u_time 转 TIMESTAMPTZ
- **WHEN** `OrderHistoryInfo.cTime` / `uTime` 为合法 Unix 毫秒
- **THEN** 写入 `c_time` / `u_time` 为对应 `TIMESTAMPTZ`

#### Scenario: c_time / u_time 缺失或非法时不中断同步
- **WHEN** `OrderHistoryInfo.cTime` 或 `uTime` 为 `undefined`、空串或非数字字符串
- **THEN** 对应 `c_time` / `u_time` 写入 `NULL`，其余字段正常入库，批量 INSERT 不抛错

#### Scenario: lever 字符串转 INTEGER
- **WHEN** `OrderHistoryInfo.lever` 为 `'10'`
- **THEN** 写入 `lever` 为 `10`；当 `lever` 为空或非数字时写入 `NULL`

#### Scenario: Decimal 字段以字符串透传
- **WHEN** `OrderHistoryInfo` 含 `sz`/`px`/`fillSz`/`avgPx`/`pnl`/`fillFee` 等数值字段
- **THEN** 以字符串原样写入对应列（PG 数值列自动转换）
