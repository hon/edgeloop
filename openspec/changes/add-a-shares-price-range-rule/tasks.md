## 1. 规则实现

- [x] 1.1 创建 `price-range.ts`，实现 Rule 接口（收盘价在 `[minPrice, maxPrice]` 区间内则匹配）
- [x] 1.2 在 `index.ts` 中注册 `priceRangeRule` 并导出

## 2. 测试

- [x] 2.1 创建 `price-range.test.ts`，覆盖：价格在区间内/低于下限/高于上限/不足 2 根 K 线/默认参数

## 3. 菜单注册

- [x] 3.1 在 `src/apps/a-shares/server/src/index.ts` 的 `A_SHARES_RULE_IDS` 中添加 `'price-range'`

## 4. 验证

- [x] 4.1 运行测试套件确认全部通过
- [x] 4.2 编译确认无类型错误
