## 1. 环境前置：dev seed 用户根治 UUID 写入失败

- [x] 1.1 在 `scripts/seed-admin-user.ts` 中增加一个 dev UUID 用户的 seed（在现有 admin seed 之后，复用同一 `sql` 连接，`INSERT INTO users ... ON CONFLICT (username) DO NOTHING`，username 用 `dev-user`、role `admin`、返回其 `id`）。
  - 验证：`npx tsx scripts/seed-admin-user.ts`（需 `DATABASE_URL` + `SEED_ADMIN_PASSWORD`），输出含 `dev-user` 已就绪且打印其 UUID。
- [x] 1.2 修正 `.env.example`：删除"开发环境留空即自动注入 dev-user"的错误说明，改为"dev `DEFAULT_USER_ID` 必须设为 `users` 表中存在的 UUID（先运行 `scripts/seed-admin-user.ts` 获取 dev-user 的 UUID）"；`JWT_SECRET` 注释保留。
  - 验证：`grep -n "dev-user" .env.example` 不再出现"留空即注入"措辞。
- [x] 1.3 修正 `src/services/trading/README.md` 的 `DEFAULT_USER_ID` 说明：改为"dev 必填，值须为 `users` 表中存在的 UUID（运行 seed 脚本后取 dev-user 的 UUID）"，移除"无 auth 阶段的默认用户 ID"误导。
  - 验证：`grep -n "DEFAULT_USER_ID" src/services/trading/README.md` 说明已更正。

## 2. strategies 路由接入鉴权（纯代码，DDL 已就位）

- [x] 2.1 修改 `src/services/trading/server/strategies.ts`：`StrategiesRoutesOpts` 去掉 `defaultUserId` 字段；`strategiesRoutes` 加 `preHandler: requireAuth`（从 `@hon/edgeloop/shared-auth` 导入）；`POST` 写入 `user_id` 改取 `request.user!.userId`；`GET /strategies` 列表加 `WHERE user_id = ${request.user!.userId}`；`GET/PUT /strategies/:id` 加 `WHERE strategy_id = :id AND user_id = ${request.user!.userId}`，不存在→404、存在但 owner 不符→403（当前 GET 根本没查 user_id，需补）。补充 TSDoc。
  - 验证（单测，见步骤 4）：`pnpm --filter @hon/edgeloop/service-trading test strategies`。
- [x] 2.2 修改 `src/services/trading/server/index.ts`：注册 `strategiesRoutes` 时移除 `defaultUserId` 注入（保持 `sql` + `prefix`）。
  - 验证：grep 确认 `strategiesRoutes` 注册不再传 `defaultUserId`。

## 3. pretrade 路由接入鉴权 + DDL 升 UUID

- [x] 3.1 修改 `src/services/trading/server/pretrade.ts` 内联 DDL：`pretrade_templates.user_id` 与 `pretrade_checks.user_id` 列定义由 `VARCHAR(128) NOT NULL DEFAULT ''` 改为 `UUID REFERENCES users(id)`；删除旧 `ADD COLUMN IF NOT EXISTS user_id VARCHAR(128)` 语句（列由建表 DDL 创建，避免类型冲突）。保留其余 `ADD COLUMN` 幂等语句。
  - 验证：grep 确认 pretrade.ts 内 `user_id` 列定义含 `UUID REFERENCES users(id)`，无残留 `VARCHAR(128)` user_id 建列语句。
- [x] 3.2 pretrade 路由加 `requireAuth` + owner 过滤：所有 `GET/PUT/DELETE /api/pretrade/templates/:id` 与 `/api/pretrade/checks/:id` 改为先 `WHERE id = :id AND user_id = ${request.user!.userId}`，不存在→404、owner 不符→403；`POST` 写入 `user_id` 取 `request.user!.userId`；列表路由加 `WHERE user_id =`。补充 TSDoc。
  - 验证（单测，见步骤 4）：`pnpm --filter @hon/edgeloop/service-trading test pretrade`。
- [x] 3.3 存量迁移脚本（一次性）：新增 `scripts/migrate-pretrade-userid-to-uuid.ts` —— 先 `UPDATE pretrade_templates/pretrade_checks SET user_id = '<seed dev-user UUID>' WHERE user_id IS NULL OR user_id = '' OR user_id = 'dev-user'`，再 `ALTER TABLE ... ALTER COLUMN user_id TYPE UUID USING user_id::uuid, ADD CONSTRAINT ... FOREIGN KEY (user_id) REFERENCES users(id)`（空库 / `db:reset` 走内联 DDL 无需此步）。提供回滚注释。
  - 验证：`grep -n "user_id::uuid" scripts/migrate-pretrade-userid-to-uuid.ts` 存在；dry-run 在测试库确认不报错（可选）。

## 4. 越权 403 测试（mock sql + JWT 双 trader，复用 summary 模式）

- [x] 4.1 参照 `src/services/trading/server/test/auth-summary.test.ts`，新增 `src/services/trading/server/test/auth-strategies.test.ts`：mock `sql` 模板字面量、签发两个 trader 的 JWT（TRADER_A / TRADER_B），覆盖 GET/PUT `/strategies/:id` 的 404（不存在）、403（owner 不符）、200（owner 命中）、401（无 token）。
  - 验证：`pnpm --filter @hon/edgeloop/service-trading test auth-strategies`。
- [x] 4.2 新增 `src/services/trading/server/test/auth-pretrade.test.ts`：同样覆盖 templates/checks 的 404/403/200/401 四态。
  - 验证：`pnpm --filter @hon/edgeloop/service-trading test auth-pretrade`。
- [x] 4.3 运行 trading 服务全量测试，确认无回归：`pnpm --filter @hon/edgeloop/service-trading test`。
  - 验证：16+ 原有测试 + 新增测试全绿（summary 原有 16 tests，新增约 12 个）。

## 5. 自检与收尾

- [x] 5.1 文档-代码同步：确认 `services--trading` spec（本 change delta）与实现一致；`src/services/trading/README.md` 的 API 概览补一句"strategies/pretrade 已接入 Bearer JWT 鉴权 + 越权 403"。
  - 验证：grep 确认 README 提及 strategies/pretrade 鉴权。
- [x] 5.2 占位符扫描：`grep -rnE "TODO|FIXME|XXX|\\{\\{|\\}\\}" src/services/trading/server/ openspec/changes/trading-authz-extension/`，确认无遗留 TODO。
- [x] 5.3 类型一致性：改动文件 `pnpm --filter @hon/edgeloop/service-trading typecheck`（或 `tsc --noEmit`）通过，无新增类型错误。

## 6. 下一步（本 change 范围外，记录待办）

- [x] 6.1 （不实施）前端 `strategies-api.ts` / `pretrade-api.ts` 注入 JWT token 属独立议题，本 change 不动；记录在 change 备注，后续单独处理。
