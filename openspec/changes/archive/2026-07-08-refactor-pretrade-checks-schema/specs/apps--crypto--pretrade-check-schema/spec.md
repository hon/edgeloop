## ADDED Requirements

### Requirement: pretrade_checks 表使用新字段结构

The system SHALL store pretrade check records with the following schema:

| 列名 | 类型 | 约束 |
|------|------|------|
| `id` | VARCHAR(128) | PK |
| `template_id` | VARCHAR(128) | FK → pretrade_templates(id) |
| `instrument_id` | VARCHAR(128) | FK → instruments(id) |
| `template` | JSONB | NOT NULL, 检查时刻的模版全量快照 |
| `answers` | JSONB | NOT NULL DEFAULT '{}', 用户作答 |
| `status` | VARCHAR(16) | NOT NULL DEFAULT 'pending', CHECK (passed,failed,pending) |
| `score` | INTEGER | nullable |
| `note` | TEXT | nullable |
| `user_id` | VARCHAR(128) | NOT NULL DEFAULT '' |
| `checked_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() |

The system SHALL NOT store `template_name` or `strategy_name` as separate columns; their values SHALL be read from the `template` JSONB snapshot.

#### Scenario: pretrade_checks table is created with new schema

- **WHEN** the trading service starts
- **THEN** `pretrade_checks` table SHALL exist with `template`, `answers`, `instrument_id` columns and without `template_name`/`strategy_name` columns

### Requirement: template 快照包含完整模版数据

The `template` JSONB field SHALL contain a full snapshot of the `PretradeTemplate` at the time of check creation, including `items`, `categories`, `suggestions`, `market_type`, and any other relevant fields. This SHALL be a deep copy, not a reference.

#### Scenario: template snapshot is immutable

- **WHEN** a pretrade template is updated after a check record was created
- **THEN** the existing check record's `template` field SHALL NOT change

### Requirement: answers 字段存储用户作答

The `answers` JSONB field SHALL store user responses as a map keyed by `item_id`:

```json
{
  "trend-structure": { "selected_value": 7, "remark": "" },
  "emotion_stability": { "selected_value": 12, "remark": "感觉良好" }
}
```

- For `type: 'check'` items: `{ "checked": true/false }`
- For `type: 'score'` items: `{ "selected_value": number, "remark": string }`

#### Scenario: Create check record with template + answers

- **WHEN** client sends `POST /api/pretrade/checks` with `template` and `answers`
- **THEN** server returns 201 with the created check record including all fields

### Requirement: 前端展示适配 template + answers

The frontend SHALL render check details using `template.items` for the item definitions and `answers` for user responses, rather than the old combined `items` array.

The check list page SHALL display `template.name` (from template snapshot) and `instrument_id` instead of `template_name` and `strategy_name`.

#### Scenario: Check detail page renders from template + answers

- **WHEN** user opens a check detail page
- **THEN** the page SHALL show each check item from `template.items`, with its answer status from `answers`

#### Scenario: Check list page shows instrument and template name

- **WHEN** user opens the check list page
- **THEN** each row SHALL display the instrument ID and template name (from template snapshot)

### Requirement: CRUD API 适配新字段

- `POST /api/pretrade/checks` SHALL accept `template_id`, `instrument_id`, `template`, `answers`
- `GET /api/pretrade/checks` SHALL return records with `template`, `answers`, `instrument_id`
- `GET /api/pretrade/checks/:id` SHALL return full record details
- `PUT /api/pretrade/checks/:id` SHALL allow updating `answers`, `status`, `score`, `note`

#### Scenario: Create check with required fields

- **WHEN** client sends `POST /api/pretrade/checks` with `template_id`, `template`, `answers`, `instrument_id`
- **THEN** server returns 201
