---
name: error-handling-guide
description: Use when writing or reviewing error handling code — catching, throwing, retrying, bridging callbacks to Promises, or designing error types. Use when creating new modules, adding network calls, or refactoring error paths.
category: library-api-reference
status: active
created: 2026-06-11
updated: 2026-06-18
---

# 错误处理模式指南

## 概述

本指南是 edgeloop 项目在错误处理方面积累的经验结晶（3 条 experiences 升格而成）。涵盖错误类型设计、错误传播、重试策略、回调桥接、异步错误处理五大领域。

核心原则：**错误即数据结构 — 有类型、有上下文、有堆栈、可判断、可重试**。

## 何时加载

- 新模块涉及网络请求、异步操作、回调 API
- 代码审查中发现空 catch、throw 字符串、new Error 拼接等问题
- 设计新的错误类型体系
- 用户说"错误处理"、"重试"、"异常处理"时

## 模式决策图

```
新代码涉及错误处理
    │
    ├─ 需要自定义错误类型？
    │   └─ ✅ 使用 Custom Error Hierarchy 模式（§1）
    │
    ├─ 涉及到 catch 块？
    │   ├─ 可以恢复？ → 记录日志 + 降级处理
    │   ├─ 无法恢复但应重试？ → Retry on Transient Error（§3）
    │   └─ 完全无法处理？ → rethrow（保留原始 cause）
    │
    ├─ 回调风格 API？
    │   └─ ✅ 使用 Structured Callback Error（§4）
    │
    └─ 多个异步操作？
        ├─ 独立操作？ → Promise.allSettled（§5.2）
        └─ 顺序依赖？ → try-catch 包裹（§5.1）
```

## §1 错误类型体系

### 模式: Custom Error Hierarchy（自定义错误层级）

不要用 `new Error("invalid: " + field)`。定义错误类继承体系，让调用方能用 `instanceof` 判断错误类型。

```ts
// ✅ 好的实践
class AppError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 500,
    public retryable: boolean = false
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

class ValidationError extends AppError {
  constructor(message: string, public field: string) {
    super(message, "VALIDATION_ERROR", 400, false);
  }
}

class NetworkError extends AppError {
  constructor(message: string, cause?: Error) {
    super(message, "NETWORK_ERROR", 502, true);
    if (cause) this.cause = cause;
  }
}

// 调用方按类型处理
try {
  await doSomething();
} catch (err) {
  if (err instanceof ValidationError) {
    return { ok: false, field: err.field, message: err.message };
  }
  if (err instanceof NetworkError && err.retryable) {
    return retry();
  }
  throw err;
}
```

### 反模式: 字符串匹配分类

```ts
// ❌ 脆弱 — 文案一变分类全失效
if (err.message.includes("timeout")) { /* 重试 */ }
if (err.message.includes("missing symbol")) { /* 处理 */ }
```

### 反模式: Throw 非 Error

```ts
// ❌ 决不要这样做
throw "Something wrong";           // 无堆栈，instanceof 不可用
throw { code: "ERR", msg: "..." }; // 同上
```

### 规则

- 始终 `throw new Error()` 或其子类的实例
- 错误类型携带结构化属性（`code`、`statusCode`、`retryable`、`field`）
- 用 `instanceof` 而非 `message.includes()` 做错误分类
- 使用 ES2022 `new Error(msg, { cause: originalError })` 保留因果链

## §2 错误传播

### 模式: Result / Either Pattern（可选）

当函数可能失败但失败不是异常情况时，用 Result 模式而非 throw。

```ts
type Result<T, E = Error> =
  | { ok: true; value: T }
  | { ok: false; error: E };

async function fetchConfig(): Promise<Result<Config>> {
  try {
    const data = await fetch("/config.json").then(r => r.json());
    return { ok: true, value: data };
  } catch (err) {
    return { ok: false, error: err as Error };
  }
}

// 调用方被编译器强制处理两种情况
const result = await fetchConfig();
if (!result.ok) {
  console.error("Config load failed:", result.error.message);
  return defaults;
}
```

### 模式: 决不要空 catch

```ts
// ❌ 绝对禁止
try {
  await riskyOp();
} catch (e) {
  // 空白 — 无声消失
}

// ✅ 至少要记录
try {
  await riskyOp();
} catch (e) {
  logger.error({ err: e }, "Operation failed");
  throw e; // 或降级处理
}
```

### 规则

- 空 catch 是绝对禁止的 — security-scanner 也会单独检查
- catch 中至少要：记录日志 + rethrow 或降级处理
- 传给上层的错误要保留 `cause` 链

## §3 重试策略

### 模式: Retry on Transient Error

此模式是 `withRetry` 装饰器经验 + `network-retry-in-scanner` 经验的合并。

**应重试的错误类型**（`isRetryableError` 谓词）：
- `NetworkError` 及其子类
- HTTP 429 (Rate Limit)
- HTTP 5xx (Server Error)
- `ECONNRESET`、`ECONNREFUSED`、`ETIMEDOUT`、`ENOTFOUND`、`ENETUNREACH`
- TLS 握手失败
- `fetch failed`（Node.js 原生 fetch 网络错误）

**不应重试的错误**：
- `ValidationError`（4xx 非 429）
- 认证失败
- 业务逻辑错误

### 模式: Exponential Backoff with Jitter

```ts
async function withRetry<T>(
  fn: () => Promise<T>,
  options: { maxRetries?: number; baseDelayMs?: number } = {}
): Promise<T> {
  const { maxRetries = 3, baseDelayMs = 1000 } = options;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (!isRetryableError(err) || attempt === maxRetries) throw err;
      const delay = baseDelayMs * Math.pow(2, attempt);
      const jitter = Math.random() * delay * 0.1;
      await sleep(delay + jitter);
    }
  }
  throw new Error("Unreachable");
}
```

### 模式: withRetry 装饰器

不改已有接口，以装饰器包装对象增加重试能力（经验: decorator-retry-pattern）。

```ts
const plugin = withRetry(new OkxPlugin(config));  // 开箱即用
const plugin = new OkxPlugin(config);              // 行为不变
```

### 规则

- 所有网络请求都应至少考虑是否应该重试
- 重试用指数退避 + jitter，不要硬编码固定延迟
- 批量操作中单个失败不应终止全扫描 — 记录失败项 + 继续处理

## §4 回调→Promise 桥接

### 模式: Structured Callback Error

此模式来自 `callback-to-promise-status-loss` 经验。

设计回调接口时，错误参数使用结构化对象而非纯字符串：

```ts
// ❌ 纯字符串 — 下游丢失 status/code
interface Callbacks {
  onError?: (error: string) => void;
}

// ✅ 结构化错误对象
interface StreamError {
  message: string;
  code: string;
  statusCode?: number;
  retryable?: boolean;
}

interface Callbacks {
  onError?: (error: StreamError) => void;
}
```

桥接到 Promise 时保留结构化信息：

```ts
// ✅ 保留 status
new Promise((resolve, reject) => {
  streamApi(params, {
    onError: (err) => {
      const error = new NetworkError(err.message);
      if (err.statusCode) error.statusCode = err.statusCode;
      reject(error);
    },
    onComplete: () => resolve(),
  });
});
```

### 规则

- 回调接口的 onError 参数永远不要是 `string`
- 至少包含 `message` + `code`，推荐 `statusCode` + `retryable`
- Promise 桥接时构造正确的 Error 子类

## §5 异步错误处理

### 5.1 模式: Top-Level Async Guard

`async function` 的主体应始终有顶层 try-catch：

```ts
// ❌ 无保护
async function processTrades(ids: string[]) {
  const results = await Promise.all(ids.map(fetchTrade));
  return results;
}

// ✅ 有保护
async function processTrades(ids: string[]) {
  try {
    const results = await Promise.all(ids.map(fetchTrade));
    return results;
  } catch (err) {
    logger.error({ err, ids }, "Batch trade fetch failed");
    throw new AppError("Trade processing failed", "TRADE_FETCH_ERROR");
  }
}
```

### 5.2 模式: Promise.allSettled

当操作相互独立且不应该因单个失败而全体失败时：

```ts
// ❌ all-or-nothing — 1 个失败，99 个成功被丢弃
const results = await Promise.all(symbols.map(fetchMarket));

// ✅ 各自结算 — 分别处理成功和失败
const results = await Promise.allSettled(symbols.map(fetchMarket));
const succeeded = results
  .filter((r): r is PromiseFulfilledResult<Data> => r.status === "fulfilled")
  .map(r => r.value);
const failed = results
  .filter((r): r is PromiseRejectedResult => r.status === "rejected")
  .map(r => ({ symbol: symbols[results.indexOf(r)], error: r.reason }));
```

### 5.3 模式: RxJS catchError

Observable 管道中始终添加 catchError：

```ts
// ❌ map 中的异常直接终止 Observable，无错误恢复
stream$.pipe(
  map(data => processData(data)),
  take(100)
);

// ✅ 捕获并转为降级值或错误通知
stream$.pipe(
  map(data => processData(data)),
  catchError((err, caught) => {
    logger.warn({ err }, "Stream error, continuing");
    return caught; // 恢复流
    // 或: return of(fallbackValue)
  }),
  take(100)
);
```

### 规则

- `async function` 顶层应 try-catch
- 独立异步操作用 `Promise.allSettled` 非 `Promise.all`
- RxJS pipe 中总有 `catchError`
- `done()` 回调模式中必须有超时保护

## §6 快速参考

| 场景 | 推荐模式 | 文件参考 |
|------|---------|---------|
| 新建错误类型 | Custom Error Hierarchy | §1 |
| 区分错误种类 | instanceof 检查 | §1 |
| 网络请求 | Retry on Transient Error + Exponential Backoff | §3 |
| 包装已有服务加重试 | withRetry 装饰器 | §3 |
| 回调 API 错误 | Structured Callback Error | §4 |
| 批量独立操作 | Promise.allSettled | §5.2 |
| RxJS 流错误 | catchError | §5.3 |
| 非异常失败 | Result / Either Pattern | §2 |
| 错误日志 | catch + logger.error + rethrow | §2 |

## 关联经验

本 skill 整合了以下 `knowledge/lessons/` 中的经验：

- [装饰器模式用于基础设施层错误处理](../../../knowledge/lessons/lesson-010-decorator-retry-pattern.md)
- [Callback → Promise 桥接时错误状态码信息丢失](../../../knowledge/lessons/lesson-007-callback-to-promise-status-loss.md)
- [扫描过程中瞬态网络错误应重试而非直接失败](../../../knowledge/lessons/lesson-003-network-retry-in-scanner.md)

## Gotchas

- Node.js 原生 fetch() 忽略 HTTPS_PROXY 环境变量，需手动实现 HTTP CONNECT 隧道代理（from lesson-001）
- HTTP CONNECT 代理隧道不复用导致频繁 ECONNRESET，扫描中断（from lesson-002）
- 单合约网络错误不应终止整个扫描流程，单个合约失败应跳过并继续（from lesson-003）
- 回调到 Promise 桥接时，只传字符串导致 Promise 端结构化错误信息（status/headers）丢失（from lesson-007）
- 基础设施层错误处理用装饰器模式：不改接口、不侵入插件、消费者可选的最小侵入方案（from lesson-010）
- 用 Date.now() 计算金融市场的待同步 bar 数，对有收盘时间的市场会在收盘后多算待同步 bar，必须根据市场类型截断有效时间（from lesson-014）
- PG 迁移实施中常见的 3 个配置/环境陷阱：docker-compose 端口冲突、ESM 中 __dirname 不可用、TimescaleDB chunk_time_interval 整数溢出、postgres.js 模板字符串类型不兼容（from lesson-017）
- Guard clause 静默返回空数据与配置未沿调用链传递是两种最常见的数据静默中断模式：前者直接阻断数据路径且无日志；后者让已有修复因调用方未传参而永久失效（from lesson-019）
- JSON state 文件与持久化层（DB）并行作为"进度真相源"会自然漂移——状态决策应从 DB 派生，JSON 只作展示缓存（from lesson-021）
- postgres.js 默认将 PG BIGINT 返回为 JavaScript string（精度保护）。在算术上下文中（`lastTs + intervalMs`）会触发字符串拼接而非加法；必须显式 `Number()` 转换（from lesson-022）
- 运行时配置（如 `DATABASE_URL`）缺失时禁止回退到源码内硬编码默认值（含明文凭据）：应 `if (!url) throw ...` fail-fast；请求处理中缺失由 catch 返回明确错误并释放持有的锁（SSE 端点推 `complete` 事件 `status: error`）；可降级的依赖则 `log.warn` 后跳过初始化，不能让服务整体挂掉（from lesson-052）
- 无鉴权路由的 500 响应不得回传 `err.message` / 主机 / 端口等内部细节，原始错误只写服务端日志（from lesson-052）
- 第三方 Python 库（如 mootdx）线上文档与实测 API 存在差距——字符串参数被映射为分钟线，日线/周线/月线的 frequency 码与同类库完全不同。子进程集成模式使 API 差异的影响面被限制在单一 Python 脚本中（from lesson-029）
