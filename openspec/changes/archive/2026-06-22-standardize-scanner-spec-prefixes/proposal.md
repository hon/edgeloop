## Why

Scanner 代码已从 `src/strategy-signal/scanner/` 迁移到 `src/apps/scanner/`（HTTP API 层）和 `src/strategy-signal/strategy-runner/`（指标计算引擎层），但 `openspec/specs/` 下的 8 个 spec 文件仍沿用 `strategy-signal--scanner--*` 前缀，与实际代码位置不匹配。这导致架构守护者的「文档-代码同步」检查持续报告 WARN，降低了 Spec 作为代码索引的可信度。

## What Changes

1. **重命名 4 个 spec** 从 `strategy-signal--scanner--*` → `apps--scanner--*`（代码在 `src/apps/scanner/`）
2. **重命名 4 个 spec** 从 `strategy-signal--scanner--*` → `strategy-signal--strategy-runner--*`（代码在 `src/strategy-signal/strategy-runner/`）
3. **更新主 spec 文件** `strategy-signal--scanner/spec.md`（将升级为 `apps--scanner/spec.md`）中的过时引用
4. **更新 AGENTS.md** 中的 Spec 命名规约表，删除 `strategy-signal--scanner--{name}` 行，新增 `apps--scanner--{name}` 和 `strategy-signal--strategy-runner--{name}` 行

## Capabilities

### New Capabilities

无新能力增加。本次变更是纯文档结构重构，不涉及任何功能变更。

### Modified Capabilities

- `strategy-signal--scanner`：升级为 `apps--scanner`，反映代码已完全迁移至 `src/apps/scanner/` 的现状；移除过时的 fix-scanner-boundary-violation changes 引用
- 以下 7 个 spec 仅做前缀重命名，需求内容不变：
  - `strategy-signal--scanner--scan-progress` → `apps--scanner--scan-progress`
  - `strategy-signal--scanner--error-retry` → `apps--scanner--error-retry`
  - `strategy-signal--scanner--observability` → `apps--scanner--observability`
  - `strategy-signal--scanner--rsi` → `strategy-signal--strategy-runner--rsi`
  - `strategy-signal--scanner--macd` → `strategy-signal--strategy-runner--macd`
  - `strategy-signal--scanner--bollinger` → `strategy-signal--strategy-runner--bollinger`
  - `strategy-signal--scanner--stochastic` → `strategy-signal--strategy-runner--stochastic`

## Impact

| 影响项 | 说明 |
|--------|------|
| 文件系统 | 8 个 spec 目录重命名（`git mv`），1 个 spec 文件内容更新 |
| AGENTS.md | 更新 Spec 命名规约表 |
| 文档引用 | 主 spec 中的 changes 引用需要删除（指向不存在的路径） |
| 代码 | 无影响 — 纯文档操作 |
| 其他 Spec | `architecture-overview.md` 可能引用了这些 spec 名，需要同步检查 |
