## Why

A 股 Scanner 已支持「涨幅区间」（百分比涨跌幅过滤），但缺少按「绝对股价」过滤标的的能力。用户需要筛选特定价格区间的股票（如 10~50 元的品种），这是基础扫描功能。

## What Changes

- 在 `src/strategy-signal/strategy-runner/src/rules/custom/a-shares/` 新增 `price-range.ts` 规则文件
- 更新 `index.ts` 注册并导出新规则
- 更新 `src/apps/a-shares/server/src/index.ts` 的规则菜单列表
- 新增 `price-range.test.ts` 测试

## Capabilities

### New Capabilities
无——规则实现完全复用现有 `Rule` 接口，不引入新能力。

### Modified Capabilities
无——不修改现有规则或接口。该规则与 `price-gain-range`、`limit-up` 等同级，仅为菜单新增一项选择。

## Impact

| 文件 | 变更类型 |
|------|---------|
| `src/strategy-signal/strategy-runner/src/rules/custom/a-shares/price-range.ts` | 新增 |
| `src/strategy-signal/strategy-runner/src/rules/custom/a-shares/price-range.test.ts` | 新增 |
| `src/strategy-signal/strategy-runner/src/rules/custom/a-shares/index.ts` | 修改 |
| `src/apps/a-shares/server/src/index.ts` | 修改 |

无外部依赖变更、无 API 变更、无数据层变更。
