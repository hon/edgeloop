# Proposal

## Why

Admin 后台的登录链路有两个体验缺口：

1. **默认凭据无处可查** — 新建环境只有 `scripts/seed-admin-user.ts`（且必须显式传 `SEED_ADMIN_PASSWORD`），登录页既不提示也不预填，只能翻脚本或查库。
2. **登录后无法退出** — 顶栏没有任何用户信息或退出入口；JWT 存在 localStorage、有效期 24h，想登出只能手动清站点数据或等过期。

## What Changes

**登录页默认凭据提示（开发环境限定）**

- `src/apps/admin/web/src/pages/Login.tsx`：当 `import.meta.env.DEV` 为真时，预填用户名 `admin` / 密码 `admin123`，并在表单下方显示一行提示「开发环境默认账号：admin / admin123」。
- 生产构建（`vite build`）下 `import.meta.env.DEV` 为 `false`：不预填、不显示提示。
- 范围外：不新增服务端端点、不改 seed 脚本、不做强制改密。

**退出登录 + 当前用户名**

- `src/apps/admin/web/src/auth/token.ts`：登录时记录用户名（与 token 同存 localStorage），`clearToken()` 一并清除；新增 `getUsername()`。
- `src/apps/admin/web/src/components/layout/Header.tsx`：右侧（健康状态之后）显示当前用户名 +「退出」按钮，新增 `username` / `onLogout` 可选 props。
- `src/apps/admin/web/src/App.tsx`：实现 `handleLogout` —— 同步进行中（`window.__syncRunning`）先 `window.confirm` 确认；随后 `POST /auth/logout`（失败忽略）→ `clearToken()` → 跳转 `/login`。
- 401 自动登出路径（`api/sync.ts` 的 `handleAuthError`）保持不变，`clearToken` 一并清用户名。

**不包含**：服务端 token 黑名单 / 撤销（无状态 JWT，24h 自然过期）、多标签页同步登出、强制改密。

## Capabilities

### New Capabilities

- `apps--admin--auth`: Admin 后台登录页的默认凭据提示（仅 dev）与登录后的用户标识/退出登录行为。

### Modified Capabilities

（无）

## Impact

| 文件 | 变更 |
|------|------|
| `src/apps/admin/web/src/pages/Login.tsx` | dev 环境预填默认凭据 + 提示行；登录成功记录用户名 |
| `src/apps/admin/web/src/auth/token.ts` | 新增用户名存取，`clearToken()` 同时清用户名 |
| `src/apps/admin/web/src/components/layout/Header.tsx` | 新增用户名显示与退出按钮（可选 props） |
| `src/apps/admin/web/src/App.tsx` | 传入用户名、实现 `handleLogout` |
| `src/apps/admin/web/src/components/layout/Header.test.tsx` | 补用户名/退出按钮断言 |

无后端改动、无依赖新增。前端 dev 验证入口：`http://localhost:5176/admin/`。
