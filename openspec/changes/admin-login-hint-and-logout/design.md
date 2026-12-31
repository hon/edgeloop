# Design

## Context

见 `proposal.md` → Why。与设计直接相关的现状：

- `pages/Login.tsx`：无默认值、无提示，成功后 `setToken(data.token)` 并 `navigate('/overview')`；登录响应含 `user: { id, username, role }`。
- `auth/token.ts`：`localStorage` 存 `edgeloop_token`，提供 `getToken/setToken/clearToken/authHeaders/isAuthenticated/getUserRole`。JWT payload 只有 `sub/role/iat/exp`，**不含用户名**。
- `components/layout/Header.tsx`：纯展示组件（`title` + 可选健康状态），内联 `styles` 对象，无 UI 库。
- `App.tsx`：`Sidebar` + `Header` + `renderPage()`；同步任务状态通过 `window.__syncRunning` 全局标志判断，`handleNavigate` 已用 `window.confirm` 做离开确认。
- `api/sync.ts`：`handleAuthError` 遇 401 调 `clearToken()` 并 `window.location.hash = '#/login'`。
- 后端已有 `POST /auth/logout`（`requireAuth` + 204 空操作），无需改动。

## Goals / Non-Goals

**Goals:**

- 开发环境登录页一键可进，且生产构建不留任何凭据提示。
- 顶栏可见当前用户 + 一键退出，退出后回到登录页且本地凭据清空。

**Non-Goals:**

- 服务端撤销 / token 黑名单、多标签页同步登出、强制改密、改动后端 auth 路由。
- 不引入 UI 组件库或新的状态管理。

## Decisions

### D1: 用户名从登录响应存入 localStorage，而不是解码 JWT 或请求 `/auth/me`

- 选择：`token.ts` 新增 `edgeloop_username` 存取，`Login` 成功时写入 `data.user.username`，`clearToken()` 同时清除。
- 备选 1：`/auth/me` 拉取 —— 每次进页面多一次请求 + loading 态；Header 变异步。
- 备选 2：解码 JWT —— payload 里没有 username，需要改 `shared/auth` 签发逻辑，扩大影响面。
- 理由：登录响应已经带回 username，零额外网络开销；显示用数据以本地存储为准，401/退出统一清理。

### D2: dev 判定用 `import.meta.env.DEV`（Vite 内置），不加自定义 env

- 选择：`Login.tsx` 里 `const isDev = import.meta.env.DEV`，为真则 `useState('admin')` / `useState('admin123')` 并渲染提示行。
- 备选：自定义 `VITE_SHOW_DEMO_LOGIN` —— 多一个需要维护的开关，且默认值仍然要写死；与「仅开发环境」的诉求等价但更啰嗦。
- 理由：`vite build` 时 `DEV === false`，条件保险被静态折叠，生产包里不会显示提示。

### D3: 退出流程集中在 `App.tsx` 的 `handleLogout`，Header 只收 props

- 选择：`Header` 增加可选 props `username?: string`、`onLogout?: () => void`；按钮只在传了 `onLogout` 时渲染。`App.tsx` 实现：
  1. `window.__syncRunning` 为真 → `window.confirm('同步任务正在进行中，退出后后台会自动暂停同步')`，取消则 return；
  2. `fetch('/auth/logout', { method: 'POST', headers: authHeaders() })`，用 `try/catch`（或 `.catch(() => {})`）吞掉失败；
  3. `clearToken()`（同时清用户名）→ `navigate('/login', { replace: true })`。
- 备选：在 Header 内部处理退出逻辑 —— 组件行为与全局状态耦合，测试更麻烦。
- 理由：退出涉及确认、网络、路由三件事，放页面容器层与现有 `handleNavigate` 模式一致；Header 保持纯展示（现有测试只断言展示行为）。

### D4: 401 自动登出路径不动

`handleAuthError` 仍然 `clearToken()` + `window.location.hash = '#/login'`。`clearToken()` 扩展为同时清 `edgeloop_username` 后，两条登出路径行为一致。

## Risks / Trade-offs

- [同步进行中退出后，后台同步由谁暂停？] → 沿用 `handleNavigate` 的既有文案与语义（后端扫描任务由服务端自行处理），本次不改行为。
- [旧会话没有 `edgeloop_username`] → Header 的 `username` 可空，为空时不渲染用户名文本（spec 已覆盖）。
- [dev 预填密码进 dev 构建产物] → 仅 `vite dev` 使用；`vite build` 后端托管产物不含。若暴露的 dev server 被他人访问，等同公开弱口令 —— 与「本机开发」定位一致，风险与现状（seed 默认 admin123）相同。
- [登录按钮点击后输入框被预填值覆盖？] → 不覆盖，用户仍可编辑（受控 state）。
