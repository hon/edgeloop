# Tasks

## 1. 凭据存取与登录页默认提示

- [ ] 1.1 `src/apps/admin/web/src/auth/token.ts`：新增 `USERNAME_KEY = 'edgeloop_username'`、`setUsername(username: string): void`、`getUsername(): string | null`（带 TSDoc，风格同 `getToken`）；`clearToken()` 中一并 `localStorage.removeItem(USERNAME_KEY)`。验证：`pnpm --filter @hon/edgeloop-admin typecheck` 通过
- [ ] 1.2 `src/apps/admin/web/src/pages/Login.tsx`：`const isDev = import.meta.env.DEV`；`useState(isDev ? 'admin' : '')` / `useState(isDev ? 'admin123' : '')`；表单下方 `isDev && <div style={styles.hint}>开发环境默认账号：admin / admin123</div>`；登录成功后 `setToken(data.token); setUsername(data.user.username)`。验证：`typecheck` 通过
- [ ] 1.3 新增 `src/apps/admin/web/src/pages/Login.test.tsx`：渲染后断言用户名/密码输入框值为 `admin`/`admin123` 且提示文字可见；`vi.stubEnv('DEV', false)` 渲染断言两输入框为空且无提示文案，`afterEach` 恢复 env。验证：`pnpm --filter @hon/edgeloop-admin test` 通过

## 2. 顶栏用户名与退出

- [ ] 2.1 `src/apps/admin/web/src/components/layout/Header.tsx`：Props 增加 `username?: string`、`onLogout?: () => void`；右侧状态区之后，`username` 存在时渲染用户名文本，`onLogout` 存在时渲染「退出」按钮（内联样式与现有风格一致）。验证：`typecheck` 通过
- [ ] 2.2 `src/apps/admin/web/src/components/layout/Header.test.tsx`：补 3 个用例 —— 显示用户名、点击「退出」触发 `onLogout`、不传 `username` 时不渲染用户名文本但退出按钮仍在。验证：`pnpm --filter @hon/edgeloop-admin test` 通过
- [ ] 2.3 `src/apps/admin/web/src/App.tsx`：`handleLogout` —— `window.__syncRunning` 为真时 `window.confirm('同步任务正在进行中，退出后后台会自动暂停同步')`，取消则 return；`fetch('/auth/logout', { method: 'POST', headers: authHeaders() }).catch(() => {})`；`clearToken()`；`navigate('/login', { replace: true })`。`<Header ... username={getUsername() ?? undefined} onLogout={handleLogout} />`。验证：`typecheck` 通过

## 3. 集成验证

- [ ] 3.1 `pnpm --filter @hon/edgeloop-admin test` 全部通过（含新增 Login/Header 用例）；`pnpm --filter @hon/edgeloop-admin typecheck` 通过
- [ ] 3.2 `pnpm --filter @hon/edgeloop-admin build` 成功，并确认 `dist/` 产物正常生成；源码中默认凭据文案仅出现在 `import.meta.env.DEV` 条件块内
- [ ] 3.3 浏览器手测（`http://localhost:5176/admin/`）：登录页预填 `admin`/`admin123` → 登录成功 → 顶栏显示 `admin` +「退出」→ 点击退出回到登录页 → 本地存储 `edgeloop_token` 与 `edgeloop_username` 均已清除
