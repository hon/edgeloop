## 1. 列表列改为「标的」+ 双行格式

- [x] 1.1 `SummaryListPage` 的 `enrichedSummaries` 增加 `name: rt?.instrument_name ?? '—'`
- [x] 1.2 列定义：`symbol`（title「RoundTrip symbol」）→ `标的`（`target-asset` 类型，复用 ledger 页已注册单例，守卫跳过注册）
- [x] 1.3 测试断言更新：列头「标的」存在、单元格含标的名与标的id

## 2. 删除导航栏写总结入口

- [x] 2.1 `Sidebar` 删除「总结复盘」分组下的「写总结」子项（保留模版列表、总结列表）

## 3. 验证

- [x] 3.1 跑 `crypto-ui` 全量测试 + tsc，无回归
