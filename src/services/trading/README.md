# @hon/edgeloop/service-trading

交易域聚合后端服务（`services/` 共享服务层）。基于 Fastify，单进程承载策略 CRUD、交易日志、盘前评分等轻量路由模块。禁止 nanoservice 反模式——轻量功能不独立部署。

## 快速开始

```bash
# 开发模式
pnpm --filter @hon/edgeloop/service-trading dev

# 列出所有策略
curl http://localhost:3003/api/strategies

# 创建策略
curl -X POST http://localhost:3003/api/strategies \
  -H 'Content-Type: application/json' \
  -d '{"name": "我的策略", "detail_description": "策略说明", "status": "draft"}'
```

### 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `TRADING_PORT` | `3003` | 服务端口 |
| `DATABASE_URL` | — | PostgreSQL 连接串（必填） |
| `DEFAULT_USER_ID` | — | 兼容模式默认用户 UUID（必填）。须为 `users` 表中已存在的 UUID，运行 `tsx scripts/seed-admin-user.ts` 会创建 `dev-user` 并回显其 UUID。 |

## API 概览

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/health` | 健康检查 |
| `GET` | `/api/strategies` | 获取全部策略列表 |
| `POST` | `/api/strategies` | 创建策略 |
| `GET` | `/api/strategies/:id` | 获取单个策略详情 |
| `PUT` | `/api/strategies/:id` | 更新策略 |
| `GET` | `/api/pretrade/templates` | 获取盘前检查模版列表 |
| `POST` | `/api/pretrade/templates` | 创建盘前检查模版 |
| `GET` | `/api/pretrade/templates/:id` | 获取单个模版详情 |
| `PUT` | `/api/pretrade/templates/:id` | 更新模版 |
| `DELETE` | `/api/pretrade/templates/:id` | 删除模版（级联删除关联检查记录） |
| `GET` | `/api/pretrade/checks` | 获取盘前检查记录列表 |
| `POST` | `/api/pretrade/checks` | 创建检查记录 |
| `GET` | `/api/pretrade/checks/:id` | 获取单个检查记录详情 |
| `PUT` | `/api/pretrade/checks/:id` | 更新检查记录 |
| `GET` | `/api/summary/templates` | 获取总结模板列表（可按 strategy_id 过滤） |
| `POST` | `/api/summary/templates` | 创建总结模板 |
| `GET` | `/api/summary/templates/:id` | 获取单个模板详情 |
| `PUT` | `/api/summary/templates/:id` | 更新模板 |
| `DELETE` | `/api/summary/templates/:id` | 删除模板（级联删除关联总结） |
| `GET` | `/api/summary` | 获取总结列表（可按 round_trip_id 过滤） |
| `POST` | `/api/summary` | 写总结（服务端按模板字段类型校验 answers，upsert 语义） |
| `GET` | `/api/summary/:id` | 获取单个总结详情 |
| `PUT` | `/api/summary/:id` | 更新总结 |
| `DELETE` | `/api/summary/:id` | 删除总结 |
| `GET` | `/api/summary/round-trips` | 获取已结算 RoundTrip 列表（供前端选择） |

> **鉴权范围**：`strategies` / `pretrade` / `summary` 三组路由均已接入 `requireAuth`（Bearer JWT），`user_id` / `trader_id` 从 `request.user.userId` 解析，越权访问返回 403。`RoundTripSettler` 仍为后台任务，无 HTTP 暴露。

### 路由模块架构

```
server/index.ts              ← Fastify 入口，注册所有子路由 + 启动 RoundTripSettler
server/strategies.ts         ← 策略 CRUD 路由模块
server/pretrade.ts           ← 盘前检查 CRUD 路由模块
server/summary.ts            ← 交易总结 CRUD 路由模块（Phase C，已鉴权）
server/round-trip-settler.ts ← RoundTrip 定时轮询结算器（Phase A，后台任务）
server/field-type-registry.ts ← 总结字段类型注册表（7 种内置类型校验）
server/                      ← 后续扩展：trade-journal.ts
```

## 关联文档

- [trading 聚合服务规范](../../../openspec/specs/services--trading/spec.md)
- [服务粒度判定规则](../../../openspec/specs/global/architecture-overview.md#22-服务粒度判定)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
