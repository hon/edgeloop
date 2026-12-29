# services--strategies--crud Specification

## Purpose

为 `strategies` 表提供 RESTful CRUD API 的共享后端服务，支持策略列表、创建、详情与更新，并统一市场类型填充与跨域访问约定。

## Requirements

### Requirement: 策略服务健康检查

策略服务 SHALL 提供 `GET /health` 端点返回服务运行状态。

#### Scenario: 健康检查返回正常

- **WHEN** 请求 `GET /health`
- **THEN** 返回 `{ status: 'ok', timestamp: <unix_ms> }`

### Requirement: 获取全部策略列表

策略服务 SHALL 提供 `GET /api/strategies` 端点返回所有策略。

#### Scenario: 成功获取策略列表

- **WHEN** 请求 `GET /api/strategies`
- **THEN** 返回 `Strategy[]` 数组，每个元素包含 `id`、`name`、`description`、`market_type`、`status`、`created_at`、`updated_at`

### Requirement: 创建策略

策略服务 SHALL 提供 `POST /api/strategies` 端点创建新策略。

#### Scenario: 成功创建策略

- **WHEN** 发送 `POST /api/strategies` 含 `{ name: "我的策略", description: "策略说明", status: "draft" }`
- **THEN** 返回 201 和新创建的 `Strategy` 对象，`market_type` 自动填充为 `'crypto'`

#### Scenario: 缺少必填字段

- **WHEN** 发送 `POST /api/strategies` 不含 `name` 字段
- **THEN** 返回 400 和错误信息

### Requirement: 获取单个策略详情

策略服务 SHALL 提供 `GET /api/strategies/:id` 端点返回单个策略。

#### Scenario: 成功获取策略详情

- **WHEN** 请求 `GET /api/strategies/1`
- **THEN** 返回 200 和对应的 `Strategy` 对象

#### Scenario: 策略不存在

- **WHEN** 请求 `GET /api/strategies/99999`
- **THEN** 返回 404 和错误信息

### Requirement: 更新策略

策略服务 SHALL 提供 `PUT /api/strategies/:id` 端点更新策略。

#### Scenario: 成功更新策略

- **WHEN** 发送 `PUT /api/strategies/1` 含 `{ name: "新名称", status: "active" }`
- **THEN** 返回 200 和更新后的 `Strategy` 对象

#### Scenario: 更新不存在的策略

- **WHEN** 发送 `PUT /api/strategies/99999`
- **THEN** 返回 404 和错误信息

### Requirement: 策略数据定义

策略服务 SHALL 使用以下数据结构：

```typescript
interface Strategy {
  id: number
  name: string           // 策略名称，必填
  description: string    // 策略描述，可选
  market_type: string    // 市场类型，自动填充 'crypto'
  status: 'active' | 'inactive' | 'draft'
  created_at: number     // Unix ms
  updated_at: number     // Unix ms
}
```

#### Scenario: 创建时自动填充 market_type

- **WHEN** 创建新策略
- **THEN** `market_type` 自动设置为 `'crypto'`，不受请求体影响

### Requirement: CORS 支持

策略服务 SHALL 允许跨域请求，使 Vite proxy 和前端能正常调用。

#### Scenario: 期权请求通过

- **WHEN** 发送 `OPTIONS /api/strategies`
- **THEN** 返回 204，含 `Access-Control-Allow-Origin: *` 等 CORS 头
