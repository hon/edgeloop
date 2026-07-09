## Context

pretrade_checks 依赖 `template` JSONB 快照展示模版名，但创建时自动填充仅取 `items, status`，未包含 `name`。列表页缺少从关联表 JOIN 获取显示名的能力。

## Goals / Non-Goals

**Goals:**
- checks 列表页的"标的"和"模版"列能正确显示名称
- 字段名 `suggestions` 改为 `status`（语义更清晰）
- 状态列显示原始值（passed/failed/pending）而非中文映射
- 表单保存确保 status 字段正确写入

**Non-Goals:**
- 不改变 checks 的 CRUD 语义
- 不引入新 API 端点
- 不修改 grid-engine 表格组件

## Decisions

| 决策 | 选项 | 选型理由 |
|------|------|----------|
| 模版名获取方式 | **JOIN** vs ~~JSONB template.name~~ | JSONB 快照在旧记录中缺失 name，且修改后回溯困难。JOIN 始终取当前模版名，数据准确 |
| 标的名获取方式 | **JOIN** vs ~~独立 fetchInstrument API~~ | JOIN 一次查询完成，无需额外网络请求 |
| DB migration 方式 | **安全双步**：先 RENAME COLUMN（已有库），再 ADD COLUMN IF NOT EXISTS（新库） | 兼容开发环境已有表，幂等执行 |
| status 列显示 | **原始值**（passed/failed/pending） vs ~~中文映射~~ | 用户要求直接看真实状态，避免歧义 |
| CREATE RETURNING | **子查询**取名 vs ~~无法返回~~ | INSERT 不能 JOIN，用 correlated subquery 在 RETURNING 中取关联表名称 |

## Risks / Trade-offs

- **JOIN 性能**：checks 表行数较少，LEFT JOIN 无性能风险
- **旧记录 status**：已有 `pending` 记录（旧代码创建时未传 status），不影响功能
- **RENAME COLUMN**：`DO $$ ... END $$` 幂等处理，若列已改名则跳过
