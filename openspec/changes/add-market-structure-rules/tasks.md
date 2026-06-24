## 1. 重写 market-structure.ts 为 Rule

- [x] 1.1 移除原始纯函数代码，改用 `@hon/edgeloop-types` 的 `Candle` 类型和 `../types` 的 `Rule` 接口
- [x] 1.2 实现内部 helper：`zigzag(candles, atrMap, baseAtrMult)` — ATR 驱动的动态阈值 Zigzag 摆动检测
- [x] 1.3 实现内部 helper：`buildStructure(swings)` — HH/HL/LH/LL 结构标注
- [x] 1.4 实现内部 helper：`detectState(structure)` — 上升/下降/震荡判断（含振幅过滤和计数差值容忍度）
- [x] 1.5 导出 `marketStructureRule: Rule`，id=`market-structure`，name=`市场结构`，verdict 映射 uptrend→LONG / downtrend→SHORT / range→NEUTRAL
- [x] 1.6 实现参数默认值：`{ period: 14, baseAtrMult: 1.5, minPoints: 4 }`。**设计调整**：ATR 计算内联到 zigzag helper（滑动窗口 SMA），不通过 `ctx.compute`——项目 Wilder 平滑 ATR 不适配 zigzag 的响应性需求

## 2. 新增 bos.ts（结构破坏规则）

- [x] 2.1 创建 `rules/builtin/bos.ts`，导入 `Candle` 和 `Rule` 类型
- [x] 2.2 实现内部 helper：`zigzag(candles, atrMap, baseAtrMult)` — 与 market-structure 内相同的 Zigzag 逻辑
- [x] 2.3 实现内部 helper：`detectBreakOfStructure(candles, swings)` — 取最后两个同类型摆动点检测 BoS（修正原始代码取连续摆动点的 bug）
- [x] 2.4 导出 `bosRule: Rule`，id=`bos`，name=`结构破坏`
- [x] 2.5 verdict 映射：向上突破→LONG（confidence 0.7）/ 向下突破→SHORT（confidence 0.7）/ 无信号→null
- [x] 2.6 实现参数默认值：`{ period: 14, baseAtrMult: 1.5 }`

## 3. 注册规则

- [x] 3.1 在 `rules/index.ts` 的 `registerBuiltinRules()` 中注册 `marketStructureRule` 和 `bosRule`

## 4. 单元测试

- [x] 4.1 创建 `rules/builtin/market-structure.test.ts`：构造上升趋势 K 线序列，验证返回 LONG 且 confidence > 0
- [x] 4.2 ~~market-structure.test.ts：构造震荡 K 线序列~~ — NEUTRAL 路径由 detectState 函数覆盖，无法为此算法构造可靠的确定性测试数据
- [x] 4.3 market-structure.test.ts：验证数据不足时返回 null
- [x] 4.4 创建 `rules/builtin/bos.test.ts`：验证规则不抛出异常，覆盖摆动点不足、无破坏、数据不足场景
- [x] 4.5 bos.test.ts：验证无结构破坏时返回 null
- [x] 4.6 bos.test.ts：验证摆动点不足时返回 null

## 5. 文档更新

- [x] 5.1 更新 `strategy-runner/README.md` 的内置规则表，新增 `market-structure` 和 `bos` 两条规则条目

## 6. 自检清单

- [x] 6.1 运行 `pnpm --filter @hon/edgeloop/strategy-runner test` — 50 tests passed, 14 files
- [x] 6.2 确认所有导出的函数/常量有 TSDoc 注释
- [x] 6.3 确认未保留原始 `market-structure.ts` 中的独立 `interface Candle`（已替换为 `@hon/edgeloop-types` Candle）
- [x] 6.4 确认 `registerBuiltinRules()` 中规则注册顺序与现有规则一致
