## Context

当前 `sync-engine` 有两个活跃数据源：OKX（加密货币）和 TickFlow（A 股）。两者通过各自的 HTTP Client 与外部 API 通信，但都存在共同的弹性短板：无重试机制、无客户端限速、检查点仅在同步循环结束后一次性保存。TickFlow 还存在 A 股符号后缀硬编码（`.SH`）、成交额字段丢弃等数据源特定问题。

本设计在 `sync-engine` 核心层新增共享的 HTTP 弹性基础设施，让所有数据源接入后自动获得重试、限速、标准化错误处理能力，同时修复 TickFlow 数据源专项问题。

## Goals / Non-Goals

**Goals:**
1. 新增可复用的 HTTP 弹性模块（retry + rate-limit + HttpError），与具体数据源解耦
2. TickFlow A 股修复：后缀自动识别（SH/SZ/BJ）、amount 字段正确取值
3. TickFlow 批量 K 线查询支持（减少 50x 请求量）
4. `syncSymbol` 支持每页即时落盘检查点，实现断点续传
5. `SyncManager` 自动选择批量/单标的同步模式
6. 配置层新增请求弹性参数（maxRetries、rateLimitPerMin 等）
7. OKX 数据源接入弹性层

**Non-Goals:**
- 不改变数据库 Schema
- 不改变 `SyncSource.connect()` / `disconnect()` 契约（`fetchKlinesBatch()` 为可选新增方法）
- 不在此次变更中解决 `state.save()` 并发写入竞争问题（保留短期规避方案，留待 Phase 5+）
- 不在此次变更中为 OKX 实现批量查询接口（OKX 无对应 API）

## Decisions

### 1. 弹性层放在 `sync-engine/src/http/` 而非 `shared/`

**选择**：放在 `sync-engine` 内部。

**理由**：重试/限速/HTTP 错误类型与同步引擎的请求模型强耦合（如 `withRetry` 依赖 fetch 生态的错误语义）。如果其他模块（如 scanner 的 API 调用）后续需要类似能力，再提升到 `shared/` 作为通用工具——目前只有 sync-engine 需要。过早抽象到 shared 会引入不必要的通用性假设（比如 `TokenBucket` 的消费粒度、`isRetryable` 的判定逻辑都是按 API 请求场景设计的）。

### 2. `withRetry` 使用函数式包装而非装饰器/Mixin

**选择**：`withRetry(fn, config)` 纯函数，而非类装饰器或 mixin。

**理由**：
- 函数式包装与现有 `TickFlowClient.request()` 和 `OkxClient.request()` 的调用模式自然契合——只需将 body 提取为箭头函数包一层即可
- 不改变 Client 类的继承结构，避免引入 mixin 复杂度
- TokenBucket 仍作为 Client 的实例属性（`this.bucket`），由 `request()` 方法内部调用 `this.bucket.consume()`——这样 Client 对自己是否限速有完全掌控

### 3. `TokenBucket` 使用令牌桶算法而非滑动窗口

**选择**：令牌桶。

**理由**：
- 令牌桶允许短时突发（如批量预热时），比固定窗口更灵活
- 算法简单，无外部依赖，~40 行代码即可实现
- 睡眠期间自动补令牌的逻辑与 Rust/Go 的 `rate.Limiter` 行为一致，已验证的模式

### 4. TickFlow 后缀识别使用前缀正则而非枚举

**选择**：`/^(60|68)/`、`/^(00|30)/`、`/^(4|8)/` 前缀式正则。

**理由**：
- 上交所代码范围：600xxx-605xxx（主板）、688xxx-689xxx（科创板），前缀 `60`/`68` 即可全覆盖
- 深交所：000xxx-004xxx（主板）、300xxx-301xxx（创业板），前缀 `00`/`30` 全覆盖
- 北交所：4xxxxx、8xxxxx，前缀 `4`/`8` 全覆盖
- 旧版 `600|601|603|605|688` 的枚举式正则会遗漏新增代码段（如 689xxx）
- 新三段互斥（不存在同一个代码段同时属于两个交易所的情况）

### 5. 批量模式选择：SyncManager 内 feature detection 而非接口强制

**选择**：`SyncSource` 新增可选方法 `fetchKlinesBatch?()`，SyncManager 通过 `typeof source.fetchKlinesBatch === 'function'` 判断。

**理由**：
- 不是所有数据源都支持批量查询（OKX 没有 batch K 线接口）
- 可选方法不破坏现有实现——`OkxAdapter` 无需任何修改即可编译通过
- 未来数据源接入时，有批量 API 就实现，没有就不实现，架构自动适应

### 6. 检查点保存时机：每页 save 而非按标的/按周期 save

**选择**：`syncSymbol()` 中每页数据写入 DB 后立即 `state.save()`；批量模式中每组 interval 完成后 `state.save()`。

**理由**：
- 每页粒度（300 根 K 线 / 50 只标的）的检查点保证中断恢复损失不超过当前页
- `writeFileSync` 全量覆写虽然不并发安全，但 per-symbol 模式当前仅在 `Promise.all` 完成后保存（规避并发写入竞争）
- 短期方案低风险、零额外复杂度

## Risks / Trade-offs

**[R1] state.save() 并发写入安全**
- **风险**：per-symbol 模式中多个 `syncSymbol` 通过 `Promise.all` 并发执行时，各 worker 同时调用 `save()` 会产生 last-write-wins 覆盖
- **缓解**：短期仅在 `Promise.all` 完成后由 syncExchange 统一保存（当前行为）；单个 `syncSymbol` 直接调用时启用 per-page save。Phase 5+ 引入写入锁或追加式状态文件格式

**[R2] 429 Retry-After 头格式多样性**
- **风险**：不同 API 的 `Retry-After` 头可能是秒数（`30`）或 HTTP-date（`Wed, 21 Oct 2015 07:28:00 GMT`）
- **缓解**：当前仅处理秒数（数字）格式——这是 TickFlow 和 OKX 的实际行为。HTTP-date 格式未来需要时再扩展

**[R3] TokenBucket 的 `consume()` 是异步等待**
- **风险**：与同步代码混合时需要注意调用链。如果某调用方未 `await`，限速不生效
- **缓解**：TokenBucket 仅在 Client 的 `request()` 方法内部调用，所有调用链都是 async/await，不存在漏 await 的场景

**[R4] withRetry 中的网络层错误判定过于宽松**
- **风险**：当前非 `HttpError` 的错误统一视为可重试（包括 DNS 解析失败、证书错误）
- **缓解**：DNS/证书等永久性错误在重试耗尽后被抛出（不影响最终行为）；且这些错误通常不会出现在正常运行中。未来可在 `isRetryable` 中细化判定
