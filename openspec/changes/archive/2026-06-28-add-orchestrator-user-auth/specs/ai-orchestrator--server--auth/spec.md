# 编排层 JWT 认证规范

## 概述

在编排层（`ai-orchestrator/server/`）中实现基于 JWT 的用户认证系统。编排层是系统唯一认证点，校验 JWT 后将用户身份注入请求上下文，后续业务路由直接使用 `request.user`。

本 spec 定义认证路由、JWT 中间件、用户数据管理三部分。

## ADDED Requirements

### Requirement: JWT 签发

系统 SHALL 在 `POST /auth/login` 端点接受用户名和密码，验证通过后签发 JWT token。

JWT Payload SHALL 包含 `sub`（用户 ID）、`role`（角色）、`iat`（签发时间）、`exp`（过期时间）。签名算法 SHALL 使用 HS256，签名密钥从环境变量 `JWT_SECRET` 读取。

#### Scenario: 登录成功
- **WHEN** POST `/auth/login` 且 body 为 `{ "username": "trader01", "password": "correct_password" }`
- **THEN** 返回 200，响应体包含 `{ token: string, user: User }`

#### Scenario: 密码错误
- **WHEN** POST `/auth/login` 且 password 不匹配数据库中的 bcrypt hash
- **THEN** 返回 401，响应体包含 `{ code: "AUTH_INVALID_CREDENTIALS", message: "用户名或密码错误" }`

#### Scenario: 用户不存在
- **WHEN** POST `/auth/login` 且 username 在 users 表中不存在
- **THEN** 返回 401，响应体包含 `{ code: "AUTH_INVALID_CREDENTIALS", message: "用户名或密码错误" }`

#### Scenario: 用户已禁用
- **WHEN** POST `/auth/login` 且该用户 `is_active = false`
- **THEN** 返回 401，响应体包含 `{ code: "AUTH_ACCOUNT_DISABLED", message: "账号已被禁用" }`

#### Scenario: JWT_SECRET 未配置
- **WHEN** POST `/auth/login` 且环境变量 `JWT_SECRET` 未设置
- **THEN** 返回 500，响应体包含配置错误提示

### Requirement: JWT 认证中间件

编排层 SHALL 提供全局认证中间件 `requireAuth`，从 `Authorization: Bearer <token>` 头提取并校验 JWT。

校验通过后 SHALL 将 `{ userId: payload.sub, role: payload.role }` 注入 `request.user`。

#### Scenario: 有效 token 放行
- **WHEN** 请求携带 `Authorization: Bearer <valid_jwt>`
- **THEN** `request.user = { userId, role }` 设置后，请求进入业务路由

#### Scenario: 无 token 拒绝
- **WHEN** 请求未携带 `Authorization` 头
- **THEN** 返回 401，响应体包含 `{ code: "AUTH_MISSING_TOKEN", message: "缺少认证令牌" }`

#### Scenario: 无效 token 拒绝
- **WHEN** 请求携带过期或签名错误的 token
- **THEN** 返回 401，响应体包含 `{ code: "AUTH_INVALID_TOKEN", message: "令牌无效或已过期" }`

#### Scenario: 开发模式兼容
- **WHEN** 环境变量 `JWT_SECRET` 未设置
- **THEN** 中间件注入 `request.user = { userId: 'dev-user', role: 'admin' }`，所有请求免认证

### Requirement: 角色守卫中间件

编排层 SHALL 提供 `requireRole(...allowedRoles: UserRole[])` 中间件，在 `requireAuth` 之后执行，校验当前用户角色是否在允许列表中。

#### Scenario: 角色匹配放行
- **WHEN** 用户角色为 `admin`，路由配置 `preHandler: [requireAuth, requireRole('admin')]`
- **THEN** 请求进入路由 handler

#### Scenario: 角色不匹配拒绝
- **WHEN** 用户角色为 `trader`，路由配置 `preHandler: [requireAuth, requireRole('admin')]`
- **THEN** 返回 403，响应体包含 `{ code: "FORBIDDEN", message: "需要角色: admin" }`

#### Scenario: 未认证用户拒绝
- **WHEN** `requireRole` 在 `requireAuth` 之前执行（配置错误）
- **THEN** 返回 403（因为 `request.user` 为 `undefined`）

### Requirement: 当前用户信息端点

系统 SHALL 提供 `GET /auth/me` 端点，返回当前认证用户的信息。

#### Scenario: 已认证用户查询
- **WHEN** GET `/auth/me` 且请求携带有效 JWT
- **THEN** 返回 200，响应体为当前用户的 `User` 对象（不含 passwordHash）

#### Scenario: 未认证用户请求
- **WHEN** GET `/auth/me` 且请求未携带 token
- **THEN** 返回 401

### Requirement: 用户 CRUD（管理员）

系统 SHALL 提供管理员专属的用户管理 API。

#### Scenario: 列出用户
- **WHEN** GET `/admin/users` 且请求者为 `admin` 角色
- **THEN** 返回 200，响应体为 `{ users: User[] }`

#### Scenario: 非管理员列出用户被拒绝
- **WHEN** GET `/admin/users` 且请求者为 `trader` 角色
- **THEN** 返回 403

#### Scenario: 创建用户
- **WHEN** POST `/admin/users` 且 body 为 `{ username, password, role, displayName?, email? }`
- **THEN** 密码经 bcrypt hash 后存入 users 表，返回 201 + 新用户 `User` 对象

#### Scenario: 创建重复用户名
- **WHEN** POST `/admin/users` 且 username 已存在
- **THEN** 返回 409，响应体包含 `{ code: "CONFLICT", message: "用户名已存在" }`

#### Scenario: 更新用户
- **WHEN** PUT `/admin/users/:id` 且 body 包含 `{ role?, displayName?, email?, isActive? }`
- **THEN** 更新指定字段，`updated_at` 设为当前时间，返回 200 + 更新后 `User` 对象

#### Scenario: 删除用户
- **WHEN** DELETE `/admin/users/:id`
- **THEN** 软删除（`is_active = false`），返回 204

### Requirement: users 数据库表

编排层 SHALL 在 PostgreSQL 中创建 `users` 表，与 sync-engine 共享同一 PG 实例。

表结构 SHALL 包含：`id`（UUID PK）、`username`（UNIQUE）、`password_hash`、`display_name`、`role`（CHECK IN）、`email`、`is_active`、`organization_id`（预留）、`metadata`（JSONB 预留）、`created_at`、`updated_at`、`last_login_at`。

#### Scenario: 幂等迁移
- **WHEN** 多次执行迁移 SQL
- **THEN** 不会报错（使用 `CREATE TABLE IF NOT EXISTS`）

#### Scenario: 角色约束
- **WHEN** INSERT 非法 role 值
- **THEN** 数据库拒绝（CHECK 约束）

### Requirement: 登录时间更新

登录成功后 SHALL 更新用户记录的 `last_login_at` 字段为当前时间戳。

#### Scenario: 登录后更新最后登录时间
- **WHEN** POST `/auth/login` 验证成功
- **THEN** users 表该用户的 `last_login_at` 更新为当前时间
