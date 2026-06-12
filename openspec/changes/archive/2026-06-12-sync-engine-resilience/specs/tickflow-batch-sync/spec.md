# TickFlow 批量 K 线同步

## ADDED Requirements

### Requirement: TickFlowClient 支持批量 K 线查询

`TickFlowClient` SHALL 提供 `getKlinesBatch(symbols, period, options?)` 方法，调用 TickFlow `/v1/klines/batch` 端点一次查询多个标的的紧凑格式 K 线数据。返回 `KlinesBatchResult`（`Record<string, CompactKlineData>`）类型。

#### Scenario: 批量查询多个标的
- **WHEN** 调用 `client.getKlinesBatch(['600519.SH', '000001.SZ'], '1d', { count: 100 })`
- **THEN** 发送 GET 请求到 `/v1/klines/batch`，参数 `symbols=600519.SH,000001.SZ&period=1d&count=100`
- **AND** 返回结果包含 key `'600519.SH'` 和 `'000001.SZ'` 各自对应的 `CompactKlineData`

#### Scenario: 批量查询携带可选参数
- **WHEN** 调用 `client.getKlinesBatch(['600519.SH'], '1d', { startTime: 1577836800000, endTime: 1609459200000, adjust: 'forward' })`
- **THEN** 请求参数包含 `start_time=1577836800000&end_time=1609459200000&adjust=forward`

#### Scenario: 批量查询受 withRetry 和 TokenBucket 保护
- **WHEN** `TickFlowClient` 已配置 `maxRetries=3` 和 `rateLimitPerMin=60`
- **AND** 调用 `getKlinesBatch(['600519.SH'], '1d')`
- **THEN** 请求先通过 `TokenBucket.consume()` 限速
- **AND** 如触发 429/5xx，由 `withRetry` 自动重试

### Requirement: SyncSource 接口新增可选批量方法

`SyncSource` 接口 SHALL 新增可选方法 `fetchKlinesBatch?(symbols, interval, options?)`。不支持批量查询的 source 不实现此方法。返回 `Record<string, RawKlineRow[]>` 映射。

#### Scenario: 实现 fetchKlinesBatch 的 source 被 feature detection 识别
- **WHEN** `TickFlowAdapter` 实现 `fetchKlinesBatch`
- **THEN** `typeof source.fetchKlinesBatch === 'function'` 返回 `true`

#### Scenario: 未实现 fetchKlinesBatch 的 source 被忽略
- **WHEN** `OkxAdapter` 未实现 `fetchKlinesBatch`
- **THEN** `'fetchKlinesBatch' in source` 返回 `false`

### Requirement: TickFlowAdapter 实现批量查询

`TickFlowAdapter` SHALL 实现 `fetchKlinesBatch(symbols, interval, options?)`，内部调用 `client.getKlinesBatch()`。symbols 参数为不含后缀的裸代码（如 `'600519'`），adapter 内部通过 `getAStockSuffix` 转换后传给 client。

#### Scenario: 批量查询返回正确映射
- **WHEN** 调用 `adapter.fetchKlinesBatch(['600519', '000001'], '1d', { count: 100 })`
- **THEN** client 收到参数 `symbols=['600519.SH', '000001.SZ']`
- **AND** 返回结果 key 为 `'600519'` 和 `'000001'`（去除后缀）

### Requirement: SyncManager 支持批量回填模式

`SyncManager` SHALL 提供 `syncExchangeBatch()` 方法，对实现 `fetchKlinesBatch` 的 source 按配置的 `batchSize` 分组批量查询。`run()` 方法在 `full=true` 且 `exCfg.backfill.batchSize > 0` 时自动选择批量模式。

#### Scenario: 全量回填走批量模式
- **WHEN** `run(undefined, undefined, undefined, true)` 且 TICKFLOW 配置 `backfill.batchSize=50`
- **THEN** 调用 `syncExchangeBatch` 而非 `syncExchange`
- **AND** 每批最多 50 个标的

#### Scenario: 全量回填时重置所有 session 状态
- **WHEN** `syncExchangeBatch(..., full=true)` 被调用
- **THEN** 所有标的-周期组合的 session 被 `resetSession` 重置
- **AND** 重置后 `getLastTimestamp` 返回 0

#### Scenario: 批量模式中 source 不支持 batch 时降级
- **WHEN** `run(full=true)` 且 source 未实现 `fetchKlinesBatch`
- **THEN** 降级到 `syncExchange`（per-symbol 模式）
- **AND** 不抛错误

#### Scenario: 批量模式下单组 API 调用失败不影响其他组
- **WHEN** 第 2 组（symbols 51-100）的 `fetchKlinesBatch` 抛异常
- **THEN** 第 1 组数据已写入 DB
- **AND** `report.errors` 包含第 2 组的错误记录
- **AND** 第 3 组继续执行

#### Scenario: 批量模式每周期写入后保存检查点
- **WHEN** `syncExchangeBatch` 处理一组标的的某个 interval
- **THEN** 每个标的的 session 被 `updateSession` 更新
- **AND** 该 interval 处理完毕后调用 `state.save()`
