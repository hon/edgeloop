# @hon/edgeloop-admin

> Edgeloop 运维管理后台前端应用。提供 JWT 登录、数据同步管理、用户管理等运维界面。

## 快速开始

```bash
# 开发模式（热重载，代理到 orchestrator 后端）
pnpm admin:dev

# 构建生产版本
pnpm --filter @hon/edgeloop-admin build
```

### 使用

1. 启动 orchestrator 服务：`pnpm orchestrator:dev`
2. 执行 seed 脚本创建 admin 用户：`SEED_ADMIN_PASSWORD=admin123 tsx scripts/seed-admin-user.ts`（密码需与登录页预填的 `admin123` 一致）
3. 打开 `http://localhost:4000/admin/`，使用 admin 账户登录（vite dev 环境下登录页会预填默认账号 `admin / admin123` 并提示，生产构建不显示）
4. 登录后顶栏右侧显示当前用户名与「退出」按钮：退出会调用 `POST /auth/logout`（失败忽略）并清除本地 token 与用户名；同步进行中退出会先弹确认框

## API 概览

### 认证工具

| 导出 | 说明 |
|------|------|
| `getToken()` | 获取存储的 JWT token |
| `setToken(token)` | 存储 JWT token 到 localStorage |
| `getUsername()` | 获取当前登录用户名（顶栏展示用） |
| `setUsername(username)` | 记录当前登录用户名 |
| `clearToken()` | 清除 token 与用户名（登出 / 401 自动登出） |
| `authHeaders()` | 返回 `{ Authorization: 'Bearer <token>' }` 请求头 |
| `isAuthenticated()` | 判断是否已登录（token 存在） |
| `getUserRole()` | 从 token 解码用户角色（前端展示用） |

### 页面组件

| 页面 | 路径 | 说明 |
|------|------|------|
| `Login` | `/login` | JWT 登录页，authed 时自动跳转 |
| `SyncOverview` | `/overview` | 数据同步总览 |
| `ExchangeDetail` | `/sync` | 各数据源同步详情 |
| `SyncConfig` | `/config` | 同步配置管理 |
| `SyncLogs` | `/logs` | 同步日志查看 |
| `Users` | `/users` | 用户管理（仅 admin 角色可见） |

## 关联文档

- [Admin 登录凭据引导与退出](../../../../openspec/specs/apps--admin--auth/spec.md)
- [Admin 认证 UI 规范](../../../../openspec/changes/archive/2026-06-28-add-orchestrator-user-auth/specs/apps--admin--auth-ui/spec.md)
- [JWT 认证与用户管理规范](../../../../openspec/changes/archive/2026-06-28-add-orchestrator-user-auth/specs/ai-orchestrator--server--auth/spec.md)
- [系统架构总览](../../../../openspec/specs/global/architecture-overview.md)
