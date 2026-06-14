## ADDED Requirements

### Requirement: 错误码定义

系统 SHALL 定义统一错误码常量集，按层级编码（`1xxxx` market-interface、`2xxxx` strategy-signal、`3xxxx` trading-engine、`4xxxx` ai-orchestrator、`5xxxx` data-storage、`9xxxx` shared）。

#### Scenario: 错误码按层编码
- **WHEN** 读取错误码定义
- **THEN** 错误码范围符合 `1xxxx`/`2xxxx`/`3xxxx`/`4xxxx`/`5xxxx`/`9xxxx` 分层规则

#### Scenario: 错误码包含 code 和 message
- **WHEN** 使用任意错误码常量
- **THEN** 其结构为 `{ code: number, message: string }`

### Requirement: AppError 错误类

系统 SHALL 提供 `AppError` 错误类，包含 `code`（错误码）、`message`（错误消息）、`details`（附加数据）三个字段。

#### Scenario: 抛出 AppError
- **WHEN** 业务代码 `throw new AppError(ErrorCodes.SHARED_PARAM_INVALID.code, '参数错误')`
- **THEN** 捕获到的错误实例包含 `code: 90001`、`message: '参数错误'`、`name: 'AppError'`

#### Scenario: 未指定 message 时使用默认消息
- **WHEN** `new AppError(ErrorCodes.MARKET_SOURCE_UNAVAILABLE.code)`
- **THEN** `error.message === '行情源不可用'`

#### Scenario: 未知错误码返回通用消息
- **WHEN** `new AppError(99999)`
- **THEN** `error.message` 包含 `'未知错误'` 和 `'99999'`

### Requirement: 错误码用途说明

系统 SHALL 为 AI Agent 提供错误码分层决策依据：AI Agent 根据 `code` 范围决定重试或降级策略（`3xxxx`=风控不可重试、`4xxxx`=编排可重试）。

#### Scenario: 错误码决策依据
- **WHEN** 查阅错误码文档
- **THEN** 明确标注各层级的重试策略建议
