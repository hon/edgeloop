# services--trading Specification

## Purpose

定义交易域聚合服务（`services/trading/`）的 REST API 与行为规范。单 Fastify 进程承载策略 CRUD、盘前检查、交易总结等轻量路由模块，所有业务路由接入 Bearer JWT 鉴权 + 越权 403 隔离。
## Requirements
### Requirement: Trading 聚合服务提供策略 CRUD API

The system SHALL provide a trading aggregation Fastify service that exposes RESTful API endpoints for strategy CRUD operations against a PostgreSQL `strategies` table.

- `GET /api/strategies` SHALL return all strategies owned by the authenticated user, ordered by `created_at DESC`
- `POST /api/strategies` SHALL create a new strategy with required `name`, optional `detail_description` and `status`, owned by the authenticated user (`user_id` = `request.user.userId`, a UUID)
- `GET /api/strategies/:id` SHALL return a single strategy by ID owned by the authenticated user, or 404 if not found
- `PUT /api/strategies/:id` SHALL update strategy fields with partial merge semantics for the strategy owned by the authenticated user
- All `strategies` routes SHALL be protected by `requireAuth` preHandler (Bearer JWT); unauthenticated requests SHALL return 401
- `GET /api/strategies/:id` and `PUT /api/strategies/:id` SHALL return 404 when the strategy does not exist, and 403 when it exists but is owned by a different user
- The `strategies.user_id` column is `UUID NOT NULL REFERENCES users(id)` (defined in sync-engine `001-init.sql`); this change does NOT alter that DDL, only aligns the route code to write/query by the authenticated user's UUID

#### Scenario: GET /api/strategies returns strategy list for authenticated user
- **WHEN** authenticated user sends `GET /api/strategies`
- **THEN** server returns 200 with a JSON array of strategy objects owned by that user, ordered by created_at descending

#### Scenario: POST /api/strategies creates a new strategy owned by authenticated user
- **WHEN** authenticated user sends `POST /api/strategies` with `{"name": "测试策略"}`
- **THEN** server returns 201 with the created strategy object including `strategy_id` and timestamps, and `user_id` equals the authenticated user's UUID

#### Scenario: POST /api/strategies rejects empty name
- **WHEN** client sends `POST /api/strategies` with `{"name": ""}`
- **THEN** server returns 400

#### Scenario: GET /api/strategies/:id returns 404 for missing strategy
- **WHEN** authenticated user sends `GET /api/strategies/nonexistent`
- **THEN** server returns 404

#### Scenario: GET /api/strategies/:id returns 403 for another user's strategy
- **WHEN** user A (authenticated) sends `GET /api/strategies/<strategy-owned-by-B>`
- **THEN** server returns 403

#### Scenario: Unauthenticated request returns 401
- **WHEN** client sends `GET /api/strategies` without a Bearer token (production, JWT_SECRET set)
- **THEN** server returns 401

### Requirement: Trading 聚合服务提供盘前检查 API

The system SHALL expose RESTful API endpoints for pretrade check template and check record CRUD operations against PostgreSQL `pretrade_templates` and `pretrade_checks` tables.

- `pretrade_templates.suggestions` column SHALL be renamed to `status` via migration block at startup
- `pretrade_templates.user_id` and `pretrade_checks.user_id` SHALL be `UUID REFERENCES users(id)` (upgraded from `VARCHAR(128)` by this change)
- All `pretrade` routes SHALL be protected by `requireAuth` preHandler (Bearer JWT); unauthenticated requests SHALL return 401
- Single-resource `pretrade` routes (`GET/PUT/DELETE /api/pretrade/templates/:id`, `GET/PUT/DELETE /api/pretrade/checks/:id`) SHALL return 404 when the resource does not exist, and 403 when it exists but is owned by a different user
- Checks list API SHALL return `instrument_name` (from LEFT JOIN instruments) and `template_name` (from LEFT JOIN pretrade_templates)
- Created templates and checks SHALL be owned by the authenticated user (`user_id` = `request.user.userId`)

#### Scenario: POST /api/pretrade/templates creates template
- **WHEN** authenticated user sends `POST /api/pretrade/templates` with `{"name": "开盘检查"}`
- **THEN** server returns 201 with the created template owned by the authenticated user

#### Scenario: DELETE /api/pretrade/templates/:id cascades to checks
- **WHEN** authenticated owner sends `DELETE /api/pretrade/templates/:id`
- **THEN** server deletes the template and its associated checks

#### Scenario: GET /api/pretrade/checks returns instrument_name and template_name
- **WHEN** authenticated user sends `GET /api/pretrade/checks`
- **THEN** server returns 200 with check records owned by that user
- **AND** each check object SHALL include `instrument_name` (from instruments JOIN) and `template_name` (from pretrade_templates JOIN)

#### Scenario: POST /api/pretrade/checks returns template_name and instrument_name
- **WHEN** authenticated user sends `POST /api/pretrade/checks`
- **THEN** server returns 201 with the created check including `template_name` and `instrument_name`

#### Scenario: PUT /api/pretrade/checks/:id returns template_name and instrument_name
- **WHEN** authenticated owner sends `PUT /api/pretrade/checks/:id`
- **THEN** server returns 200 with the updated check including `template_name` and `instrument_name`

#### Scenario: GET /api/pretrade/checks/:id returns instrument_name and template_name
- **WHEN** authenticated owner sends `GET /api/pretrade/checks/:id`
- **THEN** server returns 200 with the check including `template_name` and `instrument_name`

#### Scenario: GET /api/pretrade/templates/:id returns 403 for another user's template
- **WHEN** user A (authenticated) sends `GET /api/pretrade/templates/<template-owned-by-B>`
- **THEN** server returns 403

#### Scenario: Unauthenticated pretrade request returns 401
- **WHEN** client sends `GET /api/pretrade/templates` without a Bearer token (production, JWT_SECRET set)
- **THEN** server returns 401

### Requirement: Trading 服务提供健康检查端点

The system SHALL expose a `GET /health` endpoint returning service status.

#### Scenario: Health check returns ok
- **WHEN** client sends `GET /health`
- **THEN** server returns 200 with `{"status": "ok", "timestamp": <number>}`

### Requirement: Trading 服务是共享服务层的聚合服务

The trading service SHALL be a single Fastify process (port 3003 by default) that aggregates multiple lightweight route modules. It SHALL NOT be split into separate services per module (anti-nanoservice rule per architecture-overview.md §2.2).

- Required environment variables: `DATABASE_URL`, `DEFAULT_USER_ID`
- Optional environment variable: `TRADING_PORT` (default 3003)

#### Scenario: Service starts with DATABASE_URL
- **WHEN** service starts with `DATABASE_URL` and `DEFAULT_USER_ID` set
- **THEN** it binds to configured port and registers all route modules

#### Scenario: Service exits without DATABASE_URL
- **WHEN** service starts without `DATABASE_URL`
- **THEN** it logs error and exits with code 1

### Requirement: Trading 服务 dev 环境使用合法 UUID 默认用户

The system SHALL ensure the trading service's default user ID (`DEFAULT_USER_ID`) in development resolves to a UUID that exists in the `users` table, so that writes to `UUID REFERENCES users(id)` columns (`strategies.user_id`, `pretrade_*.user_id`, `summaries.trader_id`) succeed under the dev compatibility mode of `requireAuth`.

- `scripts/seed-admin-user.ts` SHALL seed a dev UUID user (in addition to `admin`) that `DEFAULT_USER_ID` can reference
- `.env.example` and `src/services/trading/README.md` SHALL document that dev `DEFAULT_USER_ID` MUST be set to a UUID present in `users`, and SHALL NOT state that leaving it empty injects a valid dev-user
- Under dev compatibility mode (`JWT_SECRET` unset, non-production), `requireAuth` injects `{ userId: DEFAULT_USER_ID, role: 'admin' }`; when `DEFAULT_USER_ID` is a valid `users` UUID, inserts to UUID columns succeed

#### Scenario: dev seed user enables UUID column writes
- **WHEN** `scripts/seed-admin-user.ts` runs and `DEFAULT_USER_ID` is set to the seeded dev user's UUID
- **THEN** a `POST /api/strategies` (dev mode, no JWT) writes successfully with `user_id` = that UUID

#### Scenario: .env.example documents UUID requirement
- **WHEN** a developer reads `.env.example`
- **THEN** it states dev `DEFAULT_USER_ID` must be a UUID present in `users`, not that empty implies a valid dev-user

### Requirement: RoundTripSettler 以 trade_orders 为主数据源
`RoundTripSettler` SHALL 以 `trade_orders` 表为主数据源聚合 RoundTrip（替代原 `trade_fills`）。聚合规则：按 `(instrument_id, pos_side)` 分组后按 `c_time` 升序扫描，维护累计持仓游标（`fill_sz`：buy 加、sell 减），每当累计持仓从非 0 回到 0（容差 `Math.abs(net) < 1e-9`，规避浮点累加误差）且出现过开仓（buy）时，切出一个 `closed` RoundTrip。同一组可切分多个 RoundTrip（多次开平交叉）；循环结束仍持仓（net 未归零）的部分不结算。仅 `fill_sz > 0` 的订单参与配对。

#### Scenario: 全月 RoundTrip 可见
- **WHEN** `trade_orders` 含某标的全月开平订单且净持仓归零
- **THEN** 该标的结算出对应 RoundTrip，不受 OKX `/trade/fills` 2~3 天窗口限制

#### Scenario: 同一标的多次开平切分多个 RoundTrip
- **WHEN** 某 `(instrument_id, pos_side)` 订单序列为 `buy, sell, buy, sell`（累计持仓 0→1→0→1→0）
- **THEN** 结算出 **2 个** `closed` RoundTrip，exit_time 分别为两笔 sell 的 `u_time`

#### Scenario: 未成交订单不配对
- **WHEN** 某订单 `fill_sz = 0`
- **THEN** 该订单不参与净持仓计算与配对

#### Scenario: exit_time 取触发归零那笔平仓
- **WHEN** 某回合累计持仓从非 0 回到 0
- **THEN** `exit_time` 取触发归零那笔平仓（side=sell）订单的 `u_time`（无 `u_time` 回退 `c_time`）；幂等去重键 `(instrument_id, side, exit_time)` 稳定

#### Scenario: 仍持仓不结算
- **WHEN** `buy, sell`（归零 RT#1）后 `buy`（开仓未平，net 未归零）
- **THEN** 仅结算 1 个 RoundTrip，剩余未平持仓不结算

### Requirement: round_trips 含 fill_detail_ids 复盘细节
`round_trips` 表 SHALL 含 `fill_detail_ids TEXT[] NOT NULL DEFAULT '{}'`，存放该 RoundTrip 关联的 `trade_fills.trade_id` 列表。settler 聚合时按 `(instrument_id, pos_side)` 过滤 `trade_fills` 落在 `[entry_time, exit_time]` 闭区间内的 `trade_id` 收集填入。历史超 OKX fills 窗口的 RoundTrip 该列为 `{}`。

#### Scenario: 近期 RoundTrip 关联 fill 细节
- **WHEN** 某 RoundTrip 时间区间内有对应 `trade_fills` 记录
- **THEN** `fill_detail_ids` 填入匹配的 `trade_id` 数组

#### Scenario: 历史 RoundTrip 无细节
- **WHEN** 某 RoundTrip 超出 OKX `/trade/fills` 窗口（无对应 `trade_fills`）
- **THEN** `fill_detail_ids` 为 `{}`，不影响聚合结果

### Requirement: round_trips 建表含 fill_detail_ids
`round_trips` 由 trading 服务 bootstrap 运行时建表，SHALL 在建表逻辑中通过 `ALTER TABLE round_trips ADD COLUMN IF NOT EXISTS fill_detail_ids TEXT[] NOT NULL DEFAULT '{}'` 确保该列存在（与现有 `pretrade_checks` 的 ALTER 模式一致；该表不在 `migrations/` 目录，不新建迁移文件）。

#### Scenario: 服务启动后列存在
- **WHEN** trading 服务启动并执行 bootstrap 建表
- **THEN** `round_trips.fill_detail_ids` 列存在，默认 `{}`

