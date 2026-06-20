# 实施任务清单

> 基于 `design.md` 和 specs 的完整实施步骤。每步含实现代码和验证命令。

## 1. 共享类型 — User 身份类型

- [x] 1.1 新建 `src/shared/core-types/src/user.ts`
  - 定义 `UserRole` 类型 (`'admin' | 'trader' | 'analyst' | 'user'`)
  - 定义 `User` 接口 (id, username, displayName, role, email, isActive, createdAt, updatedAt, lastLoginAt)
  - 定义 `JwtPayload` 接口 (sub, role, iat, exp)
  - 定义 Fastify `request.user` module augmentation
  - **验证**: `pnpm --filter @hon/edgeloop/types exec tsc --noEmit`

- [x] 1.2 更新 `src/shared/core-types/src/index.ts`
  - 添加 `export type { User, UserRole, JwtPayload } from './user'`
  - **验证**: `pnpm --filter @hon/edgeloop/types exec tsc --noEmit`

## 2. 数据库 — users 表迁移

- [x] 2.1 创建 `src/ai-orchestrator/server/migrations/002-users.sql`
  - `CREATE TABLE IF NOT EXISTS users` 含所有字段 (UUID PK, username UNIQUE, password_hash, role CHECK, metadata JSONB, timestamps)
  - 索引: `idx_users_username`, `idx_users_role`
  - **验证**: 手动执行 `psql $DATABASE_URL -f src/ai-orchestrator/server/migrations/002-users.sql`

## 3. 认证逻辑 — JWT 工具与中间件

- [x] 3.1 安装依赖
  - `cd src/ai-orchestrator/server && pnpm add jsonwebtoken bcrypt && pnpm add -D @types/jsonwebtoken @types/bcrypt`
  - **验证**: `ls node_modules/jsonwebtoken node_modules/bcrypt`

- [x] 3.2 新建 `src/ai-orchestrator/server/src/auth/jwt.ts`
  - 实现 `signToken(userId: string, role: UserRole): string` — 签发 JWT，HS256，过期时间从 `JWT_SECRET` 和 `JWT_EXPIRES_IN` 读取
  - 实现 `verifyToken(token: string): JwtPayload` — 校验 JWT，失败抛异常
  - **验证**: 编写单元测试 `src/ai-orchestrator/server/src/auth/jwt.test.ts`，测试签发→校验往返、过期 token 拒绝、错误密钥拒绝。运行 `pnpm --filter @hon/edgeloop/orchestrator test`

- [x] 3.3 升级 `src/ai-orchestrator/server/src/middleware/auth.ts`
  - 将 `requireAuth` 从 `X-API-Key` 升级为 Bearer JWT
  - 保留兼容模式：`JWT_SECRET` 未设置时注入 `{ userId: 'dev-user', role: 'admin' }`
  - 新增 `requireRole(...allowedRoles)` 工厂函数
  - 导入 `import type { UserRole } from '@hon/edgeloop/types'` 和 `import { verifyToken } from '../auth/jwt'`
  - **验证**: 编写测试 `src/ai-orchestrator/server/src/middleware/auth.test.ts`，测试有效/无效/过期 token、角色匹配/不匹配、兼容模式

- [x] 3.4 新建 `src/ai-orchestrator/server/src/routes/auth.ts`
  - 实现 `POST /auth/login` — 接收 `{ username, password }`，查 users 表，bcrypt.compare，签发 JWT，更新 last_login_at，返回 `{ token, user }`
  - 实现 `GET /auth/me` — 从 `request.user.userId` 查用户，返回 User 对象
  - 实现 `POST /auth/logout` — 客户端丢弃 token 即可，服务端返回 204
  - 实现 `GET /admin/users` — admin 角色，查询所有用户，返回 `{ users: User[] }`
  - 实现 `POST /admin/users` — admin 角色，创建用户 (bcrypt hash 密码)，返回 User
  - 实现 `PUT /admin/users/:id` — admin 角色，更新用户字段，返回 User
  - 实现 `DELETE /admin/users/:id` — admin 角色，软删除 (is_active=false)，返回 204
  - Auth 路由需连接数据库：通过注入的 `getDb()` 获取 PgWriter 实例执行 SQL
  - **验证**: 编写集成测试 `src/ai-orchestrator/server/src/routes/auth.test.ts`，测试完整登录→token→访问流程

- [x] 3.5 更新 `src/ai-orchestrator/server/src/index.ts`
  - 导入 `registerAuthRoutes` 并在 `main()` 中调用 `await registerAuthRoutes(app)`
  - 添加启动时自动执行 users 表迁移逻辑（使用 `db.initialize()` 后的 db 实例执行 SQL）
  - **验证**: `pnpm --filter @hon/edgeloop/orchestrator build` 编译通过

## 4. 环境变量与配置

- [x] 4.1 更新 `.env.example`
  - 移除 `ORCHESTRATOR_API_KEY=your-secret-api-key`
  - 添加 `JWT_SECRET=your-256-bit-secret-change-in-production`
  - 添加 `# JWT_EXPIRES_IN=24h  # 可选，默认 24h`
  - **验证**: 检查文件内容

- [x] 4.2 新建 `scripts/seed-admin-user.ts`
  - 从环境变量读取 `DATABASE_URL`，连接 PG
  - bcrypt hash 密码，INSERT INTO users (admin 角色)
  - `tsx scripts/seed-admin-user.ts` 可重复执行（ON CONFLICT DO NOTHING）
  - **验证**: 执行脚本后 `psql -c "SELECT username, role FROM users"` 确认

## 5. 前端 — Admin 登录与认证

- [x] 5.1 新建 `src/apps/admin/web/src/auth/token.ts`
  - 实现 `getToken()` / `setToken(token)` / `clearToken()` / `authHeaders()`
  - 使用 `localStorage`，key 为 `edgeloop_token`
  - **验证**: `pnpm --filter @hon/edgeloop/admin-web exec tsc --noEmit`

- [x] 5.2 新建 `src/apps/admin/web/src/pages/Login.tsx`
  - 用户名/密码表单，调用 `POST /auth/login`
  - 成功后 `setToken(token)` + 跳转到 `/admin/#/overview`
  - 失败显示错误提示
  - 已登录时自动跳转
  - **验证**: 编写测试 `src/apps/admin/web/src/pages/Login.test.tsx`，mock fetch 测试登录成功/失败/跳转

- [x] 5.3 更新 `src/apps/admin/web/src/App.tsx`
  - 添加 `Login` 路由 `/login`
  - 添加路由守卫：无 token 时重定向到 `/login`
  - API 调用返回 401 时清除 token 并跳转
  - **验证**: `pnpm --filter @hon/edgeloop/admin-web test`

- [x] 5.4 更新 `src/apps/admin/web/src/api/sync.ts` 和所有 fetch 调用
  - 所有请求头添加 `...authHeaders()`
  - **验证**: 检查所有 fetch 调用点

## 6. 前端 — 用户管理页面

- [x] 6.1 新建 `src/apps/admin/web/src/pages/Users.tsx`
  - 用户列表表格（username, role, isActive, lastLoginAt）
  - 新建用户表单（AdminUserDialog 或内联表单）
  - 编辑/禁用用户操作
  - 调用 `/admin/users` CRUD 端点
  - **验证**: 编写测试 `Users.test.tsx`

- [x] 6.2 更新 `src/apps/admin/web/src/menu-config.ts`
  - 添加「用户管理」菜单项，路径 `/admin/#/users`，icon 用 `Users`
  - 根据 `request.user.role` 控制可见性（仅 admin 可见）
  - **验证**: 检查菜单配置，admin 登录后可看到菜单项

## 7. 验收测试

- [x] 7.1 端到端验证
  - 启动服务: `docker-compose up -d && cd src/ai-orchestrator/server && pnpm dev`
  - 执行 seed: `tsx scripts/seed-admin-user.ts`
  - curl 测试: `curl -X POST http://localhost:4000/auth/login -H 'Content-Type: application/json' -d '{"username":"admin","password":"..."}'`
  - curl 测试受保护路由: `curl http://localhost:4000/admin/users -H 'Authorization: Bearer <token>'`
  - 前端: 打开 `http://localhost:4000/admin/`，验证登录流程和用户管理页面
  - **验证**: 完整登录→管理用户→登出→重新登录 流程正常

---

## 自检清单

- [x] Spec coverage: 所有 `specs/*/spec.md` 中的 `### Requirement:` 在本 tasks 中均有对应任务
- [x] Placeholder scan: 所有代码示例不含 `// TODO` 或 `TBD`
- [x] Type consistency: `UserRole` 取值与 `ToolDefinition.requiredRole` 一致
- [x] Dependency order: 先 shared 类型 → 再 server auth → 最后前端，符合依赖关系
- [x] 兼容性: `JWT_SECRET` 未设置时 dev 模式正常工作
