## Why

Scanner 当前仅支持单规则扫描——用户每次只能选择一个规则，无法组合多条规则（如「RSI 超卖 + MACD 金叉」）进行 AND 过滤。后端 `ScanRequest.rules` 已是数组且 Runner 已支持多规则 AND 评估，瓶颈纯粹在前端 UI（`RulePicker` 单选 + `selectedRule` 单值）。解除这一限制可立即让用户获得多规则组合扫描能力，后端零改动。

## What Changes

- **RulePicker 组件**：从 radio 单选改为 checkbox 多选，`selected: string` → `selected: string[]`，`onSelect(id)` → `onSelect(ids[])`
- **ScannerPage（crypto / a-shares / dashboard）**：`selectedRule` 改为 `selectedRules: string[]`，扫描按钮禁用逻辑从「未选规则」改为「未选任何规则」
- **API 层 `scanAllStream`**：参数 `ruleType` 改为 `ruleTypes: string[]`，请求体构造 `rules: [{ type }]` → `rules: [{ type }, { type }, ...]`
- **共享类型**：`RuleMeta` 保持不变
- **Specs 更新**：
  - `shared--ui-kit`：RulePicker 需求从单选改为多选
  - `services--scanner`：补注多规则 AND 的前端调用方式

## Capabilities

### New Capabilities

- `multi-rule-scan`: 前端多规则扫描（AND 逻辑），用户可同时选择多条规则组合扫描

### Modified Capabilities

- `shared--ui-kit`: RulePicker 组件行为——从单规则选择改为多规则选择（checkbox），selected prop 类型从 `string` 变为 `string[]`

## Impact

- `src/shared/ui/src/components/RulePicker.tsx` — 核心变更：radio → checkbox
- `src/apps/crypto/web/src/ScannerPage.tsx` — `selectedRule` → `selectedRules`
- `src/apps/crypto/web/src/api/scan.ts` — `ruleType` → `ruleTypes`
- `src/apps/a-shares/web/src/ScannerPage.tsx` — 同 crypto
- `src/apps/a-shares/web/src/api/scan.ts` — 同 crypto
- `src/apps/dashboard/web/src/ScannerPage.tsx` — 同（若存在独立 ScannerPage）
- `src/services/scanner/` — 后端无需改动（`ScanAllRequest.rules` 已是数组）
