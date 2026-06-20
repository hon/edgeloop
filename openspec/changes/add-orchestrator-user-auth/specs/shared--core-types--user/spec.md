# 用户身份类型规范

## 概述

在 `@hon/edgeloop/types`（`src/shared/core-types/`）中定义系统全局共享的用户身份相关类型。所有层通过 import 这些类型获得一致的用户身份表示，无需各自定义。

## ADDED Requirements

### Requirement: UserRole 联合类型

系统 SHALL 在 `shared/core-types/` 中定义 `UserRole` 类型，取值范围与架构概述 §6.3 `ToolDefinition.requiredRole` 一致。

```typescript
type UserRole = 'admin' | 'trader' | 'analyst' | 'user'
```

- `admin` — 系统管理员，可管理同步、用户、全局配置
- `trader` — 交易员，可创建/管理策略、查看持仓、执行交易
- `analyst` — 分析师，可查看行情/信号/报告，不可执行交易
- `user` — 基础用户，只读访问

#### Scenario: UserRole 仅允许四个值
- **WHEN** TypeScript 编译检查
- **THEN** 仅 `'admin'`、`'trader'`、`'analyst'`、`'user'` 四个字面量可赋值给 `UserRole`

### Requirement: User 接口定义

系统 SHALL 定义 `User` 接口表示数据库中用户记录的 TypeScript 表示，密码 hash 不得包含在内。

```typescript
interface User {
  id: string
  username: string
  displayName: string | null
  role: UserRole
  email: string | null
  isActive: boolean
  createdAt: string    // ISO 8601
  updatedAt: string    // ISO 8601
  lastLoginAt: string | null
}
```

#### Scenario: User 接口可用于类型安全的用户数据传递
- **WHEN** 在路由 handler 中声明 `const user: User = row`
- **THEN** 类型检查通过，`passwordHash` 不在接口中

#### Scenario: User 不暴露密码
- **WHEN** 检查 `User` 接口定义
- **THEN** 不包含 `passwordHash` 或 `password_hash` 字段

### Requirement: JwtPayload 接口定义

系统 SHALL 定义 `JwtPayload` 接口表示嵌入 JWT token 中的最小用户身份信息。

```typescript
interface JwtPayload {
  sub: string      // user.id (Subject)
  role: UserRole
  iat: number      // issued at (Unix seconds)
  exp: number      // expiration (Unix seconds)
}
```

#### Scenario: JwtPayload 包含最小身份信息
- **WHEN** JWT 签发或校验
- **THEN** payload 包含 `sub`（用户 ID）、`role`、`iat`（签发时间）、`exp`（过期时间）

### Requirement: Fastify 请求上下文中注入用户信息

系统 SHALL 通过 TypeScript module augmentation 扩展 Fastify 的 `FastifyRequest` 接口，增加可选的 `user` 属性。

```typescript
declare module 'fastify' {
  interface FastifyRequest {
    user?: {
      userId: string
      role: UserRole
    }
  }
}
```

#### Scenario: 认证中间件注入用户信息
- **WHEN** 认证中间件成功校验 JWT
- **THEN** `request.user` 被设置为 `{ userId: string, role: UserRole }`

#### Scenario: 业务路由访问用户信息
- **WHEN** 在路由 handler 中访问 `request.user.userId`
- **THEN** TypeScript 类型检查通过，无需额外类型断言

### Requirement: 包导出用户类型

`@hon/edgeloop/types` SHALL 从入口 `index.ts` 导出所有用户身份相关类型。

#### Scenario: 导入用户类型
- **WHEN** `import { User, UserRole, JwtPayload } from '@hon/edgeloop/types'`
- **THEN** 类型可正常使用
