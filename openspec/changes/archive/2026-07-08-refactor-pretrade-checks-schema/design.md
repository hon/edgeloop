## Context

当前 `pretrade_checks` 表的 `items` 字段同时承载两种语义：模版定义（检查项有哪些）和用户作答（勾选了什么、评分多少）。这使得：

1. 模版更新后，历史检查记录的 `items` 失去上下文（不知道原始模版长什么样）
2. 前端渲染详情页需要 JOIN `pretrade_templates` 获取名称等信息
3. 缺少标的字段，无法追溯"这次检查是针对哪个交易品种"
4. `template_name`/`strategy_name` 与 `template_id` 冗余

表当前为空（0行），可安全重建。

## Goals / Non-Goals

**Goals:**
- 检查记录自包含：所有展示所需数据存在一条记录中，不依赖 JOIN
- 模版快照不可变：历史记录不受模版更新影响
- 标的关联：每个检查记录关联一个 instrument
- 后端 CRUD + 前端页面同步适配

**Non-Goals:**
- 不改变 `pretrade_templates` 表结构
- 不改变检查记录的创建/更新业务逻辑
- 不引入数据迁移（表为空）

## Decisions

### 1. items → template + answers 拆分

**方案**：将原 `items JSONB`（`CheckResultItem[]`）拆为两个字段：

```json
template: {           // 模版全量快照
  "items": [...],     // CheckItem[]（完整的检查项定义）
  "categories": [...],
  "suggestions": [...],
  "market_type": "..."
}

answers: {            // 用户作答
  "item_id_1": { "checked": true, "selected_value": null, "remark": "" },
  "item_id_2": { "checked": true, "selected_value": 80, "remark": "" }
}
```

**理由**：
- `template` 是只读快照，保存检查时刻的完整模版数据
- `answers` 是用户行为，结构与模版定义解耦
- 类型系统清晰：`template.items: CheckItem[]` vs `answers: Record<string, AnswerValue>`
- 未来支持"重新作答"或"对比版本"时，两个字段可独立版本化

### 2. 保留 status + score，不做实时计算

**理由**：
- 直接读取，零计算开销
- 避免人工覆盖状态时存值与计算值打架
- 简单可靠，不做超前优化

### 3. instrument_id 引用 instruments 表

`instrument_id VARCHAR(128) REFERENCES instruments(id)` — 使用 UUID 格式（instruments 表主键）。

`instruments` 表已有 migration 脚本（`002-instruments.sql`）但未建表，本次一并执行迁移。

### 4. 去掉 template_name / strategy_name

模版名称和策略名称可从 `template` 快照中的 `template.items` 上下文获得，或通过 JOIN 查询。检查列表页等只需要展示名称的场景，可从 `template` 快照中提取（`template.name` / `template.strategy_name`），无需独立列。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| template 快照体积增大（全量模版数据存 JSONB） | 盘前检查记录数量有限（每条交易 1 条），JSONB 存储开销可忽略 |
| 前端详情页需从 template 快照中提取展示信息 | 一次解析即可，无额外网络请求 |
| answers 字段结构变更影响前端渲染 | 前端使用类型安全的 `AnswersMap` 接口，编译期检查 |

## Migration Plan

1. 执行 `002-instruments.sql` 建 `instruments` 表
2. 填充基础 instruments 数据（从现有同步数据或手动录入）
3. `pretrade_checks` 表重建（DROP + CREATE，当前为空表）
4. 更新后端 CRUD（auto-migration + 路由）
5. 更新前端类型和页面
6. 更新测试 mock 数据
