# Scanner 应用层规范（已迁出）

> ⚠️ Scanner 后端已迁移至 `services/` 层。本文档仅保留历史上下文，权威规范请见 [services--scanner/spec.md](../services--scanner/spec.md)。

## 当前状态

`apps/scanner/` 目录不再包含 Scanner 后端代码。原始 `server/` 目录已于 2026-06-23 迁移至 `src/services/scanner/server/`，包名变更为 `@hon/edgeloop/service-scanner`。

```diff
- import { performScan } from '@hon/edgeloop/scanner'
+ import { performScan } from '@hon/edgeloop/service-scanner'
```

API 契约、端口（3000）、规则系统完全不变。

## 历史摘要

Scanner 原本位于 `apps/scanner/`（应用层）：

- **初始实现** — Phase 1 最小可用集：Fastify 服务 + 3 条规则（volume_spike, ma_cross, rsi）
- **规则扩展** — 新增 macd, bollinger, stochastic, breakout（共 7 条）
- **依赖移除**（2026-06-22）— 移除对 `@hon/edgeloop/market-data` 的直接依赖，标的列表改为通过 orchestrator HTTP API 获取
- **迁移至 services/**（2026-06-23）— 目录重组，包名变更，代码零 diff

## 关联文档

- [Scanner 现行规范](../services--scanner/spec.md) — 权威规范
- [系统架构总览 v8](../global/architecture-overview.md) — services/ 层定义
