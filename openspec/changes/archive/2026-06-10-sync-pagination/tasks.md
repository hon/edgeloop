## 1. OKX 插件增加 limit 参数

- [x] 1.1 在 `OkxPlugin.fetchHistorical()` 中向 `getCandles` 传入 `limit: 300`

## 2. SyncManager 分页循环

- [x] 2.1 修改 `syncSymbol()`：将单次 `fetchKlines` 调用替换为循环，每次将 `to` 更新为当前页最早蜡烛时间戳
- [x] 2.2 修改 `syncSymbol()`：状态更新改为跨多页汇总（最新时间戳 + 累计行数）
- [x] 2.3 验证增量同步路径不变（`from = lastTimestamp + 1` 时循环只执行一次）

## 3. 测试

- [x] 3.1 为 OKX 插件 `limit: 300` 添加测试（验证 `getCandles` 收到 `limit=300`）
- [x] 3.2 为 `syncSymbol` 分页循环添加测试：模拟 `fetchKlines` 多次调用返回分页数据，验证累计写入和状态汇总
- [x] 3.3 为增量同步不触发分页添加测试：`from > 0` 且只有少量数据时只调用一次
- [x] 3.4 运行全部现有测试，确保无回归
