## 1. 新增内置规则

- [ ] 1.1 创建 `src/strategy-signal/strategy-runner/src/rules/builtin/macd-cross.ts` — MACD 金叉/死叉规则
- [ ] 1.2 创建 `src/strategy-signal/strategy-runner/src/rules/builtin/bollinger-touch.ts` — 布林带触及规则
- [ ] 1.3 更新 `rules/index.ts` 注册新规则
- [ ] 1.4 重启 Strategy Runner 验证规则列表

## 2. 前端周期 + 规则传递

- [ ] 2.1 创建 `src/components/IntervalPicker.tsx` — 周期选择器组件
- [ ] 2.2 创建 `src/components/IntervalPicker.test.tsx` — 测试
- [ ] 2.3 更新 `src/api/scan.ts` — scanAllStream 增加 interval 参数
- [ ] 2.4 更新 `src/ScannerPage.tsx` — 使用 interval 状态并传递给 API
- [ ] 2.5 更新 `src/ScannerPage.test.tsx` — 适配 interval 变更

## 3. 验证

- [ ] 3.1 运行 typecheck + 全量测试
- [ ] 3.2 构建并重启服务
