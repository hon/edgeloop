# @hon/trading-agents/errors

统一错误码和错误类型包。为整个 monorepo 提供分层编码的错误码系统（`ErrorCodes`）和可携带业务错误码的 `AppError` 类。

## 快速开始

```bash
pnpm --filter @hon/trading-agents/errors build
pnpm --filter @hon/trading-agents/errors test
```

### 使用示例

```ts
import { ErrorCodes, AppError } from '@hon/trading-agents/errors'

// 使用预定义错误码
throw new AppError(ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code)

// 携带自定义消息和上下文
throw new AppError(
  ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code,
  'Scanner 服务无响应',
  { cause: originalError },
)

// 在路由中检查错误类型
import type { FastifyReply } from 'fastify'

try {
  await scannerClient.scan(query)
} catch (err) {
  if (err instanceof AppError) {
    return reply.status(503).send({
      code: err.code,
      message: err.message,
    })
  }
  return reply.status(500).send({
    code: ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code,
    message: `扫描失败: ${err instanceof Error ? err.message : '未知错误'}`,
  })
}
```

## API 概览

### ErrorCodes

分层编码常量集合，AI Agent 可根据 code 范围决定重试或降级策略：

| 范围 | 层级 | 示例 |
|------|------|------|
| `1xxxx` | market-interface | `MARKET_SOURCE_UNAVAILABLE`(10001) |
| `2xxxx` | strategy-signal | `STRATEGY_RULE_TIMEOUT`(20001) |
| `3xxxx` | trading-engine | `ENGINE_RISK_REJECTED`(30001) |
| `4xxxx` | ai-orchestrator | `ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE`(40003) |
| `5xxxx` | data-storage | `STORAGE_QUERY_FAILED`(50001) |
| `9xxxx` | shared | `SHARED_PARAM_INVALID`(90001), `SHARED_AUTH_FAILED`(90002) |

### AppError

| 成员 | 类型 | 说明 |
|------|------|------|
| `code` | `number` | 业务错误码 |
| `message` | `string` | 人类可读的错误描述（未传入时自动查找默认消息） |
| `details` | `unknown` | 可选的附加调试数据 |
| `constructor(code, message?, details?)` | — | `code` 传入 `ErrorCodes.XXX.code` 数值，`message` 可选覆盖 |
| `instanceof AppError` | — | 可被 `instanceof` 检测 |

## 关联文档

- [统一错误码规范](../../../openspec/specs/shared--errors/spec.md)
