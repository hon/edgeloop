## Why

`src/strategy-signal/strategy-runner/src/rules/builtin/market-structure.ts` 目前包含 Zigzag 摆动点检测、市场结构标注（HH/HL/LH/LL）、趋势判断和结构破坏检测的完整逻辑，但作为纯工具函数存在，未接入 Rule 框架，无法被 RunnerService 调度、无法参与扫描和回测。将其改造为两条规则 Rule，使其融入项目的事件驱动评估体系。

## What Changes

- **重写** `rules/builtin/market-structure.ts` 为 `market-structure` 规则：实现 `Rule` 接口，通过 ATR 指标计算 Zigzag 摆动点，输出上升/下降/震荡三种市场结构判断
- **新增** `rules/builtin/bos.ts`（结构破坏规则）：实现 `Rule` 接口，检测趋势结构破坏点，向上突破输出 LONG，向下突破输出 SHORT
- **新增** 对应的测试文件 `market-structure.test.ts` 和 `bos.test.ts`
- **修改** `rules/index.ts`：注册 `market-structure` 和 `bos` 两条规则
- **修改** `strategy-runner/README.md`：更新内置规则表

## Capabilities

### New Capabilities
- `strategy-signal--strategy-runner--market-structure`: 市场结构规则——通过 Zigzag 摆动点识别上升趋势、下降趋势和震荡区间，输出 LONG/SHORT/NEUTRAL 信号
- `strategy-signal--strategy-runner--bos`: 结构破坏规则——检测趋势结构破坏点（BoS），输出突破方向的 LONG/SHORT 信号

### Modified Capabilities
<!-- 不涉及现有规则的规格变更 -->

## Impact

- **修改文件**: `src/strategy-signal/strategy-runner/src/rules/builtin/market-structure.ts`（重写）
- **新增文件**: `src/strategy-signal/strategy-runner/src/rules/builtin/bos.ts`, `bos.test.ts`, `market-structure.test.ts`
- **修改文件**: `src/strategy-signal/strategy-runner/src/rules/index.ts`（注册新规则）
- **修改文件**: `src/strategy-signal/strategy-runner/README.md`（文档更新）
- **复用依赖**: 已有 `atr` indicator，不新增 indicator
- **无破坏性变更**: 原 `market-structure.ts` 的函数未被外部引用，重写不影响其他模块
