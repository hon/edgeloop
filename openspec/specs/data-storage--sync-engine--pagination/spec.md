

## Purpose

syncSymbol 分页拉取全量历史数据与跨页会话状态汇总。

## Requirements

### Requirement: syncSymbol 支持分页拉取全量历史数据

`SyncManager.syncSymbol()` SHALL 支持自动分页循环：当 `fetchKlines` 返回的 K 线条数为正时，将当前页最早蜡烛的时间戳设为下一页的上界，继续请求更早的数据，直到 API 返回空。

#### Scenario: 全量回填时分页拉取所有历史数据

- **WHEN** `syncSymbol()` 的 `from=0`，`to=Date.now()`，且数据源有 1000 根历史 K 线（单页最多返回 300 根）
- **THEN** `fetchKlines` 被调用 4 次（300+300+300+100），所有 1000 根 K 线全部写入 DB

#### Scenario: 历史数据不足一页时不产生额外请求

- **WHEN** `syncSymbol()` 从 `from=0` 开始，但数据源只有 50 根历史 K 线（< 300）
- **THEN** `fetchKlines` 仅被调用 1 次，不必发起第二轮空请求

#### Scenario: 增量同步（from > 0）不触发分页循环

- **WHEN** `syncSymbol()` 的 `from = lastTimestamp + 1`，且只有 1 根新 K 线
- **THEN** `fetchKlines` 仅被调用 1 次

#### Scenario: 中间分页出错不影响已写入数据

- **WHEN** 第 1 页写入成功，第 2 页 `fetchKlines` 抛出异常
- **THEN** 第 1 页数据已写入 DB；`report.errors` 包含该错误记录

### Requirement: Session 状态跨多页汇总

`syncSymbol()` 完成全部分页后 SHALL 使用所有页中**最新**蜡烛时间戳和**累计**行数更新 session 状态。

#### Scenario: 跨页汇总后状态正确

- **WHEN** 3 页分别返回 300、300、200 行，最新蜡烛时间戳为 1781020800000
- **THEN** `state.updateSession` 被调用一次，参数为 `(exchange, symbol, interval, 1781020800000, 800)`

### Requirement: OKX 插件 limit 提升到 300

`OkxPlugin.fetchHistorical()` SHALL 在调用 `getCandles` 时传入 `limit: 300` 参数，将单次请求返回上限从默认 100 提升到最大 300。

#### Scenario: 请求携带 limit=300

- **WHEN** `fetchHistorical` 被调用
- **THEN** `getCandles` 收到的 `limit` 参数为 `300`，而非默认值 `100`

#### Scenario: limit=300 时单次返回 300 根

- **WHEN** 数据源在 `[from, to)` 区间内有 >= 300 根 K 线
- **THEN** 单次 `getCandles` 返回 300 根 K 线
