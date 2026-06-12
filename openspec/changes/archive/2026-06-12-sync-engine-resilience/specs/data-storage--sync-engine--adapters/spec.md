# SyncSource 适配器规范（Delta）

## ADDED Requirements

### Requirement: TickFlowClient request 集成弹性层

`TickFlowClient.request()` SHALL 通过 `withRetry` 函数包装 HTTP 请求，重试配置从 `TickFlowClientConfig` 读取（`maxRetries`、`baseDelayMs`、`maxDelayMs`）。HTTP 错误（`!res.ok`）SHALL 抛出 `HttpError` 而非普通 `Error`，携带 `status`、`headers`、`body` 字段。

#### Scenario: TickFlowClient 配置 maxRetries=0 时不重试
- **WHEN** 构造 `new TickFlowClient({ apiKey: 'x', maxRetries: 0 })`
- **AND** `getKlines` 请求返回 429
- **THEN** 不重试，直接抛 `HttpError(429)`

#### Scenario: TickFlowClient HTTP 错误抛 HttpError
- **WHEN** `request('/v1/klines', ...)` 收到 HTTP 503 响应
- **THEN** 抛出 `HttpError` 实例，`err.status === 503`
- **AND** 错误信息包含 `'TickFlow API error'` 前缀

#### Scenario: TickFlowClient 错误不再抛普通 Error
- **WHEN** `request` 收到 HTTP 404 响应
- **THEN** 抛出 `HttpError` 实例而非 `Error` 实例
- **AND** `err instanceof HttpError` 返回 `true`

### Requirement: TickFlowClient 支持客户端限速

`TickFlowClient` SHALL 在 `TickFlowClientConfig.rateLimitPerMin` 存在时，内部初始化 `TokenBucket` 实例。每次 `request()` 调用前（包括重试时）SHALL 先调用 `this.bucket.consume()` 等待限速令牌。

#### Scenario: 配置 rateLimitPerMin 后启用限速
- **WHEN** 构造 `new TickFlowClient({ rateLimitPerMin: 60 })`
- **AND** 在 1ms 内连续发起 61 次请求
- **THEN** 第 61 次请求等待约 1 秒后发出（60 tokens/min = 1 token/s）

#### Scenario: 未配置 rateLimitPerMin 时不限速
- **WHEN** 构造 `new TickFlowClient({})`（无 rateLimitPerMin）
- **THEN** 请求不通过 TokenBucket 限速
- **AND** 不抛异常

### Requirement: OkxClient request 集成弹性层

`OkxClient.request()` 和 `requestWithProxy()` SHALL 通过 `withRetry` 函数包装 HTTP 请求。HTTP 错误（`!res.ok` 或 `statusCode !== 200`）SHALL 抛出 `HttpError` 而非普通 `Error`。

#### Scenario: OkxClient 429 错误后重试
- **WHEN** `OkxClientConfig.maxRetries=3`
- **AND** `getCandles` 请求返回 429
- **THEN** 自动重试（带指数退避），成功时返回正确数据

#### Scenario: OkxClient 非 429 4xx 错误不重试
- **WHEN** `getCandles` 返回 401（无效 API Key）
- **THEN** 立即抛 `HttpError(401)`，不重试

### Requirement: OkxClient 支持客户端限速

`OkxClient` SHALL 在 `OkxClientConfig.rateLimitPerMin` 存在时，内部初始化 `TokenBucket` 实例。`request()` 调用前 SHALL 先消费限速令牌。

#### Scenario: OKX 配置 rateLimitPerMin 后启用限速
- **WHEN** 构造 `new OkxClient({ apiKey, secretKey, passphrase, rateLimitPerMin: 20 })`
- **AND** 在 1ms 内连续发起 21 次请求
- **THEN** 第 21 次请求等待约 3 秒后发出（20/60 ≈ 0.33 token/s，缺 1 token 需等 ~3s）

## MODIFIED Requirements

### Requirement: TickFlowAdapter 直连 TickFlow HTTP API

系统 SHALL 提供 `TickFlowAdapter` 类，实现 `SyncSource` 接口，内部直接实例化 `TickFlowClient`（HTTP 客户端），不再经过 `TickFlowPlugin`（DataSourcePlugin）。`fetchKlines` 调用 `getAStockSuffix(symbol)` 自动附加正确的交易所后缀（`.SH`/`.SZ`/`.BJ`），不再硬编码 `.SH`。

#### Scenario: TickFlowAdapter 拉取 K 线直接返回 ARawRow
- **WHEN** 调用 `adapter.fetchKlines('600519', '1d', from, to)`
- **THEN** adapter 内部调用 `this.client.getKlines({ symbol, period, from, to })`
- **AND** `CompactKlineData` 直接映射为 `ARawRow[]`（含 `dateClosed`, `amount`, `changeRatio` 等扩展字段）
- **AND** 不产生任何 `MarketDataEvent` 中间格式
- **AND** `amount` 从 `data.amount[i]` 取值（不再硬编码为 `0`）

#### Scenario: TickFlowAdapter 正确附加 SH 后缀
- **WHEN** 调用 `adapter.fetchKlines('600519', '1d', from, to)`
- **THEN** client 收到 `symbol: '600519.SH'`

#### Scenario: TickFlowAdapter 正确附加 SZ 后缀
- **WHEN** 调用 `adapter.fetchKlines('000001', '1d', from, to)`
- **THEN** client 收到 `symbol: '000001.SZ'`

#### Scenario: TickFlowAdapter 正确附加 BJ 后缀
- **WHEN** 调用 `adapter.fetchKlines('831445', '1d', from, to)`
- **THEN** client 收到 `symbol: '831445.BJ'`

### Requirement: TickFlowAdapter construct 接受弹性配置

构造 `new TickFlowAdapter(config)` 时，配置 SHALL 包含弹性参数（`maxRetries`、`rateLimitPerMin`、`baseDelayMs`、`maxDelayMs`），并透传给 `TickFlowClient` 构造函数。

#### Scenario: 适配器构造时透传弹性配置
- **WHEN** 构造 `new TickFlowAdapter({ apiKey: 'x', maxRetries: 5, rateLimitPerMin: 50 })`
- **THEN** 内部 `TickFlowClient` 以 `maxRetries=5, rateLimitPerMin=50` 初始化
- **AND** 请求自动启用重试和限速

### Requirement: OkxAdapter construct 接受弹性配置

构造 `new OkxAdapter(config)` 时，配置 SHALL 包含弹性参数（`maxRetries`、`rateLimitPerMin`、`baseDelayMs`、`maxDelayMs`），并透传给 `OkxClient` 构造函数。

#### Scenario: OKX 适配器构造时透传弹性配置
- **WHEN** 构造 `new OkxAdapter({ apiKey, secretKey, passphrase, maxRetries: 3, rateLimitPerMin: 60 })`
- **THEN** 内部 `OkxClient` 以 `maxRetries=3, rateLimitPerMin=60` 初始化
