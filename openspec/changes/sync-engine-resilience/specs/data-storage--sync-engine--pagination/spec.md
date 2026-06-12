# 同步引擎分页规范（Delta）

## ADDED Requirements

### Requirement: syncSymbol 每页完成后立即保存检查点

`syncSymbol()` SHALL 在每页 K 线数据写入 DB 后立即调用 `state.updateSession()` 和 `state.save()` 持久化进度。中断后重跑时通过 `getLastTimestamp` 自动跳过已完成的数据。

#### Scenario: 分页过程中断后从断点恢复
- **WHEN** 第 1 页（300 行，最新时间戳 1781020800000）成功写入并 save
- **AND** 第 2 页 fetch 前进程被 `Ctrl+C` 中断
- **AND** 重新启动同步
- **THEN** `getLastTimestamp` 返回 1781020800000
- **AND** 第 2 页从 `from = 1781020800001` 继续，不重复拉取第 1 页数据

#### Scenario: 单页同步完成后状态已持久化
- **WHEN** `syncSymbol` 仅拉到 1 页（200 行）即返回空
- **THEN** `state.save()` 在循环内被调用 1 次
- **AND** session 的 `lastTimestamp` 为该页最新时间戳

#### Scenario: 全量回填时重置后分页保存
- **WHEN** `syncSymbol(..., full=true)`
- **AND** 分 3 页拉取数据
- **THEN** 先调用 `state.resetSession`
- **AND** 每页写入后调用 `state.save()`
- **AND** 最终 session 的 latestTs 为第 1 页的最新时间戳（分页从新到旧）

### Requirement: ExchangeConfig 扩展 request 配置段

`ExchangeConfig` 接口 SHALL 新增可选 `request` 字段，包含 `maxRetries`、`baseDelayMs`、`maxDelayMs`、`rateLimitPerMin` 子字段。`backfill` 配置段 SHALL 新增可选 `countPerBatch` 和 `adjust` 子字段。

#### Scenario: 解析包含 request 字段的配置
- **WHEN** 配置 JSON 中 `TICKFLOW.request.maxRetries = 5`
- **THEN** `loadConfig` 成功解析，`ExchangeConfig.request?.maxRetries` 等于 `5`

#### Scenario: 无 request 字段的配置保持兼容
- **WHEN** 配置 JSON 中某个交易所无 `request` 字段
- **THEN** `loadConfig` 成功解析，`ExchangeConfig.request` 为 `undefined`

#### Scenario: backfill.countPerBatch 可选
- **WHEN** 配置 JSON 中 `backfill.countPerBatch = 10000`
- **THEN** `ExchangeConfig.backfill.countPerBatch` 等于 `10000`

## MODIFIED Requirements

### Requirement: Session 状态跨多页汇总

`syncSymbol()` 完成全部分页后 SHALL 使用所有页中**最新**蜡烛时间戳和**累计**行数更新 session 状态。**每页完成后额外立即调用 `state.save()` 落盘**（检查点增强）。

#### Scenario: 跨页汇总后状态正确
- **WHEN** 3 页分别返回 300、300、200 行，最新蜡烛时间戳为 1781020800000
- **THEN** 循环内每页 `updateSession` 后调用 `state.save()`
- **AND** 循环结束后 `state.updateSession` 被调用一次，参数为 `(exchange, symbol, interval, 1781020800000, 800)`
- **AND** 循环结束后最终 `state.save()` 落盘（统一保存模式时由 `syncExchange` 调用）
