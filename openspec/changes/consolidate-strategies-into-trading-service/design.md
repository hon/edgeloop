## Context

`strategies` 当前作为独立 Fastify 进程运行（139 行代码，端口 3003，自有 package.json），但没有任何独立扩缩容/部署/隔离需求。项目新确立的服务粒度规则明确：每个功能 ≠ 独立进程。需要将其合并到 `trading/` 聚合服务中，为后续 `trade-journal`、`premarket-scoring` 等轻量功能提供统一归属。

## Goals / Non-Goals

**Goals:**
- 创建 `src/services/trading/` 聚合服务，单进程承载多条路由模块
- 将 strategies CRUD 路由原封不动迁移为 `trading/server/strategies.ts`
- 端口 3003 保持不变，环境变量更名为 `TRADING_PORT`
- 移除 `src/services/strategies/` 独立包

**Non-Goals:**
- 不改策略 API 的接口契约、数据模型、行为
- 不迁移 `scanner` 服务（它满足独立服务条件）
- 不添加 trade-journal 或 premarket-scoring 路由（后续单独变更）

## Decisions

| 决策 | 选项 | 选择 | 理由 |
|------|------|------|------|
| 聚合服务命名 | `trading` vs `management` vs `backend` | `trading` | 业务语义明确，涵盖策略/日志/盘前等交易域功能 |
| 路由文件组织 | `strategies.ts` 单文件 vs `strategies/index.ts` 多文件 | 单文件 `strategies.ts` | 当前仅 139 行，单文件足够；未来子路由增多时再建目录 |
| 旧包处理 | 软弃用（README 标注 + DONE.md）vs 物理删除 | 直接删除 | 无外部 consumer，`git history` 可追溯，不留垂死目录 |
| Fastify 实例共享 | 多路由插件注册 vs 单 app 内联注册 | 插件注册（`app.register(routes, { prefix: '/api' })`) | Fastify 推荐模式，scanner 已有先例 |
| 依赖继承 | 保持 `postgres` + `fastify` vs 合并到 scanner 共享 | 保持独立依赖 | trading 和 scanner 是不同业务域，共享 DB 连接池但不上层耦合 |

## Risks / Trade-offs

- **端口变更风险**：无。端口保持 3003，环境变量名变更不影响运行时行为（旧变量不再被读取，若部署脚本硬编码了 `STRATEGIES_PORT` 需更新为 `TRADING_PORT`）
- **回归风险**：策略 API 零变更，仅物理移动。验证方式：启动 `trading` 服务后对原 API 端点发请求确认一致
- **未来 conflict**：`trade-journal`、`premarket-scoring` 同时开发时可能与本次变更冲突 → 本次只做 strategies 迁移，预留路由注册钩子

## Migration Plan

1. 创建 `src/services/trading/`（package.json, tsconfig, tsup.config, server/index.ts, server/strategies.ts）
2. `pnpm install` 确认新包被 workspace 识别
3. 启动验证：`TRADING_PORT=3003 DATABASE_URL=... DEFAULT_USER_ID=... node dist/index.cjs`
4. 确认 `GET /api/strategies`、`POST /api/strategies` 正常工作
5. 删除 `src/services/strategies/`
6. 清理 `pnpm-lock.yaml`（`pnpm install` 自动处理）

回滚：`git revert` 即可，旧目录中的代码未变（仅被删除，可从 git 恢复）。

## Open Questions

- 无
