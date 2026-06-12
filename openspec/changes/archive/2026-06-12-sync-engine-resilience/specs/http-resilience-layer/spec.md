# HTTP 弹性层

## ADDED Requirements

### Requirement: HttpError 携带 HTTP 状态码和响应头

系统 SHALL 提供 `HttpError` 错误类，继承 `Error`，携带 `status`（HTTP 状态码）、`headers`（响应头，小写 key）和 `body`（响应体文本，可选）字段。

#### Scenario: 429 错误可通过 status 判定
- **WHEN** 创建 `new HttpError('Rate limit', 429, { 'retry-after': '5' })`
- **THEN** `err.status` 等于 `429`
- **AND** `err.headers['retry-after']` 等于 `'5'`
- **AND** `err.name` 等于 `'HttpError'`

#### Scenario: 5xx 错误可通过 status 判定
- **WHEN** 创建 `new HttpError('Server error', 502, {}, 'Internal Error')`
- **THEN** `err.status` 等于 `502`
- **AND** `err.body` 等于 `'Internal Error'`

### Requirement: withRetry 支持指数退避重试

系统 SHALL 提供 `withRetry<T>(requestFn, config)` 函数，对可重试错误执行指数退避重试。`config.maxRetries=0` 表示仅尝试一次（不重试），`config.maxRetries=3` 表示初次 + 最多 3 次重试 = 共 4 次尝试。退避延迟使用 `baseDelay * 2^attempt` 公式，上限 `maxDelay`，并叠加 ±25% 随机抖动。

#### Scenario: 首次请求成功不重试
- **WHEN** `withRetry` 包装的函数在首次调用即返回 `'ok'`
- **THEN** 返回值为 `'ok'`
- **AND** 函数仅被调用 1 次

#### Scenario: 429 错误后自动重试并成功
- **WHEN** 包装函数第 1 次抛 `HttpError(429)`，第 2 次返回 `'ok'`
- **AND** `config.maxRetries=3`
- **THEN** 返回值为 `'ok'`
- **AND** 函数被调用 2 次
- **AND** 两次调用之间有退避延迟

#### Scenario: 5xx 错误后重试
- **WHEN** 包装函数第 1 次抛 `HttpError(502)`，第 2 次抛 `HttpError(503)`，第 3 次返回 `'ok'`
- **AND** `config.maxRetries=3`
- **THEN** 返回值为 `'ok'`
- **AND** 函数被调用 3 次

#### Scenario: 4xx 错误（非 429）不重试
- **WHEN** 包装函数抛 `HttpError(400)`
- **AND** `config.maxRetries=3`
- **THEN** 立即抛 `HttpError(400)` 错误
- **AND** 函数仅被调用 1 次

#### Scenario: 网络层错误（非 HttpError）可重试
- **WHEN** 包装函数第 1 次抛 `TypeError('fetch failed')`，第 2 次返回 `'ok'`
- **THEN** 返回值为 `'ok'`
- **AND** 函数被调用 2 次

#### Scenario: 重试耗尽后抛出最后一次错误
- **WHEN** 包装函数每次都抛 `HttpError(429)`（共 4 次 = 1 次初次 + 3 次重试）
- **AND** `config.maxRetries=3`
- **THEN** 抛 `HttpError(429)` 错误
- **AND** 函数被调用 4 次

#### Scenario: 指数退避延迟随重试次数增加
- **WHEN** `config.maxRetries=3, baseDelayMs=1000, maxDelayMs=30000`
- **THEN** 第 1 次重试（attempt=0）延迟约 1000ms（抖动 ±25%）
- **AND** 第 2 次重试（attempt=1）延迟约 2000ms
- **AND** 第 3 次重试（attempt=2）延迟约 4000ms

#### Scenario: 退避延迟不超过上限
- **WHEN** `config.baseDelayMs=1000, maxDelayMs=5000`
- **AND** 重试次数导致计算值超过 5000ms
- **THEN** 实际延迟上限为 5000ms（含抖动后也在 ~5000ms 附近）

#### Scenario: maxRetries=0 不重试
- **WHEN** `config.maxRetries=0`
- **AND** 包装函数抛 `HttpError(429)`
- **THEN** 立即抛 `HttpError(429)`
- **AND** 函数仅被调用 1 次

### Requirement: TokenBucket 实现可配置客户端限速

系统 SHALL 提供 `TokenBucket` 类，实现令牌桶算法。以固定速率填充令牌，消费前检查是否有可用令牌；无令牌时等待至下一个令牌生成后消费。睡眠返回后重新填充令牌，计入睡眠期间生成的令牌。

#### Scenario: 首次消费不等待
- **WHEN** 创建 `new TokenBucket({ perMinute: 60 })`（60 tokens/min = 1 token/s）
- **AND** 立即调用 `await bucket.consume()`
- **THEN** 不等待（`tokens` 从满容量 60 中消费 1，剩余 59）

#### Scenario: 耗尽令牌后等待
- **WHEN** 创建 `new TokenBucket({ perMinute: 60 })`
- **AND** 连续消费 61 次（桶满 60 + 需等 1 个令牌补充）
- **THEN** 第 61 次 `consume()` 等待约 1 秒（1 token / 1 token/s = 1s）
- **AND** 等待后成功消费

#### Scenario: 批量消费多个令牌
- **WHEN** 调用 `await bucket.consume(3)`
- **AND** 桶中有足够令牌
- **THEN** 消费 3 个令牌，不等待

#### Scenario: 睡眠期间补充令牌
- **WHEN** 桶中令牌数为 0
- **AND** 手动 `sleep(2000)` 后调用 `consume()`
- **THEN** 2 秒内补充 2 个令牌（60/min = 1 token/s），消费时不等待
