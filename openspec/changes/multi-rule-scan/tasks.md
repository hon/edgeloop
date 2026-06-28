## 1. 共享 RulePicker 组件：单选改多选

- [x] 1.1 修改 `src/shared/ui/src/components/RulePicker.tsx`：`selected: string` → `selected: string[]`，`onSelect(id)` → `onSelect(ids[])`，radio → checkbox，更新 label 文案「（多选·AND 逻辑）」
- [x] 1.2 更新 `src/shared/ui/src/components/RulePicker.test.tsx`：`selected=""` → `selected={[]}`，`onSelect` 回调验证改为数组参数，新增多选场景和取消选择场景的测试用例

## 2. crypto 前端：ScannerPage + API 层

- [x] 2.1 修改 `src/apps/crypto/web/src/ScannerPage.tsx`：`selectedRule` → `selectedRules: string[]`，`fetchRules` 默认选中逻辑改为 `setSelectedRules([data[0].id])`，`scanAllStream` 调用参数改为 `ruleTypes: selectedRules`，按钮禁用条件改为 `selectedRules.length === 0`
- [x] 2.2 修改 `src/apps/crypto/web/src/api/scan.ts`：`scanAllStream` 参数 `ruleType` → `ruleTypes: string[]`，请求体构造改为 `rules: options.ruleTypes.map(t => ({ type: t, params: {} }))`
- [x] 2.3 更新 `src/apps/crypto/web/src/ScannerPage.test.tsx`：适配 `selectedRules` 数组状态，新增多规则扫描场景
- [x] 2.4 更新 `src/apps/crypto/web/src/api/scan.test.ts`：适配 `ruleTypes` 参数和请求体 `rules` 数组格式

## 3. a-shares 前端：ScannerPage + API 层

- [x] 3.1 修改 `src/apps/a-shares/web/src/ScannerPage.tsx`：同 crypto 2.1 的改动
- [x] 3.2 修改 `src/apps/a-shares/web/src/api/scan.ts`：同 crypto 2.2 的改动
- [x] 3.3 更新 `src/apps/a-shares/web/src/ScannerPage.test.tsx`：适配多规则选择
- [x] 3.4 更新 `src/apps/a-shares/web/src/api/scan.test.ts`（如存在）：适配 `ruleTypes` 参数

## 4. dashboard 前端：App + API 层

- [x] 4.1 修改 `src/apps/dashboard/web/src/App.tsx`：`selectedRule` → `selectedRules: string[]`，同 crypto 2.1 的改动
- [x] 4.2 修改 `src/apps/dashboard/web/src/api/scan.ts`：同 crypto 2.2 的改动
- [x] 4.3 更新 `src/apps/dashboard/web/src/App.test.tsx`：适配多规则选择
- [x] 4.4 更新 `src/apps/dashboard/web/src/api/scan.test.ts`：适配 `ruleTypes` 参数

## 5. 验证

- [x] 5.1 运行 `pnpm --filter @hon/edgeloop/shared-ui test` 确认 RulePicker 测试全过
- [x] 5.2 运行 `pnpm --filter @hon/edgeloop/crypto-ui test` 确认 crypto 测试全过
- [x] 5.3 运行 `pnpm --filter @hon/edgeloop/a-shares-ui test` 确认 a-shares 测试全过
- [x] 5.4 运行 `pnpm --filter @hon/edgeloop/scanner-ui test` 确认 dashboard 测试全过
- [x] 5.5 运行 `pnpm typecheck` 全量类型检查
