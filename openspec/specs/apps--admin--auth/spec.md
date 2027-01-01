# apps--admin--auth Specification

## Purpose

Admin 管理后台的登录凭据引导与登录态退出：开发环境下提示默认账号，登录后在顶栏显示当前用户并提供退出登录。

## Requirements

### Requirement: 开发环境登录页预填并提示默认凭据

当 Admin 前端以开发模式运行（`import.meta.env.DEV === true`）时，登录页 SHALL 预填用户名 `admin` 与密码 `admin123`，并显示一行说明这是开发环境默认账号的提示文字。生产构建（`import.meta.env.DEV === false`）下 MUST NOT 预填，也 MUST NOT 显示任何默认凭据提示。

#### Scenario: 开发模式显示默认凭据
- **WHEN** 以开发模式（vite dev）打开 Admin 登录页
- **THEN** 用户名输入框值为 `admin`，密码输入框值为 `admin123`，页面显示默认账号提示文字

#### Scenario: 生产构建不提示
- **WHEN** 以生产构建产物打开 Admin 登录页
- **THEN** 用户名与密码输入框均为空，页面没有默认账号提示文字

### Requirement: 登录时记录当前用户名

登录成功后，前端 SHALL 将响应体 `user.username` 与 JWT token 一并保存在本地存储，供界面显示当前用户；清除凭据（退出登录或 401 自动登出）时 MUST 同时清除用户名。

#### Scenario: 登录成功保存用户名
- **WHEN** 用户在登录页提交正确的用户名与密码
- **THEN** 本地存储保存 token 与用户名，并跳转到总览页

#### Scenario: 清除凭据同时清除用户名
- **WHEN** 用户退出登录，或任一 API 返回 401 触发自动登出
- **THEN** 本地存储中的 token 与用户名一并被移除

### Requirement: 顶栏显示当前用户名并提供退出入口

已登录后的任意页面，顶栏右侧（健康状态指示之后）SHALL 显示当前用户名，并提供「退出」按钮。

#### Scenario: 顶栏显示用户名
- **WHEN** 已登录用户进入任意后台页面
- **THEN** 顶栏右侧显示当前登录用户名与「退出」按钮

#### Scenario: 未取到用户名时不渲染用户区
- **WHEN** 本地存储中没有用户名（如旧会话）
- **THEN** 顶栏不显示用户名文本，仍保留「退出」按钮

### Requirement: 退出登录流程

点击「退出」按钮后，前端 SHALL 调用 `POST /auth/logout`（无状态 JWT，服务端返回 204），随后清除本地凭据并跳转到登录页。若调用失败或网络不可达，MUST 仍清除本地凭据并跳转登录页；若同步任务正在进行（`window.__syncRunning` 为真），MUST 先弹出确认框，取消则中止退出。

#### Scenario: 正常退出
- **WHEN** 用户点击「退出」且当前没有同步任务在运行
- **THEN** 前端调用 `POST /auth/logout`，清除本地 token 与用户名，页面跳转到登录页

#### Scenario: 同步进行中退出需确认
- **WHEN** 同步任务正在进行且用户点击「退出」
- **THEN** 弹出确认框；用户取消则不退出，用户确认则按正常退出流程执行

#### Scenario: 退出接口失败仍完成本地登出
- **WHEN** 用户点击「退出」但 `POST /auth/logout` 返回错误或网络失败
- **THEN** 前端仍清除本地 token 与用户名并跳转到登录页
