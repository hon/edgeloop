## Why

pretrade_checks 列表页的"标的"和"模版"列无法正常显示数据，原因是前端仅依赖 `template` JSONB 快照中的 name，但快照创建时未保存 name。同时 `pretrade_templates.status` 字段命名不当（原 `suggestions`），且列表页状态列显示中文映射而非原始值。

## What Changes

- **字段改名**：`pretrade_templates.suggestions` → `status`（DB migration + 全部代码引用）
- **checks 列表 JOIN 查询**：通过 `instrument_id` LEFT JOIN `instruments` 取 name，通过 `template_id` LEFT JOIN `pretrade_templates` 取 name
- **template 快照自动填充**：创建 check 时自动将 `pretrade_templates.name` 写入 `template` JSONB
- **列表列重排**：标的 → 模版 → 状态 → 评分 → 时间 → 操作
- **状态列显示原始值**：`check-status` 类型改为显示 `passed/failed/pending` 而非中文映射
- **表单 status 保存确认**：`handleSave` 已包含 `computedStatus`，确保新创建的 check 始终有正确 status
- **编辑模式标的预填修复**：移除未定义的 `setInstrumentId`，改为通过 `searchQuery`/`selectedInstrument` 正确预填
- **所有 RETURNING 子句补齐**：create/update 返回 `template_name` + `instrument_name`

## Capabilities

### New Capabilities
- (无新增能力，均为对已有能力的修改与修复)

### Modified Capabilities
- `apps--crypto--pretrade-check-form`: 表单保存逻辑确认 status 字段正确提交；编辑模式标的预填修复
- `services--trading`: pretrade_checks 查询增加 JOIN（instruments + pretrade_templates）；pretrade_templates 字段改名 migration

## Impact

- **后端**：`src/services/trading/server/pretrade.ts` — CheckRow 接口、所有 checks 查询/写入 SQL、migration 块
- **前端**：`PretradeCheckListPage.tsx` — 列定义、状态渲染；`PretradeCheckFormPage.tsx` — 标的预填、status 保存；`pretrade-api.ts` — 接口定义、mock 数据
