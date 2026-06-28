## 1. 源码修改

- [x] 1.1 `ScannerPage.tsx`：`source = 'pytdx'`
- [x] 1.2 `IntervalPicker.tsx`：周期 `['1h', '1D', '1W']`，注释更新
- [x] 1.3 `ScannerPage.tsx`：`getScanDays` 添加 1h→60, 1W→730 分支

## 2. 测试更新

- [x] 2.1 `handlers.ts`：symbol `PYTDX:000001`
- [x] 2.2 `ScannerPage.test.tsx`：断言 `PYTDX:000001`

## 3. 文档更新

- [x] 3.1 `README.md`：数据源描述、周期列表

## 4. 验证

- [x] 4.1 typecheck + test (9/9) + build
