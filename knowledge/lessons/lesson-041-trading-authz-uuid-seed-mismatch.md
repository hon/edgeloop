---
topic: dev-seed-uuid-column-mismatch
related_skills: [doc-reviewer]
gotcha: "dev 环境下若 DB 列是 UUID（REFERENCES users(id)）而 DEFAULT_USER_ID / seed 脚本写入的是非 UUID 字符串（如 'dev-user'），INSERT 会静默失败或报类型错误。修复根因是 seed 脚本必须产出与列类型匹配的 UUID 用户，并把该 UUID 回显给调用方配置，而非在路由层用默认值绕开。"
---

# dev 默认用户 UUID 与 UUID 列类型不匹配导致写入失败

## 上下文

`trading-authz-extension` 变更将 `services/trading` 的 `strategies` / `pretrade` 路由对齐到
`summary` 的 Bearer JWT 鉴权模式。前期 proposal 文档基于"真空假设"声称需要调整
`strategies.user_id` 的类型，并计划用 `DEFAULT_USER_ID` 兼容模式兜底 dev 写入。

## 问题

dev 环境下创建策略 / 盘前模版时，INSERT 失败。根因：

- `strategies.user_id` 在建表 DDL（`sync-engine/001-init.sql`）里**已经是**
  `UUID NOT NULL REFERENCES users(id)`；
- 旧代码用 `defaultUserId`（来自 `DEFAULT_USER_ID` 环境变量）直接写入该列，
  而 `.env.example` 误导"留空即自动注入 dev-user"，实际填入的是字符串 `'dev-user'`
  （非 UUID）；
- PostgreSQL 拒绝把 `'dev-user'` 写入 `UUID` 列 → INSERT 报错。

`pretrade_*.user_id` 才是真正需要升 UUID 的（`VARCHAR(128)` 无 FK）。

## 根因

seed 脚本 `scripts/seed-admin-user.ts` 只 seed 了 `admin` 用户，没有产出可被
`DEFAULT_USER_ID` 引用的 UUID dev 用户；文档与代码对"dev-user 究竟是用户名还是 UUID"
存在认知错位。同时 proposal 评审**没有深潜真实 DDL**，导致把已正确的
`strategies.user_id` 当成待修复项，浪费了一轮设计。

## 解决方案

1. `scripts/seed-admin-user.ts` 增 seed `dev-user`，并用 `RETURNING id` 回显其 UUID，
   提示配置到 `DEFAULT_USER_ID`；
2. `.env.example` / `README.md` 修正说明：`DEFAULT_USER_ID` 必须是 `users` 表存在的
   UUID，不再写"留空即注入 dev-user"；
3. `pretrade_*.user_id` DDL 升 `UUID NOT NULL REFERENCES users(id)`，`migrate-pretrade-userid-to-uuid.ts`
   把老数据空串回退到 dev-user 后改列类型加 FK；
4. 路由层彻底移除 `defaultUserId` 注入，统一走 `requireAuth` 从 JWT 取 `userId`。

## 排查清单（dev 下 INSERT 报 UUID / 类型错误时）

1. 先 `codegraph` / grep 真实 DDL，确认列类型——**不要信 proposal 文档说"是 VARCHAR"**；
2. 检查 `DEFAULT_USER_ID`（或任何写入该列的默认值）是否为合法 UUID；
3. 检查 seed 脚本是否产出了该 UUID 用户并 `RETURNING id` 回显；
4. 老表迁移：先回填孤立行到合法 UUID，再 `ALTER COLUMN ... TYPE UUID USING col::uuid`。

## 关联经验

- `doc-reviewer` 铁律：评审前必须深潜项目真相（DDL / 架构总览 / codegraph），绝不在真空里评审文档；
  本次若早深潜，可省去一轮错误的 `strategies.user_id` 类型改造。
- `summary-auth-hardening`：Bearer JWT + 越权 403 隔离模式的源头变更，本变更是其下游对齐。
