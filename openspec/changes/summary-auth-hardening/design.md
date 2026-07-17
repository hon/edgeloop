# Design — summary-auth-hardening

## Context

动态交易总结功能（Phase A/B）已在 `services/trading` 聚合进程内落地：`summary.ts` 提供模板/总结/round-trips 的 CRUD，`pretrade.ts` 等同进程。这些路由当前统一用 `DEFAULT_USER_ID` 环境变量注入 `trader_id`，**没有任何 JWT 鉴权**。

`ai-orchestrator/server/src/{middleware/auth.ts, auth/jwt.ts}` 持有 `requireAuth` / `requireRole` / `verifyToken` / `signToken`，但其所在的 `ai-orchestrator` 是**上层**。按设计文档 §5 静态依赖规则，下层 `services/trading` **不可反向 import 上层**，因此 trading 不能复用 orchestrator 的鉴权代码。

`JwtPayload` / `UserRole` / `FastifyRequest` 的 `user` 扩展已位于 `shared/core-types`（`@hon/edgeloop-types`），鉴权只差「中间件 + 签发/校验函数」这一层。

## Goals / Non-Goals

**Goals:**
- 在 `shared/` 新建独立 workspace 包 `@hon/edgeloop/shared-auth`，承载 `requireAuth` / `requireRole` / `verifyToken` / `signToken`。
- `ai-orchestrator` 删除本地 auth 文件，统一从 `@hon/edgeloop/shared-auth` 引用。
- `services/trading` 的 summary 路由接入 `requireAuth`，从 JWT 解析 `trader_id` 替换 `defaultUserId` 注入。
- 补越权 403 测试，使设计文档 §6 的越权场景成立。
- 保持 dev 环境无 JWT 时仍可运行（向后兼容现有 `dev-user` 模式）。

**Non-Goals:**
- 不改 `JwtPayload` / `UserRole` 结构（已在 core-types）。
- 不引入新的角色模型或权限矩阵（沿用 `admin`/`trader`/`analyst`/`user`）。
- 不改 settler 的 `trader_id` 来源（settler 侧本期仍取单一操作主体 ID，§7:4 已明确）。
- 不做归档链路事件发布点（§7:6 已从本期移除）。

## Decisions

### D1 — 新建 `@hon/edgeloop/shared-auth` 包（非塞进 core-types）

`shared/` 现有 `core-types` / `errors` / `grid-engine` / `proto` / `telemetry` / `ui` 均为独立 workspace 包（各自 package.json + 构建）。鉴权是一块**独立关注点**，且依赖 `jsonwebtoken`（core-types 目前不依赖它）。新建包而非塞入 core-types，避免给所有 core-types 消费者强加 jsonwebtoken 依赖。

- 包名：`@hon/edgeloop/shared-auth`，目录 `src/shared/auth/`。
- 导出：`requireAuth`、`requireRole`、`verifyToken`、`signToken`，以及重导出 `JwtPayload` / `UserRole` 类型（便利）。
- 依赖：`@hon/edgeloop-types`（workspace:*）、`jsonwebtoken` + `@types/jsonwebtoken`。

### D2 — 下沉整个 `jwt.ts` + `middleware/auth.ts`，不拆半

设计文档 §7:4 点名下沉 `requireAuth` / `verifyToken`。`signToken` 与 `verifyToken` 同处 `auth/jwt.ts`，`requireRole` 依赖 `requireAuth` 注入的 `request.user`。把它们整体下沉，保持 jwt.ts 完整，**避免把同一文件拆成「shared 半 + orchestrator 半」**造成维护分裂。orchestrator 的 `auth.ts` 路由仍留在本地（它包含登录/用户管理业务逻辑，属于 orchestrator 域），只把工具函数 import 改为 shared。

### D3 — dev 回退用户 ID 可配置（`DEFAULT_USER_ID` 环境变量）

现有 `requireAuth` 在 `!JWT_SECRET && NODE_ENV !== 'production'` 时硬编码注入 `{ userId: 'dev-user', role: 'admin' }`。但 trading 的 `trader_id` 是 `UUID REFERENCES users(id)`，`'dev-user'` 字符串会破坏外键约束。

**决策**：dev 回退用户 ID 改为 `process.env.DEFAULT_USER_ID ?? 'dev-user'`，role 仍为 `'admin'`。
- `services/trading` 继续设置 `DEFAULT_USER_ID=<真实UUID dev用户>`（现有代码已强制要求该变量），dev 无 JWT 时 `request.user.userId` 即为该 UUID，外键不破。
- `ai-orchestrator` 测试环境若不设 `DEFAULT_USER_ID`，回退为 `'dev-user'`，与其现有 `auth.test.ts` / `jwt.test.ts` 行为兼容（这些测试主要覆盖 JWT 校验逻辑与 401/403，不依赖具体 dev userId 值）。

### D4 — trading summary 路由：`requireAuth` 作为 preHandler + 解析 `trader_id`

`summary.ts` 改为从 `request.user.userId` 取 `trader_id`（JWT 的 `sub`，即 `users.id` UUID）；不再使用 `defaultUserId` 注入参数。

- 所有 summary 路由加 `preHandler: requireAuth`。
- 路由内用 `const traderId = request.user!.userId`（requireAuth 保证非空）。
- `SummaryRoutesOpts` 去掉 `defaultUserId`，改为注入 `requireAuth` 中间件（通过 plugin 形式传入，或在路由注册处统一包一层）。
- 因是 JWT 优先 + dev 回退注入，无需改动 settler（`DEFAULT_USER_ID` 仍由 `index.ts` 注入 settler 构造，settler 侧不变）。

> **越权隔离保证**：所有 `WHERE trader_id = ${traderId}` 过滤来自 JWT 解析值，调用方无法伪造他人 `trader_id`（除非持有他人合法 JWT，而那属于凭证泄露范畴，本期不处理）。

### D5 — orchestrator import 迁移（机械替换）

`ai-orchestrator/server/src/` 内 8+ 文件引用 `requireAuth`/`requireRole`/`signToken`/`verifyToken`：
- `routes/auth.ts`、`routes/admin.ts`、`routes/engine.ts`：import 路径 `../auth/jwt` → `@hon/edgeloop/shared-auth`，`../middleware/auth` → `@hon/edgeloop/shared-auth`。
- 删除 `src/ai-orchestrator/server/src/middleware/auth.ts` 与 `src/ai-orchestrator/server/src/auth/jwt.ts`。
- 测试 `auth.test.ts` / `jwt.test.ts`：import 改为从 `@hon/edgeloop/shared-auth` 引用（或保留在 orchestrator 内作为 shared auth 的集成测试，import 路径更新即可）。

### D6 — 依赖与构建归属

- `jsonwebtoken` + `@types/jsonwebtoken` 从 `ai-orchestrator/server` 的 dependencies 移除，改到 `@hon/edgeloop/shared-auth` 的 dependencies。
- `service-trading` 新增 `@hon/edgeloop/shared-auth: workspace:*`（间接获得 jsonwebtoken，无需直接依赖）。
- shared-auth 使用与 core-types 一致的 `tsup` 构建（产出 cjs/esm/dts）。

## Risks / Trade-offs

- **[Risk] orchestrator 测试因 import 迁移失败** → 迁移是机械替换，且 shared-auth 保留完全相同的导出签名；迁移后跑 `pnpm --filter @hon/edgeloop/orchestrator test` 验证。
- **[Risk] dev 回退改 `DEFAULT_USER_ID` 影响 orchestrator 现有 dev 行为** → orchestrator 现有不依赖具体 dev userId 值；若其 DB 有 `dev-user` 行而 trading 用 UUID，两者独立进程独立库，互不影响。mitigation：仅 trading 设 `DEFAULT_USER_ID` 为真实 UUID。
- **[Risk] 生产环境 trading 未配 JWT_SECRET 时所有请求 401** → 这是期望行为（生产必须鉴权）；部署文档需注明 trading 服务必须设 `JWT_SECRET`。
- **[Trade-off] 把 `signToken` 一并下沉** → 轻微超出设计文档点名范围，但避免 jwt.ts 分裂，净收益为正（YAGNI 不反对「保持模块完整」）。

## Migration Plan

1. 新建 `src/shared/auth/` 包 + 实现，构建验证。
2. 改 `ai-orchestrator` import，删本地 auth 文件，跑 orchestrator 测试。
3. 改 `service-trading` 依赖 + summary 路由接入 `requireAuth`。
4. 新增 trading 越权 403 测试，跑全量。
5. 回滚：若 shared-auth 引入问题，`git revert` 该变更即可；orchestrator 与 trading 均可在 revert 后回到本地 auth 版本（保留 git 历史）。

## Open Questions

- 无。设计文档 §7:4 已明确分层前置任务与下沉范围，本设计为其落地方案。
