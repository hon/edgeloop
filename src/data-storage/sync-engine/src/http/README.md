# HTTP 弹性基础设施 (sync-engine)

为同步引擎提供可复用的 HTTP 弹性能力：重试、限速、标准化错误处理。

## 快速开始

```ts
import { withRetry } from './http/retry'
import { TokenBucket } from './http/rate-limit'
import { HttpError } from './http/http-error'

// 带重试的请求
const data = await withRetry(
  () => fetch('/api/data').then(r => r.json()),
  { maxRetries: 3, baseDelayMs: 1000 },
)

// 令牌桶限速
const bucket = new TokenBucket({ perMinute: 60 })
await bucket.consume() // 如需要会等待
```

## API 概览

| 导出 | 类型 | 说明 |
|------|------|------|
| `HttpError` | 类 | 携带 `status`/`headers`/`body` 的 HTTP 错误 |
| `withRetry` | 函数 | 指数退避重试包装器，支持 429 Retry-After |
| `RetryConfig` | 接口 | 重试配置（maxRetries、baseDelayMs、maxDelayMs） |
| `TokenBucket` | 类 | 令牌桶限速器 |
| `RateLimitConfig` | 接口 | 限速配置（perMinute） |
| `sleep` | 函数 | 异步 sleep 工具（`http/utils.ts`） |

## 关联文档

- [同步引擎弹性增强设计规范](../../../../../openspec/specs/global/sync-engine-resilience.md)
- [HTTP 弹性层 Spec](../../../../../openspec/changes/archive/2026-06-12-sync-engine-resilience/specs/http-resilience-layer/spec.md)
