## Why

arch-guardian 架构健康检查发现若干文档-代码同步问题和孤立 spec。清理过时 spec、补充缺失文档、为已有代码补 spec 规范，保持项目架构文档与实际代码同步。

## What Changes

1. **归档 8 个孤立 spec**：`apps--dashboard--*`（3个）和 `apps--scanner--*`（5个）— 对应代码目录不存在，标记为 deprecated 并移至归档
2. **修复 3 个 README 内容缺失**：`apps/a-shares/` 和 `apps/crypto/` 缺 API 概览，`shared/errors/` 缺一句话描述
3. **更新 inventory.json**：登记 8 个未记录的代码包
4. **新建 `services--trading` spec**：为 `src/services/trading/` 补写规范文档

## Capabilities

### New Capabilities
- `services--trading`: trading 聚合服务的规范定义，包含策略 CRUD API、交易日志、盘前评分等路由模块

### Modified Capabilities
（无现有 spec 需求变更）

## Impact

- `openspec/specs/`：8 个 spec 目录移除 + 1 个新 spec 目录创建
- `src/apps/a-shares/README.md`、`src/apps/crypto/README.md`、`src/shared/errors/README.md`：内容补充
- `dashboard/data/inventory.json`：新增 8 个 feature 条目
