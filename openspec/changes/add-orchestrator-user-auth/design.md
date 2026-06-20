## Context

编排层当前使用单一 API Key 认证（`ORCHESTRATOR_API_KEY` 环境变量 + `X-API-Key` 请求头），无用户概念。架构概述 §6.3 已定义 `ToolDefinition.requiredRole`（`user` / `analyst` / `trader` / `admin`），架构概述 §6.2 已定义人机环确认流程——这两者隐含需要用户身份系统，当前仅缺实现。

系统使用 PostgreSQL（docker-compose 中的 `timescale/timescaledb:latest-pg17`）作为共享数据库，sync-engine 已有迁移机制（`src/data-storage/sync-engine/migrations/`）。编排层通过 `PgWriter` 访问同一 PG 实例。前端 admin 应用（`src/apps/admin/web/`）已有同步管理界面，通过 `ai-orchestrator/server/` 路由与后端通信。

本设计为 Phase 2 的增量变更：在现有编排层骨架上，将认证从玩具级 API Key 升级为最小可用的 JWT 用户系统。

## Goals / Non-Goals

**Goals:**
- 每个 HTTP 请求携带可验证的用户身份（userId + role）
- 后续业务开发（策略管理、打分表、日志）可直接使用 `request.user`，无需关心认证细节
- 管理员可创建/管理用户
- 开发模式向后兼容（`JWT_SECRET` 未设置时自动注入 dev-user）
- 数据库 schema 预埋扩展槽（组织 ID、metadata JSONB），未来叠加多租户/SSO 无需改表

**Non-Goals:**
- 不实现用户自主注册、邮箱验证、密码重置（L2 功能）
- 不实现 OAuth / SSO 集成（L3 功能）
- 不实现 refresh token / sliding session
- 不实现登录限流（rate-limit）
- 不改变 Scanner 或 Engine 的认证方式——它们信任编排层传递的 userId
- 不新增独立服务或进程

## Decisions

### D1: 认证点唯一化 — 编排层是唯一 JWT 校验者

**选择**: 仅 `ai-orchestrator` 校验 JWT，下层（Scanner、Engine）通过 gRPC metadata / HTTP header 接收 `x-user-id`，不做二次校验。

**备选**: 每层各校验 JWT（需要共享 JWT 密钥，增加泄密面；违反依赖规则——下层不应 import 用户概念）。

**理由**: 单一认证源（Single Source of Truth）降低安全面，Phase 4 引入 AI Agent 时，Agent 可代表用户调用工具——下游层不感知调用者是人还是 AI，只需知道 userId。

### D2: 密码 hash — bcrypt

**选择**: `bcrypt`，salt rounds = 12。

**备选**: `scrypt`（内存硬性消耗，配置更复杂）、`argon2`（最新标准，但 Node.js 原生支持不如 bcrypt 成熟）。

**理由**: bcrypt 是 Node.js 生态中最广泛使用、最经过安全审查的密码 hash 方案。12 rounds 符合 OWASP 2023 建议，在安全性和登录延迟（~100ms）之间取得平衡。

### D3: JWT 签名算法 — HS256

**选择**: HS256（对称加密），密钥长度 ≥ 256 bit。

**备选**: RS256（非对称，需要管理公私钥对）。

**理由**: 当前仅一个服务（编排层）签发和校验 JWT，对称算法足够且更简单。未来如需多个服务独立验 JWT，再升级到 RS256。

### D4: Token 传输 — Bearer Token（非 Cookie）

**选择**: `Authorization: Bearer <token>` 头。

**备选**: `httpOnly` cookie（需 CSRF 保护；不利于 API 客户端调用）。

**理由**: 交易系统未来有 API 客户端场景（CLI、Python 脚本），Bearer token 通用性更好。Phase 2 无 CSRF 风险（非 cookie 认证）。

### D5: Token 过期策略 — 24h 固定过期，无 refresh token

**选择**: access token 24h 过期，过期后需重新登录。

**备选**: access token 15min + refresh token 7d（更安全但实现复杂度高）。

**理由**: MVP 阶段简化实现。24h 兼顾安全性与用户体验。后续按需添加 refresh token。

### D6: 数据表位置 — 编排层自有迁移

**选择**: 在 `src/ai-orchestrator/server/migrations/` 中创建 `002-users.sql`，与 sync-engine 共享 PG。

**备选**: 将 users 表放入 sync-engine 的 `001-init.sql`（语义混乱——用户管理与数据同步无关）。

**理由**: 用户数据属于编排层业务数据，不应混入数据存储层。两个子系统共享同一个 PG 实例，但各自管理自己的 schema。

### D7: 兼容模式 — JWT_SECRET 未设置时自动开发模式

**选择**: `JWT_SECRET` 环境变量未设置时，中间件注入 `{ userId: 'dev-user', role: 'admin' }`，所有请求免认证。

**理由**: 保证现有 dev 流程（`pnpm dev`）不中断。`ORCHESTRATOR_API_KEY` 可安全废弃。

## Risks / Trade-offs

- **[R1] JWT 无状态性** — Token 签发后无法主动失效（无服务端黑名单）。→ 缓解：24h 短过期时间降低泄露窗口；后续可添加 refresh token + 黑名单。
- **[R2] 单点故障** — 编排层宕机则所有用户无法登录。→ 可接受：编排层本身已是单点入口，无状态 JWT 使其重启后立即恢复服务。
- **[R3] 密码强度不足** — MVP 不做密码复杂度校验，用户可能设置弱密码。→ 缓解：初始用户由管理员通过 admin UI 创建；`bcrypt` 防止数据库泄露还原明文。
- **[R4] bcrypt 阻塞事件循环** — bcrypt 是 CPU 密集型同步运算。→ 缓解：登录不是高频操作（人均数次/天），10 rounds 在毫秒级完成；后续可改用 `bcrypt` 异步版本或 `bcryptjs`。

## Migration Plan

1. 部署 `002-users.sql` 迁移（幂等 CREATE IF NOT EXISTS）
2. 部署新代码（`jwt.ts` + `auth.ts` 升级 + `auth.ts` 路由）
3. 执行 `scripts/seed-admin-user.ts` 创建初始 admin 用户
4. 设置环境变量 `JWT_SECRET`（生产）；开发环境保持未设置以使用兼容模式
5. 移除旧环境变量 `ORCHESTRATOR_API_KEY`
6. 前端部署（含登录页）

**回滚**: 若生产出问题，设置 `JWT_SECRET=''` 触发兼容模式，所有请求恢复免认证临时放行。

## Open Questions

- 无。所有设计决策已在上述 D1-D7 中记录。
