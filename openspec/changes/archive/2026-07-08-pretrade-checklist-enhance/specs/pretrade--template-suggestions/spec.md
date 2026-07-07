## ADDED Requirements

### Requirement: pretrade_templates 表支持 suggestions 字段

盘前检查模版 SHALL 包含一个 `suggestions` 字段，存储评分总分到建议文案的映射列表，用于在完成检查后向用户展示综合评估建议。

#### Scenario: 建表包含 suggestions 列

- **WHEN** `pretrade_templates` 表创建或迁移
- **THEN** 表中 SHALL 有 `suggestions JSONB NOT NULL DEFAULT '[]'` 列

#### Scenario: API 返回 suggestions

- **WHEN** 客户端 GET `api/pretrade/templates/:id`
- **THEN** 返回的模版对象 SHALL 包含 `suggestions` 字段

#### Scenario: API 写入 suggestions

- **WHEN** 客户端 PUT `api/pretrade/templates/:id` 且 body 包含 `suggestions`
- **THEN** 服务端 SHALL 将 `suggestions` 存入 `pretrade_templates.suggestions`

#### Scenario: suggestions 数据结构

- **WHEN** 读取 `suggestions` 字段
- **THEN** 其值 SHALL 为 JSON 数组，每项包含 `type`（'error'/'warning'/'info'/'success'）、`threshold`（number）、`text`（string）、`rank`（string）
