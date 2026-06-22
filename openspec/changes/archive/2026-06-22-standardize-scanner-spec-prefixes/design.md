## Context

Scanner 代码最初定位在 `src/strategy-signal/scanner/`，其 openspec spec 使用了 `strategy-signal--scanner--*` 前缀。随着架构演进：

- **HTTP API 层** → 迁移到 `src/apps/scanner/server/`（Fastify 服务）
- **前端 UI** → 迁移到 `src/apps/scanner/web/`（React，前端实际上在 dashboard/admin）
- **指标计算引擎** → 一直在 `src/strategy-signal/strategy-runner/src/rules/` 中
- 原 `src/strategy-signal/scanner/` 目录已删除

但 8 个 spec 文件的前缀未跟随更新，造成 doc-code sync 检查持续报 WARN。

## Goals / Non-Goals

**Goals:**
- 将 4 个属于 `apps/scanner` 的 spec 前缀从 `strategy-signal--scanner--*` 改为 `apps--scanner--*`
- 将 4 个属于 `strategy-runner` 的 spec 前缀从 `strategy-signal--scanner--*` 改为 `strategy-signal--strategy-runner--*`
- 更新主 spec 和 AGENTS.md 中的引用
- 零功能变更

**Non-Goals:**
- 不改动 spec 中的需求内容（RSI、MACD 等指标的行为不变）
- 不修改代码
- 不修改其他已归档的 change 记录

## Decisions

### 决策 1：纯重命名 vs 内容重组

| 选项 | 评估 |
|------|------|
| **纯重命名**（选） | 只改目录名和文件名，不改 spec 内容。成本最低，风险最小 |
| 按实际架构拆分重写 spec | specs 需求内容不变，没必要重写。拆分可另开变更 |

### 决策 2：分组拆分

- `apps--scanner--*`：主 spec、scan-progress、error-retry、observability（4 个）
- `strategy-signal--strategy-runner--*`：rsi、macd、bollinger、stochastic（4 个）

划分依据：
- `error-retry` 涉及前端 UI（dashboard/web）和后端 API（apps/scanner），属应用层
- `observability` 描述 scanner 服务的遥测初始化，属应用层
- `rsi/macd/bollinger/stochastic` 是指标规则实现，代码在 strategy-runner 中

### 决策 3：用 `git mv` 而非新建+删除

保留 git 历史跟踪。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| 其他文档引用了旧 spec 路径 | 先搜索引用，同步更新。`architecture-overview.md` 和 `knowledge/INDEX.md` 需要检查 |
| 已归档变更中引用了旧路径 | 历史记录不应修改，跳过 |
