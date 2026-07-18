## MODIFIED Requirements

### Requirement: fills 字段映射完整
映射 SHALL 覆盖 `trade_fills` 全部业务列：`order_id`、`side`、`pos_side`、`fill_px`、`fill_qty`、`fill_time`（TIMESTAMPTZ）、`fee`、`fee_ccy`、`pnl`，并将原始 `FillInfo` 存入 `raw_json`。`fill_time` 为 Unix 毫秒，**SHALL 经防御性解析**（与 `syncOrders` 的 `toSafeTimestamp` 一致）：`Number()` 转换失败时（含缺失/空串/非数字）该字段写入 `NULL`，不得使批量同步中断。

#### Scenario: fillTime 转 TIMESTAMPTZ
- **WHEN** `FillInfo.fillTime` 为合法 Unix 毫秒
- **THEN** 写入 `fill_time` 为该毫秒对应的 `TIMESTAMPTZ`

#### Scenario: fillTime 缺失或非法时不中断同步
- **WHEN** `FillInfo.fillTime` 为 `undefined`、空串或非数字字符串
- **THEN** 对应 `fill_time` 写入 `NULL`，其余字段正常入库，批量 INSERT 不抛错
