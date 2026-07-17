## Why

`services/trading` 下 `strategies` / `pretrade` 两个路由模块至今未接入鉴权，而 `summary` 已在 Phase C 完成 Bearer JWT + 越权 403 隔离。三类私人资源（策略、盘前检查、总结）性质相同，安全边界却不一致：用户 A 访问用户 B 的总结被 403 拦住，但访问 B 的策略 / 盘前模板 / 盘前检查**完全无拦截**（所有人共享同一 `DEFAULT_USER_ID`，等价全局公开可读写）。

此外，深潜发现一个**已存在的实时 bug**：`strategies.user_id` 在数据库真相源（`sync-engine/001-init.sql:184`）已是 `UUID NOT NULL REFERENCES users(id)`，但 `strategies.ts` 路由代码仍在用 `defaultUserId`（默认 `'dev-user'` 字符串）写入该列；dev 默认配置（`JWT_SECRET` 留空 + `DEFAULT_USER_ID` 留空/`dev-user`）下 INSERT 因类型/FK 冲突**直接失败**。`.env.example` 还误导写"留空即注入 dev-user"，与 UUID 列矛盾。本变更一并根治。

## What Changes

- `strategies` 路由接入 `requireAuth` preHandler，`owner` 从 `request.user.userId`（UUID）解析；列表/详情/更新路由补 `WHERE user_id =` 过滤，再拆 404（不存在）/403（存在但 owner 不符）。**不改建表**（`user_id` 已是 UUID FK，位于 sync-engine）。
- `pretrade` 路由接入 `requireAuth`，所有单资源路由拆 404/403；内联 DDL 的 `user_id VARCHAR(128)` 改为 `UUID REFERENCES users(id)`（含历史 `ADD COLUMN` 语句幂等兼容）。
- `index.ts` 去掉 `strategies`/`pretrade` 的 `defaultUserId` 注入。
- `scripts/seed-admin-user.ts` 增 seed 一个 `users` 表中的 UUID 用户（dev 用）；`.env.example` 与 trading 启动说明改为"dev `DEFAULT_USER_ID` 必须设为该 UUID"——根治 UUID 列写不进的现状 bug。
- 补 strategies/pretrade 越权 403 测试（mock `sql` + JWT 双 trader，复用 summary 模式）。

## Capabilities

### New Capabilities

（无新增 capability）

### Modified Capabilities

- `services--trading`: 策略 CRUD 与盘前检查 CRUD 路由从"无鉴权 + 共享 owner"升级为"Bearer JWT 鉴权 + 越权 403 隔离"，与 `summary` 同构；`pretrade_*` 表的 `user_id` 列由 `VARCHAR(128)` 升级为 `UUID REFERENCES users(id)`。

## Impact

- **代码**：`src/services/trading/server/{strategies,pretrade,index}.ts`、`src/services/trading/server/test/`、`scripts/seed-admin-user.ts`、`.env.example`。
- **数据库**：`pretrade_templates.user_id` / `pretrade_checks.user_id` 列类型变更（strategies 列不变）；跨服务 FK 依赖 `ai-orchestrator/002-users.sql` 的 `users` 表（已存在）。
- **依赖**：复用 `@hon/edgeloop/shared-auth`（`requireAuth` 已就绪），无新依赖。
- **兼容性**：dev 环境需配置 `DEFAULT_USER_ID` 为真实 UUID（seed 用户）；生产环境本就要求 `JWT_SECRET`，行为不变（匿名访问返回 401）。
- **不含**：`summary` 模块（已完成）、`strategy_id` 规范化（本期不动）、sync-engine `strategies` 建表（已就位）、`ai-orchestrator` `users` 表（已就位）。
