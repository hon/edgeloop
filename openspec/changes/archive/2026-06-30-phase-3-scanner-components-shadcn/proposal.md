## Why

当前 shared-ui 中 4 个 scanner 业务组件（MarketSelector、RulePicker、ScanButton、ScanResult）仍使用手写 BEM CSS（在 crypto/a-shares 各 474 行 App.css 中定义），与阶段 2 已完成的 shadcn/ui 设计系统割裂。阶段 3 将这 4 个组件从 BEM 样式迁移到 shadcn/ui 组件，实现设计语言统一。

## What Changes

- **MarketSelector**：div + button（BEM）→ shadcn Card + Button(outline)
- **ScanButton**：裸 button（BEM）→ shadcn Button(default) + LABELS 常量
- **RulePicker**：div + native checkbox（BEM）→ shadcn Card + Checkbox + Input + LABELS 常量
- **ScanResult**：div + span（BEM）→ shadcn Card + Badge + Button + LABELS 常量
- 新增 shared-ui Checkbox 组件（shadcn copy-paste，含 @radix-ui/react-checkbox 依赖）
- 清理 crypto/a-shares App.css 中对应的 BEM 样式块
- i18n 预备：UI 字符串提取到文件级 LABELS 常量

## Capabilities

### New Capabilities
- `shared--checkbox`: shadcn Checkbox 组件，添加到 @hon/edgeloop/shared-ui

### Modified Capabilities
- `shared--ui-kit`: 4 个业务组件（MarketSelector/RulePicker/ScanButton/ScanResult）接入 shadcn 样式；新增 Checkbox 导出

## Impact

- `src/shared/ui/src/components/MarketSelector.tsx` — 只改 className，Card/Button 包裹
- `src/shared/ui/src/components/ScanButton.tsx` — 只改 className + LABELS 常量
- `src/shared/ui/src/components/RulePicker.tsx` — 只改 className + Checkbox/Input + LABELS 常量
- `src/shared/ui/src/components/ScanResult.tsx` — 只改 className + Card/Badge 包裹 + LABELS 常量
- `src/shared/ui/src/components/ui/checkbox.tsx` — 新增
- `src/shared/ui/src/index.ts` — 新增 Checkbox 导出
- `src/shared/ui/package.json` — 新增 @radix-ui/react-checkbox peerDep
- `src/apps/crypto/web/src/App.css` — 删除 ~400 行 BEM 样式
- `src/apps/a-shares/web/src/App.css` — 删除 ~400 行 BEM 样式
- `src/apps/{crypto,a-shares}/web/package.json` — 新增 @radix-ui/react-checkbox 依赖
