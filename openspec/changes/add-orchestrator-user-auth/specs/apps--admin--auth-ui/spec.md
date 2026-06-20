# Admin 认证前端规范

## 概述

为 Admin 应用（`src/apps/admin/web/`）添加认证相关的 UI：登录页面、token 管理、路由守卫、用户管理页面。

Admin 前端通过 `localStorage` 存储 JWT token，所有 API 请求通过 `Authorization: Bearer <token>` 头携带认证信息。

## ADDED Requirements

### Requirement: 登录页面

Admin 应用 SHALL 在 `/login` 路由提供登录页面，包含用户名和密码输入框及登录按钮。

#### Scenario: 登录成功
- **WHEN** 用户填写正确用户名和密码并点击登录
- **THEN** 调用 `POST /auth/login`，成功后将 token 存入 `localStorage`，页面跳转到 `/admin/#/overview`

#### Scenario: 登录失败
- **WHEN** 用户填写错误的用户名或密码并点击登录
- **THEN** 页面显示错误提示信息（不区分用户名错误还是密码错误）

#### Scenario: 已登录用户访问登录页
- **WHEN** localStorage 中存在有效 token 且用户访问 `/login`
- **THEN** 自动跳转到 `/admin/#/overview`

### Requirement: 路由守卫

Admin 应用 SHALL 在路由层检查认证状态，未认证用户访问任何受保护页面时自动跳转到登录页。

#### Scenario: 未认证用户访问受保护页面
- **WHEN** localStorage 中无 token 且用户访问 `/admin/#/overview` 等页面
- **THEN** 自动重定向到 `/login`

#### Scenario: Token 过期处理
- **WHEN** API 调用返回 401
- **THEN** 清除 localStorage 中的 token，跳转到登录页

### Requirement: Token 管理

Admin 应用 SHALL 封装 token 的存取逻辑，提供统一的 `getToken` / `setToken` / `clearToken` 工具函数。

#### Scenario: API 请求携带 token
- **WHEN** 发起任何 `fetch` 请求到 `/auth/*` 或 `/admin/*` 路径
- **THEN** 请求头包含 `Authorization: Bearer <token>`

#### Scenario: 登出
- **WHEN** 用户点击登出按钮
- **THEN** 清除 localStorage 中的 token，跳转到登录页

### Requirement: 用户管理页面

Admin 应用 SHALL 在 `/admin/#/users` 路由提供用户管理页面，仅 `admin` 角色用户可访问。

#### Scenario: 用户列表展示
- **WHEN** admin 用户访问用户管理页面
- **THEN** 展示用户列表（用户名、角色、状态、最后登录时间）

#### Scenario: 新建用户
- **WHEN** admin 用户填写新用户的用户名、密码、角色并提交
- **THEN** 调用 `POST /admin/users`，成功后列表刷新

#### Scenario: 非 admin 访问用户管理页面
- **WHEN** trader 角色用户访问 `/admin/#/users`
- **THEN** 页面显示无权限提示（或菜单项隐藏）

### Requirement: 导航菜单权限适配

Admin 应用下拉导航菜单 SHALL 根据当前登录用户的角色显示/隐藏菜单项。

#### Scenario: Admin 角色查看完整菜单
- **WHEN** admin 用户登录
- **THEN** 导航菜单显示同步管理、用户管理等所有入口

#### Scenario: Trader 角色查看受限菜单
- **WHEN** trader 用户登录
- **THEN** 导航菜单不显示用户管理入口
