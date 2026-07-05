# @hon/edgeloop/service-strategies

策略 CRUD 后端服务（`services/` 共享服务层）。基于 Fastify，对 PG `strategies` 表提供 RESTful 增删改查 API。

## 快速开始

```bash
# 开发模式
pnpm --filter @hon/edgeloop/service-strategies dev

# 列出所有策略
curl http://localhost:3003/api/strategies

# 创建策略
curl -X POST http://localhost:3003/api/strategies \
  -H 'Content-Type: application/json' \
  -d '{"name": "我的策略", "description": "策略说明", "status": "draft"}'
```

### 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `STRATEGIES_PORT` | `3003` | 服务端口 |
| `DATABASE_URL` | — | PostgreSQL 连接串（必填） |
| `DEFAULT_USER_ID` | — | 无 auth 阶段的默认用户 ID（必填） |

## API 概览

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/health` | 健康检查（返回 `{ status, timestamp }`） |
| `GET` | `/api/strategies` | 获取全部策略列表 |
| `POST` | `/api/strategies` | 创建策略（`name` 必填，`market_type` 自动填充 `'crypto'`） |
| `GET` | `/api/strategies/:id` | 获取单个策略详情 |
| `PUT` | `/api/strategies/:id` | 更新策略（可部分更新 `name`, `description`, `status`） |

## 关联文档

- [策略 CRUD 后端服务规范](../../../openspec/changes/add-strategy-management/specs/services--strategies--crud/spec.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
