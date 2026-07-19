## 1. 修复标的名来源

- [x] 1.1 `SummaryListPage` 引入 `getSymbolName`（自 `../../data/symbol-map`）
- [x] 1.2 `enrichedSummaries` 的 `name` 字段由 `rt?.instrument_name || '—'` 改为 `getSymbolName(rt?.symbol ?? '')`
- [x] 1.3 测试 mock 同步：标的名由 symbol 经 `getSymbolName` 派生，断言验证派生文本

## 2. 验证

- [x] 2.1 跑 `crypto-ui` 全量测试 + tsc，无回归
