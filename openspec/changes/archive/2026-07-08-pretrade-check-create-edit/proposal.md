## Why

盘前检查列表页（`/pretrade-check/checks`）已有「+新建检查表」和「编辑」按钮链接，但对应路由和页面组件缺失。用户无法创建新的检查记录或修改已有记录，导致盘前检查流程在创建环节断裂。

## What Changes

- **新增** `PretradeCheckFormPage` 组件，支持创建和编辑两种模式
  - 创建模式（`/checks/create`）：选择模版 → 输入标的 → 逐项作答 → 自动评分 → 保存
  - 编辑模式（`/checks/:id/edit`）：加载已有记录 → 修改作答 → 重新评分 → 保存
- **新增** API 方法 `createCheck()` 和 `updateCheck()` 到 `pretrade-api.ts`
- **新增** 路由 `/pretrade-check/checks/create` 和 `/pretrade-check/checks/:id/edit` 到 `RoutesConfig.tsx`
- **新增** mock handler 支持 check 的 POST 和 PUT 请求（MSW）
- **新增** 创建/编辑页面的测试用例

## Capabilities

### New Capabilities
- `apps--crypto--pretrade-check-form`: 盘前检查记录的创建与编辑，包括模版选择、标的输入、逐项作答、实时评分、建议展示

### Modified Capabilities
- （无，不修改已有 capabilites 的 spec-level 行为）

## Impact

| 文件 | 变更类型 | 说明 |
|------|---------|------|
| `src/apps/crypto/web/src/pages/pretrade-check/PretradeCheckFormPage.tsx` | **新建** | 创建/编辑检查记录页面组件 |
| `src/apps/crypto/web/src/pages/pretrade-check/pretrade-api.ts` | 修改 | 新增 `createCheck()`、`updateCheck()` API 方法 |
| `src/apps/crypto/web/src/RoutesConfig.tsx` | 修改 | 新增 `/checks/create` 和 `/checks/:id/edit` 路由 |
| `src/apps/crypto/web/src/test/mocks/handlers.ts` | 修改 | 新增 check POST/PUT mock handler |
| `src/apps/crypto/web/src/pages/pretrade-check/PretradeCheckFormPage.test.tsx` | **新建** | 创建/编辑页面测试 |
