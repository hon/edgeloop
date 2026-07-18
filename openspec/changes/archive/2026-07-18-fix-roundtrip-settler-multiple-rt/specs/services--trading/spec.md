# RoundTrip 聚合规则（修正）

## 当前行为（缺陷）

- 同一 `(instrument_id, pos_side)` 组只结算**一条** RoundTrip（整组净持仓归零才出）
- 未归零组被直接丢弃

## 修正后行为

### Requirement: 持仓归零边界切分

同一 `(instrument_id, pos_side)` 的订单按时间升序扫描，累计持仓游标从非 0 回到 0 的瞬间，结算为一个 closed RoundTrip。多个归零边界 → 多个 RoundTrip。

#### Scenario: 同一标的多次开平

- **Given** 订单序列 `buy1, sell1, buy1, sell1`（净持仓 0→1→0→1→0）
- **When** 结算运行
- **Then** 产出 **2 个** RoundTrip，exit_time 分别为两笔 sell 的 u_time

#### Scenario: 加仓后全平再开仓

- **Given** `buy1, buy1, sell2`（归零）, `buy1, sell1`（归零）
- **When** 结算运行
- **Then** 产出 **2 个** RoundTrip

#### Scenario: 仍持仓不结算

- **Given** `buy1, sell1`（归零 RT#1）, `buy2`（开仓未平）
- **When** 结算运行
- **Then** 仅产出 **1 个** RoundTrip，剩余未平持仓不结算

#### Scenario: 部分平仓不结算

- **Given** `buy2, sell1`（净持仓 0→2→1，未归零）
- **When** 结算运行
- **Then** 产出 **0 个** RoundTrip
