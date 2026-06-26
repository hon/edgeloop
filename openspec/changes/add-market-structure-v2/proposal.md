## Why

当前 `market-structure` 规则（v1）在一次扫描窗口中混合了多段趋势的结构点。比如 500 根 K 线经历了 3 次趋势切换，`detectState` 会把不同趋势的 HH/HL/LH/LL 混在一起计数，导致信号被稀释——旧趋势的反向结构点抵消了当前趋势的正确信号。核心原因是缺乏「趋势开始点」的锚定：不知当前趋势从哪开始，就无法只看当前趋势。

## What Changes

- **新增 CHoCH（Change of Character）检测算法**——从 Zigzag 摆动点中识别趋势反转点
- **新增 `market-structure-v2` 规则**——以最后一个 CHoCH 为锚点，只分析「当前趋势」的结构，输出 `HH/HL`（上升结构）或 `LH/LL`（下降结构）
- **提取共享 zigzag 工具**——将 `computeZigzagAtr` 和 `zigzag` 从 `market-structure.ts` 和 `bos.ts` 中提取到 `zigzag-utils.ts`，消除重复实现
- v1 规则保持不变，`debug-routes.ts` 的导入路径适配后功能不受影响

## Capabilities

### New Capabilities

- `strategy-signal--strategy-runner--market-structure-v2`: CHoCH 锚定的市场结构检测——从 Zigzag 摆动点中检出最后一个 CHoCH，以触发 CHoCH 的回调极点作为当前趋势起点，仅分析起点之后的结构

### Modified Capabilities

<!-- 无 spec 级行为变更。zigzag 工具提取为纯实现细节，不影响现有规则行为 -->

## Impact

| 影响对象 | 说明 |
|---------|------|
| `src/strategy-signal/strategy-runner/src/rules/builtin/zigzag-utils.ts` | **新建**，提取共享的 `computeZigzagAtr`、`zigzag`、`Swing` 类型 |
| `src/strategy-signal/strategy-runner/src/rules/builtin/choch.ts` | **新建**，`findCHoCHs`、`findLastCHoCH` CHoCH 检测函数 |
| `src/strategy-signal/strategy-runner/src/rules/builtin/market-structure-v2.ts` | **新建**，v2 规则定义 + 测试 |
| `src/strategy-signal/strategy-runner/src/rules/builtin/market-structure.ts` | 重构 import 路径（从 zigzag-utils 导入），其余不变 |
| `src/strategy-signal/strategy-runner/src/rules/builtin/bos.ts` | 重构 import 路径，消除重复的 zigzag 实现 |
| `src/strategy-signal/strategy-runner/src/server/debug-routes.ts` | 适配新的导入路径 |
| `src/strategy-signal/strategy-runner/src/rules/index.ts` | 注册 `market-structure-v2` 规则 |
