# 统一错误码规范

## Purpose

为整个 monorepo 提供分层编码的统一错误码系统和业务错误类。AI Agent 可根据错误码范围决定重试或降级策略。

## 设计决策

| 决策 | 选择 | 理由 |
|------|------|------|
| 错误码编码 | 数字分层：`1xxxx`~`9xxxx` | 按层分段，一眼识别来源 |
| 错误类 | 自定义 `AppError extends Error` | `instanceof` 可检测，含 `code`、`message`、`details` |
| 常量集 | `as const satisfies Record<string, ErrorCodeDef>` | 类型安全 + 字面量精度 |
| 默认消息 | 运行时从 ErrorCodes 查找 | 调用方无需重复传消息 |

## 错误码分层

| 范围 | 层级 | 说明 |
|------|------|------|
| `1xxxx` | market-interface | 行情源不可用、数据超时 |
| `2xxxx` | strategy-signal | 规则执行超时、未知规则 |
| `3xxxx` | trading-engine | 风控拒绝、订单被拒（不可重试） |
| `4xxxx` | ai-orchestrator | LLM 超时、下游不可用（可重试） |
| `5xxxx` | data-storage | 数据查询失败 |
| `9xxxx` | shared | 参数校验失败、认证失败 |

## 接口

### ErrorCodeDef

```typescript
interface ErrorCodeDef {
  code: number
  message: string
}
```

### ErrorCodes

```typescript
const ErrorCodes: Record<string, ErrorCodeDef>
// 使用 as const satisfies Record<string, ErrorCodeDef> 保障类型安全
```

### AppError

```typescript
class AppError extends Error {
  readonly code: number
  readonly message: string      // 未传入时自动查找默认消息
  readonly details?: unknown    // 附加调试数据

  constructor(code: number, message?: string, details?: unknown)
}
```

## Requirements

### Requirement: 错误码定义

系统 SHALL 定义统一错误码常量集，按层级编码。

#### 场景: 错误码按层编码
- **WHEN** 读取错误码定义
- **THEN** 错误码范围符合 `1xxxx`/`2xxxx`/`3xxxx`/`4xxxx`/`5xxxx`/`9xxxx` 分层规则

#### 场景: 错误码包含 code 和 message
- **WHEN** 使用任意错误码常量
- **THEN** 其结构为 `{ code: number, message: string }`

### Requirement: AppError 错误类

系统 SHALL 提供 `AppError` 错误类。

#### 场景: 抛出 AppError
- **WHEN** `throw new AppError(ErrorCodes.SHARED_PARAM_INVALID.code, '参数错误')`
- **THEN** 捕获到的错误实例包含 `code: 90001`、`message: '参数错误'`、`name: 'AppError'`

#### 场景: 未指定 message 时使用默认消息
- **WHEN** `new AppError(ErrorCodes.MARKET_SOURCE_UNAVAILABLE.code)`
- **THEN** `error.message === '行情源不可用'`

#### 场景: 未知错误码返回通用消息
- **WHEN** `new AppError(99999)`
- **THEN** `error.message` 包含 `'未知错误'` 和 `'99999'`

### Requirement: 错误码用途说明

系统 SHALL 为 AI Agent 提供错误码分层决策依据。

#### 场景: 错误码决策依据
- **WHEN** 查阅错误码文档
- **THEN** 明确标注各层级的重试策略建议（`3xxxx`=风控不可重试、`4xxxx`=编排可重试）

## 关联文档

- [架构总览](../global/architecture-overview.md)
- [共享核心类型](../shared--core-types/spec.md)
