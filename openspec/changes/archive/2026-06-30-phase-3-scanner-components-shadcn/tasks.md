## 1. Checkbox 组件

- [ ] 1.1 复制 checkbox.tsx（shadcn/ui 模板）到 `src/shared/ui/src/components/ui/checkbox.tsx`
- [ ] 1.2 `src/shared/ui/src/index.ts` 新增 Checkbox 导出
- [ ] 1.3 `src/shared/ui/package.json` 新增 @radix-ui/react-checkbox peerDep
- [ ] 1.4 crypto + a-shares web/package.json 新增 @radix-ui/react-checkbox 依赖

## 2. MarketSelector

- [ ] 2.1 导入 shadcn Button，用 Button(outline) 替代裸 button
- [ ] 2.2 active 状态样式使用 cn() 传递 bg-brand/15 text-brand border-brand
- [ ] 2.3 验证 MarketSelector.test.tsx 通过

## 3. ScanButton

- [ ] 3.1 导入 shadcn Button，用 Button(default) 替代裸 button
- [ ] 3.2 gradient 背景通过 className 保留
- [ ] 3.3 UI 文字提取到文件级 LABELS 常量
- [ ] 3.4 验证测试通过

## 4. RulePicker

- [ ] 4.1 导入 shadcn Card/Checkbox/Input 替代 div/原生 checkbox/原生 input
- [ ] 4.2 规则列表用 Card 包裹
- [ ] 4.3 每条规则用 Card 或 flex row 包裹，checkbox 用 shared-ui Checkbox
- [ ] 4.4 参数输入用 shared-ui Input(number)
- [ ] 4.5 UI 文字提取到文件级 LABELS 常量
- [ ] 4.6 验证测试通过

## 5. ScanResult

- [ ] 5.1 导入 shadcn Card/Badge/Button
- [ ] 5.2 错误面板用 Card(destructive) 包裹
- [ ] 5.3 结果列表每项用 Card 包裹，evidence-tag 用 Badge 替代
- [ ] 5.4 UI 文字提取到文件级 LABELS 常量
- [ ] 5.5 验证测试通过

## 6. App.css 清理

- [ ] 6.1 删除 crypto App.css 中 MarketSelector/ScanButton/RulePicker/ScanResult 的 BEM 样式块
- [ ] 6.2 删除 a-shares App.css 中对应的 BEM 样式块
- [ ] 6.3 保留 reset、app layout、header、HomePage 导航、IntervalPicker 样式

## 7. 全量验证

- [ ] 7.1 pnpm install 确认依赖安装成功
- [ ] 7.2 pnpm --filter @hon/edgeloop/crypto-ui build + test
- [ ] 7.3 pnpm --filter @hon/edgeloop/a-shares-ui build + test
- [ ] 7.4 pnpm --filter @hon/edgeloop/shared-ui test
