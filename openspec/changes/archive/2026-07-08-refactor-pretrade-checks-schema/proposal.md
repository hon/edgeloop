## Why

盘前检查记录（pretrade_checks）表结构存在设计缺陷：缺少标的字段无法追溯检查对象，冗余的 template_name/strategy_name 与 template_id 重复，items 字段混存模版定义与用户作答数据，模版更新后历史记录依赖 JOIN 导致数据丢失。本次重构使检查记录成为自包含的不可变快照。

## What Changes

- **pretrade_checks 表重构**（BREAKING）：
  - 新增 `instrument_id`（FK → instruments），记录检查针对的标的
  - 移除 `template_name`、`strategy_name`（冗余，可从 template 快照读取）
  - `items`（`CheckResultItem[]`）拆分为 `template`（模版全量快照 JSONB）+ `answers`（用户作答 JSONB）
  - 保留 `status`、`score` 字段（直接读取，免计算）
- **后端 CRUD**：同步更新 auto-migration 和所有路由
- **前端类型 + 页面**：`PretradeCheck` 接口、检查列表页、详情页适配新字段
- **instruments 表初始化**：执行已有 migration + 填充基础标的

## Capabilities

### New Capabilities
- `apps--crypto--pretrade-check-schema`: 盘前检查记录的新表结构定义、CRUD 适配、前端展示

### Modified Capabilities
- `services--trading--aggregate`: pretrade 子路由的 checks CRUD 变更

## Impact

| 范围 | 影响 |
|------|------|
| 数据库 | pretrade_checks 表重建（空表无数据丢失）；instruments 建表 + 填充 |
| 后端 | `src/services/trading/server/pretrade.ts` — auto-migration + CRUD |
| 前端类型 | `src/apps/crypto/web/src/pages/pretrade-check/pretrade-api.ts` — PretradeCheck 接口 |
| 前端页面 | PretradeCheckListPage（列移除）、PretradeCheckDetailPage（template + answers 渲染） |
| 测试 | pretrade-api.test.ts、handlers.ts — mock 数据同步 |
| 构建 | 前后端均需重新编译 |
